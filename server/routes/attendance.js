const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Attendance = require('../models/Attendance');
const GeofenceZone = require('../models/GeofenceZone');
const User = require('../models/User');
const { syncPayrollWithAttendance } = require('../services/payrollService');
const { notifyUser, notifyAdmins } = require('../services/notificationService');

// Timezone helpers (IST = UTC + 5:30) so cloud servers in UTC behave accurately for India
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const getISTComponents = (d = new Date()) => {
    const ist = new Date(d.getTime() + IST_OFFSET_MS);
    return {
        year: ist.getUTCFullYear(),
        month: ist.getUTCMonth(),
        day: ist.getUTCDate(),
        hours: ist.getUTCHours(),
        minutes: ist.getUTCMinutes(),
        seconds: ist.getUTCSeconds()
    };
};

const getTodayRange = () => {
    const { year, month, day } = getISTComponents();
    const dayStart = new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
    const dayEnd = new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);
    const normalizedDate = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    return { dayStart, dayEnd, normalizedDate };
};

const findTodayAttendance = async (employeeId) => {
    const { dayStart, dayEnd } = getTodayRange();
    const localMidnight = new Date();
    localMidnight.setHours(0, 0, 0, 0);
    const localEnd = new Date();
    localEnd.setHours(23, 59, 59, 999);

    const minStart = new Date(Math.min(dayStart.getTime(), localMidnight.getTime()));
    const maxEnd = new Date(Math.max(dayEnd.getTime(), localEnd.getTime()));

    return await Attendance.findOne({
        employee: employeeId,
        date: { $gte: minStart, $lte: maxEnd }
    }).sort({ updatedAt: -1 });
};

const formatISTTime = (d) => {
    return new Date(d).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
};

const formatDurationText = (secs = 0) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return `${h}h ${String(m).padStart(2, '0')}m`;
};

// Haversine distance in meters between two lat/lng coordinates
const calculateDistanceMeters = (lat1, lon1, lat2, lon2) => {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};

// Evaluate incoming GPS payload against GeofenceZone settings
const evaluateLocation = async (body = {}) => {
    const lat = body.latitude !== undefined && body.latitude !== null && body.latitude !== '' ? Number(body.latitude) : NaN;
    const lng = body.longitude !== undefined && body.longitude !== null && body.longitude !== '' ? Number(body.longitude) : NaN;
    const accuracy = body.accuracy !== undefined && body.accuracy !== null ? Number(body.accuracy) : undefined;
    const address = typeof body.address === 'string' ? body.address.trim() : '';

    const hasValidCoords =
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 && lat <= 90 &&
        lng >= -180 && lng <= 180 &&
        !(lat === 0 && lng === 0);

    const activeZones = await GeofenceZone.find({ isActive: true }).lean();
    const hasActiveZones = activeZones.length > 0;
    const strictRequired = activeZones.some(z => z.strictMode === true);

    if (!hasValidCoords) {
        return {
            hasValidCoords: false,
            hasActiveZones,
            insideAnyZone: false,
            isInOffice: false,
            isValidLocation: false,
            autoApprove: false,
            strictRequired,
            reason: 'Valid GPS coordinates were not provided.',
            snapshot: {
                address: address || body.location || 'Location unavailable',
                mapUrl: typeof body.location === 'string' && body.location.startsWith('http') ? body.location : '',
                isValidLocation: false,
                capturedAt: new Date()
            }
        };
    }

    let nearestZone = null;
    let nearestDistance = Infinity;
    let insideAnyZone = false;

    for (const z of activeZones) {
        const dist = calculateDistanceMeters(lat, lng, z.latitude, z.longitude);
        if (dist < nearestDistance) {
            nearestDistance = dist;
            nearestZone = z;
        }
        if (dist <= (z.radiusMeters || 200)) {
            insideAnyZone = true;
        }
    }

    // If office zones exist, employee is in office only if inside a zone's radius;
    // if no office zones exist yet, any valid live GPS counts as in-office/valid.
    const isInOffice = hasActiveZones ? insideAnyZone : true;
    const isValidLocation = strictRequired ? insideAnyZone : true;
    const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;

    return {
        hasValidCoords: true,
        hasActiveZones,
        insideAnyZone,
        isInOffice,
        isValidLocation,
        autoApprove: isValidLocation,
        strictRequired,
        nearestZone,
        nearestDistance: Number.isFinite(nearestDistance) ? Math.round(nearestDistance) : undefined,
        reason: isInOffice
            ? (nearestZone && insideAnyZone ? `Verified inside ${nearestZone.name}` : 'Live GPS location verified')
            : `Outside office zone (${Math.round(nearestDistance)}m from ${nearestZone?.name || 'office'}, limit ${nearestZone?.radiusMeters || 200}m)`,
        snapshot: {
            latitude: lat,
            longitude: lng,
            accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
            address: address || (nearestZone && insideAnyZone ? nearestZone.name : `GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`),
            mapUrl,
            zoneName: nearestZone ? nearestZone.name : '',
            distanceMeters: Number.isFinite(nearestDistance) ? Math.round(nearestDistance) : undefined,
            isValidLocation: isInOffice,
            capturedAt: new Date()
        }
    };
};

// @route   POST api/attendance/check-in
// @desc    Instant Check-In on Valid Location (no Admin approval needed) or fallback Pending request
// @access  Private (Employee)
router.post('/check-in', auth, async (req, res) => {
    try {
        const { normalizedDate } = getTodayRange();
        const employeeUser = await User.findById(req.user.id).select('fullName username').lean();
        const empName = employeeUser?.fullName || employeeUser?.username || 'Employee';

        let attendance = await findTodayAttendance(req.user.id);

        if (attendance) {
            if (attendance.checkIn?.status === 'Approved') {
                return res.status(400).json({ msg: 'Already checked in today' });
            }
            if (attendance.checkIn?.status === 'Pending') {
                return res.status(400).json({ msg: 'Check-In request already pending' });
            }
        }

        const evalResult = await evaluateLocation(req.body);
        const manualRequest = Boolean(req.body.manualRequest);

        if (!evalResult.autoApprove && !manualRequest) {
            return res.status(400).json({
                msg: evalResult.reason,
                requiresManualApproval: true,
                locationEval: evalResult
            });
        }

        const now = new Date();
        const isAutoApproved = evalResult.autoApprove;
        const checkInStatus = isAutoApproved ? 'Approved' : 'Pending';
        const overallStatus = isAutoApproved ? 'Present' : 'Pending Check-In';
        const verificationStatus = isAutoApproved ? 'GPS Verified' : (evalResult.hasValidCoords ? 'Flagged' : 'Unverified');

        const checkInPayload = {
            time: now,
            status: checkInStatus,
            remarks: req.body.remarks || (isAutoApproved ? 'Auto-Verified GPS Check-In' : 'Manual Check-In Request'),
            location: evalResult.snapshot,
            isAutoApproved
        };

        if (attendance) {
            attendance.checkIn = checkInPayload;
            attendance.status = overallStatus;
            attendance.location = evalResult.snapshot.mapUrl || req.body.location || attendance.location;
            attendance.locationVerification = {
                status: verificationStatus,
                note: evalResult.reason
            };
        } else {
            attendance = new Attendance({
                employee: req.user.id,
                date: normalizedDate,
                checkIn: checkInPayload,
                location: evalResult.snapshot.mapUrl || req.body.location,
                status: overallStatus,
                locationVerification: {
                    status: verificationStatus,
                    note: evalResult.reason
                }
            });
        }

        await attendance.save();
        if (isAutoApproved) {
            await syncPayrollWithAttendance(req.user.id, attendance.date);
        }

        const timeLabel = formatISTTime(now);
        const locSummary = evalResult.snapshot.zoneName
            ? `${evalResult.snapshot.zoneName} (${evalResult.snapshot.distanceMeters ?? 0}m)`
            : (evalResult.snapshot.address || 'GPS');

        // Send notifications to BOTH Employee and Admin
        if (isAutoApproved) {
            await Promise.all([
                notifyUser(req.user.id, {
                    title: 'Check-In Confirmed',
                    message: `Checked in at ${timeLabel} (${evalResult.reason}). Working timer started.`,
                    type: 'attendance_checkin',
                    severity: 'success',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                }),
                notifyAdmins({
                    title: 'Employee Checked In',
                    message: `${empName} checked in at ${timeLabel} • ${locSummary} (Auto-Approved).`,
                    type: 'attendance_checkin',
                    severity: 'info',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                })
            ]);
        } else {
            await Promise.all([
                notifyUser(req.user.id, {
                    title: 'Check-In Pending Approval',
                    message: `Your check-in at ${timeLabel} (${evalResult.reason}) was sent to Admin for approval.`,
                    type: 'attendance_approval',
                    severity: 'warning',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                }),
                notifyAdmins({
                    title: 'Check-In Approval Required',
                    message: `${empName} requested Check-In at ${timeLabel} — ${evalResult.reason}.`,
                    type: 'attendance_approval',
                    severity: 'warning',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                })
            ]);
        }

        res.json({ ...attendance.toObject(), autoApproved: isAutoApproved, locationMessage: evalResult.reason });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/attendance/check-out
// @desc    Smart Check-Out:
//          - Inside Office (valid GPS): Auto-Approved immediately (no Admin approval needed)
//          - Outside Office & before working hours (<8h and before 5:30 PM IST): Admin Approval needed
//          - No GPS: Admin Approval needed
// @access  Private (Employee)
router.post('/check-out', auth, async (req, res) => {
    try {
        const now = new Date();
        const employeeUser = await User.findById(req.user.id).select('fullName username').lean();
        const empName = employeeUser?.fullName || employeeUser?.username || 'Employee';

        // 1. Find today's attendance reliably across UTC/IST
        let attendance = await findTodayAttendance(req.user.id);

        // 2. Fallback: find any open active check-in from last 24 hours (prevents midnight/timezone mismatch error!)
        if (!attendance || !attendance.checkIn?.time) {
            const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
            attendance = await Attendance.findOne({
                employee: req.user.id,
                'checkIn.time': { $gte: last24h },
                'checkOut.status': { $ne: 'Approved' }
            }).sort({ 'checkIn.time': -1 });
        }

        if (!attendance || !attendance.checkIn?.time) {
            return res.status(400).json({
                msg: 'You must check in first before checking out.'
            });
        }

        if (attendance.checkOut?.status === 'Approved') {
            return res.status(400).json({ msg: 'Already checked out for this shift.' });
        }

        if (attendance.checkOut?.status === 'Pending') {
            return res.status(400).json({ msg: 'Check-Out request is already pending Admin approval.' });
        }

        const evalResult = await evaluateLocation(req.body);

        // Working hours calculation (IST 5:30 PM or >= 8 hours worked)
        const diffMs = Math.max(0, now.getTime() - new Date(attendance.checkIn.time).getTime());
        const elapsedSeconds = Math.floor(diffMs / 1000);
        const elapsedMinutes = Math.floor(elapsedSeconds / 60);
        const istNow = getISTComponents(now);
        const isAfter530IST = istNow.hours > 17 || (istNow.hours === 17 && istNow.minutes >= 30);
        const completedWorkingHours = elapsedMinutes >= 480 || isAfter530IST;

        // Exact approval rule:
        // - Inside office (with valid GPS) -> NO Admin approval needed
        // - Outside office AND before working hours end -> Admin approval needed
        // - Missing GPS OR strict geofence violation -> Admin approval needed
        let requiresAdminApproval = false;
        let approvalReason = '';

        if (!evalResult.hasValidCoords) {
            requiresAdminApproval = true;
            approvalReason = 'GPS location unavailable during check-out — Admin approval required.';
        } else if (evalResult.isInOffice) {
            // Inside office -> No admin approval needed!
            requiresAdminApproval = false;
            approvalReason = evalResult.reason;
        } else {
            // Outside office
            if (!completedWorkingHours) {
                requiresAdminApproval = true;
                approvalReason = `Early check-out before working hours from outside office (${formatDurationText(elapsedSeconds)} worked, ${evalResult.reason}) — Admin approval required.`;
            } else if (evalResult.strictRequired) {
                requiresAdminApproval = true;
                approvalReason = `Outside strict office zone (${evalResult.reason}) — Admin approval required.`;
            } else {
                requiresAdminApproval = false;
                approvalReason = `Completed working hours (${formatDurationText(elapsedSeconds)}) • GPS check-out saved for Admin verification.`;
            }
        }

        // Also if original Check-In was still Pending, require Admin approval on Check-Out
        if (attendance.checkIn?.status === 'Pending') {
            requiresAdminApproval = true;
            approvalReason = 'Check-In was pending approval — Check-Out sent to Admin for approval.';
        }

        const isAutoApproved = !requiresAdminApproval;
        attendance.checkOut = {
            time: now,
            status: isAutoApproved ? 'Approved' : 'Pending',
            remarks: req.body.remarks || approvalReason,
            location: evalResult.snapshot,
            isAutoApproved
        };

        attendance.durationSeconds = elapsedSeconds;
        attendance.duration = elapsedMinutes;

        if (isAutoApproved) {
            if (elapsedMinutes <= 300) {
                attendance.status = 'Half Day';
            } else if (elapsedMinutes > 480) {
                attendance.status = 'Over Work';
            } else {
                attendance.status = 'Full Day';
            }
        } else {
            attendance.status = 'Pending Check-Out';
        }

        await attendance.save();
        if (isAutoApproved) {
            await syncPayrollWithAttendance(req.user.id, attendance.date);
        }

        const timeLabel = formatISTTime(now);
        const durLabel = formatDurationText(elapsedSeconds);

        if (isAutoApproved) {
            await Promise.all([
                notifyUser(req.user.id, {
                    title: `Checked Out • ${attendance.status}`,
                    message: `Checked out at ${timeLabel}. Total worked: ${durLabel} (${attendance.status}).`,
                    type: 'attendance_checkout',
                    severity: 'success',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                }),
                notifyAdmins({
                    title: 'Employee Checked Out',
                    message: `${empName} checked out at ${timeLabel} • ${durLabel} (${attendance.status}) — ${evalResult.isInOffice ? 'In Office' : 'GPS Saved'}.`,
                    type: 'attendance_checkout',
                    severity: 'info',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                })
            ]);
        } else {
            await Promise.all([
                notifyUser(req.user.id, {
                    title: 'Check-Out Pending Admin Approval',
                    message: `${approvalReason}`,
                    type: 'attendance_approval',
                    severity: 'warning',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                }),
                notifyAdmins({
                    title: 'Early / Outside Check-Out Approval Needed',
                    message: `${empName} requested Check-Out at ${timeLabel} (${durLabel}). ${approvalReason}`,
                    type: 'attendance_approval',
                    severity: 'warning',
                    relatedId: attendance._id,
                    onModel: 'Attendance'
                })
            ]);
        }

        res.json({
            ...attendance.toObject(),
            autoApproved: isAutoApproved,
            requiresAdminApproval,
            locationMessage: approvalReason
        });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/attendance/half-day
// @desc    Request Half-Day
// @access  Private (Employee)
router.post('/half-day', [auth, require('multer')({ dest: 'uploads/leaves' }).single('attachment')], async (req, res) => {
    try {
        const { normalizedDate } = getTodayRange();
        const employeeUser = await User.findById(req.user.id).select('fullName username').lean();
        const empName = employeeUser?.fullName || employeeUser?.username || 'Employee';

        let attendance = await findTodayAttendance(req.user.id);

        const halfDayData = {
            isRequested: true,
            type: req.body.type || 'First Half',
            reason: req.body.reason,
            attachment: req.file ? req.file.path : null,
            status: 'Pending'
        };

        if (attendance) {
            attendance.halfDay = halfDayData;
            attendance.status = 'Pending Half-Day';
        } else {
            attendance = new Attendance({
                employee: req.user.id,
                date: normalizedDate,
                halfDay: halfDayData,
                status: 'Pending Half-Day'
            });
        }

        await attendance.save();

        await Promise.all([
            notifyUser(req.user.id, {
                title: 'Half-Day Request Submitted',
                message: `Your ${halfDayData.type} half-day request has been sent to Admin for approval.`,
                type: 'leave_request',
                severity: 'info',
                relatedId: attendance._id,
                onModel: 'Attendance'
            }),
            notifyAdmins({
                title: 'Half-Day Approval Request',
                message: `${empName} requested ${halfDayData.type} Half-Day: "${req.body.reason || 'No reason provided'}"`,
                type: 'leave_request',
                severity: 'warning',
                relatedId: attendance._id,
                onModel: 'Attendance'
            })
        ]);

        res.json(attendance);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/attendance/leave
// @desc    Request Full Day Leave
// @access  Private (Employee)
router.post('/leave', [auth, require('multer')({ dest: 'uploads/leaves' }).single('attachment')], async (req, res) => {
    try {
        const { normalizedDate } = getTodayRange();
        const employeeUser = await User.findById(req.user.id).select('fullName username').lean();
        const empName = employeeUser?.fullName || employeeUser?.username || 'Employee';

        let attendance = await findTodayAttendance(req.user.id);

        const leaveData = {
            isRequested: true,
            reason: req.body.reason,
            attachment: req.file ? req.file.path : null,
            status: 'Pending'
        };

        if (attendance) {
            attendance.leave = leaveData;
            attendance.status = 'Pending Leave';
        } else {
            attendance = new Attendance({
                employee: req.user.id,
                date: normalizedDate,
                leave: leaveData,
                status: 'Pending Leave'
            });
        }

        await attendance.save();

        await Promise.all([
            notifyUser(req.user.id, {
                title: 'Leave Request Submitted',
                message: `Your leave request has been sent to Admin for approval.`,
                type: 'leave_request',
                severity: 'info',
                relatedId: attendance._id,
                onModel: 'Attendance'
            }),
            notifyAdmins({
                title: 'Leave Approval Request',
                message: `${empName} requested Full-Day Leave: "${req.body.reason || 'No reason provided'}"`,
                type: 'leave_request',
                severity: 'warning',
                relatedId: attendance._id,
                onModel: 'Attendance'
            })
        ]);

        res.json(attendance);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ msg: err.message, stack: err.stack });
    }
});

// @route   PUT api/attendance/:id/action
// @desc    Admin Action (Approve/Reject)
// @access  Private (Admin)
router.put('/:id/action', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });

    try {
        let attendance = await Attendance.findById(req.params.id);
        if (!attendance) return res.status(404).json({ msg: 'Record not found' });

        const { action, remarks } = req.body;

        if (action === 'approve_checkin' || action === 'approve_check-in') {
            attendance.checkIn.status = 'Approved';
            attendance.status = 'Present';
        } else if (action === 'reject_checkin' || action === 'reject_check-in') {
            attendance.checkIn.status = 'Rejected';
            attendance.status = 'Rejected';
        } else if (action === 'approve_checkout' || action === 'approve_check-out') {
            attendance.checkOut.status = 'Approved';

            if (attendance.checkIn.time && attendance.checkOut.time) {
                const diff = Math.abs(new Date(attendance.checkOut.time) - new Date(attendance.checkIn.time));
                attendance.durationSeconds = Math.floor(diff / 1000);
                attendance.duration = Math.floor(attendance.durationSeconds / 60);

                // ≤ 5 hours (300 min) → Half Day
                if (attendance.duration <= 300) {
                    attendance.status = 'Half Day';
                }
                // > 8 hours (480 min) → Over Work (Overtime)
                else if (attendance.duration > 480) {
                    attendance.status = 'Over Work';
                }
                // 5–8 hours → Full Day (Normal shift)
                else {
                    attendance.status = 'Full Day';
                }
            } else {
                attendance.status = 'Checked-Out';
            }

            // Auto-approve overtime if requested during checkout approval
            if (attendance.overtimeRequest && attendance.overtimeRequest.isRequested && attendance.overtimeRequest.status === 'Pending') {
                attendance.overtimeRequest.status = 'Approved';
            }
        } else if (action === 'reject_checkout' || action === 'reject_check-out') {
            attendance.checkOut.status = 'Rejected';
            attendance.status = 'Present';

            // Reject any pending overtime requests as well
            if (attendance.overtimeRequest && attendance.overtimeRequest.isRequested && attendance.overtimeRequest.status === 'Pending') {
                attendance.overtimeRequest.status = 'Rejected';
            }
        } else if (action === 'approve_halfday') {
            attendance.halfDay.status = 'Approved';
            attendance.status = 'Half Day';
            attendance.duration = 4 * 60; // Fixed 4 hours
        } else if (action === 'reject_halfday') {
            attendance.halfDay.status = 'Rejected';
            attendance.status = attendance.checkIn.status === 'Approved' ? 'Present' : 'Absent';
        } else if (action === 'approve_leave') {
            attendance.leave.status = 'Approved';
            attendance.status = 'On Leave';
            attendance.duration = 0;
        } else if (action === 'reject_leave') {
            attendance.leave.status = 'Rejected';
            attendance.status = 'Absent';
        }

        if (remarks) attendance.adminRemarks = remarks;

        attendance.actionLog.push({
            action: action,
            admin: req.user.id
        });

        console.log(`[Admin Action] Processing ${action} for attendance ${attendance._id}`);
        console.log(`[Before Save] Status: ${attendance.status}, Leave Status: ${attendance.leave?.status}`);

        await attendance.save();

        console.log(`[After Save] Status: ${attendance.status}, Leave Status: ${attendance.leave?.status}`);
        
        // Sync with Payroll
        await syncPayrollWithAttendance(attendance.employee, attendance.date);

        // Notify employee about Admin approval/rejection
        const isApprovedAction = action.startsWith('approve');
        const readableAction = action.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        await notifyUser(attendance.employee, {
            title: `Attendance ${isApprovedAction ? 'Approved' : 'Rejected'}`,
            message: `Admin ${readableAction} for ${new Date(attendance.date).toLocaleDateString('en-IN')}. Current status: ${attendance.status}.${remarks ? ` Note: ${remarks}` : ''}`,
            type: 'attendance_status',
            severity: isApprovedAction ? 'success' : 'danger',
            relatedId: attendance._id,
            onModel: 'Attendance'
        });

        res.json(attendance);

    } catch (err) {
        console.error(err.message);
        console.error(err); // Log full error
        res.status(500).send('Server Error');
    }
});

// @route   GET api/attendance/me
// @desc    Get my attendance
// @access  Private
router.get('/me', auth, async (req, res) => {
    try {
        const attendance = await Attendance.find({ employee: req.user.id }).sort({ date: -1 });
        res.json(attendance);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET api/attendance
// @desc    Get all attendance (Admin)
// @access  Private (Admin)
router.get('/', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const attendance = await Attendance.find().populate('employee', ['fullName', 'username', 'employeeId']).sort({ date: -1 });
        res.json(attendance);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   PUT api/attendance/:id
// @desc    Update attendance record (Admin Manual Edit)
// @access  Private (Admin)
router.put('/:id', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });

    try {
        let attendance = await Attendance.findById(req.params.id);
        if (!attendance) return res.status(404).json({ msg: 'Record not found' });

        const { status, checkInTime, checkOutTime, remarks } = req.body;

        if (status) attendance.status = status;

        if (checkInTime) {
            attendance.checkIn.time = checkInTime;
            attendance.checkIn.status = 'Approved'; // Assume manual edit means approved
        }

        if (checkOutTime) {
            attendance.checkOut.time = checkOutTime;
            attendance.checkOut.status = 'Approved';
        }

        if (remarks) attendance.adminRemarks = remarks;

        // Recalculate duration if both exists
        if (attendance.checkIn.time && attendance.checkOut.time) {
            const diff = Math.abs(new Date(attendance.checkOut.time) - new Date(attendance.checkIn.time));
            attendance.durationSeconds = Math.floor(diff / 1000);
            attendance.duration = Math.floor(attendance.durationSeconds / 60);
        }

        attendance.actionLog.push({
            action: 'Manual Update',
            admin: req.user.id
        });

        await attendance.save();

        // Sync with Payroll
        await syncPayrollWithAttendance(attendance.employee, attendance.date);

        await notifyUser(attendance.employee, {
            title: 'Attendance Updated by Admin',
            message: `Admin updated your attendance for ${new Date(attendance.date).toLocaleDateString('en-IN')} to ${attendance.status}.`,
            type: 'attendance_status',
            severity: 'info',
            relatedId: attendance._id,
            onModel: 'Attendance'
        });

        res.json(attendance);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   DELETE api/attendance/:id
// @desc    Delete attendance record
// @access  Private (Admin)
router.delete('/:id', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });

    try {
        const attendance = await Attendance.findById(req.params.id);
        if (!attendance) return res.status(404).json({ msg: 'Record not found' });

        await attendance.deleteOne();
        res.json({ msg: 'Attendance record removed' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/attendance/forgot-checkout/:id
// @desc    Submit forgotten checkout and overtime request
// @access  Private (Employee)
router.post('/forgot-checkout/:id', auth, async (req, res) => {
    try {
        let attendance = await Attendance.findOne({ _id: req.params.id, employee: req.user.id });
        if (!attendance || !attendance.forgotCheckOut) {
            return res.status(404).json({ msg: 'No forgotten checkout record found' });
        }

        const { checkOutTime, overtimeMinutes, reason } = req.body;

        if (!checkOutTime) {
            return res.status(400).json({ msg: 'Check-out time is required' });
        }

        attendance.checkOut = {
            time: new Date(checkOutTime),
            status: 'Pending',
            remarks: reason
        };

        if (overtimeMinutes && overtimeMinutes > 0) {
            attendance.overtimeRequest = {
                isRequested: true,
                minutes: overtimeMinutes,
                reason: reason,
                status: 'Pending'
            };
        }

        attendance.status = 'Pending Check-Out';
        attendance.forgotCheckOut = false; // Resolved the forgot state, back to pending
        await attendance.save();

        // Sync with Payroll
        await syncPayrollWithAttendance(attendance.employee, attendance.date);

        const employeeUser = await User.findById(req.user.id).select('fullName username').lean();
        const empName = employeeUser?.fullName || employeeUser?.username || 'Employee';
        await Promise.all([
            notifyUser(req.user.id, {
                title: 'Forgotten Checkout Submitted',
                message: `Your checkout time for ${new Date(attendance.date).toLocaleDateString('en-IN')} was sent to Admin for approval.`,
                type: 'attendance_approval',
                severity: 'info',
                relatedId: attendance._id,
                onModel: 'Attendance'
            }),
            notifyAdmins({
                title: 'Forgotten Checkout Approval Needed',
                message: `${empName} submitted missing checkout for ${new Date(attendance.date).toLocaleDateString('en-IN')}.`,
                type: 'attendance_approval',
                severity: 'warning',
                relatedId: attendance._id,
                onModel: 'Attendance'
            })
        ]);

        res.json(attendance);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// ─────────────────────────────────────────────────────────────
// @route   POST api/attendance/mark-absents
// @desc    Admin: Manually mark absents for a specific date
//          Body: { date: "YYYY-MM-DD" }  (defaults to today)
// @access  Private (Admin)
// ─────────────────────────────────────────────────────────────
router.post('/mark-absents', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });

    try {
        const { markAbsentsForDate } = require('../services/cronService');

        const targetDate = req.body.date ? new Date(req.body.date) : new Date();
        targetDate.setHours(0, 0, 0, 0);

        const result = await markAbsentsForDate(targetDate);
        res.json({
            msg: `Absent check complete for ${targetDate.toDateString()}`,
            absent: result.absent,
            forgotCheckOut: result.forgotCheckOut,
            totalEmployees: result.totalEmployees
        });
    } catch (err) {
        console.error('[mark-absents]', err.message);
        res.status(500).json({ msg: 'Server Error', error: err.message });
    }
});

// ─────────────────────────────────────────────────────────────
// @route   POST api/attendance/backfill-absents
// @desc    Admin: Backfill absent records for past N days
//          Body: { days: 30 }  (defaults to 30)
// @access  Private (Admin)
// ─────────────────────────────────────────────────────────────
router.post('/backfill-absents', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });

    try {
        const { markAbsentsForDate } = require('../services/cronService');
        const days = parseInt(req.body.days) || 30;

        let totalAbsent = 0;
        let totalForgot = 0;
        const log = [];

        for (let i = 1; i <= days; i++) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            d.setHours(0, 0, 0, 0);

            const result = await markAbsentsForDate(d);
            totalAbsent += result.absent;
            totalForgot += result.forgotCheckOut;
            if (result.absent > 0 || result.forgotCheckOut > 0) {
                log.push({ date: d.toDateString(), absent: result.absent, forgotCheckOut: result.forgotCheckOut });
            }
        }

        res.json({
            msg: `Backfill complete for past ${days} days`,
            totalAbsent,
            totalForgotCheckOut: totalForgot,
            details: log
        });
    } catch (err) {
        console.error('[backfill-absents]', err.message);
        res.status(500).json({ msg: 'Server Error', error: err.message });
    }
});

// ─────────────────────────────────────────────────────────────
// @route   PUT api/attendance/:id/verify-location
// @desc    Admin: Verify or Flag an employee's saved check-in/out location for payroll
// @access  Private (Admin)
// ─────────────────────────────────────────────────────────────
router.put('/:id/verify-location', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const attendance = await Attendance.findById(req.params.id);
        if (!attendance) return res.status(404).json({ msg: 'Record not found' });

        const { status, note } = req.body; // 'Admin Verified' | 'Flagged' | 'GPS Verified'
        attendance.locationVerification = {
            status: status || 'Admin Verified',
            verifiedBy: req.user.id,
            verifiedAt: new Date(),
            note: note || ''
        };
        attendance.actionLog.push({
            action: `Location ${status || 'Admin Verified'}`,
            admin: req.user.id
        });
        await attendance.save();

        await notifyUser(attendance.employee, {
            title: `Location ${status || 'Admin Verified'}`,
            message: `Admin marked your attendance location for ${new Date(attendance.date).toLocaleDateString('en-IN')} as "${status || 'Admin Verified'}".`,
            type: 'location_verified',
            severity: (status === 'Flagged') ? 'danger' : 'success',
            relatedId: attendance._id,
            onModel: 'Attendance'
        });

        res.json(attendance);
    } catch (err) {
        console.error('[verify-location]', err.message);
        res.status(500).send('Server Error');
    }
});

// ─────────────────────────────────────────────────────────────
// GEOFENCE / ALLOWED OFFICE LOCATION ZONES
// ─────────────────────────────────────────────────────────────
router.get('/geofence', auth, async (req, res) => {
    try {
        const zones = await GeofenceZone.find().sort({ createdAt: -1 });
        res.json(zones);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.post('/geofence', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const { name, address, latitude, longitude, radiusMeters, strictMode } = req.body;
        if (!name || latitude === undefined || longitude === undefined) {
            return res.status(400).json({ msg: 'Zone name, latitude, and longitude are required' });
        }
        const zone = new GeofenceZone({
            name: name.trim(),
            address: address || '',
            latitude: Number(latitude),
            longitude: Number(longitude),
            radiusMeters: Number(radiusMeters) || 200,
            strictMode: Boolean(strictMode),
            createdBy: req.user.id
        });
        await zone.save();
        res.status(201).json(zone);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.put('/geofence/:id', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const zone = await GeofenceZone.findByIdAndUpdate(
            req.params.id,
            { $set: req.body },
            { new: true }
        );
        if (!zone) return res.status(404).json({ msg: 'Zone not found' });
        res.json(zone);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

router.delete('/geofence/:id', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        await GeofenceZone.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Zone deleted' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
