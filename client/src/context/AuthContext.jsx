import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import api, { clearApiCache, prefetchCoreData } from '../api/axios';
import {
    subscribeUserToPush,
    unsubscribeUserFromPush,
    deliverUnreadOnLogin
} from '../utils/pushNotifications';

const USER_CACHE_KEY = 'spit_user_cache';

const readCachedUser = () => {
    try {
        const raw = localStorage.getItem(USER_CACHE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

const writeCachedUser = (userData) => {
    try {
        if (userData) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(userData));
        else localStorage.removeItem(USER_CACHE_KEY);
    } catch { /* ignore storage quota */ }
};

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const initialToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const initialCachedUser = initialToken ? readCachedUser() : null;

    // Instant-Boot: if token + cached profile exist, open the app immediately (0ms!)
    // and silently refresh/verify the session in the background.
    const [user, setUser] = useState(initialCachedUser);
    const [loading, setLoading] = useState(Boolean(initialToken && !initialCachedUser));
    const [isAuthenticated, setIsAuthenticated] = useState(Boolean(initialToken && initialCachedUser));

    // Background session verification & push sync on mount
    useEffect(() => {
        const verifyUser = async () => {
            const token = localStorage.getItem('token');
            if (!token) {
                writeCachedUser(null);
                setUser(null);
                setIsAuthenticated(false);
                setLoading(false);
                return;
            }

            if (initialCachedUser?.role) {
                prefetchCoreData(initialCachedUser.role);
            }

            try {
                const res = await api.get('/api/auth', { bypassCache: true });
                setUser(res.data);
                writeCachedUser(res.data);
                setIsAuthenticated(true);
                subscribeUserToPush({ askPermission: false });
            } catch (err) {
                const status = err?.response?.status;
                // Only force logout on genuine 401/403 auth rejection — never kick out on brief offline/cold-start blips
                if (status === 401 || status === 403 || !initialCachedUser) {
                    localStorage.removeItem('token');
                    writeCachedUser(null);
                    clearApiCache();
                    setUser(null);
                    setIsAuthenticated(false);
                }
            } finally {
                setLoading(false);
            }
        };

        verifyUser();
    }, []);

    const login = async (username, password) => {
        try {
            clearApiCache();
            const res = await api.post('/api/auth/login', { username, password });
            localStorage.setItem('token', res.data.token);
            writeCachedUser(res.data.user);
            setUser(res.data.user);
            setIsAuthenticated(true);

            // Prefetch core pages immediately while navigating so Dashboard loads instantly
            prefetchCoreData(res.data.user?.role);

            // Re-enable background push & deliver any notifications missed while logged out (non-blocking)
            subscribeUserToPush({ askPermission: true })
                .then(() => deliverUnreadOnLogin(res.data.user?.role))
                .catch(() => {});

            return { success: true };
        } catch (err) {
            return {
                success: false,
                message: err.response?.data?.msg || (err.code === 'ECONNABORTED' ? 'Server is waking up, please tap Login again.' : 'Login failed')
            };
        }
    };

    const logout = async () => {
        // Clear local state instantly so logout feels snappy, unsubscribe push in background
        localStorage.removeItem('token');
        writeCachedUser(null);
        clearApiCache();
        setUser(null);
        setIsAuthenticated(false);
        unsubscribeUserFromPush().catch(() => {});
    };

    const updateUser = useCallback(async (partialData = null) => {
        if (partialData) {
            setUser(prev => {
                const merged = prev ? { ...prev, ...partialData } : prev;
                if (merged) writeCachedUser(merged);
                return merged;
            });
        }
        try {
            const res = await api.get('/api/auth', { bypassCache: true });
            setUser(res.data);
            writeCachedUser(res.data);
            return res.data;
        } catch (err) {
            console.error('Failed to refresh user data:', err);
            return null;
        }
    }, []);

    return (
        <AuthContext.Provider value={{ user, setUser, loading, isAuthenticated, login, logout, updateUser }}>
            {children}
        </AuthContext.Provider>
    );
};
