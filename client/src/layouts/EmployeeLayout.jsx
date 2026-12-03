import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut, Home, UserCheck, CheckSquare, FileText, Package, IndianRupee, MapPin, Palette, Key, MoreHorizontal, X, PanelLeftClose, PanelLeftOpen, FileSpreadsheet, Download, Bell } from 'lucide-react';
import clsx from 'clsx';
import Notifications from '../components/ui/Notifications';
import { useState, useEffect } from 'react';
import EmployeeProfileModal from '../components/profile/EmployeeProfileModal';
import ThemeSelectionModal from '../components/ui/ThemeSelectionModal';
import api, { BASE_URL } from '../api/axios';

const EmployeeLayout = () => {
    const { logout, user } = useAuth();
    const location = useLocation();
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [gpsStatus, setGpsStatus] = useState('initializing');
    const [gpsErrorMsg, setGpsErrorMsg] = useState('');
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    useEffect(() => {
        const onUnread = (e) => setUnreadCount(Number(e.detail || 0));
        window.addEventListener('spit:unread-count', onUnread);
        return () => window.removeEventListener('spit:unread-count', onUnread);
    }, []);

    // Sidebar Collapse State (icons-only mode when closed, persisted)
    const [isCollapsed, setIsCollapsed] = useState(() => {
        return localStorage.getItem('employeeSidebarCollapsed') === 'true';
    });

    const toggleSidebarCollapse = () => {
        setIsCollapsed(prev => {
            const next = !prev;
            localStorage.setItem('employeeSidebarCollapsed', String(next));
            return next;
        });
    };

    // Theme State
    const [currentTheme, setCurrentTheme] = useState(localStorage.getItem('mobileTheme') || 'vibrant');
    const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

    const handleThemeSelect = (themeId) => {
        setCurrentTheme(themeId);
        localStorage.setItem('mobileTheme', themeId);
    };

    const getThemeStyles = () => {
        switch (currentTheme) {
            case 'minimal': return { bg: 'bg-minimal-dark', card: 'glass-card-minimal', text: 'text-white' };
            case 'soft': return { bg: 'bg-soft-light', card: 'glass-card-soft', text: 'text-slate-900' };
            case 'cyberpunk': return { bg: 'bg-cyberpunk', card: 'glass-card-cyberpunk', text: 'text-white' };
            case 'midnight': return { bg: 'bg-midnight', card: 'glass-card-midnight', text: 'text-blue-100' };
            case 'forest': return { bg: 'bg-forest', card: 'glass-card-forest', text: 'text-emerald-100' };
            case 'sunset': return { bg: 'bg-sunset', card: 'glass-card-sunset', text: 'text-orange-100' };
            default: return { bg: 'bg-vibrant-gradient', card: 'glass-card-mobile', text: 'text-white' };
        }
    };
    const themeParams = getThemeStyles();

    // Live Location Heartbeat
    useEffect(() => {
        const updateLocation = () => {
            if (!navigator.geolocation) {
                setGpsStatus('error');
                setGpsErrorMsg('Geolocation not supported.');
                return;
            }
            setGpsStatus('syncing');
            navigator.geolocation.getCurrentPosition(async (position) => {
                const { latitude, longitude } = position.coords;
                try {
                    let address = 'Unknown Location';
                    try {
                        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
                        const data = await res.json();
                        address = data.display_name || 'Map Location';
                    } catch (e) { console.error('Geocode failed', e); }
                    await api.put('/api/users/live-location', { latitude, longitude, address });
                    setGpsStatus('active');
                    setGpsErrorMsg('');
                } catch (err) {
                    const serverMsg = err.response?.data?.error || err.message || 'Unknown Error';
                    setGpsStatus('server-error');
                    setGpsErrorMsg(serverMsg);
                }
            }, (err) => {
                setGpsStatus('error');
                setGpsErrorMsg(err.message || 'Location access denied.');
            }, { enableHighAccuracy: true });
        };

        if (user && user.role === 'employee') {
            updateLocation();
            const interval = setInterval(updateLocation, 15 * 60 * 1000);
            return () => clearInterval(interval);
        }
    }, [user]);

    // Close mobile menu on navigation
    useEffect(() => {
        setIsMobileMenuOpen(false);
    }, [location.pathname]);

    // All menu items
    const allMenuItems = [
        { path: '/employee', icon: Home, label: 'Home' },
        { path: '/employee/attendance', icon: UserCheck, label: 'Attendance' },
        { path: '/employee/tasks', icon: CheckSquare, label: 'Tasks' },
        { path: '/employee/work-log', icon: FileText, label: 'Work Log' },
        { path: '/employee/quotations', icon: FileSpreadsheet, label: 'Quotations' },
        ...(user?.permissions?.canManagePasswords ? [{ path: '/employee/password-manager', icon: Key, label: 'Passwords' }] : []),
        ...(user?.permissions?.canAccessResources ? [{ path: '/employee/resources', icon: Package, label: 'Resources' }] : []),
        { path: '/employee/salary', icon: IndianRupee, label: 'Salary' },
    ];

    // Mobile: show only first 4 items in bottom bar, rest in "More" menu
    const mobileMainItems = allMenuItems.slice(0, 4);
    const mobileMoreItems = allMenuItems.slice(4);

    return (
        <div className={`flex h-screen h-[100dvh] overflow-hidden ${themeParams.bg} relative`}>
            {/* Ambient Background Lighting Mesh */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
                <div className="absolute top-[-10%] left-[-10%] w-[450px] h-[450px] bg-indigo-600/15 rounded-full blur-[130px] animate-float-slow"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[450px] h-[450px] bg-cyan-600/15 rounded-full blur-[140px] animate-pulse-slow"></div>
                <div className="absolute top-[40%] right-[20%] w-[350px] h-[350px] bg-purple-600/10 rounded-full blur-[120px]"></div>
            </div>

            {/* ═══════════════════════════════════════════
                DESKTOP SIDEBAR (md+) — Expanded or Icons-Only
            ═══════════════════════════════════════════ */}
            <aside className={clsx(
                "fixed md:relative inset-y-0 left-0 z-50 m-0 md:m-4 md:mr-0 rounded-none md:rounded-2xl hidden md:flex flex-col transition-all duration-300 ease-in-out shrink-0",
                "backdrop-blur-3xl bg-slate-950/65 border border-white/10 shadow-glass",
                isCollapsed ? "md:w-20" : "md:w-64"
            )}>
                <div className={clsx(
                    "border-b border-white/[0.08] flex items-center",
                    isCollapsed ? "p-3.5 justify-center flex-col gap-2.5" : "p-5 justify-between"
                )}>
                    <div className="flex items-center gap-3 min-w-0">
                        <div
                            onClick={isCollapsed ? toggleSidebarCollapse : undefined}
                            title={isCollapsed ? "Expand Sidebar" : undefined}
                            className={clsx(
                                "w-10 h-10 rounded-xl bg-gradient-to-br from-white/10 to-white/[0.02] border border-white/15 flex items-center justify-center shadow-inner shrink-0",
                                isCollapsed && "cursor-pointer hover:border-indigo-400/50 transition-colors"
                            )}
                        >
                            <img src="/logo.png" alt="SP IT Logo" className="w-6 h-6 object-contain" />
                        </div>
                        {!isCollapsed && (
                            <div className="min-w-0">
                                <span className="font-extrabold text-base tracking-tight text-white block truncate">SP SYSTEMS</span>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block truncate">Employee Portal</span>
                            </div>
                        )}
                    </div>
                    {/* Close / Collapse / Expand Sidebar button */}
                    <button
                        onClick={toggleSidebarCollapse}
                        className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors border border-white/10 shrink-0"
                        title={isCollapsed ? "Open Full Menu" : "Collapse to Icons"}
                        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    >
                        {isCollapsed ? <PanelLeftOpen size={16} className="text-cyan-400" /> : <PanelLeftClose size={16} />}
                    </button>
                </div>

                <nav className={clsx(
                    "flex-1 overflow-y-auto space-y-1.5 custom-scrollbar",
                    isCollapsed ? "p-2.5" : "p-4"
                )}>
                    {allMenuItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                title={isCollapsed ? item.label : undefined}
                                className={clsx(
                                    "flex items-center rounded-xl transition-all duration-300 group",
                                    isCollapsed ? "justify-center p-2" : "gap-3 px-3.5 py-2.5",
                                    isActive
                                        ? "bg-gradient-to-r from-indigo-500/25 to-purple-500/10 text-white border border-indigo-400/30 shadow-[0_0_20px_rgba(99,102,241,0.25),inset_0_1px_1px_rgba(255,255,255,0.2)] font-bold"
                                        : "text-slate-300 hover:bg-white/[0.05] hover:text-white border border-transparent hover:border-white/10"
                                )}
                            >
                                <div className={clsx(
                                    "w-8 h-8 rounded-lg flex items-center justify-center transition-all shrink-0",
                                    isActive ? "bg-indigo-500 text-white shadow-[0_0_12px_rgba(99,102,241,0.5)]" : "bg-white/[0.04] text-slate-400 group-hover:text-indigo-300"
                                )}>
                                    <Icon size={16} />
                                </div>
                                {!isCollapsed && <span className="text-xs font-semibold truncate">{item.label}</span>}
                            </Link>
                        );
                    })}
                </nav>

                <div className={clsx(
                    "border-t border-white/[0.08] space-y-3 bg-white/[0.01]",
                    isCollapsed ? "p-2.5 flex flex-col items-center" : "p-4"
                )}>
                    {!isCollapsed ? (
                        <>
                            <button
                                onClick={() => setIsThemeModalOpen(true)}
                                className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white transition-all border border-white/10 text-xs font-semibold shadow-sm"
                            >
                                <Palette size={14} className="text-indigo-400" />
                                <span>Theme Palette</span>
                            </button>

                            {/* GPS Desktop */}
                            <div className="flex flex-col gap-1">
                                <div className={`text-[11px] font-bold flex items-center gap-2 justify-center py-1.5 px-3 rounded-xl border backdrop-blur-md ${
                                    gpsStatus === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                                    gpsStatus === 'error' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                                    gpsStatus === 'server-error' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                                    'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                                }`}>
                                    <div className={`w-2 h-2 rounded-full ${gpsStatus === 'active' ? 'bg-emerald-400 animate-pulse' : gpsStatus.includes('error') ? 'bg-rose-400' : 'bg-yellow-400 animate-ping'}`}></div>
                                    <span>{gpsStatus === 'active' ? 'GPS Synced' : gpsStatus === 'error' ? 'GPS Denied' : gpsStatus === 'server-error' ? 'GPS Server Err' : 'GPS Syncing...'}</span>
                                </div>
                            </div>

                            <div className="p-3 rounded-xl cursor-pointer bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 transition-all shadow-sm group" onClick={() => setIsProfileOpen(true)}>
                                <div className="flex items-center gap-3">
                                    <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold text-white overflow-hidden shadow-md shrink-0">
                                        {user?.profilePicture ? (
                                            <img 
                                                src={user.profilePicture.startsWith('http') ? user.profilePicture : `${BASE_URL}${user.profilePicture.startsWith('/') ? '' : '/'}${user.profilePicture}`} 
                                                alt={user?.username} 
                                                className="w-full h-full object-cover absolute inset-0 z-10"
                                                onError={(e) => { e.target.style.display='none'; }}
                                            />
                                        ) : null}
                                        <span className="relative z-0">{user?.username?.substring(0, 2).toUpperCase()}</span>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-white truncate">{user?.fullName}</p>
                                        <p className="text-[10px] text-slate-400 truncate">{user?.designation || 'Staff'}</p>
                                    </div>
                                    <Notifications />
                                </div>
                            </div>
                            <button onClick={logout} className="w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-xl transition-all shadow-sm">
                                <LogOut size={14} /> <span>Sign Out</span>
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                onClick={() => setIsThemeModalOpen(true)}
                                title="Theme Palette"
                                className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-indigo-400 hover:text-indigo-300 transition-all border border-white/10"
                            >
                                <Palette size={16} />
                            </button>

                            <div
                                title={gpsStatus === 'active' ? 'GPS Synced' : gpsStatus === 'error' ? 'GPS Denied' : gpsStatus === 'server-error' ? 'GPS Server Err' : 'GPS Syncing...'}
                                className={`w-10 h-10 flex items-center justify-center rounded-xl border ${
                                    gpsStatus === 'active' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                                    gpsStatus.includes('error') ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                                    'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                                }`}
                            >
                                <MapPin size={15} />
                            </div>

                            <div
                                onClick={() => setIsProfileOpen(true)}
                                title={`${user?.fullName || 'Profile'} (${user?.designation || 'Staff'})`}
                                className="relative w-10 h-10 rounded-xl cursor-pointer bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold text-white overflow-hidden shadow-md border border-white/20"
                            >
                                {user?.profilePicture ? (
                                    <img 
                                        src={user.profilePicture.startsWith('http') ? user.profilePicture : `${BASE_URL}${user.profilePicture.startsWith('/') ? '' : '/'}${user.profilePicture}`} 
                                        alt={user?.username} 
                                        className="w-full h-full object-cover absolute inset-0 z-10"
                                        onError={(e) => { e.target.style.display='none'; }}
                                    />
                                ) : null}
                                <span className="relative z-0">{user?.username?.substring(0, 2).toUpperCase()}</span>
                            </div>

                            <button
                                onClick={logout}
                                title="Sign Out"
                                className="w-10 h-10 flex items-center justify-center text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-xl transition-all"
                            >
                                <LogOut size={16} />
                            </button>
                        </>
                    )}
                </div>
            </aside>

            {/* ═══════════════════════════════════════════
                MOBILE TOP BAR
            ═══════════════════════════════════════════ */}
            <div className="md:hidden fixed top-0 left-0 right-0 z-40 mobile-top-bar">
                <div className="px-4 py-3 flex justify-between items-center">
                    {/* Left: Avatar + Name */}
                    <div className="flex items-center gap-2.5" onClick={() => setIsProfileOpen(true)}>
                        <div className="relative w-9 h-9 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center text-xs font-bold shadow-lg text-white overflow-hidden border-2 border-white/20 shrink-0">
                            {user?.profilePicture ? (
                                <img 
                                    src={user.profilePicture.startsWith('http') ? user.profilePicture : `${BASE_URL}${user.profilePicture.startsWith('/') ? '' : '/'}${user.profilePicture}`} 
                                    alt={user?.username} 
                                    className="w-full h-full object-cover absolute inset-0 z-10"
                                    onError={(e) => { e.target.style.display='none'; }}
                                />
                            ) : null}
                            <span className="relative z-0">{user?.username?.substring(0, 2).toUpperCase()}</span>
                        </div>
                        <div className="flex flex-col min-w-0">
                            <span className="font-bold text-sm text-white leading-tight truncate">Hi, {user?.fullName?.split(' ')[0]} 👋</span>
                            <span className="text-[11px] text-slate-200 font-semibold leading-tight truncate">{user?.designation || 'Employee'}</span>
                        </div>
                    </div>

                    {/* Right: Status chips */}
                    <div className="flex items-center gap-2 shrink-0">
                        <button 
                            type="button"
                            onClick={() => setIsThemeModalOpen(true)} 
                            className="mobile-top-chip min-w-[44px] min-h-[44px] p-2"
                            aria-label="Change theme"
                        >
                            <Palette size={17} className="text-white" />
                        </button>
                        <div className="mobile-top-chip min-h-[44px] px-3">
                            <div className={`w-2 h-2 rounded-full ${gpsStatus === 'active' ? 'bg-emerald-400' : gpsStatus === 'error' ? 'bg-rose-400' : 'bg-amber-400 animate-pulse'}`}></div>
                            <span className="text-[11px] font-bold text-white">{gpsStatus === 'active' ? 'GPS' : '...'}</span>
                        </div>
                        <Notifications listenGlobalOpen />
                    </div>
                </div>
            </div>

            {/* ═══════════════════════════════════════════
                MOBILE BOTTOM NAVIGATION — Floating Liquid Glass Dock
            ═══════════════════════════════════════════ */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 px-3 pb-[calc(env(safe-area-inset-bottom,10px)+6px)] pointer-events-none">
                <div className="mobile-bottom-nav pointer-events-auto">
                    {mobileMainItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path;
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                className={clsx(
                                    "mobile-nav-item",
                                    isActive && "active"
                                )}
                            >
                                <div className="nav-icon">
                                    <Icon size={20} className={clsx(
                                        isActive ? "text-cyan-300" : "text-slate-200"
                                    )} />
                                </div>
                                <span className={clsx(
                                    "mobile-nav-label",
                                    isActive ? "text-white" : "text-slate-200/90"
                                )}>
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}

                    {/* More Button — opens overlay with remaining items */}
                    <button
                        type="button"
                        onClick={() => setIsMobileMenuOpen(true)}
                        className={clsx(
                            "mobile-nav-item",
                            isMobileMenuOpen && "active"
                        )}
                    >
                        <div className="nav-icon relative">
                            <MoreHorizontal size={20} className={isMobileMenuOpen ? "text-cyan-300" : "text-slate-200"} />
                            {unreadCount > 0 && (
                                <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-rose-500 border border-slate-950 animate-pulse" />
                            )}
                        </div>
                        <span className={clsx("mobile-nav-label", isMobileMenuOpen ? "text-white" : "text-slate-200/90")}>More</span>
                    </button>
                </div>
            </nav>

            {/* ═══════════════════════════════════════════
                MOBILE "MORE" MENU — Liquid Glass Slide-up Sheet
            ═══════════════════════════════════════════ */}
            {isMobileMenuOpen && (
                <div className="md:hidden fixed inset-0 z-[60]" onClick={() => setIsMobileMenuOpen(false)}>
                    {/* Backdrop */}
                    <div className="absolute inset-0 bg-black/65 backdrop-blur-md"></div>
                    
                    {/* Sheet */}
                    <div 
                        className="absolute bottom-0 left-0 right-0 liquid-glass-sheet backdrop-blur-3xl bg-[#0b132b]/88 border-t border-white/25 rounded-t-[2rem] overflow-hidden shadow-[0_-20px_50px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.32)] animate-fade-in-up"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Handle Bar */}
                        <div className="flex justify-center pt-3 pb-1">
                            <div className="w-12 h-1.5 bg-white/30 rounded-full"></div>
                        </div>

                        {/* Header */}
                        <div className="flex justify-between items-center px-6 py-3 border-b border-white/15">
                            <h3 className="text-sm font-extrabold text-white tracking-wide uppercase">Quick Access</h3>
                            <button 
                                type="button"
                                onClick={() => setIsMobileMenuOpen(false)} 
                                className="w-11 h-11 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-xl text-white transition-colors border border-white/20"
                                aria-label="Close menu"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Menu Items */}
                        <div className="px-4 py-3 space-y-2 max-h-[50dvh] overflow-y-auto custom-scrollbar">
                            {mobileMoreItems.map((item) => {
                                const Icon = item.icon;
                                const isActive = location.pathname === item.path;
                                return (
                                    <Link
                                        key={item.path}
                                        to={item.path}
                                        className={clsx(
                                            "flex items-center gap-3.5 px-4 py-2.5 min-h-[48px] rounded-2xl transition-all",
                                            isActive 
                                                ? "bg-gradient-to-r from-indigo-500/35 to-cyan-500/20 text-white border border-cyan-300/40 shadow-[0_0_20px_rgba(99,102,241,0.3)]" 
                                                : "text-slate-100 bg-white/[0.04] hover:bg-white/[0.1] border border-white/10"
                                        )}
                                    >
                                        <div className={clsx("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", isActive ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/30" : "bg-white/10 text-cyan-200")}>
                                            <Icon size={18} />
                                        </div>
                                        <span className="font-bold text-sm text-white">{item.label}</span>
                                    </Link>
                                );
                            })}

                            {/* Salary always in more */}
                            {!mobileMoreItems.find(i => i.path === '/employee/salary') && (
                                <Link
                                    to="/employee/salary"
                                    className={clsx(
                                        "flex items-center gap-3.5 px-4 py-2.5 min-h-[48px] rounded-2xl transition-all",
                                        location.pathname === '/employee/salary' 
                                            ? "bg-gradient-to-r from-indigo-500/35 to-cyan-500/20 text-white border border-cyan-300/40 shadow-[0_0_20px_rgba(99,102,241,0.3)]" 
                                            : "text-slate-100 bg-white/[0.04] hover:bg-white/[0.1] border border-white/10"
                                    )}
                                >
                                    <div className={clsx("w-9 h-9 rounded-xl flex items-center justify-center shrink-0", location.pathname === '/employee/salary' ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/30" : "bg-white/10 text-cyan-200")}>
                                        <IndianRupee size={18} />
                                    </div>
                                    <span className="font-bold text-sm text-white">My Salary</span>
                                </Link>
                            )}
                        </div>

                        {/* Actions */}
                        <div className="px-4 pb-5 pt-2.5 space-y-2 border-t border-white/15 mt-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsMobileMenuOpen(false);
                                    setTimeout(() => window.dispatchEvent(new Event('spit:open-notifications')), 50);
                                }}
                                className="w-full flex items-center justify-between px-4 py-2.5 min-h-[48px] rounded-2xl text-white bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 transition-all text-sm font-bold"
                            >
                                <div className="flex items-center gap-3.5">
                                    <div className="w-9 h-9 rounded-xl bg-indigo-500/30 flex items-center justify-center text-cyan-200 shrink-0">
                                        <Bell size={17} />
                                    </div>
                                    <span>Notifications</span>
                                </div>
                                {unreadCount > 0 && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-xs font-black">
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </button>
                            {!(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsMobileMenuOpen(false);
                                        window.dispatchEvent(new Event('spit:open-install-prompt'));
                                    }}
                                    className="w-full flex items-center gap-3.5 px-4 py-2.5 min-h-[48px] rounded-2xl text-cyan-200 hover:text-white bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 transition-all text-sm font-bold"
                                >
                                    <div className="w-9 h-9 rounded-xl bg-cyan-500/25 flex items-center justify-center text-cyan-200 shrink-0">
                                        <Download size={17} />
                                    </div>
                                    <span>Install Mobile App</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => { setIsThemeModalOpen(true); setIsMobileMenuOpen(false); }}
                                className="w-full flex items-center gap-3.5 px-4 py-2.5 min-h-[48px] rounded-2xl text-slate-100 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 transition-all text-sm font-bold"
                            >
                                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-indigo-300 shrink-0">
                                    <Palette size={17} />
                                </div>
                                <span>Change Theme</span>
                            </button>
                            <button
                                type="button"
                                onClick={logout}
                                className="w-full flex items-center gap-3.5 px-4 py-2.5 min-h-[48px] rounded-2xl text-rose-200 hover:text-white bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 transition-all text-sm font-bold"
                            >
                                <div className="w-9 h-9 rounded-xl bg-rose-500/25 flex items-center justify-center text-rose-300 shrink-0">
                                    <LogOut size={17} />
                                </div>
                                <span>Sign Out</span>
                            </button>
                        </div>

                        {/* Safe area spacer */}
                        <div className="h-[env(safe-area-inset-bottom,0px)]"></div>
                    </div>
                </div>
            )}

            {/* ═══════════════════════════════════════════
                MAIN CONTENT (BOUNDED & RESPONSIVE)
            ═══════════════════════════════════════════ */}
            <main className="flex-1 min-w-0 overflow-y-auto pt-[calc(4.75rem+env(safe-area-inset-top,0px))] pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:pt-6 md:pb-6 px-3 sm:px-4 md:px-6">
                <div className="min-h-full max-w-7xl mx-auto animate-fade-in-up transition-colors duration-500">
                    <Outlet context={{ currentTheme }} />
                </div>
            </main>

            <EmployeeProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
            <ThemeSelectionModal
                isOpen={isThemeModalOpen}
                onClose={() => setIsThemeModalOpen(false)}
                currentTheme={currentTheme}
                onSelectTheme={handleThemeSelect}
            />

            {/* Location Permission Modal */}
            {gpsStatus === 'error' && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
                    <div className="glass-card p-8 max-w-md w-full text-center space-y-6 border-red-500/30">
                        <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto text-red-400">
                            <MapPin size={32} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-white mb-2">Location Access Required</h2>
                            <p className="text-gray-300">
                                To proceed, you must allow location access. This is required for work tracking and attendance.
                            </p>
                            <p className="text-sm text-gray-500 mt-4">
                                Please check your browser address bar and set Location to <strong>Allow</strong>. Then refresh.
                            </p>
                        </div>
                        <button onClick={() => window.location.reload()} className="glass-button w-full bg-red-500/20 hover:bg-red-500/30 text-red-400 border-red-500/50">
                            I have enabled it, Refresh Page
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmployeeLayout;
