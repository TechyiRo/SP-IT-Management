import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/axios';
import { Bell, BellRing, Check, RefreshCw, CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isPushSupported, subscribeUserToPush, showDeviceNotification } from '../../utils/pushNotifications';

const SEVERITY_STYLES = {
    success: { icon: CheckCircle2, color: 'text-emerald-300', bg: 'bg-emerald-500/20 border-emerald-400/40', dot: 'bg-emerald-400' },
    warning: { icon: AlertTriangle, color: 'text-amber-300', bg: 'bg-amber-500/20 border-amber-400/40', dot: 'bg-amber-400' },
    danger: { icon: XCircle, color: 'text-rose-300', bg: 'bg-rose-500/20 border-rose-400/40', dot: 'bg-rose-400' },
    info: { icon: Info, color: 'text-cyan-300', bg: 'bg-cyan-500/20 border-cyan-400/40', dot: 'bg-cyan-400' }
};

const Notifications = ({ listenGlobalOpen = false }) => {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState([]);
    const [isOpen, setIsOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [liveToast, setLiveToast] = useState(null);
    const [pushPerm, setPushPerm] = useState(() => (isPushSupported() ? Notification.permission : 'unsupported'));
    const [enablingPush, setEnablingPush] = useState(false);
    const [desktopStyle, setDesktopStyle] = useState(null);
    const dropdownRef = useRef(null);
    const panelRef = useRef(null);
    const lastSeenIdRef = useRef(null);
    const initializedRef = useRef(false);
    const navigate = useNavigate();

    useEffect(() => {
        fetchNotifications();
        const interval = setInterval(() => {
            if (!document.hidden) fetchNotifications();
        }, 20000);
        const onVisible = () => {
            if (!document.hidden) fetchNotifications();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, []);

    // Broadcast unread count so mobile menus can display live badge
    useEffect(() => {
        window.dispatchEvent(new CustomEvent('spit:unread-count', { detail: unreadCount }));
    }, [unreadCount]);

    // Allow mobile menu / quick-access buttons to open notifications directly
    useEffect(() => {
        if (!listenGlobalOpen) return;
        const onGlobalOpen = () => {
            setIsOpen(true);
            fetchNotifications();
        };
        window.addEventListener('spit:open-notifications', onGlobalOpen);
        return () => window.removeEventListener('spit:open-notifications', onGlobalOpen);
    }, [listenGlobalOpen]);

    // Compute smart desktop popover anchor while keeping mobile as a centered Liquid Glass sheet
    useEffect(() => {
        if (!isOpen) return;
        const updatePosition = () => {
            if (window.innerWidth < 640) {
                setDesktopStyle(null);
                return;
            }
            const rect = dropdownRef.current?.getBoundingClientRect();
            if (!rect || (rect.width === 0 && rect.height === 0)) {
                setDesktopStyle({ top: '5rem', right: '1.5rem' });
                return;
            }
            const openUpward = rect.top > window.innerHeight * 0.55;
            if (openUpward) {
                setDesktopStyle({
                    bottom: `${Math.max(16, window.innerHeight - rect.top + 10)}px`,
                    left: `${Math.max(16, Math.min(rect.left, window.innerWidth - 404))}px`
                });
            } else {
                setDesktopStyle({
                    top: `${rect.bottom + 10}px`,
                    right: `${Math.max(16, window.innerWidth - rect.right)}px`
                });
            }
        };
        updatePosition();
        window.addEventListener('resize', updatePosition);
        return () => window.removeEventListener('resize', updatePosition);
    }, [isOpen]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            const insideTrigger = dropdownRef.current && dropdownRef.current.contains(event.target);
            const insidePanel = panelRef.current && panelRef.current.contains(event.target);
            if (!insideTrigger && !insidePanel) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') setIsOpen(false);
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            document.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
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
                            newest.onModel === 'Reminder' ? `${prefix}/reminders` :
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
        } else if (notif.onModel === 'Reminder') {
            navigate(`${prefix}/reminders`);
        }
    };

    const notificationPortal = isOpen && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[9998] pointer-events-none">
                {/* Mobile Liquid Glass Backdrop */}
                <div
                    onClick={() => setIsOpen(false)}
                    className="fixed inset-0 bg-slate-950/65 backdrop-blur-md sm:bg-transparent sm:backdrop-blur-none pointer-events-auto transition-opacity"
                    aria-hidden="true"
                />

                {/* Notification Panel — Liquid Glass on Mobile/PWA, Crisp Glass Popover on Desktop */}
                <div
                    ref={panelRef}
                    style={desktopStyle || undefined}
                    onClick={(e) => e.stopPropagation()}
                    className={
                        desktopStyle
                            ? "fixed w-[24rem] max-w-[calc(100vw-2rem)] liquid-glass-sheet bg-[#0a1126]/92 backdrop-blur-3xl border border-white/20 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.28)] z-[9999] overflow-hidden animate-fade-in-up pointer-events-auto"
                            : "fixed inset-x-3 top-[calc(4.75rem+env(safe-area-inset-top,0px))] max-h-[calc(100dvh-7.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col liquid-glass-sheet bg-[#0b132b]/88 backdrop-blur-3xl border border-white/25 rounded-[1.75rem] shadow-[0_28px_80px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.35)] z-[9999] overflow-hidden animate-fade-in-up pointer-events-auto"
                    }
                >
                    <div className="px-4 py-3.5 border-b border-white/15 flex justify-between items-center bg-white/[0.06] shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-xl bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                                <Bell size={14} />
                            </div>
                            <h3 className="font-black text-sm text-white tracking-tight truncate">Notifications</h3>
                            {unreadCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-500/30 text-indigo-100 border border-indigo-400/40 shrink-0">
                                    {unreadCount} new
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={handleManualRefresh}
                                className={`text-slate-200 hover:text-white p-1.5 rounded-lg hover:bg-white/10 ${loading ? 'animate-spin' : ''}`}
                                title="Refresh"
                                aria-label="Refresh notifications"
                            >
                                <RefreshCw size={14} />
                            </button>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={markAllAsRead}
                                    className="text-xs font-bold text-cyan-300 hover:text-cyan-200 px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/25"
                                >
                                    Mark all
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white"
                                aria-label="Close notifications"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {pushPerm === 'default' && (
                        <div className="px-4 py-2.5 bg-cyan-500/15 border-b border-cyan-400/25 flex items-center justify-between gap-2 shrink-0">
                            <span className="text-xs text-cyan-100 font-semibold leading-snug">
                                Enable device notification bar &amp; sound alerts
                            </span>
                            <button
                                type="button"
                                onClick={handleEnableDeviceAlerts}
                                disabled={enablingPush}
                                className="px-3 py-1.5 rounded-xl bg-cyan-400 text-slate-950 text-[11px] font-black uppercase flex items-center gap-1 shrink-0"
                            >
                                <BellRing size={12} /> {enablingPush ? '...' : 'Enable'}
                            </button>
                        </div>
                    )}

                    <div className="flex-1 max-h-[60dvh] sm:max-h-96 overflow-y-auto custom-scrollbar">
                        {notifications.length === 0 ? (
                            <div className="p-10 text-center text-slate-300 text-xs font-bold uppercase tracking-wider">
                                No notifications yet
                            </div>
                        ) : (
                            <div className="divide-y divide-white/10">
                                {notifications.map(notif => {
                                    const sev = SEVERITY_STYLES[notif.severity] || SEVERITY_STYLES.info;
                                    const SevIcon = sev.icon;
                                    return (
                                        <div
                                            key={notif._id}
                                            onClick={() => handleNotificationClick(notif)}
                                            className={`p-3.5 hover:bg-white/[0.08] active:bg-white/[0.12] transition-colors cursor-pointer ${!notif.read ? 'bg-indigo-500/[0.12]' : ''}`}
                                        >
                                            <div className="flex items-start gap-3">
                                                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${sev.bg} ${sev.color}`}>
                                                    <SevIcon size={16} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    {notif.title && (
                                                        <p className={`text-[13px] font-black tracking-tight ${!notif.read ? 'text-white' : 'text-slate-100'}`}>
                                                            {notif.title}
                                                        </p>
                                                    )}
                                                    <p className={`text-xs leading-relaxed mt-0.5 ${!notif.read ? 'text-slate-100' : 'text-slate-200'}`}>
                                                        {notif.message}
                                                    </p>
                                                    <p className="text-[11px] text-slate-300 mt-1.5 font-mono">
                                                        {new Date(notif.createdAt).toLocaleDateString()} • {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    </p>
                                                </div>
                                                {!notif.read && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => markAsRead(notif._id, e)}
                                                        className="p-2 hover:bg-white/15 rounded-xl text-slate-200 hover:text-emerald-300 shrink-0"
                                                        title="Mark as read"
                                                        aria-label="Mark as read"
                                                    >
                                                        <Check className="w-4 h-4" />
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
            </div>,
            document.body
        )
        : null;

    const toastPortal = liveToast && typeof document !== 'undefined'
        ? createPortal(
            <div
                onClick={() => handleNotificationClick(liveToast)}
                className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] right-3 left-3 sm:left-auto sm:right-5 sm:w-96 z-[10000] liquid-glass-sheet bg-[#0b132b]/92 backdrop-blur-3xl border border-cyan-400/45 rounded-2xl p-3.5 shadow-[0_20px_55px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.3)] cursor-pointer flex items-start gap-3 animate-fade-in-up"
            >
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${(SEVERITY_STYLES[liveToast.severity] || SEVERITY_STYLES.info).bg} ${(SEVERITY_STYLES[liveToast.severity] || SEVERITY_STYLES.info).color}`}>
                    <Bell size={16} />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-xs font-black text-white truncate">{liveToast.title || 'New Notification'}</p>
                    <p className="text-xs text-slate-100 line-clamp-2 mt-0.5">{liveToast.message}</p>
                </div>
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setLiveToast(null); }}
                    className="text-slate-200 hover:text-white p-1"
                    aria-label="Dismiss notification"
                >
                    <X size={15} />
                </button>
            </div>,
            document.body
        )
        : null;

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(prev => !prev);
                }}
                className="relative min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-white hover:text-cyan-200 transition-all rounded-xl bg-white/[0.1] hover:bg-white/[0.16] active:scale-95 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                aria-label="Notifications"
                aria-expanded={isOpen}
                title="Notifications"
            >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 bg-rose-500 rounded-full text-[10px] flex items-center justify-center text-white font-black border-2 border-slate-950 shadow-lg animate-pulse">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {notificationPortal}
            {toastPortal}
        </div>
    );
};

export default Notifications;
