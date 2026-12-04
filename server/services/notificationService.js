const webpush = require('web-push');
const Notification = require('../models/Notification');
const PushSubscription = require('../models/PushSubscription');
const AppSetting = require('../models/AppSetting');
const User = require('../models/User');

let vapidKeysCache = null;
let vapidInitPromise = null;

/**
 * Initialize VAPID keys from environment or persist once in MongoDB AppSetting
 */
const ensureVapidConfigured = async () => {
    if (vapidKeysCache) return vapidKeysCache;
    if (vapidInitPromise) return vapidInitPromise;

    vapidInitPromise = (async () => {
        try {
            let publicKey = process.env.VAPID_PUBLIC_KEY;
            let privateKey = process.env.VAPID_PRIVATE_KEY;

            if (!publicKey || !privateKey) {
                let stored = await AppSetting.findOne({ key: 'vapid_keys' }).lean();
                if (!stored) {
                    const generated = webpush.generateVAPIDKeys();
                    try {
                        stored = await AppSetting.create({ key: 'vapid_keys', value: generated });
                    } catch {
                        stored = await AppSetting.findOne({ key: 'vapid_keys' }).lean();
                    }
                }
                publicKey = stored?.value?.publicKey;
                privateKey = stored?.value?.privateKey;
            }

            if (publicKey && privateKey) {
                webpush.setVapidDetails(
                    process.env.VAPID_SUBJECT || 'mailto:admin@spittechnologies.com',
                    publicKey,
                    privateKey
                );
                vapidKeysCache = { publicKey, privateKey };
            }
            return vapidKeysCache;
        } catch (err) {
            console.error('[WebPush VAPID Init Error]:', err.message);
            return null;
        } finally {
            vapidInitPromise = null;
        }
    })();

    return vapidInitPromise;
};

const getVapidPublicKey = async () => {
    const keys = await ensureVapidConfigured();
    return keys?.publicKey || null;
};

const resolveNotificationUrl = (role, onModel, relatedId) => {
    const isAdmin = role === 'admin';
    const prefix = isAdmin ? '/admin' : '/employee';
    if (onModel === 'Attendance') return `${prefix}/attendance`;
    if (onModel === 'Task') return relatedId ? `${prefix}/tasks/${relatedId}` : `${prefix}/tasks`;
    if (onModel === 'Payroll') return isAdmin ? '/admin/payroll' : '/employee/salary';
    if (onModel === 'Quotation') return `${prefix}/quotations`;
    if (onModel === 'WorkLog') return isAdmin ? '/admin/work-details' : '/employee/work-log';
    if (onModel === 'Reminder') return `${prefix}/reminders`;
    return prefix;
};

/**
 * Send Web Push notification to all active logged-in devices of a user
 */
const sendPushToUser = async (userId, { title, message, type, severity, relatedId, onModel, role }) => {
    try {
        const keys = await ensureVapidConfigured();
        if (!keys) return;

        const subs = await PushSubscription.find({ user: userId }).lean();
        if (!subs.length) return;

        let resolvedRole = role;
        if (!resolvedRole) {
            const u = await User.findById(userId).select('role').lean();
            resolvedRole = u?.role || 'employee';
        }

        const payload = JSON.stringify({
            title: title || 'SP IT Notification',
            body: message,
            type: type || 'general',
            severity: severity || 'info',
            url: resolveNotificationUrl(resolvedRole, onModel, relatedId),
            tag: `${type || 'spit'}-${relatedId || Date.now()}`,
            timestamp: Date.now()
        });

        await Promise.all(
            subs.map(async (sub) => {
                try {
                    await webpush.sendNotification(
                        { endpoint: sub.endpoint, keys: sub.keys },
                        payload,
                        { TTL: 60 * 60 * 12, urgency: severity === 'warning' || severity === 'danger' ? 'high' : 'normal' }
                    );
                } catch (pushErr) {
                    // Clean up expired / unsubscribed endpoints
                    if (pushErr.statusCode === 404 || pushErr.statusCode === 410) {
                        await PushSubscription.deleteOne({ _id: sub._id }).catch(() => {});
                    } else {
                        console.error('[WebPush Send Error]:', pushErr.statusCode || pushErr.message);
                    }
                }
            })
        );
    } catch (err) {
        console.error('[sendPushToUser Error]:', err.message);
    }
};

/**
 * Save notification in DB + send live background Web Push to user's logged-in devices
 */
const notifyUser = async (recipientId, { title = '', message, type = 'general', severity = 'info', relatedId, onModel, role }) => {
    try {
        if (!recipientId || !message) return null;
        const doc = await Notification.create({
            recipient: recipientId,
            title,
            message,
            type,
            severity,
            relatedId,
            onModel
        });
        // Dispatch background push without blocking API response on slow push relays
        sendPushToUser(recipientId, { title, message, type, severity, relatedId, onModel, role }).catch(() => {});
        return doc;
    } catch (err) {
        console.error('[Notification Error - notifyUser]:', err.message);
        return null;
    }
};

/**
 * Notify all active admins (DB + background Web Push)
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
        const created = await Notification.insertMany(docs);
        admins.forEach(admin => {
            sendPushToUser(admin._id, { title, message, type, severity, relatedId, onModel, role: 'admin' }).catch(() => {});
        });
        return created;
    } catch (err) {
        console.error('[Notification Error - notifyAdmins]:', err.message);
        return [];
    }
};

/**
 * Notify all active employees (DB + background Web Push)
 */
const notifyAllEmployees = async ({ title = '', message, type = 'general', severity = 'info', relatedId, onModel }) => {
    try {
        if (!message) return [];
        const employees = await User.find({ role: 'employee', status: { $ne: 'inactive' } }).select('_id').lean();
        if (!employees.length) return [];

        const docs = employees.map(emp => ({
            recipient: emp._id,
            title,
            message,
            type,
            severity,
            relatedId,
            onModel
        }));
        const created = await Notification.insertMany(docs);
        employees.forEach(emp => {
            sendPushToUser(emp._id, { title, message, type, severity, relatedId, onModel, role: 'employee' }).catch(() => {});
        });
        return created;
    } catch (err) {
        console.error('[Notification Error - notifyAllEmployees]:', err.message);
        return [];
    }
};

module.exports = {
    getVapidPublicKey,
    ensureVapidConfigured,
    sendPushToUser,
    notifyUser,
    notifyAdmins,
    notifyAllEmployees
};
