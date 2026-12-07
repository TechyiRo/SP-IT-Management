const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Holiday = require('../models/Holiday');
const { notifyAllEmployees, notifyUser } = require('../services/notificationService');
const { syncMonthDraftPayrolls } = require('../services/payrollService');

// Cleanly drop legacy unique index on `date` if present so specific-employee holidays on the same date succeed
Holiday.collection?.dropIndex('date_1').catch(() => {});

const parseDateParts = (rawDate) => {
    if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
        const [y, m, d] = rawDate.slice(0, 10).split('-').map(Number);
        return { y, m, d, dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, dateObj: new Date(y, m - 1, d, 0, 0, 0, 0) };
    }
    const dt = new Date(rawDate);
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    return { y, m, d, dateKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, dateObj: new Date(y, m - 1, d, 0, 0, 0, 0) };
};

// @route   GET api/holidays
// @desc    Get holidays (optionally filtered by ?month=MM&year=YYYY)
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        const { month, year } = req.query;
        let query = {};
        if (month && year) {
            const m = parseInt(month, 10);
            const y = parseInt(year, 10);
            const prefix = `${y}-${String(m).padStart(2, '0')}-`;
            const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
            const endDate = new Date(y, m, 0, 23, 59, 59, 999);
            query = {
                $or: [
                    { dateKey: { $regex: `^${prefix}` } },
                    { date: { $gte: startDate, $lte: endDate } }
                ]
            };
        }

        const holidays = await Holiday.find(query)
            .populate('employees', 'fullName designation')
            .sort({ date: 1 })
            .lean();
        res.json(holidays);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/holidays
// @desc    Add a monthly company/festival/individual holiday & auto-recalculate Draft payrolls
// @access  Private (Admin)
router.post('/', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const { date, title, description, type = 'Public', scope = 'all', employees = [] } = req.body;
        if (!date || !title?.trim()) {
            return res.status(400).json({ msg: 'Holiday date and title are required' });
        }

        const { y, m, dateKey, dateObj } = parseDateParts(date);
        const resolvedScope = scope === 'specific' && Array.isArray(employees) && employees.length > 0 ? 'specific' : 'all';
        const targetEmployees = resolvedScope === 'specific' ? employees : [];

        // Check duplicate company-wide holiday on same date
        if (resolvedScope === 'all') {
            const existingAll = await Holiday.findOne({
                $and: [
                    { $or: [{ dateKey }, { date: dateObj }] },
                    { $or: [{ scope: 'all' }, { scope: { $exists: false } }] }
                ]
            });
            if (existingAll) {
                return res.status(400).json({ msg: `Company holiday "${existingAll.title}" already exists on ${dateKey}` });
            }
        }

        const holiday = new Holiday({
            date: dateObj,
            dateKey,
            title: title.trim(),
            description: (description || '').trim(),
            type,
            scope: resolvedScope,
            employees: targetEmployees,
            createdBy: req.user.id
        });

        await holiday.save();

        // Sync any draft payrolls for that month immediately
        await syncMonthDraftPayrolls(m, y, resolvedScope === 'specific' ? targetEmployees : null);

        // Notify affected employees
        const niceDate = dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        if (resolvedScope === 'all') {
            await notifyAllEmployees({
                title: 'New Paid Holiday Added',
                message: `${holiday.title} has been declared a holiday for ${niceDate}.`,
                type: 'attendance_status',
                severity: 'success',
                onModel: 'Payroll'
            });
        } else {
            await Promise.all(
                targetEmployees.map(empId =>
                    notifyUser(empId, {
                        title: 'Paid Holiday Granted',
                        message: `Admin granted you a paid holiday (${holiday.title}) on ${niceDate}.`,
                        type: 'attendance_status',
                        severity: 'success',
                        onModel: 'Payroll'
                    })
                )
            );
        }

        const populated = await Holiday.findById(holiday._id).populate('employees', 'fullName designation').lean();
        res.status(201).json(populated);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ msg: err.message || 'Server Error' });
    }
});

// @route   DELETE api/holidays/:id
// @desc    Delete a holiday & auto-recalculate Draft payrolls
// @access  Private (Admin)
router.delete('/:id', auth, async (req, res) => {
    if (req.user.role !== 'admin') return res.status(403).json({ msg: 'Access denied' });
    try {
        const holiday = await Holiday.findById(req.params.id);
        if (!holiday) return res.status(404).json({ msg: 'Holiday not found' });

        const d = new Date(holiday.date);
        const m = d.getMonth() + 1;
        const y = d.getFullYear();
        const empIds = holiday.scope === 'specific' ? holiday.employees : null;

        await holiday.deleteOne();
        await syncMonthDraftPayrolls(m, y, empIds);

        res.json({ msg: 'Holiday removed' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
