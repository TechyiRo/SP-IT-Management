const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Reminder = require('../models/Reminder');
const User = require('../models/User');
const { notifyUser } = require('../services/notificationService');
const { processDueReminders, resolveReminderRecipients } = require('../services/reminderScheduler');

// @route   GET /api/reminders/team-members
// @desc    Get active team members so Admin & Employees can assign shared reminders
// @access  Private
router.get('/team-members', auth, async (req, res) => {
    try {
        const users = await User.find({ status: { $ne: 'inactive' } })
            .select('_id fullName username role designation')
            .sort({ role: 1, fullName: 1 })
            .lean();
        res.json(users);
    } catch (err) {
        console.error('Get team members error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   GET /api/reminders
// @desc    Get reminders visible to current user (Admin sees all team/personal; Employee sees own + shared)
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        // Trigger any overdue reminders opportunistically
        processDueReminders().catch(() => {});

        let filter;
        if (req.user.role === 'admin') {
            filter = {
                $or: [
                    { createdBy: req.user.id },
                    { recipients: req.user.id },
                    { audience: { $in: ['all_team', 'all_employees', 'specific'] } }
                ]
            };
        } else {
            filter = {
                $or: [
                    { createdBy: req.user.id },
                    { recipients: req.user.id },
                    { audience: { $in: ['all_employees', 'all_team'] } }
                ]
            };
        }

        const reminders = await Reminder.find(filter)
            .populate('createdBy', 'fullName role designation')
            .populate('recipients', 'fullName role designation')
            .populate('completedBy', 'fullName')
            .sort({ remindAt: 1, createdAt: -1 });

        res.json(reminders);
    } catch (err) {
        console.error('Get reminders error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   POST /api/reminders
// @desc    Create a new reminder with scheduled & assignment notifications
// @access  Private
router.post('/', auth, async (req, res) => {
    try {
        const {
            title,
            description,
            remindAt,
            priority,
            category,
            repeat,
            audience,
            recipients
        } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).json({ msg: 'Reminder title is required' });
        }
        if (!remindAt || Number.isNaN(new Date(remindAt).getTime())) {
            return res.status(400).json({ msg: 'Valid reminder date & time is required' });
        }

        const validAudience = ['personal', 'specific', 'all_employees', 'all_team'].includes(audience)
            ? audience
            : 'personal';

        const recipientIds = validAudience === 'specific' && Array.isArray(recipients)
            ? recipients.filter(Boolean)
            : [];

        const reminder = new Reminder({
            title: title.trim(),
            description: (description || '').trim(),
            remindAt: new Date(remindAt),
            priority: priority || 'Medium',
            category: category || 'General',
            repeat: repeat || 'None',
            audience: validAudience,
            recipients: recipientIds,
            status: 'Pending',
            notified: false,
            createdBy: req.user.id
        });

        await reminder.save();

        const populated = await Reminder.findById(reminder._id)
            .populate('createdBy', 'fullName role designation')
            .populate('recipients', 'fullName role designation')
            .populate('completedBy', 'fullName');

        // If shared with other users, notify them immediately that a reminder was scheduled
        if (validAudience !== 'personal') {
            const targets = await resolveReminderRecipients(reminder);
            const creatorName = populated.createdBy?.fullName || 'Teammate';
            const whenStr = new Date(reminder.remindAt).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Kolkata'
            });

            await Promise.all(
                targets
                    .filter(t => t._id.toString() !== req.user.id)
                    .map(t =>
                        notifyUser(t._id, {
                            title: `New Reminder: ${reminder.title}`,
                            message: `${creatorName} set a ${reminder.priority} reminder for ${whenStr}.`,
                            type: 'reminder',
                            severity: reminder.priority === 'Urgent' ? 'warning' : 'info',
                            relatedId: reminder._id,
                            onModel: 'Reminder',
                            role: t.role
                        })
                    )
            );
        }

        // If remindAt is already now or in the past, fire due notification immediately
        if (new Date(reminder.remindAt) <= new Date()) {
            processDueReminders({ force: true }).catch(() => {});
        }

        res.status(201).json(populated);
    } catch (err) {
        console.error('Create reminder error:', err);
        res.status(500).json({ msg: err.message || 'Server Error' });
    }
});

// @route   PUT /api/reminders/:id
// @desc    Edit reminder details (resets notification trigger if remindAt changed to future)
// @access  Private
router.put('/:id', auth, async (req, res) => {
    try {
        const reminder = await Reminder.findById(req.params.id);
        if (!reminder) return res.status(404).json({ msg: 'Reminder not found' });

        const isCreator = reminder.createdBy.toString() === req.user.id;
        const isRecipient = (reminder.recipients || []).some(r => r.toString() === req.user.id);
        const isShared = reminder.audience === 'all_team' || reminder.audience === 'all_employees';
        if (req.user.role !== 'admin' && !isCreator && !isRecipient && !isShared) {
            return res.status(403).json({ msg: 'Not authorized to edit this reminder' });
        }

        const { title, description, remindAt, priority, category, repeat, audience, recipients, status } = req.body;

        if (title?.trim()) reminder.title = title.trim();
        if (description !== undefined) reminder.description = String(description).trim();
        if (priority) reminder.priority = priority;
        if (category) reminder.category = category;
        if (repeat) reminder.repeat = repeat;
        if (audience && ['personal', 'specific', 'all_employees', 'all_team'].includes(audience)) {
            reminder.audience = audience;
        }
        if (Array.isArray(recipients)) {
            reminder.recipients = reminder.audience === 'specific' ? recipients.filter(Boolean) : [];
        }
        if (remindAt && !Number.isNaN(new Date(remindAt).getTime())) {
            const nextDate = new Date(remindAt);
            if (nextDate.getTime() !== new Date(reminder.remindAt).getTime()) {
                reminder.remindAt = nextDate;
                reminder.notified = false;
                if (reminder.status === 'Completed' && nextDate > new Date()) {
                    reminder.status = 'Pending';
                }
            }
        }
        if (status && ['Pending', 'Snoozed', 'Completed'].includes(status)) {
            reminder.status = status;
            if (status === 'Completed') {
                reminder.completedAt = new Date();
                reminder.completedBy = req.user.id;
            } else {
                reminder.completedAt = undefined;
                reminder.completedBy = undefined;
            }
        }

        await reminder.save();

        const populated = await Reminder.findById(reminder._id)
            .populate('createdBy', 'fullName role designation')
            .populate('recipients', 'fullName role designation')
            .populate('completedBy', 'fullName');

        res.json(populated);
    } catch (err) {
        console.error('Update reminder error:', err);
        res.status(500).json({ msg: err.message || 'Server Error' });
    }
});

// @route   PUT /api/reminders/:id/complete
// @desc    Toggle reminder completed / pending
// @access  Private
router.put('/:id/complete', auth, async (req, res) => {
    try {
        const reminder = await Reminder.findById(req.params.id);
        if (!reminder) return res.status(404).json({ msg: 'Reminder not found' });

        if (reminder.status === 'Completed') {
            reminder.status = 'Pending';
            reminder.completedAt = undefined;
            reminder.completedBy = undefined;
            if (new Date(reminder.remindAt) > new Date()) {
                reminder.notified = false;
            }
        } else {
            reminder.status = 'Completed';
            reminder.completedAt = new Date();
            reminder.completedBy = req.user.id;
        }

        await reminder.save();

        const populated = await Reminder.findById(reminder._id)
            .populate('createdBy', 'fullName role designation')
            .populate('recipients', 'fullName role designation')
            .populate('completedBy', 'fullName');

        res.json(populated);
    } catch (err) {
        console.error('Complete reminder error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   PUT /api/reminders/:id/snooze
// @desc    Snooze a reminder forward by X minutes (default 15) and re-arm notification
// @access  Private
router.put('/:id/snooze', auth, async (req, res) => {
    try {
        const reminder = await Reminder.findById(req.params.id);
        if (!reminder) return res.status(404).json({ msg: 'Reminder not found' });

        const minutes = Math.max(1, Number(req.body.minutes) || 15);
        const base = Math.max(Date.now(), new Date(reminder.remindAt).getTime());
        reminder.remindAt = new Date(base + minutes * 60 * 1000);
        reminder.status = 'Snoozed';
        reminder.notified = false;
        await reminder.save();

        const populated = await Reminder.findById(reminder._id)
            .populate('createdBy', 'fullName role designation')
            .populate('recipients', 'fullName role designation')
            .populate('completedBy', 'fullName');

        res.json(populated);
    } catch (err) {
        console.error('Snooze reminder error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   DELETE /api/reminders/:id
// @desc    Delete a reminder (Admin or creator)
// @access  Private
router.delete('/:id', auth, async (req, res) => {
    try {
        const reminder = await Reminder.findById(req.params.id);
        if (!reminder) return res.status(404).json({ msg: 'Reminder not found' });

        if (req.user.role !== 'admin' && reminder.createdBy.toString() !== req.user.id) {
            return res.status(403).json({ msg: 'Only Admin or the creator can delete this reminder' });
        }

        await Reminder.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Reminder deleted' });
    } catch (err) {
        console.error('Delete reminder error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

module.exports = router;
