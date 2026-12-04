import { useState, useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
    LayoutDashboard, Users, UserCheck, CheckSquare, Package, 
    FileText, LogOut, Menu, X, IndianRupee, Activity, 
    MapPin, Palette, Key, Shield, Bell, ChevronRight, 
    Settings, Zap, Globe, Sparkles, Clock, Calendar,
    ChevronLeft, PanelLeftClose, PanelLeftOpen, FileSpreadsheet, AlarmClock
} from 'lucide-react';
import clsx from 'clsx';
import ThemeSelectionModal, { ADMIN_THEMES } from '../components/ui/ThemeSelectionModal';
import Notifications from '../components/ui/Notifications';

const AdminLayout = () => {
    const { logout, user } = useAuth();
    const location = useLocation();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false); // Mobile drawer
    const [isCollapsed, setIsCollapsed] = useState(() => {
        return localStorage.getItem('adminSidebarCollapsed') === 'true';
    });
    const [scrolled, setScrolled] = useState(false);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [unreadCount, setUnreadCount] = useState(0);

    useEffect(() => {
        const onUnread = (e) => setUnreadCount(Number(e.detail || 0));
        window.addEventListener('spit:unread-count', onUnread);
        return () => window.removeEventListener('spit:unread-count', onUnread);
    }, []);

    // Admin Theme State
    const [adminTheme, setAdminTheme] = useState(localStorage.getItem('adminTheme') || 'neon');
    const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 15);
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Auto-hide mobile menu drawer on any route change
    useEffect(() => {
        setIsSidebarOpen(false);
    }, [location.pathname]);

    // Live clock update
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const toggleSidebarCollapse = () => {
        setIsCollapsed(prev => {
            const next = !prev;
            localStorage.setItem('adminSidebarCollapsed', String(next));
            return next;
        });
    };

    const handleThemeSelect = (themeId) => {
        setAdminTheme(themeId);
        localStorage.setItem('adminTheme', themeId);
    };

    const getThemeStyles = () => {
        switch (adminTheme) {
            case 'royal': return { bg: 'bg-[#030712]', card: 'card-admin-royal', text: 'text-white', accent: 'text-amber-400', border: 'border-amber-500/20' };
            case 'hud': return { bg: 'bg-[#020617]', card: 'card-admin-hud', text: 'text-cyan-50', accent: 'text-cyan-400', border: 'border-cyan-500/20' };
            case 'mars': return { bg: 'bg-[#0c0806]', card: 'card-admin-mars', text: 'text-orange-50', accent: 'text-orange-500', border: 'border-orange-500/20' };
            default: return { bg: 'bg-[#030714]', card: 'card-admin-neon', text: 'text-white', accent: 'text-indigo-400', border: 'border-indigo-500/20' };
        }
    };

    const themeParams = getThemeStyles();

    const menuItems = [
        { group: 'Core Overview', items: [
            { path: '/admin', icon: LayoutDashboard, label: 'Dashboard' },
            { path: '/admin/users', icon: Users, label: 'Team & Resources' },
        ]},
        { group: 'Operations', items: [
            { path: '/admin/attendance', icon: UserCheck, label: 'Attendance' },
            { path: '/admin/tasks', icon: CheckSquare, label: 'Task Console' },
            { path: '/admin/reminders', icon: AlarmClock, label: 'Reminders' },
            { path: '/admin/payroll', icon: IndianRupee, label: 'Payroll' },
        ]},
        { group: 'Logistics & Fleet', items: [
            { path: '/admin/resources', icon: Package, label: 'Resources & Material' },
            { path: '/admin/quotations', icon: FileSpreadsheet, label: 'Quotations' },
            { path: '/admin/tracking', icon: Activity, label: 'Tracking' },
            { path: '/admin/live-tracking', icon: MapPin, label: 'Geofencing' },
        ]},
        { group: 'Security & Vault', items: [
            { path: '/admin/password-manager', icon: Key, label: 'Key Vault' },
            { path: '/admin/work-details', icon: FileText, label: 'Work Archive' },
        ]}
    ];

    const currentTitle = location.pathname === '/admin' ? 'Dashboard Overview' : 
        location.pathname.split('/').pop().replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

    return (
        <div className={`min-h-screen flex ${themeParams.bg} text-slate-100 font-sans relative overflow-x-hidden transition-colors duration-700 selection:bg-indigo-500/30`}>
            {/* ══════════════════════════════════════════════════
               AMBIENT GLASS LIGHTING MESH (Behind the glass panels)
            ══════════════════════════════════════════════════ */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
                <div className="absolute top-[-12%] left-[-8%] w-[550px] h-[550px] bg-indigo-600/20 rounded-full blur-[140px] animate-float-slow"></div>
                <div className="absolute top-[35%] right-[-10%] w-[500px] h-[500px] bg-cyan-500/15 rounded-full blur-[150px] animate-pulse-slow"></div>
                <div className="absolute bottom-[-15%] left-[20%] w-[600px] h-[600px] bg-purple-600/15 rounded-full blur-[160px] animate-float"></div>
                <div className="absolute top-[70%] right-[30%] w-[400px] h-[400px] bg-rose-500/10 rounded-full blur-[130px]"></div>
                <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:32px_32px] opacity-40"></div>
            </div>

            {/* ══════════════════════════════════════════════════
               FROSTED GLASS SIDEBAR (COLLAPSIBLE)
            ══════════════════════════════════════════════════ */}
            <aside className={clsx(
                "fixed inset-y-0 left-0 z-50 w-[82vw] max-w-[300px] lg:w-auto flex flex-col transition-all duration-300 ease-in-out",
                "liquid-glass-sheet lg:bg-slate-950/70 backdrop-blur-3xl border-r border-white/20 lg:border-white/10 shadow-[8px_0_36px_rgba(0,0,0,0.55)]",
                // Mobile open/close (hidden by default until 3-line click)
                isSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
                // Desktop collapse width
                isCollapsed ? "lg:w-20" : "lg:w-72"
            )}>
                {/* Brand Header & Toggle Button */}
                <div className={clsx(
                    "p-4 pb-4 flex items-center border-b border-white/[0.08]",
                    isCollapsed ? "justify-center" : "justify-between"
                )}>
                    {/* Brand Logo & Name */}
                    <div className="flex items-center gap-3 group cursor-pointer overflow-hidden">
                        <div 
                            onClick={isCollapsed ? toggleSidebarCollapse : undefined}
                            className="relative w-11 h-11 rounded-2xl flex items-center justify-center bg-gradient-to-br from-white/10 to-white/[0.02] border border-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.3)] group-hover:border-indigo-400/50 transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(99,102,241,0.3)] shrink-0"
                            title={isCollapsed ? "Click to expand sidebar" : undefined}
                        >
                            <img src="/logo.png" alt="Logo" className="w-7 h-7 object-contain group-hover:scale-110 transition-transform duration-300" />
                            <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-slate-950 animate-pulse"></div>
                        </div>

                        {!isCollapsed && (
                            <div className="transition-opacity duration-300 min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <h2 className="text-base font-black tracking-tight text-white truncate">SP <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-cyan-400">SYSTEMS</span></h2>
                                    <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">PRO</span>
                                </div>
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 truncate">Enterprise</p>
                            </div>
                        )}
                    </div>

                    {/* Desktop Collapse / Expand Toggle Button */}
                    {!isCollapsed && (
                        <button 
                            onClick={toggleSidebarCollapse}
                            className="hidden lg:flex w-10 h-10 items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/10 active:scale-95 border border-white/10 text-slate-400 hover:text-white transition-all shadow-sm shrink-0"
                            title="Collapse Sidebar"
                            aria-label="Collapse Sidebar"
                        >
                            <PanelLeftClose size={17} />
                        </button>
                    )}

                    {/* Mobile Close Button */}
                    <button 
                        onClick={() => setIsSidebarOpen(false)}
                        className="lg:hidden w-11 h-11 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                        aria-label="Close Navigation Menu"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Desktop Mini Header Expand Pill when collapsed */}
                {isCollapsed && (
                    <div className="hidden lg:flex justify-center py-2 border-b border-white/[0.06]">
                        <button
                            onClick={toggleSidebarCollapse}
                            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-indigo-500/20 text-slate-400 hover:text-indigo-300 border border-white/10 transition-all"
                            title="Expand Sidebar"
                        >
                            <PanelLeftOpen size={16} />
                        </button>
                    </div>
                )}

                {/* Nav Menu */}
                <nav className="flex-1 overflow-y-auto px-3 py-5 custom-scrollbar space-y-5">
                    {menuItems.map((group, idx) => (
                        <div key={idx} className="space-y-1">
                            {!isCollapsed ? (
                                <div className="px-3 mb-1.5 flex items-center justify-between">
                                    <h3 className="text-[9px] font-extrabold uppercase tracking-[0.25em] text-slate-400">{group.group}</h3>
                                    <div className="h-[1px] flex-1 ml-3 bg-gradient-to-r from-white/10 to-transparent"></div>
                                </div>
                            ) : (
                                <div className="h-[1px] w-6 mx-auto my-2 bg-white/10"></div>
                            )}

                            {group.items.map((item) => {
                                const Icon = item.icon;
                                const isActive = location.pathname === item.path;
                                return (
                                    <Link
                                        key={item.path}
                                        to={item.path}
                                        onClick={() => setIsSidebarOpen(false)}
                                        title={isCollapsed ? item.label : undefined}
                                        className={clsx(
                                            "flex items-center rounded-xl transition-all duration-300 group relative",
                                            isCollapsed 
                                                ? "justify-center p-2.5 my-1" 
                                                : "justify-between px-3 py-2",
                                            isActive 
                                                ? "bg-gradient-to-r from-indigo-500/25 via-purple-500/15 to-white/[0.02] text-white border border-indigo-400/30 shadow-[0_0_24px_rgba(99,102,241,0.2),inset_0_1px_1px_rgba(255,255,255,0.2)]" 
                                                : "text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent hover:border-white/10"
                                        )}
                                    >
                                        <div className={clsx(
                                            "flex items-center gap-3 relative z-10",
                                            isCollapsed && "justify-center"
                                        )}>
                                            <div className={clsx(
                                                "w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-300 shrink-0",
                                                isActive 
                                                    ? "bg-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.5)]" 
                                                    : "bg-white/[0.04] text-slate-400 group-hover:text-indigo-300 group-hover:bg-white/[0.08]"
                                            )}>
                                                <Icon size={16} />
                                            </div>
                                            {!isCollapsed && (
                                                <span className="text-xs font-bold tracking-tight truncate">{item.label}</span>
                                            )}
                                        </div>

                                        {!isCollapsed && isActive && (
                                            <div className="flex items-center gap-1.5 relative z-10">
                                                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse"></div>
                                                <ChevronRight size={14} className="text-indigo-400" />
                                            </div>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* Footer User Info & Actions */}
                <div className="p-3 border-t border-white/[0.08] space-y-2.5 bg-white/[0.01]">
                    {!isCollapsed ? (
                        <>
                            {/* Mobile-only Notifications quick button inside menu drawer */}
                            <button
                                type="button"
                                onClick={() => {
                                    setIsSidebarOpen(false);
                                    setTimeout(() => window.dispatchEvent(new Event('spit:open-notifications')), 50);
                                }}
                                className="lg:hidden w-full flex items-center justify-between py-2.5 px-3 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-white border border-indigo-400/35 text-xs font-bold transition-all"
                            >
                                <span className="flex items-center gap-2">
                                    <Bell size={14} className="text-cyan-300" />
                                    Notifications
                                </span>
                                {unreadCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </button>

                            <div className="glass-card bg-white/[0.03] p-2.5 rounded-2xl border-white/10 hover:border-indigo-500/30 transition-all duration-300 group">
                                <div className="flex items-center gap-2.5">
                                    <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 p-[1.5px] shadow-lg shadow-indigo-500/25 shrink-0">
                                        {user?.profilePicture ? (
                                            <img 
                                                src={user.profilePicture.startsWith('http') ? user.profilePicture : `http://localhost:5000${user.profilePicture.startsWith('/') ? '' : '/'}${user.profilePicture}`} 
                                                alt={user?.username} 
                                                className="w-full h-full object-cover rounded-xl relative z-10"
                                            />
                                        ) : (
                                            <div className="w-full h-full bg-slate-900 flex items-center justify-center rounded-xl text-white font-black text-xs">
                                                {user?.username?.substring(0, 2).toUpperCase() || 'AD'}
                                            </div>
                                        )}
                                        <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-slate-950 z-20"></div>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-bold text-white truncate">{user?.fullName || 'Administrator'}</p>
                                        <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
                                            {user?.role || 'System Admin'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-2">
                                <button 
                                    onClick={() => { setIsSidebarOpen(false); setIsThemeModalOpen(true); }} 
                                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white transition-all border border-white/10 text-xs font-semibold shadow-sm"
                                    title="Theme Customizer"
                                >
                                    <Palette size={13} className="text-indigo-400" />
                                    <span>Theme</span>
                                </button>
                                <button 
                                    onClick={() => { setIsSidebarOpen(false); logout(); }} 
                                    className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 transition-all border border-rose-500/20 text-xs font-semibold shadow-sm"
                                    title="Sign Out"
                                >
                                    <LogOut size={13} />
                                    <span>Logout</span>
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center gap-2">
                            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 p-[1.5px] shadow-lg shadow-indigo-500/25">
                                <div className="w-full h-full bg-slate-900 flex items-center justify-center rounded-xl text-white font-black text-xs">
                                    {user?.username?.substring(0, 2).toUpperCase() || 'AD'}
                                </div>
                                <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-slate-950 z-20"></div>
                            </div>
                            <button 
                                onClick={() => setIsThemeModalOpen(true)}
                                className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all"
                                title="Theme"
                            >
                                <Palette size={14} className="text-indigo-400" />
                            </button>
                            <button 
                                onClick={logout}
                                className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 transition-all"
                                title="Logout"
                            >
                                <LogOut size={14} />
                            </button>
                        </div>
                    )}
                </div>
            </aside>

            {/* ══════════════════════════════════════════════════
               MAIN CONTENT CANVAS (ADAPTIVE MARGIN & CONTAINER)
            ══════════════════════════════════════════════════ */}
            <main className={clsx(
                "flex-1 flex flex-col min-h-screen min-h-[100dvh] relative z-10 px-3 sm:px-5 lg:px-7 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] lg:py-7 transition-all duration-400 ease-in-out",
                isCollapsed ? "lg:ml-20" : "lg:ml-72"
            )}>
                {/* Floating Glassmorphic Topbar */}
                <header className={clsx(
                    "sticky top-3 z-40 mb-6 flex items-center justify-between px-4 sm:px-6 py-3 rounded-2xl transition-all duration-500 w-full max-w-7xl mx-auto",
                    "backdrop-blur-2xl bg-slate-900/60 border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_1px_rgba(255,255,255,0.15)]",
                    scrolled && "bg-slate-950/80 border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.55)]"
                )}>
                    {/* Left: Mobile Toggle / Desktop Collapse Toggle & Page Header */}
                    <div className="flex items-center gap-3 min-w-0">
                        {/* Mobile Drawer Trigger (44x44px touch target) */}
                        <button 
                            onClick={() => setIsSidebarOpen(true)} 
                            className="lg:hidden w-11 h-11 flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/10 active:scale-95 border border-white/10 text-white transition-colors shrink-0"
                            title="Open Menu"
                            aria-label="Open Navigation Menu"
                        >
                            <Menu size={20} />
                        </button>

                        {/* Desktop Sidebar Toggle Button */}
                        <button 
                            onClick={toggleSidebarCollapse}
                            className="hidden lg:flex w-10 h-10 items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/10 active:scale-95 border border-white/10 text-slate-300 hover:text-white transition-colors shrink-0"
                            title={isCollapsed ? "Expand Sidebar (Ctrl+B)" : "Collapse Sidebar"}
                            aria-label="Toggle Sidebar"
                        >
                            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                        </button>

                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="text-base sm:text-lg lg:text-xl font-extrabold text-white tracking-tight truncate">
                                    {currentTitle}
                                </h1>
                                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1.5 animate-pulse"></span>
                                    Live
                                </span>
                            </div>
                            <div className="hidden md:flex items-center gap-3 text-[11px] font-medium text-slate-400 mt-0.5">
                                <span className="flex items-center gap-1">
                                    <Globe size={11} className="text-indigo-400" /> Multi-region Active
                                </span>
                                <span className="text-slate-600">•</span>
                                <span className="flex items-center gap-1">
                                    <Shield size={11} className="text-emerald-400" /> End-to-End Encrypted
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Right: Live Clock, Status Chip & Quick Actions */}
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        {/* Live Date / Clock Chip */}
                        <div className="hidden xl:flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-medium text-slate-300">
                            <Calendar size={13} className="text-indigo-400" />
                            <span>{currentTime.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                            <span className="text-slate-600">|</span>
                            <Clock size={13} className="text-cyan-400" />
                            <span className="font-mono text-white font-semibold">
                                {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                        </div>

                        {/* Performance Metric Badge */}
                        <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs font-bold text-indigo-300">
                            <Zap size={14} className="text-amber-400 fill-amber-400" />
                            <span>99.8% System Health</span>
                        </div>

                        {/* Theme Button (44x44px accessible touch target) */}
                        <button
                            onClick={() => setIsThemeModalOpen(true)}
                            className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-95 border border-white/10 text-slate-300 hover:text-white transition-all shadow-sm"
                            title="Theme Settings"
                            aria-label="Theme Settings"
                        >
                            <Palette size={17} />
                        </button>

                        {/* Live Notifications Dropdown */}
                        <Notifications listenGlobalOpen />
                    </div>
                </header>

                {/* Main Render Slot (Bounded max width for ultra-wide displays) */}
                <div className="flex-1 w-full max-w-7xl mx-auto animate-fade-in transition-all">
                    <Outlet context={{ adminTheme, themeParams }} />
                </div>
            </main>

            {/* Modals & Overlays */}
            <ThemeSelectionModal
                isOpen={isThemeModalOpen}
                onClose={() => setIsThemeModalOpen(false)}
                currentTheme={adminTheme}
                onSelectTheme={handleThemeSelect}
                themes={ADMIN_THEMES}
            />

            {/* Mobile Sidebar Backdrop Overlay */}
            {isSidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/70 backdrop-blur-md z-[45] lg:hidden animate-fade-in" 
                    onClick={() => setIsSidebarOpen(false)}
                ></div>
            )}
        </div>
    );
};

export default AdminLayout;
