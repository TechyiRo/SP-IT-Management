import axios from 'axios';

export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Create an axios instance with a dynamic base URL and safe network timeout
const api = axios.create({
    baseURL: BASE_URL,
    timeout: 25000
});

// Add a request interceptor to include the auth token automatically
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers['x-auth-token'] = token;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// ══════════════════════════════════════════════════════════════
// HIGH-SPEED IN-MEMORY CACHE + IN-FLIGHT REQUEST DEDUPLICATION
// Makes tab switching instant & stops duplicate simultaneous GETs
// Automatically invalidates on every POST / PUT / PATCH / DELETE
// ══════════════════════════════════════════════════════════════
const getCache = new Map();       // key -> { expiresAt, response }
const inFlightGets = new Map();   // key -> Promise

const getCacheTtlMs = (url = '') => {
    if (url.includes('/api/auth') || url.includes('/api/health')) return 0;
    if (url.includes('/api/notifications')) return 4000;
    if (url.includes('/api/attendance/today') || url.includes('/api/attendance/status')) return 5000;
    if (url.includes('/api/reminders/team-members') || url.includes('/api/resources/companies')) return 60000;
    return 12000; // 12s fast cache for lists/stats (cleared instantly on any write!)
};

const buildCacheKey = (url, config = {}) => {
    const token = localStorage.getItem('token') || '';
    const params = config?.params ? JSON.stringify(config.params) : '';
    return `${token.slice(-10)}|${url}|${params}`;
};

export const clearApiCache = (urlPrefix = '') => {
    if (!urlPrefix) {
        getCache.clear();
        return;
    }
    for (const key of getCache.keys()) {
        if (key.includes(urlPrefix)) {
            getCache.delete(key);
        }
    }
};

// Wrap api.get with dedup + short-TTL response cache
const rawGet = api.get.bind(api);
api.get = (url, config = {}) => {
    const ttl = config?.bypassCache ? 0 : (config?.cacheTtl ?? getCacheTtlMs(url));
    const key = buildCacheKey(url, config);

    if (ttl > 0) {
        const cached = getCache.get(key);
        if (cached && cached.expiresAt > Date.now()) {
            return Promise.resolve(cached.response);
        }
    }

    if (!config?.bypassCache && inFlightGets.has(key)) {
        return inFlightGets.get(key);
    }

    const reqPromise = rawGet(url, config)
        .then((res) => {
            if (ttl > 0) {
                getCache.set(key, { expiresAt: Date.now() + ttl, response: res });
            }
            return res;
        })
        .finally(() => {
            inFlightGets.delete(key);
        });

    if (!config?.bypassCache) {
        inFlightGets.set(key, reqPromise);
    }
    return reqPromise;
};

// Auto-invalidate GET cache whenever any write succeeds so data stays 100% fresh
['post', 'put', 'patch', 'delete'].forEach((method) => {
    const orig = api[method].bind(api);
    api[method] = (...args) => {
        return orig(...args).then((res) => {
            clearApiCache();
            return res;
        });
    };
});

/**
 * Silently pre-warm high-traffic endpoints in parallel right after login / boot
 * so opening Dashboard, Attendance, Reminders, or Notifications feels instantaneous.
 */
export const prefetchCoreData = (role) => {
    const urls = role === 'admin'
        ? ['/api/dashboard/stats', '/api/notifications', '/api/reminders', '/api/quotations']
        : ['/api/attendance/my-attendance', '/api/notifications', '/api/reminders', '/api/tasks/my-tasks'];

    urls.forEach((u) => {
        api.get(u).catch(() => {});
    });
};

export default api;
