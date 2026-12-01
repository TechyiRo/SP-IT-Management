const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Attendance = require('../models/Attendance');
const GeofenceZone = require('../models/GeofenceZone');
const User = require('../models/User');
const { syncPayrollWithAttendance } = require('../services/payrollService');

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

    if (!hasValidCoords) {
        return {
            hasValidCoords: false,
            isValidLocation: false,
            autoApprove: false,
            reason: 'Valid GPS coordinates were not provided.',
            snapshot: {
                address: address || body.location || 'Location unavailable',
                mapUrl: typeof body.location === 'string' && body.location.startsWith('http') ? body.location : '',
                isValidLocation: false,
                capturedAt: new Date()
            }
        };
    }

    const activeZones = await GeofenceZone.find({ isActive: true }).lean();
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

    const strictRequired = activeZones.some(z => z.strictMode === true);
    const isValidLocation = strictRequired ? insideAnyZone : true;
    const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;

    return {
        hasValidCoords: true,
        isValidLocation,
        autoApprove: isValidLocation,
        strictRequired,
        reason: isValidLocation
            ? (nearestZone && insideAnyZone ? `Verified inside ${nearestZone.name}` : 'Live GPS location verified')
            : `Outside allowed office radius (${Math.round(nearestDistance)}m from ${nearestZone?.name || 'zone'}, limit ${nearestZone?.radiusMeters || 200}m)`,
        snapshot: {
            latitude: lat,
            longitude: lng,
            accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
            address: address || (nearestZone && insideAnyZone ? nearestZone.name : `GPS (${lat.toFixed(5)}, ${lng.toFixed(5)})`),
            mapUrl,
            zoneName: nearestZone ? nearestZone.name : '',
            distanceMeters: Number.isFinite(nearestDistance) ? Math.round(nearestDistance) : undefined,
            isValidLocation,
            capturedAt: new Date()
        }
    };
};

// @route   POST api/attendance/check-in
// @desc    Instant Check-In on Valid Location (no Admin approval needed) or fallback Pending request
// @access  Private (Employee)
router.post('/check-in', auth, async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let attendance = await Attendance.findOne({
            employee: req.user.id,
            date: today
        });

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

        // If location is invalid/missing and user hasn't explicitly requested manual admin approval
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
                date: today,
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
            await syncPayrollWithAttendance(req.user.id, today);
        }

        res.json({ ...attendance.toObject(), autoApproved: isAutoApproved, locationMessage: evalResult.reason });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/attendance/check-out
// @desc    Instant Check-Out on Valid Location (no Admin approval needed) or fallback Pending request
// @access  Private (Employee)
router.post('/check-out', auth, async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let attendance = await Attendance.findOne({
            employee: req.user.id,
            date: today
        });

        const now = new Date();
        const isAfter530 = now.getHours() > 17 || (now.getHours() === 17 && now.getMinutes() >= 30);

        if (!attendance || (attendance.checkIn?.status !== 'Approved' && !(attendance.checkIn?.status === 'Pending' && isAfter530))) {
            return res.status(400).json({
                msg: 'You must be checked in first (or wait until 5:30 PM)',
                debug: {
                    serverDate: today,
                    found: !!attendance,
                    checkInStatus: attendance?.checkIn?.status,
                    recordDate: attendance?.date
                }
            });
        }

        if (attendance.checkOut?.status === 'Approved') {
            return res.status(400).json({ msg: 'Already checked out' });
        }

        if (attendance.checkOut?.status === 'Pending') {
            return res.status(400).json({ msg: 'Check-Out request already pending' });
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

        const isAutoApproved = evalResult.autoApprove;
        attendance.checkOut = {
            time: now,
            status: isAutoApproved ? 'Approved' : 'Pending',
            remarks: req.body.remarks || (isAutoApproved ? 'Auto-Verified GPS Check-Out' : 'Manual Check-Out Request'),
            location: evalResult.snapshot,
            isAutoApproved
        };

        if (isAutoApproved) {
            if (attendance.checkIn?.time) {
                const diffMs = Math.max(0, now - new Date(attendance.checkIn.time));
                attendance.durationSeconds = Math.floor(diffMs / 1000);
                attendance.duration = Math.floor(attendance.durationSeconds / 60);

                if (attendance.duration <= 300) {
                    attendance.status = 'Half Day';
                } else if (attendance.duration > 480) {
                    attendance.status = 'Over Work';
                } else {
                    attendance.status = 'Full Day';
                }
            } else {
                attendance.status = 'Checked-Out';
            }
        } else {
            attendance.status = 'Pending Check-Out';
        }

        await attendance.save();
        if (isAutoApproved) {
            await syncPayrollWithAttendance(req.user.id, today);
        }

        res.json({ ...attendance.toObject(), autoApproved: isAutoApproved, locationMessage: evalResult.reason });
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
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let attendance = await Attendance.findOne({
            employee: req.user.id,
            date: today
        });

        // Config for half day
        const halfDayData = {
            isRequested: true,
            type: req.body.type || 'First Half',
            reason: req.body.reason,
            attachment: req.file ? req.file.path : null,
            status: 'Pending'
        };

        if (attendance) {
            attendance.halfDay = halfDayData;
            attendance.status = 'Pending Half-Day'; // Override status?
        } else {
            attendance = new Attendance({
                employee: req.user.id,
                date: today,
                halfDay: halfDayData,
                status: 'Pending Half-Day' // Initially pending
            });
        }

        await attendance.save();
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
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let attendance = await Attendance.findOne({
            employee: req.user.id,
            date: today
        });

        // Config for leave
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
                date: today,
                leave: leaveData,
                status: 'Pending Leave'
            });
        }

        await attendance.save();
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
