const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Payroll = require('../models/Payroll');
const { calculatePayrollData, syncPayrollWithAttendance, normalizeWeeklyOffDays } = require('../services/payrollService');
const { notifyUser } = require('../services/notificationService');

// @route   PUT api/payroll/employee-schedule/:userId
// @desc    Configure an employee's weekly off days (e.g. [0] Sun-only or [6,0] Sat+Sun) & optional baseSalary
// @access  Private (Admin)
router.put('/employee-schedule/:userId', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const { weeklyOffDays, baseSalary, month, year } = req.body;
        const user = await User.findById(req.params.userId);
        if (!user) return res.status(404).json({ msg: 'Employee not found' });

        if (weeklyOffDays !== undefined) {
            user.weeklyOffDays = normalizeWeeklyOffDays(weeklyOffDays);
        }
        if (baseSalary !== undefined && !Number.isNaN(Number(baseSalary))) {
            user.baseSalary = Math.max(0, Number(baseSalary));
        }

        await user.save();

        // Recalculate draft payroll for requested (or current) month immediately
        const targetDate = month && year
            ? new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1)
            : new Date();
        await syncPayrollWithAttendance(user._id, targetDate);

        const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const offText = user.weeklyOffDays.map(d => dayLabels[d]).join(' & ');
        await notifyUser(user._id, {
            title: 'Weekly Holiday Schedule Updated',
            message: `Admin updated your weekly off schedule to: ${offText}.`,
            type: 'payroll',
            severity: 'info',
            onModel: 'Payroll'
        });

        res.json({
            _id: user._id,
            fullName: user.fullName,
            baseSalary: user.baseSalary,
            weeklyOffDays: user.weeklyOffDays
        });
    } catch (err) {
        console.error('Update schedule error:', err.message);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   POST api/payroll/grant-employee-holiday
// @desc    Mark or clear a specific date as a Paid Holiday for one employee
// @access  Private (Admin)
router.post('/grant-employee-holiday', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const { userId, dateKey, grant = true } = req.body;
        if (!userId || !dateKey) return res.status(400).json({ msg: 'userId and dateKey are required' });

        const [y, m, d] = dateKey.slice(0, 10).split('-').map(Number);
        const dayStart = new Date(y, m - 1, d, 0, 0, 0, 0);
        const dayEnd = new Date(y, m - 1, d, 23, 59, 59, 999);

        let record = await Attendance.findOne({
            employee: userId,
            date: { $gte: dayStart, $lte: dayEnd }
        });

        if (grant) {
            if (record) {
                record.status = 'Holiday';
                await record.save();
            } else {
                record = await Attendance.create({
                    employee: userId,
                    date: dayStart,
                    status: 'Holiday'
                });
            }
            await notifyUser(userId, {
                title: 'Paid Holiday Granted',
                message: `Admin marked ${dayStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} as a Paid Holiday for you.`,
                type: 'payroll',
                severity: 'success',
                onModel: 'Payroll'
            });
        } else if (record && record.status === 'Holiday') {
            if (!record.checkIn?.time) {
                await record.deleteOne();
            } else {
                record.status = 'Present';
                await record.save();
            }
        }

        await syncPayrollWithAttendance(userId, dayStart);
        const updatedBreakdown = await calculatePayrollData(userId, m, y);
        res.json(updatedBreakdown);
    } catch (err) {
        console.error('Grant employee holiday error:', err.message);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   GET api/payroll/breakdown/:userId
router.get('/breakdown/:userId', auth, async (req, res) => {
    try {
        if (req.user.role !== 'admin' && req.user.id !== req.params.userId) {
            return res.status(403).json({ msg: 'Access denied' });
        }
        const { month, year } = req.query;
        if (!month || !year) return res.status(400).json({ msg: 'Month and year required' });

        const data = await calculatePayrollData(req.params.userId, parseInt(month), parseInt(year));
        res.json(data);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/payroll/generate
// @desc    Draft or Update Salary Slip
router.post('/generate', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    const { userId, month, year, bonus, deductions, status = 'Draft' } = req.body;

    try {
        const data = await calculatePayrollData(userId, parseInt(month), parseInt(year));
        const baseSalary = data.user.baseSalary;
        const earnedAmount = data.summary.netSalary;
        const finalBonus = parseFloat(bonus) || 0;
        const finalDeductions = parseFloat(deductions) || 0;
        const netSalary = Math.max(0, Math.round(earnedAmount + finalBonus - finalDeductions));

        let payroll = await Payroll.findOne({ employee: userId, month, year });

        if (payroll) {
            payroll.baseSalary = baseSalary;
            payroll.hourlyRate = Math.round(data.summary.dailyRate / 8);
            payroll.totalHours = Number(data.summary.totalHours) || 0;
            payroll.presentDays = data.summary.presentDays;
            payroll.totalDays = data.summary.workingDays;
            payroll.calculatedWithHours = earnedAmount;
            payroll.bonus = finalBonus;
            payroll.deductions = finalDeductions;
            payroll.netSalary = netSalary;
            payroll.status = status;
            payroll.generatedAt = Date.now();
        } else {
            payroll = new Payroll({
                employee: userId, month, year, baseSalary,
                hourlyRate: Math.round(data.summary.dailyRate / 8),
                totalDays: data.summary.workingDays,
                presentDays: data.summary.presentDays,
                totalHours: Number(data.summary.totalHours) || 0,
                calculatedWithHours: earnedAmount,
                bonus: finalBonus, deductions: finalDeductions,
                netSalary, status, generatedBy: req.user.id
            });
        }

        await payroll.save();

        if (status === 'Finalized' || status === 'Paid') {
            await notifyUser(userId, {
                title: `Salary ${status}`,
                message: `Your salary for ${month}/${year} (Net: ₹${netSalary.toLocaleString('en-IN')}) has been ${status.toLowerCase()}.`,
                type: 'payroll',
                severity: 'success',
                relatedId: payroll._id,
                onModel: 'Payroll'
            });
        }

        res.json(payroll);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET api/payroll/admin/all-status
router.get('/admin/all-status', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    const { month, year } = req.query;
    try {
        const payrolls = await Payroll.find({ month, year });
        res.json(payrolls);
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// @route   POST api/payroll/finalize-all
router.post('/finalize-all', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    const { month, year } = req.body;
    try {
        const drafts = await Payroll.find({ month, year, status: 'Draft' });
        await Payroll.updateMany({ month, year, status: 'Draft' }, { status: 'Finalized', paymentDate: new Date() });
        await Promise.all(drafts.map(p =>
            notifyUser(p.employee, {
                title: 'Salary Finalized',
                message: `Your salary for ${month}/${year} (Net: ₹${(p.netSalary || 0).toLocaleString('en-IN')}) has been finalized.`,
                type: 'payroll',
                severity: 'success',
                relatedId: p._id,
                onModel: 'Payroll'
            })
        ));
        res.json({ msg: 'All draft payrolls finalized' });
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// @route   GET api/payroll/status/:userId
router.get('/status/:userId', auth, async (req, res) => {
    try {
        const { month, year } = req.query;
        const payroll = await Payroll.findOne({ employee: req.params.userId, month, year });
        if (!payroll) return res.json(null);
        
        // Employees only see Finalized or Paid
        if (req.user.role !== 'admin' && payroll.status === 'Draft') {
             return res.json(null);
        }
        res.json(payroll);
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

module.exports = router;
