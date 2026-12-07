const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Payroll = require('../models/Payroll');
const Holiday = require('../models/Holiday');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const normalizeWeeklyOffDays = (days) => {
    if (!Array.isArray(days) || days.length === 0) return [0]; // Default: Only Sunday off (Mon-Sat working)
    const clean = Array.from(new Set(days.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6)));
    return clean.length > 0 ? clean.sort((a, b) => a - b) : [0];
};

const pad2 = (n) => String(n).padStart(2, '0');
const toDateKey = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;

const getHolidayDateKey = (h) => {
    if (h.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(h.dateKey)) return h.dateKey;
    const d = new Date(h.date);
    return toDateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
};

/**
 * calculatePayrollData
 * Accurately calculates payroll for an employee for (month, year) respecting:
 * - Per-employee weeklyOffDays (e.g., [0] for Sun-only Mon-Sat workers, [6,0] for Sat+Sun workers like Rohit)
 * - Monthly Company / Festival / Individual Holidays from the Holiday collection + Attendance 'Holiday' overrides
 * - Real working days in month = totalDaysInMonth - unique(weeklyOffDays + monthlyHolidays)
 * - Never cuts salary for future upcoming days in the current month
 */
const calculatePayrollData = async (userId, month, year) => {
    const user = await User.findById(userId).lean();
    if (!user) throw new Error('User not found');

    const m = parseInt(month, 10);
    const y = parseInt(year, 10);

    const baseSalary = Number(user.baseSalary) || 0;
    const weeklyOffDays = normalizeWeeklyOffDays(user.weeklyOffDays);
    const totalDaysInMonth = new Date(y, m, 0).getDate();

    const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const endDate = new Date(y, m, 0, 23, 59, 59, 999);
    const monthPrefix = `${y}-${pad2(m)}-`;

    // Fetch Attendance records and applicable Holidays in parallel
    const [records, monthHolidays] = await Promise.all([
        Attendance.find({
            employee: userId,
            date: { $gte: startDate, $lte: endDate }
        }).sort({ date: 1 }).lean(),
        Holiday.find({
            $and: [
                {
                    $or: [
                        { dateKey: { $regex: `^${monthPrefix}` } },
                        { date: { $gte: startDate, $lte: endDate } }
                    ]
                },
                {
                    $or: [
                        { scope: 'all' },
                        { scope: { $exists: false } },
                        { employees: userId }
                    ]
                }
            ]
        }).lean()
    ]);

    // Map day-of-month (1..31) -> Holiday object & Attendance record
    const holidayByDay = new Map();
    monthHolidays.forEach((h) => {
        const key = getHolidayDateKey(h);
        if (key.startsWith(monthPrefix)) {
            const dayNum = parseInt(key.slice(8, 10), 10);
            if (dayNum >= 1 && dayNum <= totalDaysInMonth) {
                holidayByDay.set(dayNum, h);
            }
        }
    });

    const recordByDay = new Map();
    records.forEach((r) => {
        const d = new Date(r.date);
        recordByDay.set(d.getDate(), r);
    });

    // Count exact Weekly Offs vs Monthly Holidays (avoiding double-count when a holiday lands on a weekly off)
    let weeklyOffCount = 0;
    let monthlyHolidayCount = 0;

    for (let i = 1; i <= totalDaysInMonth; i++) {
        const currentDate = new Date(y, m - 1, i);
        const isWeeklyOff = weeklyOffDays.includes(currentDate.getDay());
        const record = recordByDay.get(i);
        const hasCompanyHoliday = holidayByDay.has(i) || (record && record.status === 'Holiday');

        if (isWeeklyOff) {
            weeklyOffCount += 1;
        } else if (hasCompanyHoliday) {
            monthlyHolidayCount += 1;
        }
    }

    const totalHolidays = weeklyOffCount + monthlyHolidayCount;
    const workingDaysInMonth = Math.max(0, totalDaysInMonth - totalHolidays);

    // Accurate daily & per-minute rates based on employee's true working days
    const dailyRate = workingDaysInMonth > 0 ? (baseSalary / workingDaysInMonth) : 0;
    const perMinuteRate = dailyRate / (8 * 60);

    // Current IST day boundary so future dates in the active month are NOT penalized as Absent
    const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const todayEnd = new Date(nowIST.getUTCFullYear(), nowIST.getUTCMonth(), nowIST.getUTCDate(), 23, 59, 59, 999);

    let totalPayCuts = 0;
    let totalOvertimePay = 0;
    let totalHours = 0;
    let presentDays = 0;
    let absentDays = 0;
    let upcomingDays = 0;
    const breakdown = [];

    for (let i = 1; i <= totalDaysInMonth; i++) {
        const currentDate = new Date(y, m - 1, i);
        const dayOfWeek = currentDate.getDay();
        const isFutureDay = currentDate > todayEnd;
        const isWeeklyOff = weeklyOffDays.includes(dayOfWeek);
        const holidayDoc = holidayByDay.get(i);
        const record = recordByDay.get(i);
        const isCompanyHoliday = Boolean(holidayDoc) || (record && record.status === 'Holiday');
        const isOffDay = isWeeklyOff || isCompanyHoliday;

        const holidayLabel = holidayDoc
            ? holidayDoc.title
            : (record && record.status === 'Holiday')
            ? 'Paid Holiday'
            : isWeeklyOff
            ? `${DAY_NAMES[dayOfWeek]} Off`
            : '';

        let dailyEarned = 0;
        let cutAmount = 0;
        let overtimePay = 0;
        let hoursWorked = 0;
        let status;

        if (record && record.status && record.status !== 'Absent') {
            status = record.status;
        } else if (isCompanyHoliday) {
            status = 'Holiday';
        } else if (isWeeklyOff) {
            status = 'Weekly Off';
        } else if (isFutureDay) {
            status = 'Upcoming';
        } else {
            status = record ? record.status : 'Absent';
        }

        // Compute earnings / deductions
        if (record && record.duration > 0) {
            hoursWorked = record.duration / 60;
            if (isOffDay) {
                // Worked on Weekly Off or Paid Holiday -> Full overtime bonus on top of base salary
                overtimePay = record.duration * perMinuteRate;
                dailyEarned = overtimePay;
                totalOvertimePay += overtimePay;
                totalHours += hoursWorked;
                presentDays += 1;
            } else {
                if (record.duration >= 480) {
                    dailyEarned = dailyRate;
                    totalHours += hoursWorked;
                    presentDays += 1;
                    if (record.duration > 480) {
                        const extraMins = record.duration - 480;
                        const extraPay = extraMins * perMinuteRate;
                        overtimePay = extraPay;
                        dailyEarned += extraPay;
                        totalOvertimePay += extraPay;
                    }
                } else {
                    const workedPay = record.duration * perMinuteRate;
                    cutAmount = dailyRate - workedPay;
                    dailyEarned = workedPay;
                    totalPayCuts += cutAmount;
                    totalHours += hoursWorked;
                    presentDays += 1;
                }
            }
        } else if (!isOffDay) {
            if (isFutureDay) {
                upcomingDays += 1;
            } else if (status === 'Half Day') {
                hoursWorked = 4;
                const workedPay = (4 * 60) * perMinuteRate;
                cutAmount = dailyRate - workedPay;
                dailyEarned = workedPay;
                totalPayCuts += cutAmount;
                totalHours += hoursWorked;
                presentDays += 0.5;
                absentDays += 0.5;
            } else if (
                status === 'Absent' ||
                status === 'On Leave' ||
                status.includes('Pending') ||
                status === 'Forgot Check-Out'
            ) {
                cutAmount = dailyRate;
                totalPayCuts += cutAmount;
                absentDays += 1;
            }
        }

        breakdown.push({
            attendanceId: record?._id,
            date: currentDate,
            dateKey: toDateKey(y, m, i),
            dayOfWeek,
            isWeeklyOff,
            isCompanyHoliday,
            holidayLabel,
            status,
            checkIn: record?.checkIn?.time,
            checkOut: record?.checkOut?.time,
            checkInLocation: record?.checkIn?.location || (record?.location ? { mapUrl: record.location, address: 'GPS Pin' } : null),
            checkOutLocation: record?.checkOut?.location || null,
            locationVerification: record?.locationVerification || { status: 'Unverified' },
            durationSeconds: record?.durationSeconds || ((record?.duration || 0) * 60),
            hours: Math.round(hoursWorked * 100) / 100,
            dailyPay: Math.round(dailyEarned),
            cutAmount: Math.round(cutAmount),
            overtimePay: Math.round(overtimePay)
        });
    }

    const netSalary = Math.max(0, Math.round(baseSalary - totalPayCuts + totalOvertimePay));

    return {
        user: {
            id: user._id,
            name: user.fullName,
            baseSalary,
            designation: user.designation,
            weeklyOffDays
        },
        summary: {
            totalDays: totalDaysInMonth,
            workingDays: workingDaysInMonth,
            weeklyOffs: weeklyOffCount,
            monthlyHolidays: monthlyHolidayCount,
            holidays: totalHolidays,
            presentDays,
            absentDays,
            upcomingDays,
            totalHours: totalHours.toFixed(2),
            dailyRate: Math.round(dailyRate),
            totalCuts: Math.round(totalPayCuts),
            totalOvertimePay: Math.round(totalOvertimePay),
            netSalary
        },
        breakdown
    };
};

/**
 * syncPayrollWithAttendance
 * Auto-updates draft payroll if attendance, holiday, or weekly-off schedule changes
 */
const syncPayrollWithAttendance = async (userId, date) => {
    const d = new Date(date);
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear().toString();

    try {
        const payroll = await Payroll.findOne({ employee: userId, month, year });

        if (payroll && payroll.status === 'Draft') {
            const data = await calculatePayrollData(userId, month, year);
            const earnedAmount = data.summary.netSalary;

            payroll.baseSalary = data.user.baseSalary;
            payroll.hourlyRate = Math.round(data.summary.dailyRate / 8);
            payroll.totalHours = Number(data.summary.totalHours) || 0;
            payroll.presentDays = data.summary.presentDays;
            payroll.totalDays = data.summary.workingDays;
            payroll.calculatedWithHours = earnedAmount;
            payroll.netSalary = Math.max(0, Math.round(earnedAmount + (payroll.bonus || 0) - (payroll.deductions || 0)));
            payroll.generatedAt = Date.now();

            await payroll.save();
        }
    } catch (err) {
        console.error(`[PayrollSync] Failed to sync: ${err.message}`);
    }
};

/**
 * Sync all Draft payrolls for a given month/year (e.g. after Admin adds/removes a monthly holiday)
 */
const syncMonthDraftPayrolls = async (month, year, employeeIds = null) => {
    const mStr = String(month).padStart(2, '0');
    const yStr = String(year);
    const query = { month: mStr, year: yStr, status: 'Draft' };
    if (Array.isArray(employeeIds) && employeeIds.length > 0) {
        query.employee = { $in: employeeIds };
    }
    const drafts = await Payroll.find(query).select('employee').lean();
    const targetDate = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
    await Promise.all(drafts.map(d => syncPayrollWithAttendance(d.employee, targetDate)));
};

module.exports = {
    calculatePayrollData,
    syncPayrollWithAttendance,
    syncMonthDraftPayrolls,
    normalizeWeeklyOffDays
};
