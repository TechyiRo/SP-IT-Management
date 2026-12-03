import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import api from '../api/axios';
import {
    subscribeUserToPush,
    unsubscribeUserFromPush,
    deliverUnreadOnLogin
} from '../utils/pushNotifications';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    // Load user from token on mount & keep push subscription synced while logged in
    useEffect(() => {
        const loadUser = async () => {
            const token = localStorage.getItem('token');
            if (!token) {
                setLoading(false);
                return;
            }

            try {
                const res = await api.get('/api/auth');
                setUser(res.data);
                setIsAuthenticated(true);
                // Keep device subscribed for background notifications while user stays logged in
                subscribeUserToPush({ askPermission: false });
            } catch (err) {
                localStorage.removeItem('token');
                setUser(null);
                setIsAuthenticated(false);
            } finally {
                setLoading(false);
            }
        };

        loadUser();
    }, []);

    const login = async (username, password) => {
        try {
            const res = await api.post('/api/auth/login', { username, password });
            localStorage.setItem('token', res.data.token);
            setUser(res.data.user);
            setIsAuthenticated(true);

            // Re-enable background push & deliver any notifications missed while logged out
            subscribeUserToPush({ askPermission: true }).then(() => {
                deliverUnreadOnLogin(res.data.user?.role);
            });

            return { success: true };
        } catch (err) {
            return {
                success: false,
                message: err.response?.data?.msg || 'Login failed'
            };
        }
    };

    const logout = async () => {
        // Stop background push notifications to this device immediately on logout
        await unsubscribeUserFromPush();
        localStorage.removeItem('token');
        setUser(null);
        setIsAuthenticated(false);
    };

    const updateUser = useCallback(async (partialData = null) => {
        if (partialData) {
            setUser(prev => prev ? { ...prev, ...partialData } : prev);
        }
        try {
            const res = await api.get('/api/auth');
            setUser(res.data);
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
