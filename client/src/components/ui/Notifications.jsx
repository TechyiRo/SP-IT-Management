import { useState, useEffect, useRef } from 'react';
import api from '../../api/axios';
import { Bell, BellRing, Check, RefreshCw, CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isPushSupported, subscribeUserToPush, showDeviceNotification } from '../../utils/pushNotifications';

const SEVERITY_STYLES = {
    success: { icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/15 border-emerald-500/30', dot: 'bg-emerald-400' },
    warning: { icon: AlertTriangle, color: 'text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30', dot: 'bg-amber-400' },
    danger: { icon: XCircle, color: 'text-rose-400', bg: 'bg-rose-500/15 border-rose-500/30', dot: 'bg-rose-400' },
    info: { icon: Info, color: 'text-cyan-400', bg: 'bg-cyan-500/15 border-cyan-500/30', dot: 'bg-cyan-400' }
};

const Notifications = () => {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState([]);
    const [isOpen, setIsOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [liveToast, setLiveToast] = useState(null);
    const [pushPerm, setPushPerm] = useState(() => (isPushSupported() ? Notification.permission : 'unsupported'));
    const [enablingPush, setEnablingPush] = useState(false);
    const dropdownRef = useRef(null);
    const lastSeenIdRef = useRef(null);
    const initializedRef = useRef(false);
    const navigate = useNavigate();

    useEffect(() => {
        fetchNotifications();
        const interval = setInterval(fetchNotifications, 10000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const fetchNotifications = async () => {
        try {
            const res = await api.get('/api/notifications');
            const list = res.data || [];
            setNotifications(list);
            setUnreadCount(list.filter(n => !n.read).length);

            if (list.length > 0) {
                const newest = list[0];
                if (initializedRef.current && lastSeenIdRef.current && newest._id !== lastSeenIdRef.current && !newest.read) {
                    setLiveToast(newest);
                    // Also trigger OS notification bar with default device sound when tab is backgrounded
                    if (document.hidden || Notification?.permission === 'granted') {
                        const isAdmin = user?.role === 'admin';
                        const prefix = isAdmin ? '/admin' : '/employee';
                        const targetUrl =
                            newest.onModel === 'Attendance' ? `${prefix}/attendance` :
                            newest.onModel === 'Task' ? (newest.relatedId ? `${prefix}/tasks/${newest.relatedId}` : `${prefix}/tasks`) :
                            newest.onModel === 'Payroll' ? (isAdmin ? '/admin/payroll' : '/employee/salary') :
                            newest.onModel === 'Quotation' ? `${prefix}/quotations` :
                            newest.onModel === 'WorkLog' ? (isAdmin ? '/admin/work-details' : '/employee/work-log') :
                            prefix;

                        if (document.hidden) {
                            showDeviceNotification({
                                title: newest.title || 'SP IT Notification',
                                message: newest.message,
                                url: targetUrl,
                                tag: `spit-poll-${newest._id}`
                            });
                        }
                    }
                    setTimeout(() => {
                        setLiveToast(prev => (prev?._id === newest._id ? null : prev));
                    }, 5500);
                }
                lastSeenIdRef.current = newest._id;
            }
            initializedRef.current = true;
        } catch (err) {
            console.error('Error fetching notifications:', err);
        }
    };

    const handleManualRefresh = (e) => {
        e.stopPropagation();
        setLoading(true);
        fetchNotifications().finally(() => setLoading(false));
    };

    const markAsRead = async (id, e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        try {
            await api.put(`/api/notifications/${id}/read`);
            setNotifications(prev => prev.map(n => n._id === id ? { ...n, read: true } : n));
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (err) {
            console.error('Error marking as read:', err);
        }
    };

    const markAllAsRead = async () => {
        try {
            await api.put('/api/notifications/mark-all-read');
            setNotifications(prev => prev.map(n => ({ ...n, read: true })));
            setUnreadCount(0);
        } catch (err) {
            console.error('Error marking all as read:', err);
        }
    };

    const handleEnableDeviceAlerts = async (e) => {
        e.stopPropagation();
        setEnablingPush(true);
        const res = await subscribeUserToPush({ askPermission: true });
        setPushPerm(isPushSupported() ? Notification.permission : 'unsupported');
        setEnablingPush(false);
        if (res.ok) {
            await showDeviceNotification({
                title: 'Device Notifications Enabled',
                message: 'You will receive alerts directly in your notification bar with device sound.',
                url: user?.role === 'admin' ? '/admin' : '/employee',
                tag: 'spit-enabled'
            });
        }
    };

    const handleNotificationClick = (notif) => {
        if (!notif.read) {
            markAsRead(notif._id);
        }
        setIsOpen(false);
        setLiveToast(null);

        const isAdmin = user?.role === 'admin';
        const prefix = isAdmin ? '/admin' : '/employee';

        if (notif.onModel === 'Attendance') {
            navigate(`${prefix}/attendance`);
        } else if (notif.onModel === 'Task') {
            navigate(notif.relatedId ? `${prefix}/tasks/${notif.relatedId}` : `${prefix}/tasks`);
        } else if (notif.onModel === 'Payroll') {
            navigate(isAdmin ? '/admin/payroll' : '/employee/salary');
        } else if (notif.onModel === 'Quotation') {
            navigate(`${prefix}/quotations`);
        } else if (notif.onModel === 'WorkLog') {
            navigate(isAdmin ? '/admin/work-details' : '/employee/work-log');
        }
    };

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="relative w-10 h-10 flex items-center justify-center text-slate-300 hover:text-white transition-colors rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10"
                aria-label="Notifications"
                title="Notifications"
            >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 rounded-full text-[10px] flex items-center justify-center text-white font-black border-2 border-slate-950 animate-pulse">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="fixed inset-x-3 top-[calc(4.5rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-[#0b1124]/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] z-[110] overflow-hidden animate-fade-in-up">
                    <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/[0.02]">
                        <div className="flex items-center gap-2">
                            <h3 className="font-black text-sm text-white tracking-tight">Notifications</h3>
                            {unreadCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                    {unreadCount} new
                                </span>
                            )}
                            <button onClick={handleManualRefresh} className={`text-slate-400 hover:text-white p-1 ${loading ? 'animate-spin' : ''}`} title="Refresh">
                                <RefreshCw size={13} />
                            </button>
                        </div>

                        {unreadCount > 0 && (
                            <button onClick={markAllAsRead} className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300">
                                Mark all read
                            </button>
                        )}
                    </div>

                    {pushPerm === 'default' && (
                        <div className="px-4 py-2.5 bg-cyan-500/10 border-b border-cyan-500/20 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-cyan-200 font-semibold leading-snug">
                                Get alerts in device notification bar
                            </span>
                            <button
                                onClick={handleEnableDeviceAlerts}
                                disabled={enablingPush}
                                className="px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[10px] font-black uppercase flex items-center gap-1 shrink-0"
                            >
                                <BellRing size={11} /> {enablingPush ? '...' : 'Enable'}
                            </button>
                        </div>
                    )}

                    <div className="max-h-[65vh] sm:max-h-96 overflow-y-auto custom-scrollbar">
                        {notifications.length === 0 ? (
                            <div className="p-10 text-center text-slate-500 text-xs font-bold uppercase tracking-wider">
                                No notifications yet
                            </div>
                        ) : (
                            <div className="divide-y divide-white/[0.06]">
                                {notifications.map(notif => {
                                    const sev = SEVERITY_STYLES[notif.severity] || SEVERITY_STYLES.info;
                                    const SevIcon = sev.icon;
                                    return (
                                        <div
                                            key={notif._id}
                                            onClick={() => handleNotificationClick(notif)}
                                            className={`p-3.5 hover:bg-white/[0.06] transition-colors cursor-pointer ${!notif.read ? 'bg-indigo-500/[0.07]' : ''}`}
                                        >
                                            <div className="flex items-start gap-3">
                                                <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${sev.bg} ${sev.color}`}>
                                                    <SevIcon size={15} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    {notif.title && (
                                                        <p className={`text-xs font-black tracking-tight ${!notif.read ? 'text-white' : 'text-slate-300'}`}>
                                                            {notif.title}
                                                        </p>
                                                    )}
                                                    <p className={`text-xs leading-relaxed mt-0.5 ${!notif.read ? 'text-slate-200' : 'text-slate-400'}`}>
                                                        {notif.message}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500 mt-1 font-mono">
                                                        {new Date(notif.createdAt).toLocaleDateString()} • {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    </p>
                                                </div>
                                                {!notif.read && (
                                                    <button
                                                        onClick={(e) => markAsRead(notif._id, e)}
                                                        className="p-1.5 hover:bg-white/10 rounded-lg text-slate-400 hover:text-emerald-400 shrink-0"
                                                        title="Mark as read"
                                                    >
                                                        <Check className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Live Toast Popup when a new notification arrives */}
            {liveToast && (
                <div
                    onClick={() => handleNotificationClick(liveToast)}
                    className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] right-3 left-3 sm:left-auto sm:right-5 sm:w-96 z-[120] bg-[#0b1226]/95 backdrop-blur-2xl border border-cyan-400/35 rounded-2xl p-3.5 shadow-2xl cursor-pointer flex items-start gap-3 animate-fade-in-up"
                >
                    <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${(SEVERITY_STYLES[liveToast.severity] || SEVERITY_STYLES.info).bg} ${(SEVERITY_STYLES[liveToast.severity] || SEVERITY_STYLES.info).color}`}>
                        <Bell size={15} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-white truncate">{liveToast.title || 'New Notification'}</p>
                        <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5">{liveToast.message}</p>
                    </div>
                    <button
                        onClick={(e) => { e.stopPropagation(); setLiveToast(null); }}
                        className="text-slate-400 hover:text-white p-1"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}
        </div>
    );
};

export default Notifications;
