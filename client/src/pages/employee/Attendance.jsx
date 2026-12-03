import { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../api/axios';
import {
    Clock, CheckCircle, XCircle, AlertCircle,
    ChevronRight, Umbrella, CalendarDays, Smartphone, ShieldCheck,
    LogOut, Hourglass, Coffee, Activity, Fingerprint, Lock,
    PowerOff, Timer, ArrowRight, BarChart3, Award, MapPin,
    Navigation, ExternalLink, Sparkles, Radio
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const EmployeeAttendance = () => {
    const [activeTab, setActiveTab] = useState('terminal');
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [todayRecord, setTodayRecord] = useState(null);
    const [history, setHistory] = useState([]);
    const [holidays, setHolidays] = useState([]);
    const [zones, setZones] = useState([]);
    const [currentTime, setCurrentTime] = useState(new Date());

    // Live GPS State
    const [gpsPreview, setGpsPreview] = useState({
        status: 'checking', // 'checking' | 'ready' | 'denied'
        latitude: null,
        longitude: null,
        accuracy: null,
        address: '',
        error: ''
    });
    const [manualFallbackPrompt, setManualFallbackPrompt] = useState(null); // { mode: 'checkin' | 'checkout', msg }
    const [statusBanner, setStatusBanner] = useState(null);

    // Request Forms
    const [showHalfDayForm, setShowHalfDayForm] = useState(false);
    const [halfDayForm, setHalfDayForm] = useState({ reason: '', type: 'First Half', file: null });
    const [showLeaveForm, setShowLeaveForm] = useState(false);
    const [leaveForm, setLeaveForm] = useState({ reason: '', file: null });

    // Forgotten Check-out
    const [forgotRecord, setForgotRecord] = useState(null);
    const [forgotCheckOutTime, setForgotCheckOutTime] = useState('');
    const [overtimeMinutes, setOvertimeMinutes] = useState(0);
    const [forgotReason, setForgotReason] = useState('');
    const watchIdRef = useRef(null);

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        fetchData();
        initGpsLock();
        return () => {
            clearInterval(timer);
            if (watchIdRef.current !== null && navigator.geolocation) {
                navigator.geolocation.clearWatch(watchIdRef.current);
            }
        };
    }, []);

    // Poll every 15 seconds for status updates
    useEffect(() => {
        const poller = setInterval(() => fetchData(true), 15000);
        return () => clearInterval(poller);
    }, []);

    const reverseGeocodeWithTimeout = async (lat, lng) => {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2500);
            const res = await fetch(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
                { signal: controller.signal }
            );
            clearTimeout(timer);
            const data = await res.json();
            return data?.display_name || '';
        } catch {
            return '';
        }
    };

    const initGpsLock = () => {
        if (!navigator.geolocation) {
            setGpsPreview({
                status: 'denied',
                latitude: null,
                longitude: null,
                accuracy: null,
                address: '',
                error: 'Geolocation is not supported by your browser.'
            });
            return;
        }
        setGpsPreview(prev => ({ ...prev, status: 'checking', error: '' }));
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude, longitude, accuracy } = pos.coords;
                setGpsPreview({
                    status: 'ready',
                    latitude,
                    longitude,
                    accuracy: Math.round(accuracy),
                    address: 'Resolving location...',
                    error: ''
                });
                const addr = await reverseGeocodeWithTimeout(latitude, longitude);
                setGpsPreview(prev => ({
                    ...prev,
                    address: addr || `GPS (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`
                }));
            },
            (err) => {
                setGpsPreview({
                    status: 'denied',
                    latitude: null,
                    longitude: null,
                    accuracy: null,
                    address: '',
                    error: err.message || 'Location permission denied. Enable GPS for instant check-in.'
                });
            },
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
        );
    };

    const captureCurrentGps = () =>
        new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                return reject(new Error('Geolocation not supported'));
            }
            navigator.geolocation.getCurrentPosition(
                async (pos) => {
                    const { latitude, longitude, accuracy } = pos.coords;
                    const addr = await reverseGeocodeWithTimeout(latitude, longitude);
                    const payload = {
                        latitude,
                        longitude,
                        accuracy: Math.round(accuracy),
                        address: addr || gpsPreview.address || `GPS (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`,
                        location: `https://www.google.com/maps?q=${latitude},${longitude}`
                    };
                    setGpsPreview({
                        status: 'ready',
                        latitude,
                        longitude,
                        accuracy: payload.accuracy,
                        address: payload.address,
                        error: ''
                    });
                    resolve(payload);
                },
                (err) => reject(err),
                { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
            );
        });

    const fetchData = async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const [attendanceRes, holidaysRes, zoneRes] = await Promise.all([
                api.get('/api/attendance/me'),
                api.get('/api/holidays'),
                api.get('/api/attendance/geofence').catch(() => ({ data: [] }))
            ]);
            setHistory(attendanceRes.data || []);
            setHolidays(holidaysRes.data || []);
            setZones(zoneRes.data || []);

            const today = new Date().toDateString();
            const list = attendanceRes.data || [];
            let record = list.find(a => new Date(a.date).toDateString() === today);
            if (!record) {
                // Fallback: if an active open check-in exists from today's IST window
                const nowMs = Date.now();
                record = list.find(a =>
                    a.checkIn?.time &&
                    (nowMs - new Date(a.checkIn.time).getTime()) < 24 * 60 * 60 * 1000 &&
                    a.checkOut?.status !== 'Approved'
                );
            }
            setTodayRecord(record || null);

            const forgot = (attendanceRes.data || []).find(a => a.forgotCheckOut === true);
            setForgotRecord(forgot || null);
        } catch (err) {
            console.error(err);
        } finally {
            if (!silent) setLoading(false);
        }
    };

    const showToastBanner = (msg, type = 'success') => {
        setStatusBanner({ msg, type });
        setTimeout(() => setStatusBanner(null), 4500);
    };

    const handleCheckInRequest = async (manualRequest = false) => {
        try {
            setActionLoading(true);
            setManualFallbackPrompt(null);
            let gpsData = {};
            if (!manualRequest) {
                try {
                    gpsData = await captureCurrentGps();
                } catch (gpsErr) {
                    setGpsPreview(prev => ({ ...prev, status: 'denied', error: gpsErr.message }));
                    setManualFallbackPrompt({
                        mode: 'checkin',
                        msg: 'GPS location could not be captured. Enable Location permission for instant check-in, or submit a manual request for Admin approval.'
                    });
                    setActionLoading(false);
                    return;
                }
            } else {
                gpsData = {
                    location: gpsPreview.latitude ? `https://www.google.com/maps?q=${gpsPreview.latitude},${gpsPreview.longitude}` : 'Manual Check-in',
                    latitude: gpsPreview.latitude,
                    longitude: gpsPreview.longitude,
                    accuracy: gpsPreview.accuracy,
                    address: gpsPreview.address || 'Manual Request (No/Outside GPS)',
                    manualRequest: true
                };
            }

            const res = await api.post('/api/attendance/check-in', {
                ...gpsData,
                remarks: manualRequest ? 'Manual Portal Check-In' : 'GPS Verified Check-In'
            });

            await fetchData(true);
            if (res.data?.autoApproved) {
                showToastBanner('Checked In with Valid GPS! Working timer started immediately.', 'success');
            } else {
                showToastBanner('Check-In sent for Admin Approval.', 'info');
            }
        } catch (err) {
            const data = err.response?.data;
            if (data?.requiresManualApproval) {
                setManualFallbackPrompt({
                    mode: 'checkin',
                    msg: data.msg
                });
            } else {
                alert(data?.msg || 'Check-In Error');
            }
        } finally {
            setActionLoading(false);
        }
    };

    const handleCheckOutRequest = async (manualRequest = false) => {
        try {
            setActionLoading(true);
            setManualFallbackPrompt(null);
            let gpsData = {};
            try {
                gpsData = await captureCurrentGps();
            } catch {
                gpsData = {
                    location: gpsPreview.latitude ? `https://www.google.com/maps?q=${gpsPreview.latitude},${gpsPreview.longitude}` : 'Manual Check-Out',
                    latitude: gpsPreview.latitude,
                    longitude: gpsPreview.longitude,
                    accuracy: gpsPreview.accuracy,
                    address: gpsPreview.address || 'Location unavailable',
                    manualRequest: true
                };
            }

            const res = await api.post('/api/attendance/check-out', {
                ...gpsData,
                manualRequest: Boolean(manualRequest),
                remarks: manualRequest ? 'Manual Portal Check-Out' : 'GPS Check-Out'
            });

            await fetchData(true);
            if (res.data?.autoApproved) {
                showToastBanner(res.data?.locationMessage || 'Checked Out successfully with Verified Location!', 'success');
            } else {
                showToastBanner(res.data?.locationMessage || 'Outside office before working hours — Check-Out sent to Admin for approval.', 'info');
            }
        } catch (err) {
            const data = err.response?.data;
            alert(data?.msg || 'Checkout Error');
        } finally {
            setActionLoading(false);
        }
    };

    const handleHalfDaySubmit = async (e) => {
        e.preventDefault();
        try {
            const fd = new FormData();
            fd.append('reason', halfDayForm.reason);
            fd.append('type', halfDayForm.type);
            if (halfDayForm.file) fd.append('attachment', halfDayForm.file);
            await api.post('/api/attendance/half-day', fd);
            setShowHalfDayForm(false);
            fetchData();
        } catch { alert('Request Failed'); }
    };

    const handleLeaveSubmit = async (e) => {
        e.preventDefault();
        try {
            const fd = new FormData();
            fd.append('reason', leaveForm.reason);
            if (leaveForm.file) fd.append('attachment', leaveForm.file);
            await api.post('/api/attendance/leave', fd);
            setShowLeaveForm(false);
            fetchData();
        } catch { alert('Request Failed'); }
    };

    const handleForgotSubmit = async (e) => {
        e.preventDefault();
        try {
            const baseDate = new Date(forgotRecord.date).toDateString();
            await api.post(`/api/attendance/forgot-checkout/${forgotRecord._id}`, {
                checkOutTime: `${baseDate} ${forgotCheckOutTime}`,
                overtimeMinutes: Number(overtimeMinutes),
                reason: forgotReason
            });
            fetchData();
        } catch { alert('Failed to submit missing checkout'); }
    };

    // Format HH:MM:SS from seconds
    const splitHMS = (totalSecs) => {
        const safe = Math.max(0, Math.floor(totalSecs || 0));
        const hrs = Math.floor(safe / 3600);
        const mins = Math.floor((safe % 3600) / 60);
        const secs = safe % 60;
        return {
            hrs: String(hrs).padStart(2, '0'),
            mins: String(mins).padStart(2, '0'),
            secs: String(secs).padStart(2, '0'),
            rawHours: hrs,
            rawMinutes: mins,
            rawSeconds: secs,
            totalSeconds: safe
        };
    };

    const formatFullDuration = (record) => {
        const secs = record?.durationSeconds || ((record?.duration || 0) * 60);
        if (!secs) return '--';
        const { rawHours, rawMinutes, rawSeconds } = splitHMS(secs);
        return `${rawHours}h ${String(rawMinutes).padStart(2, '0')}m ${String(rawSeconds).padStart(2, '0')}s`;
    };

    // Live Working Seconds calculation (ticks every second when On Duty)
    const liveElapsedSeconds = useMemo(() => {
        if (!todayRecord?.checkIn?.time) return 0;
        if (todayRecord?.checkIn?.status === 'Approved' && todayRecord?.checkOut?.status === 'Approved') {
            return todayRecord.durationSeconds || ((todayRecord.duration || 0) * 60);
        }
        if (todayRecord?.checkIn?.status === 'Approved') {
            return Math.max(0, Math.floor((currentTime.getTime() - new Date(todayRecord.checkIn.time).getTime()) / 1000));
        }
        return 0;
    }, [todayRecord, currentTime]);

    const liveHMS = splitHMS(liveElapsedSeconds);
    const shiftProgressPct = Math.min(100, (liveElapsedSeconds / (8 * 3600)) * 100);
    const isOvertimeLive = liveElapsedSeconds > 8 * 3600;

    // Nearest configured zone helper
    const nearestZoneInfo = useMemo(() => {
        if (!gpsPreview.latitude || !zones.length) return null;
        const toRad = (d) => (d * Math.PI) / 180;
        let best = null;
        let bestDist = Infinity;
        zones.filter(z => z.isActive).forEach(z => {
            const R = 6371000;
            const dLat = toRad(z.latitude - gpsPreview.latitude);
            const dLon = toRad(z.longitude - gpsPreview.longitude);
            const a = Math.sin(dLat / 2) ** 2 +
                Math.cos(toRad(gpsPreview.latitude)) * Math.cos(toRad(z.latitude)) * Math.sin(dLon / 2) ** 2;
            const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            if (dist < bestDist) {
                bestDist = dist;
                best = z;
            }
        });
        if (!best) return null;
        return {
            name: best.name,
            distanceMeters: Math.round(bestDist),
            radiusMeters: best.radiusMeters || 200,
            inside: bestDist <= (best.radiusMeters || 200),
            strictMode: best.strictMode
        };
    }, [gpsPreview.latitude, gpsPreview.longitude, zones]);

    const getStatusDisplay = () => {
        if (!todayRecord) {
            return {
                text: 'Ready to Start',
                emoji: '📍',
                action: 'checkin',
                gradient: 'from-slate-800 via-indigo-950 to-slate-900',
                icon: PowerOff,
                desc: 'Valid GPS location gives instant check-in without waiting for Admin approval.'
            };
        }
        const { checkIn, checkOut, halfDay, leave, status } = todayRecord;

        if (leave?.status === 'Approved') {
            return { text: 'On Leave', emoji: '🌴', action: 'done', gradient: 'from-amber-500/80 via-orange-600/80 to-rose-700/80', icon: Umbrella, desc: 'Leave approved for today.' };
        }

        if (checkIn?.status === 'Approved') {
            if (checkOut?.status === 'Pending') {
                return { text: 'Checkout Pending', emoji: '🕐', action: 'wait', gradient: 'from-blue-600 via-indigo-700 to-violet-800', icon: Hourglass, desc: 'Manual check-out submitted. Awaiting admin verification.' };
            }
            if (checkOut?.status === 'Approved') {
                const statusMap = {
                    'Half Day': { emoji: '🌗', gradient: 'from-amber-500/90 via-orange-600/90 to-slate-900' },
                    'Full Day': { emoji: '✅', gradient: 'from-emerald-600 via-teal-700 to-slate-900' },
                    'Over Work': { emoji: '🔥', gradient: 'from-fuchsia-600 via-purple-700 to-slate-900' },
                };
                const mapped = statusMap[status] || { emoji: '🏁', gradient: 'from-emerald-600 via-teal-700 to-slate-900' };
                return {
                    text: status || 'Shift Complete',
                    emoji: mapped.emoji,
                    action: 'done',
                    gradient: mapped.gradient,
                    icon: CheckCircle,
                    desc: 'Shift completed & location permanently logged for payroll.'
                };
            }
            return {
                text: 'On Duty • Live',
                emoji: '⚡',
                action: 'checkout',
                gradient: 'from-emerald-900/90 via-cyan-950 to-slate-950',
                icon: Activity,
                desc: 'Timer is counting live from your exact Check-In second.'
            };
        }

        if (checkIn?.status === 'Pending') {
            const isAfter530 = currentTime.getHours() > 17 || (currentTime.getHours() === 17 && currentTime.getMinutes() >= 30);
            if (isAfter530) return { text: 'Late Exit', emoji: '🚨', action: 'checkout', gradient: 'from-rose-600 via-red-700 to-slate-900', icon: LogOut, desc: 'Past 5:30 PM — you can check out now.' };
            return { text: 'Awaiting Approval', emoji: '⏳', action: 'wait', gradient: 'from-sky-600 via-blue-700 to-indigo-900', icon: Lock, desc: 'Manual check-in request is pending Admin review.' };
        }

        if (leave?.status === 'Pending') return { text: 'Leave Pending', emoji: '🏖️', action: 'wait', gradient: 'from-amber-600 via-orange-700 to-red-900', icon: Umbrella, desc: 'Your leave request is awaiting Admin review.' };
        if (halfDay?.status === 'Pending') return { text: 'Half-Day Pending', emoji: '🌗', action: 'wait', gradient: 'from-violet-600 via-purple-700 to-indigo-900', icon: Coffee, desc: 'Half-day request is being reviewed by Admin.' };

        if (status === 'Forgot Check-Out') return { text: 'Missed Checkout', emoji: '⚠️', action: 'forgot', gradient: 'from-red-700 via-rose-800 to-slate-950', icon: AlertCircle, desc: 'Submit your forgotten checkout time.' };
        if (status === 'Holiday') return { text: 'Holiday', emoji: '🎉', action: 'done', gradient: 'from-indigo-600 via-purple-700 to-pink-700', icon: Award, desc: 'Today is a company holiday.' };
        if (status === 'Absent') return { text: 'Absent', emoji: '❌', action: 'none', gradient: 'from-rose-700 via-red-800 to-slate-950', icon: XCircle, desc: 'Marked absent for today.' };

        return { text: status || 'Unknown', emoji: '📋', action: 'none', gradient: 'from-slate-700 to-slate-900', icon: Activity, desc: 'Status is being processed.' };
    };

    const sInfo = getStatusDisplay();

    // Monthly stats
    const stats = useMemo(() => {
        const present = history.filter(h => ['Present', 'Checked-Out', 'Full Day', 'Over Work'].includes(h.status)).length;
        const absent = history.filter(h => h.status === 'Absent').length;
        const halfDays = history.filter(h => h.status === 'Half Day').length;
        const leaves = history.filter(h => h.status === 'On Leave').length;
        const overwork = history.filter(h => h.status === 'Over Work').length;
        const totalSecs = history.reduce((acc, h) => acc + (h.durationSeconds || ((h.duration || 0) * 60)), 0);
        const hms = splitHMS(totalSecs);
        return { present, absent, halfDays, leaves, overwork, totalHours: hms.rawHours, totalMins: hms.rawMinutes };
    }, [history]);

    const getStatusStyle = (status) => {
        const map = {
            'Present': { emoji: '✅', bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/20' },
            'Full Day': { emoji: '✅', bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20' },
            'Absent': { emoji: '❌', bg: 'bg-rose-500/10', text: 'text-rose-400', border: 'border-rose-500/20' },
            'Half Day': { emoji: '🌗', bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20' },
            'On Leave': { emoji: '🏖️', bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/20' },
            'Over Work': { emoji: '🔥', bg: 'bg-fuchsia-500/10', text: 'text-fuchsia-400', border: 'border-fuchsia-500/20' },
            'Checked-Out': { emoji: '🏁', bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20' },
            'Holiday': { emoji: '🎉', bg: 'bg-indigo-500/10', text: 'text-indigo-400', border: 'border-indigo-500/20' },
            'Forgot Check-Out': { emoji: '⚠️', bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/20' },
        };
        if (status?.includes('Pending')) return { emoji: '⏳', bg: 'bg-yellow-500/10', text: 'text-yellow-400', border: 'border-yellow-500/20' };
        return map[status] || { emoji: '📋', bg: 'bg-slate-500/10', text: 'text-slate-400', border: 'border-slate-500/20' };
    };

    const NavTab = ({ id, label, icon: Icon }) => (
        <button
            onClick={() => setActiveTab(id)}
            className={`flex-1 flex items-center justify-center gap-2 py-3.5 md:py-4 rounded-xl md:rounded-2xl transition-all duration-300 text-[10px] md:text-xs font-black uppercase tracking-wider relative ${
                activeTab === id
                    ? 'bg-white/10 text-white shadow-lg border border-white/10'
                    : 'text-gray-500 hover:text-gray-300 hover:bg-white/5'
            }`}
        >
            <Icon size={16} />
            <span>{label}</span>
        </button>
    );

    if (loading && history.length === 0) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="text-center space-y-4">
                    <div className="w-16 h-16 border-4 border-white/10 border-t-cyan-500 rounded-full animate-spin mx-auto" />
                    <p className="text-gray-500 text-sm font-bold uppercase tracking-widest">Loading Attendance...</p>
                </div>
            </div>
        );
    }

    const savedCheckInLoc = todayRecord?.checkIn?.location;
    const savedCheckOutLoc = todayRecord?.checkOut?.location;

    return (
        <div className="space-y-5 md:space-y-8 pb-24 w-full max-w-7xl mx-auto px-1 sm:px-4 md:px-6 lg:px-8">

            {/* Toast Status Banner */}
            <AnimatePresence>
                {statusBanner && (
                    <motion.div
                        initial={{ opacity: 0, y: -15 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -15 }}
                        className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold shadow-xl ${
                            statusBanner.type === 'success'
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                        }`}
                    >
                        <div className="flex items-center gap-2.5">
                            <CheckCircle size={18} />
                            <span>{statusBanner.msg}</span>
                        </div>
                        <button onClick={() => setStatusBanner(null)} className="opacity-70 hover:opacity-100">
                            <XCircle size={16} />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Header + Live Clock */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight flex items-center gap-3">
                        <span className="p-2.5 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                            <Fingerprint size={28} />
                        </span>
                        Smart Attendance
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-[10px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                            <ShieldCheck size={12} /> Auto-Approve Valid GPS
                        </span>
                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 border ${
                            gpsPreview.status === 'ready'
                                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                                : gpsPreview.status === 'denied'
                                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        }`}>
                            <Radio size={11} className={gpsPreview.status === 'ready' ? 'animate-pulse' : ''} />
                            {gpsPreview.status === 'ready'
                                ? `GPS Locked (±${gpsPreview.accuracy || 0}m)`
                                : gpsPreview.status === 'denied'
                                ? 'GPS Blocked / Off'
                                : 'Acquiring GPS...'}
                        </span>
                    </div>
                </div>

                <div className="bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-2xl px-5 py-3 text-right w-full sm:w-auto">
                    <div className="text-2xl md:text-3xl font-mono font-black text-white tracking-tight">
                        {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
                    </div>
                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                        {currentTime.toLocaleDateString('en-US', { day: 'numeric', month: 'long', weekday: 'long' })}
                    </div>
                </div>
            </div>

            {/* Navigation */}
            <div className="bg-slate-900/40 backdrop-blur-xl border border-white/5 rounded-2xl flex gap-1.5 p-1.5 shadow-xl">
                <NavTab id="terminal" label="Live Terminal" icon={Fingerprint} />
                <NavTab id="history" label="History & Locations" icon={BarChart3} />
                <NavTab id="calendar" label="Holidays" icon={CalendarDays} />
            </div>

            {/* ══════════════════════════════════════════════
                TAB 1: TERMINAL
               ══════════════════════════════════════════════ */}
            {activeTab === 'terminal' && (
                <div className="space-y-6 md:space-y-8">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                        {/* Main Hero Card (2/3 width) */}
                        <div className="lg:col-span-2">
                            <div className={`relative rounded-3xl bg-gradient-to-br ${sInfo.gradient} border border-white/15 p-6 sm:p-8 md:p-10 overflow-hidden shadow-2xl min-h-[420px] flex flex-col items-center justify-center`}>
                                {/* Animated Radar Ripples when On Duty */}
                                {sInfo.action === 'checkout' && (
                                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
                                        <motion.div
                                            animate={{ scale: [1, 1.8, 2.4], opacity: [0.22, 0.08, 0] }}
                                            transition={{ duration: 3, repeat: Infinity, ease: 'easeOut' }}
                                            className="w-72 h-72 rounded-full border-2 border-cyan-400/30"
                                        />
                                        <motion.div
                                            animate={{ scale: [1, 1.8, 2.4], opacity: [0.22, 0.08, 0] }}
                                            transition={{ duration: 3, repeat: Infinity, delay: 1.5, ease: 'easeOut' }}
                                            className="w-72 h-72 rounded-full border-2 border-emerald-400/30 absolute"
                                        />
                                    </div>
                                )}

                                <div className="relative z-10 text-center w-full max-w-xl mx-auto space-y-6">
                                    {/* Top Status Pill */}
                                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/30 backdrop-blur-md border border-white/15 text-xs font-black uppercase tracking-widest text-white">
                                        <span>{sInfo.emoji}</span>
                                        <span>{sInfo.text}</span>
                                        {todayRecord?.checkIn?.isAutoApproved && (
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[9px]">
                                                Instant GPS
                                            </span>
                                        )}
                                    </div>

                                    {/* LIVE ANIMATED WORKING TIMER (Visible whenever Checked-In or Completed) */}
                                    {(sInfo.action === 'checkout' || (sInfo.action === 'done' && todayRecord?.checkIn?.time)) ? (
                                        <div className="space-y-5">
                                            {/* Circular Shift Ring + Animated HH:MM:SS Boxes */}
                                            <div className="flex flex-col items-center gap-4">
                                                <div className="relative w-36 h-36 flex items-center justify-center">
                                                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                                                        <circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,0.1)" strokeWidth="8" fill="none" />
                                                        <motion.circle
                                                            cx="60"
                                                            cy="60"
                                                            r="52"
                                                            stroke={isOvertimeLive ? '#e879f9' : '#22d3ee'}
                                                            strokeWidth="8"
                                                            strokeLinecap="round"
                                                            fill="none"
                                                            strokeDasharray={2 * Math.PI * 52}
                                                            animate={{ strokeDashoffset: 2 * Math.PI * 52 * (1 - shiftProgressPct / 100) }}
                                                            transition={{ duration: 0.6 }}
                                                        />
                                                    </svg>
                                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                                        <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                                                            {isOvertimeLive ? 'Overtime' : 'Shift'}
                                                        </span>
                                                        <span className="text-lg font-black text-white font-mono">
                                                            {Math.round(shiftProgressPct)}%
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Animated Hours : Minutes : Seconds Digital Readout */}
                                                <div className="grid grid-cols-3 gap-2 sm:gap-4 w-full max-w-md">
                                                    {[
                                                        { val: liveHMS.hrs, label: 'Hours', accent: 'text-white border-white/15 bg-black/40' },
                                                        { val: liveHMS.mins, label: 'Minutes', accent: 'text-cyan-300 border-cyan-400/30 bg-black/40' },
                                                        { val: liveHMS.secs, label: 'Seconds', accent: 'text-emerald-300 border-emerald-400/40 bg-emerald-950/40', pulse: sInfo.action === 'checkout' },
                                                    ].map(unit => (
                                                        <motion.div
                                                            key={unit.label}
                                                            animate={unit.pulse ? { scale: [1, 1.03, 1] } : undefined}
                                                            transition={unit.pulse ? { duration: 1, repeat: Infinity } : undefined}
                                                            className={`rounded-2xl p-2.5 sm:p-4 border backdrop-blur-xl shadow-xl ${unit.accent}`}
                                                        >
                                                            <div className="text-2xl sm:text-4xl md:text-5xl font-mono font-black tracking-tight tabular-nums">
                                                                {unit.val}
                                                            </div>
                                                            <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider opacity-70 mt-1">
                                                                {unit.label}
                                                            </div>
                                                        </motion.div>
                                                    ))}
                                                </div>
                                            </div>

                                            <p className="text-xs text-white/75 font-medium">
                                                Checked in at <strong className="font-mono text-white">{new Date(todayRecord.checkIn.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</strong>
                                                {todayRecord?.checkOut?.status === 'Approved' && todayRecord?.checkOut?.time && (
                                                    <> • Checked out at <strong className="font-mono text-white">{new Date(todayRecord.checkOut.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</strong></>
                                                )}
                                                {todayRecord?.checkOut?.status === 'Rejected' && (
                                                    <span className="block text-amber-300 mt-1">Previous check-out request was rejected by Admin — you can check out again.</span>
                                                )}
                                            </p>
                                        </div>
                                    ) : (
                                        <div>
                                            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                                                {sInfo.text}
                                            </h2>
                                            <p className="text-white/75 text-sm mt-2 max-w-md mx-auto leading-relaxed">
                                                {sInfo.desc}
                                            </p>
                                        </div>
                                    )}

                                    {/* Manual Fallback Warning Prompt (only if GPS blocked or outside strict zone) */}
                                    {manualFallbackPrompt && (
                                        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-left space-y-3">
                                            <div className="flex items-start gap-2.5 text-xs text-amber-200">
                                                <AlertCircle size={18} className="shrink-0 mt-0.5 text-amber-400" />
                                                <span>{manualFallbackPrompt.msg}</span>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                <button
                                                    onClick={initGpsLock}
                                                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
                                                >
                                                    Retry GPS Lock
                                                </button>
                                                <button
                                                    onClick={() =>
                                                        manualFallbackPrompt.mode === 'checkin'
                                                            ? handleCheckInRequest(true)
                                                            : handleCheckOutRequest(true)
                                                    }
                                                    className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black"
                                                >
                                                    Submit for Admin Approval
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* ACTION BUTTONS */}
                                    {sInfo.action === 'checkin' && (
                                        <div className="space-y-3 pt-2">
                                            <button
                                                onClick={() => handleCheckInRequest(false)}
                                                disabled={actionLoading}
                                                className="w-full max-w-sm mx-auto bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 py-4 sm:py-5 rounded-2xl font-black text-base sm:text-lg uppercase tracking-wider shadow-[0_15px_40px_rgba(34,211,238,0.3)] hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                            >
                                                <Navigation size={20} />
                                                <span>{actionLoading ? 'Verifying GPS...' : 'Instant GPS Check In'}</span>
                                                <ArrowRight size={20} />
                                            </button>
                                            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
                                                <button onClick={() => setShowLeaveForm(true)} className="bg-black/30 hover:bg-black/45 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider border border-white/15 transition-all">
                                                    🏖️ Request Leave
                                                </button>
                                                <button onClick={() => setShowHalfDayForm(true)} className="bg-black/30 hover:bg-black/45 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider border border-white/15 transition-all">
                                                    🌗 Half Day
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {sInfo.action === 'checkout' && (
                                        <div className="pt-2">
                                            <button
                                                onClick={() => handleCheckOutRequest(false)}
                                                disabled={actionLoading}
                                                className="w-full max-w-sm mx-auto bg-gradient-to-r from-rose-500 to-orange-500 text-white py-4 sm:py-5 rounded-2xl font-black text-base sm:text-lg uppercase tracking-wider shadow-[0_15px_40px_rgba(244,63,94,0.3)] hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                                            >
                                                <LogOut size={20} />
                                                <span>{actionLoading ? 'Saving Location...' : 'Instant GPS Check Out'}</span>
                                            </button>
                                        </div>
                                    )}

                                    {sInfo.action === 'wait' && (
                                        <div className="bg-black/30 backdrop-blur-xl rounded-2xl p-5 border border-white/15 max-w-sm mx-auto">
                                            <Hourglass className="text-cyan-300 animate-pulse mx-auto mb-2" size={28} />
                                            <p className="text-white text-sm font-bold">Waiting for Admin approval...</p>
                                            <p className="text-white/50 text-xs mt-1">Auto-refreshing every 15 seconds</p>
                                        </div>
                                    )}

                                    {sInfo.action === 'forgot' && (
                                        <button onClick={() => setActiveTab('history')} className="bg-white/15 hover:bg-white/25 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest border border-white/20">
                                            Resolve Missing Checkout →
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Live GPS Pin + Permanent Check-In/Out Saved Location + Monthly Stats */}
                        <div className="lg:col-span-1 space-y-4">

                            {/* Live GPS Sensor Card */}
                            <div className="glass-card p-5 border border-cyan-500/20 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[11px] font-black uppercase tracking-widest text-cyan-300 flex items-center gap-2">
                                        <MapPin size={14} /> Live Location Signal
                                    </h4>
                                    <button
                                        onClick={initGpsLock}
                                        className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                                    >
                                        Refresh GPS
                                    </button>
                                </div>

                                {gpsPreview.status === 'ready' ? (
                                    <div className="space-y-2 text-xs">
                                        <p className="text-slate-200 font-medium leading-snug line-clamp-2">
                                            {gpsPreview.address}
                                        </p>
                                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                                            <span>{gpsPreview.latitude?.toFixed(5)}, {gpsPreview.longitude?.toFixed(5)}</span>
                                            <span className="text-emerald-400">±{gpsPreview.accuracy}m</span>
                                        </div>
                                        {nearestZoneInfo && (
                                            <div className={`p-2 rounded-xl border text-[11px] font-bold ${
                                                nearestZoneInfo.inside
                                                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                                                    : 'bg-cyan-500/10 border-cyan-500/20 text-cyan-300'
                                            }`}>
                                                {nearestZoneInfo.inside ? '✓ Inside' : 'Distance to'} {nearestZoneInfo.name}: {nearestZoneInfo.distanceMeters}m
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                                        {gpsPreview.error || 'Waiting for GPS permission...'}
                                    </div>
                                )}
                            </div>

                            {/* Permanent Saved Check-In & Check-Out Locations Card */}
                            {(savedCheckInLoc?.mapUrl || todayRecord?.location || savedCheckOutLoc?.mapUrl) && (
                                <div className="glass-card p-5 border border-emerald-500/25 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-[11px] font-black uppercase tracking-widest text-emerald-300 flex items-center gap-1.5">
                                            <ShieldCheck size={14} /> Saved Shift Locations
                                        </h4>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                            {todayRecord?.locationVerification?.status || 'GPS Verified'}
                                        </span>
                                    </div>

                                    {(savedCheckInLoc?.mapUrl || todayRecord?.location) && (
                                        <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5 text-xs">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold uppercase text-emerald-400">Check-In Pin</span>
                                                <a
                                                    href={savedCheckInLoc?.mapUrl || todayRecord.location}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-cyan-400 hover:underline text-[11px] font-bold flex items-center gap-1"
                                                >
                                                    Open Map <ExternalLink size={11} />
                                                </a>
                                            </div>
                                            <p className="text-slate-300 text-[11px] line-clamp-2">
                                                {savedCheckInLoc?.address || 'Verified GPS Coordinates'}
                                            </p>
                                        </div>
                                    )}

                                    {savedCheckOutLoc?.mapUrl && (
                                        <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-1.5 text-xs">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-bold uppercase text-rose-400">Check-Out Pin</span>
                                                <a
                                                    href={savedCheckOutLoc.mapUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-cyan-400 hover:underline text-[11px] font-bold flex items-center gap-1"
                                                >
                                                    Open Map <ExternalLink size={11} />
                                                </a>
                                            </div>
                                            <p className="text-slate-300 text-[11px] line-clamp-2">
                                                {savedCheckOutLoc.address}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Monthly Overview */}
                            <div className="bg-slate-900/50 backdrop-blur-xl border border-white/5 rounded-2xl p-5 space-y-4 shadow-xl">
                                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-[0.25em] flex items-center gap-2">
                                    <Activity size={11} className="text-cyan-500" /> Monthly Overview
                                </h4>
                                <div className="grid grid-cols-2 gap-3">
                                    {[
                                        { label: 'Present', value: stats.present, emoji: '✅', color: 'text-emerald-400' },
                                        { label: 'Absent', value: stats.absent, emoji: '❌', color: 'text-rose-400' },
                                        { label: 'Half Day', value: stats.halfDays, emoji: '🌗', color: 'text-amber-400' },
                                        { label: 'Total Hrs', value: `${stats.totalHours}h ${stats.totalMins}m`, emoji: '⏱️', color: 'text-cyan-400' },
                                    ].map(s => (
                                        <div key={s.label} className="bg-white/5 rounded-xl p-3 border border-white/5">
                                            <div className="text-base">{s.emoji}</div>
                                            <div className={`text-xl font-black ${s.color} tracking-tight mt-0.5`}>{s.value}</div>
                                            <div className="text-[9px] font-bold text-gray-500 uppercase tracking-widest">{s.label}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* MODALS: Leave / Half-Day Forms */}
                    {(showLeaveForm || showHalfDayForm) && (
                        <div className="fixed inset-0 bg-black/70 backdrop-blur-xl z-50 flex items-center justify-center p-4">
                            <div className="bg-slate-950 border border-white/10 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
                                {showLeaveForm && (
                                    <div className="p-6 md:p-8 space-y-6">
                                        <div className="flex justify-between items-center">
                                            <h3 className="text-xl font-black text-white">🏖️ Request Leave</h3>
                                            <button onClick={() => setShowLeaveForm(false)} className="text-gray-500 hover:text-white"><XCircle size={22} /></button>
                                        </div>
                                        <form onSubmit={handleLeaveSubmit} className="space-y-5">
                                            <textarea
                                                required className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white text-sm resize-none"
                                                placeholder="Reason for leave..." rows="3" value={leaveForm.reason}
                                                onChange={e => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                                            />
                                            <button className="w-full bg-gradient-to-r from-orange-500 to-amber-500 text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest">Submit Leave Request</button>
                                        </form>
                                    </div>
                                )}
                                {showHalfDayForm && (
                                    <div className="p-6 md:p-8 space-y-6">
                                        <div className="flex justify-between items-center">
                                            <h3 className="text-xl font-black text-white">🌗 Half Day Request</h3>
                                            <button onClick={() => setShowHalfDayForm(false)} className="text-gray-500 hover:text-white"><XCircle size={22} /></button>
                                        </div>
                                        <form onSubmit={handleHalfDaySubmit} className="space-y-5">
                                            <select
                                                className="w-full bg-slate-900 border border-white/10 rounded-xl p-4 text-white text-sm font-bold"
                                                value={halfDayForm.type} onChange={e => setHalfDayForm({ ...halfDayForm, type: e.target.value })}
                                            >
                                                <option value="First Half">First Half (9 AM - 1 PM)</option>
                                                <option value="Second Half">Second Half (1 PM - 5:30 PM)</option>
                                            </select>
                                            <textarea
                                                required className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white text-sm resize-none"
                                                placeholder="Reason for half-day..." rows="3" value={halfDayForm.reason}
                                                onChange={e => setHalfDayForm({ ...halfDayForm, reason: e.target.value })}
                                            />
                                            <button className="w-full bg-gradient-to-r from-purple-500 to-indigo-500 text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest">Submit Half Day</button>
                                        </form>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ══════════════════════════════════════════════
                TAB 2: HISTORY & SAVED LOCATIONS
               ══════════════════════════════════════════════ */}
            {activeTab === 'history' && (
                <div className="space-y-6">
                    {forgotRecord && (
                        <div className="glass-card p-6 border border-rose-500/30 bg-rose-500/5 space-y-4">
                            <h3 className="text-base font-black text-rose-300 flex items-center gap-2">
                                <AlertCircle size={18} /> Resolve Forgotten Checkout ({new Date(forgotRecord.date).toLocaleDateString()})
                            </h3>
                            <form onSubmit={handleForgotSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <input required type="time" value={forgotCheckOutTime} onChange={e => setForgotCheckOutTime(e.target.value)} className="glass-input p-2.5 text-xs" />
                                <input type="text" placeholder="Reason..." value={forgotReason} onChange={e => setForgotReason(e.target.value)} className="glass-input p-2.5 text-xs" />
                                <button type="submit" className="glass-button py-2.5 text-xs font-bold">Submit Checkout Time</button>
                            </form>
                        </div>
                    )}

                    <div className="bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-white/5 border-b border-white/10">
                                    <tr className="text-[10px] uppercase font-black tracking-widest text-gray-400">
                                        <th className="px-5 py-4">Date</th>
                                        <th className="px-5 py-4">Check-In & Location</th>
                                        <th className="px-5 py-4">Check-Out & Location</th>
                                        <th className="px-5 py-4">Exact Duration</th>
                                        <th className="px-5 py-4 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {history.map(record => {
                                        const ss = getStatusStyle(record.status);
                                        const inMap = record.checkIn?.location?.mapUrl || record.location;
                                        const outMap = record.checkOut?.location?.mapUrl;
                                        return (
                                            <tr key={record._id} className="hover:bg-white/[0.03] transition-all">
                                                <td className="px-5 py-4">
                                                    <div className="text-white text-sm font-bold">{new Date(record.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</div>
                                                    <div className="text-[10px] text-gray-500 uppercase font-bold">{new Date(record.date).toLocaleDateString('en-GB', { weekday: 'long' })}</div>
                                                </td>
                                                <td className="px-5 py-4 space-y-1">
                                                    <div className="text-emerald-400 font-mono text-xs font-bold">
                                                        {record.checkIn?.time ? new Date(record.checkIn.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }) : '--:--:--'}
                                                    </div>
                                                    {inMap && (
                                                        <a href={inMap} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline">
                                                            <MapPin size={11} /> {record.checkIn?.location?.address ? record.checkIn.location.address.slice(0, 32) + '...' : 'View Map Pin'}
                                                        </a>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 space-y-1">
                                                    <div className="text-rose-400 font-mono text-xs font-bold">
                                                        {record.checkOut?.time ? new Date(record.checkOut.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }) : '--:--:--'}
                                                    </div>
                                                    {outMap && (
                                                        <a href={outMap} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-purple-400 hover:underline">
                                                            <MapPin size={11} /> View Out Pin
                                                        </a>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 text-cyan-300 font-mono text-xs font-bold">
                                                    {formatFullDuration(record)}
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase border ${ss.bg} ${ss.text} ${ss.border}`}>
                                                        {ss.emoji} {record.status}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-white/10">
                            {history.map(record => {
                                const ss = getStatusStyle(record.status);
                                const inMap = record.checkIn?.location?.mapUrl || record.location;
                                return (
                                    <div key={record._id} className="p-4 space-y-2.5">
                                        <div className="flex justify-between items-start">
                                            <div>
                                                <div className="text-white text-sm font-bold">{new Date(record.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                                                <div className="text-[10px] text-gray-500">{formatFullDuration(record)}</div>
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase border ${ss.bg} ${ss.text} ${ss.border}`}>
                                                {ss.emoji} {record.status}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                                            <div className="bg-white/5 rounded-lg p-2">
                                                <span className="text-[9px] text-gray-400 block">In</span>
                                                <span className="text-emerald-400 font-bold">
                                                    {record.checkIn?.time ? new Date(record.checkIn.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }) : '--'}
                                                </span>
                                            </div>
                                            <div className="bg-white/5 rounded-lg p-2">
                                                <span className="text-[9px] text-gray-400 block">Out</span>
                                                <span className="text-rose-400 font-bold">
                                                    {record.checkOut?.time ? new Date(record.checkOut.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }) : '--'}
                                                </span>
                                            </div>
                                        </div>
                                        {inMap && (
                                            <a href={inMap} target="_blank" rel="noreferrer" className="text-[11px] text-cyan-400 flex items-center gap-1">
                                                <MapPin size={12} /> View Saved Check-In Location
                                            </a>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {history.length === 0 && (
                            <div className="p-16 text-center text-gray-600 font-bold uppercase tracking-widest text-xs">No attendance records found</div>
                        )}
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════
                TAB 3: HOLIDAYS
               ══════════════════════════════════════════════ */}
            {activeTab === 'calendar' && (
                <div className="space-y-6 max-w-4xl mx-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {holidays.map(h => (
                            <div key={h._id} className="bg-slate-900/50 border border-white/10 rounded-2xl p-5 flex items-center gap-4">
                                <div className="w-14 h-14 bg-slate-950 rounded-2xl flex flex-col items-center justify-center border border-white/10 shrink-0">
                                    <span className="text-[9px] font-black text-indigo-400 uppercase">{new Date(h.date).toLocaleString('default', { month: 'short' })}</span>
                                    <span className="text-xl font-black text-white">{new Date(h.date).getDate()}</span>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h4 className="text-base font-black text-white truncate">{h.title}</h4>
                                    <span className="text-[10px] text-emerald-400 uppercase font-bold">{h.type}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                    {holidays.length === 0 && (
                        <div className="text-center py-16 bg-white/5 border border-white/10 border-dashed rounded-2xl text-xs text-gray-500">
                            No holidays scheduled yet
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default EmployeeAttendance;
