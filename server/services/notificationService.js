const Notification = require('../models/Notification');
const User = require('../models/User');

/**
 * Create a notification for a single user (safe, non-blocking on error)
 */
const notifyUser = async (recipientId, { title = '', message, type = 'general', severity = 'info', relatedId, onModel }) => {
    try {
        if (!recipientId || !message) return null;
        return await Notification.create({
            recipient: recipientId,
            title,
            message,
            type,
            severity,
            relatedId,
            onModel
        });
    } catch (err) {
        console.error('[Notification Error - notifyUser]:', err.message);
        return null;
    }
};

/**
 * Notify all active admin users
 */
const notifyAdmins = async ({ title = '', message, type = 'general', severity = 'info', relatedId, onModel }) => {
    try {
        if (!message) return [];
        const admins = await User.find({ role: 'admin', status: { $ne: 'inactive' } }).select('_id').lean();
        if (!admins.length) return [];

        const docs = admins.map(admin => ({
            recipient: admin._id,
            title,
            message,
            type,
            severity,
            relatedId,
            onModel
        }));
        return await Notification.insertMany(docs);
    } catch (err) {
        console.error('[Notification Error - notifyAdmins]:', err.message);
        return [];
    }
};

module.exports = { notifyUser, notifyAdmins };
