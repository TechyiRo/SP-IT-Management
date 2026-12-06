const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Notification = require('../models/Notification');
const PushSubscription = require('../models/PushSubscription');
const { getVapidPublicKey, sendPushToUser } = require('../services/notificationService');
const { processDueReminders } = require('../services/reminderScheduler');

// @route   GET api/notifications/vapid-public-key
// @desc    Get VAPID public key for Web Push subscription
// @access  Private
router.get('/vapid-public-key', auth, async (req, res) => {
    try {
        const publicKey = await getVapidPublicKey();
        if (!publicKey) return res.status(503).json({ msg: 'Push notifications unavailable' });
        res.json({ publicKey });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/notifications/subscribe
// @desc    Save/Update browser PushSubscription for the logged-in user
// @access  Private
router.post('/subscribe', auth, async (req, res) => {
    try {
        const { subscription } = req.body;
        if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
            return res.status(400).json({ msg: 'Invalid push subscription payload' });
        }

        await PushSubscription.findOneAndUpdate(
            { endpoint: subscription.endpoint },
            {
                user: req.user.id,
                endpoint: subscription.endpoint,
                keys: {
                    p256dh: subscription.keys.p256dh,
                    auth: subscription.keys.auth
                },
                userAgent: req.headers['user-agent'] || ''
            },
            { upsert: true, new: true }
        );

        res.json({ subscribed: true });
    } catch (err) {
        console.error('[Subscribe Error]:', err.message);
        res.status(500).json({ msg: 'Failed to save push subscription' });
    }
});

// @route   POST api/notifications/unsubscribe
// @desc    Remove PushSubscription on logout so logged-out devices do not get background push
// @access  Private
router.post('/unsubscribe', auth, async (req, res) => {
    try {
        const { endpoint } = req.body || {};
        if (endpoint) {
            await PushSubscription.deleteOne({ endpoint });
        } else {
            await PushSubscription.deleteMany({ user: req.user.id });
        }
        res.json({ unsubscribed: true });
    } catch (err) {
        console.error('[Unsubscribe Error]:', err.message);
        res.status(500).json({ msg: 'Failed to unsubscribe' });
    }
});

// @route   POST api/notifications/test-push
// @desc    Send a test push notification to current user
// @access  Private
router.post('/test-push', auth, async (req, res) => {
    try {
        await sendPushToUser(req.user.id, {
            title: 'SP IT Notifications Active',
            message: 'You will now receive instant updates directly in your device notification bar.',
            type: 'general',
            severity: 'success',
            role: req.user.role
        });
        res.json({ sent: true });
    } catch (err) {
        res.status(500).json({ msg: 'Test push failed' });
    }
});

// @route   GET api/notifications
// @desc    Get all notifications for current user
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        await processDueReminders().catch(() => {});
        const notifications = await Notification.find({ recipient: req.user.id })
            .sort({ createdAt: -1 })
            .limit(40)
            .lean();
        res.json(notifications);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   PUT api/notifications/:id/read
// @desc    Mark notification as read
// @access  Private
router.put('/:id/read', auth, async (req, res) => {
    try {
        const notification = await Notification.findById(req.params.id);
        if (!notification) return res.status(404).json({ msg: 'Notification not found' });

        if (notification.recipient.toString() !== req.user.id) {
            return res.status(401).json({ msg: 'Not authorized' });
        }

        notification.read = true;
        await notification.save();
        res.json(notification);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   PUT api/notifications/mark-all-read
// @desc    Mark all notifications as read
// @access  Private
router.put('/mark-all-read', auth, async (req, res) => {
    try {
        await Notification.updateMany(
            { recipient: req.user.id, read: false },
            { $set: { read: true } }
        );
        res.json({ msg: 'All marked as read' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
