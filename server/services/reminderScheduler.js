const Reminder = require('../models/Reminder');
const User = require('../models/User');
const { notifyUser } = require('./notificationService');

const computeNextRepeatDate = (currentDate, repeat) => {
    const next = new Date(currentDate);
    if (repeat === 'Daily') {
        next.setDate(next.getDate() + 1);
    } else if (repeat === 'Weekly') {
        next.setDate(next.getDate() + 7);
    } else if (repeat === 'Monthly') {
        next.setMonth(next.getMonth() + 1);
    }
    return next;
};

const resolveReminderRecipients = async (reminder) => {
    const idSet = new Set();

    if (reminder.audience === 'all_team') {
        const users = await User.find({ status: { $ne: 'inactive' } }).select('_id role').lean();
        return users;
    }

    if (reminder.audience === 'all_employees') {
        const emps = await User.find({ role: 'employee', status: { $ne: 'inactive' } }).select('_id role').lean();
        emps.forEach(u => idSet.add(u._id.toString()));
        if (reminder.createdBy) idSet.add(reminder.createdBy.toString());
        return await User.find({ _id: { $in: Array.from(idSet) }, status: { $ne: 'inactive' } }).select('_id role').lean();
    }

    if (reminder.audience === 'specific') {
        (reminder.recipients || []).forEach(r => idSet.add(r.toString()));
        if (reminder.createdBy) idSet.add(reminder.createdBy.toString());
        return await User.find({ _id: { $in: Array.from(idSet) }, status: { $ne: 'inactive' } }).select('_id role').lean();
    }

    // Personal reminder -> creator only
    if (reminder.createdBy) {
        const creator = await User.findById(reminder.createdBy).select('_id role').lean();
        return creator ? [creator] : [];
    }
    return [];
};

let isRunning = false;
let lastCheckedAt = 0;

/**
 * Checks for all pending/snoozed reminders whose remindAt <= now and have not yet fired.
 * Throttled to at most once every 15s (unless force=true) to keep API polling ultra-fast.
 * Atomically locks/updates each reminder before sending In-App + Web Push notifications.
 */
const processDueReminders = async ({ force = false } = {}) => {
    const nowTs = Date.now();
    if (!force && nowTs - lastCheckedAt < 15000) return 0;
    if (isRunning) return 0;
    isRunning = true;
    lastCheckedAt = nowTs;
    let triggeredCount = 0;

    try {
        const now = new Date();
        const candidates = await Reminder.find({
            status: { $in: ['Pending', 'Snoozed'] },
            notified: false,
            remindAt: { $lte: now }
        }).lean();

        for (const candidate of candidates) {
            // Atomic claim so overlapping ticks or concurrent requests never double-send
            let updateDoc;
            if (candidate.repeat && candidate.repeat !== 'None') {
                let nextTime = computeNextRepeatDate(candidate.remindAt, candidate.repeat);
                while (nextTime <= now) {
                    nextTime = computeNextRepeatDate(nextTime, candidate.repeat);
                }
                updateDoc = {
                    $set: {
                        remindAt: nextTime,
                        notified: false,
                        notifiedAt: now,
                        status: 'Pending'
                    }
                };
            } else {
                updateDoc = {
                    $set: {
                        notified: true,
                        notifiedAt: now
                    }
                };
            }

            const claimed = await Reminder.findOneAndUpdate(
                { _id: candidate._id, notified: false, remindAt: candidate.remindAt },
                updateDoc,
                { new: false }
            ).lean();

            if (!claimed) continue;

            const targets = await resolveReminderRecipients(candidate);
            const severity =
                candidate.priority === 'Urgent' ? 'danger' :
                candidate.priority === 'High' ? 'warning' : 'info';

            const timeLabel = new Date(candidate.remindAt).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Kolkata'
            });

            const bodyText = candidate.description
                ? `${candidate.description} (${candidate.category} • ${timeLabel})`
                : `${candidate.category} reminder scheduled for ${timeLabel}.`;

            await Promise.all(
                targets.map((target) =>
                    notifyUser(target._id, {
                        title: `Reminder: ${candidate.title}`,
                        message: bodyText,
                        type: 'reminder',
                        severity,
                        relatedId: candidate._id,
                        onModel: 'Reminder',
                        role: target.role
                    })
                )
            );

            triggeredCount += 1;
        }
    } catch (err) {
        console.error('[Reminder Scheduler Error]:', err.message);
    } finally {
        isRunning = false;
    }

    return triggeredCount;
};

module.exports = {
    processDueReminders,
    resolveReminderRecipients
};
