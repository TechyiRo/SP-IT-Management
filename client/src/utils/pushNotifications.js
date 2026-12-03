import api from '../api/axios';

const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
};

export const isPushSupported = () =>
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'Notification' in window;

/**
 * Show an OS notification bar alert using the device's default sound & vibration
 */
export const showDeviceNotification = async ({ title, message, url = '/', tag }) => {
    try {
        if (!isPushSupported() || Notification.permission !== 'granted') return false;
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
            await reg.showNotification(title || 'SP IT Notification', {
                body: message,
                icon: '/icons/icon-192.png',
                badge: '/icons/icon-192.png',
                silent: false, // Device default notification sound
                vibrate: [200, 100, 200],
                renotify: true,
                tag: tag || `spit-local-${Date.now()}`,
                data: { url }
            });
            return true;
        }
        return false;
    } catch (err) {
        console.warn('Local device notification skipped:', err.message);
        return false;
    }
};

/**
 * Subscribe logged-in user's device to background Web Push notifications
 */
export const subscribeUserToPush = async ({ askPermission = false } = {}) => {
    try {
        if (!isPushSupported() || !('PushManager' in window)) {
            return { ok: false, reason: 'unsupported' };
        }

        let permission = Notification.permission;
        if (permission === 'default' && askPermission) {
            permission = await Notification.requestPermission();
        }
        if (permission !== 'granted') {
            return { ok: false, reason: permission };
        }

        const keyRes = await api.get('/api/notifications/vapid-public-key');
        const publicKey = keyRes.data?.publicKey;
        if (!publicKey) return { ok: false, reason: 'no_vapid' };

        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(publicKey)
            });
        }

        await api.post('/api/notifications/subscribe', {
            subscription: sub.toJSON()
        });

        return { ok: true, subscription: sub };
    } catch (err) {
        console.warn('Web Push subscription skipped:', err.message);
        return { ok: false, reason: err.message };
    }
};

/**
 * Unsubscribe device on logout so logged-out user receives NO background push notifications
 */
export const unsubscribeUserFromPush = async () => {
    try {
        if (!('serviceWorker' in navigator)) return;
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager?.getSubscription() : null;
        const endpoint = sub?.endpoint;

        if (localStorage.getItem('token')) {
            await api.post('/api/notifications/unsubscribe', { endpoint }).catch(() => {});
        }
        if (sub) {
            await sub.unsubscribe().catch(() => {});
        }
    } catch (err) {
        console.warn('Unsubscribe cleanup error:', err.message);
    }
};

/**
 * On login: display any unread notifications received while the user was logged out
 * right in the device notification bar with default device sound
 */
export const deliverUnreadOnLogin = async (role = 'employee') => {
    try {
        if (!isPushSupported() || Notification.permission !== 'granted') return;
        const res = await api.get('/api/notifications');
        const unread = (res.data || []).filter(n => !n.read);
        if (!unread.length) return;

        const prefix = role === 'admin' ? '/admin' : '/employee';
        if (unread.length === 1) {
            const n = unread[0];
            await showDeviceNotification({
                title: n.title || 'SP IT Notification',
                message: n.message,
                url: `${prefix}/attendance`,
                tag: `spit-login-${n._id}`
            });
        } else {
            const latest = unread[0];
            await showDeviceNotification({
                title: `You have ${unread.length} unread notifications`,
                message: `${latest.title ? `${latest.title}: ` : ''}${latest.message}`,
                url: prefix,
                tag: 'spit-login-unread-summary'
            });
        }
    } catch (err) {
        console.warn('Unread login delivery skipped:', err.message);
    }
};
