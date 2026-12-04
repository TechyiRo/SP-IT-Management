import { useState, useEffect, useMemo } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../context/AuthContext';
import {
    AlarmClock, Plus, Search, CheckCircle2, Clock, Trash2, Edit3,
    BellRing, Users, User, Globe, Repeat, Calendar, AlertTriangle,
    RotateCcw, X, Sparkles
} from 'lucide-react';
import { motion } from 'framer-motion';

const PRIORITY_STYLE = {
    Urgent: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    High: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    Medium: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
    Low: 'bg-slate-500/20 text-slate-300 border-slate-400/30'
};

const CATEGORIES = ['General', 'Follow-up', 'Meeting', 'Payment', 'AMC / Renewal', 'Task', 'Personal'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const REPEATS = ['None', 'Daily', 'Weekly', 'Monthly'];

const toLocalInputValue = (dateObj) => {
    const d = new Date(dateObj);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatRelativeCountdown = (remindAt, nowMs, isCompleted) => {
    if (isCompleted) return { text: 'Completed', tone: 'text-emerald-400', overdue: false };
    const diffMs = new Date(remindAt).getTime() - nowMs;
    const absMin = Math.floor(Math.abs(diffMs) / 60000);
    const absHr = Math.floor(absMin / 60);
    const absDay = Math.floor(absHr / 24);

    if (diffMs <= 0) {
        if (absMin < 1) return { text: 'Due now!', tone: 'text-rose-400', overdue: true };
        if (absMin < 60) return { text: `Overdue by ${absMin}m`, tone: 'text-rose-400', overdue: true };
        if (absHr < 24) return { text: `Overdue by ${absHr}h ${absMin % 60}m`, tone: 'text-rose-400', overdue: true };
        return { text: `Overdue by ${absDay}d`, tone: 'text-rose-400', overdue: true };
    }

    if (absMin < 60) return { text: `In ${Math.max(1, absMin)}m`, tone: 'text-amber-300', overdue: false };
    if (absHr < 24) return { text: `In ${absHr}h ${absMin % 60}m`, tone: 'text-cyan-300', overdue: false };
    return { text: `In ${absDay}d ${absHr % 24}h`, tone: 'text-indigo-300', overdue: false };
};

const Reminders = () => {
    const { user } = useAuth();
    const [reminders, setReminders] = useState([]);
    const [teamMembers, setTeamMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [nowMs, setNowMs] = useState(Date.now());

    const [filterTab, setFilterTab] = useState('Active'); // Active | Overdue | Today | Upcoming | Completed | All
    const [searchTerm, setSearchTerm] = useState('');

    // Create / Edit Modal
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);

    const [form, setForm] = useState({
        title: '',
        description: '',
        remindAt: toLocalInputValue(new Date(Date.now() + 30 * 60000)),
        priority: 'Medium',
        category: 'Follow-up',
        repeat: 'None',
        audience: 'personal',
        recipients: []
    });

    useEffect(() => {
        fetchData();
        const refreshInterval = setInterval(fetchRemindersOnly, 30000);
        const clockInterval = setInterval(() => setNowMs(Date.now()), 30000);
        return () => {
            clearInterval(refreshInterval);
            clearInterval(clockInterval);
        };
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [remRes, teamRes] = await Promise.all([
                api.get('/api/reminders'),
                api.get('/api/reminders/team-members')
            ]);
            setReminders(remRes.data || []);
            setTeamMembers(teamRes.data || []);
        } catch (err) {
            console.error('Error loading reminders:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchRemindersOnly = async () => {
        try {
            const res = await api.get('/api/reminders');
            setReminders(res.data || []);
        } catch { /* silent */ }
    };

    const openCreateModal = () => {
        setEditingId(null);
        setForm({
            title: '',
            description: '',
            remindAt: toLocalInputValue(new Date(Date.now() + 30 * 60000)),
            priority: 'Medium',
            category: 'Follow-up',
            repeat: 'None',
            audience: 'personal',
            recipients: []
        });
        setIsModalOpen(true);
    };

    const openEditModal = (rem) => {
        setEditingId(rem._id);
        setForm({
            title: rem.title || '',
            description: rem.description || '',
            remindAt: toLocalInputValue(rem.remindAt),
            priority: rem.priority || 'Medium',
            category: rem.category || 'General',
            repeat: rem.repeat || 'None',
            audience: rem.audience || 'personal',
            recipients: (rem.recipients || []).map(r => (typeof r === 'object' ? r._id : r))
        });
        setIsModalOpen(true);
    };

    const applyQuickTime = (preset) => {
        const now = new Date();
        let target = new Date(now);
        if (preset === '15m') target = new Date(now.getTime() + 15 * 60000);
        else if (preset === '1h') target = new Date(now.getTime() + 60 * 60000);
        else if (preset === 'today5pm') {
            target.setHours(17, 0, 0, 0);
            if (target <= now) target.setDate(target.getDate() + 1);
        } else if (preset === 'tomorrow10am') {
            target.setDate(target.getDate() + 1);
            target.setHours(10, 0, 0, 0);
        }
        setForm(prev => ({ ...prev, remindAt: toLocalInputValue(target) }));
    };

    const toggleRecipient = (memberId) => {
        setForm(prev => {
            const exists = prev.recipients.includes(memberId);
            return {
                ...prev,
                recipients: exists
                    ? prev.recipients.filter(id => id !== memberId)
                    : [...prev.recipients, memberId]
            };
        });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!form.title.trim() || !form.remindAt) return;
        if (form.audience === 'specific' && form.recipients.length === 0) {
            alert('Please select at least one team member for a specific reminder.');
            return;
        }

        setSaving(true);
        try {
            const payload = {
                ...form,
                remindAt: new Date(form.remindAt).toISOString()
            };
            if (editingId) {
                await api.put(`/api/reminders/${editingId}`, payload);
            } else {
                await api.post('/api/reminders', payload);
            }
            setIsModalOpen(false);
            await fetchRemindersOnly();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to save reminder');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleComplete = async (id) => {
        try {
            const res = await api.put(`/api/reminders/${id}/complete`);
            setReminders(prev => prev.map(r => (r._id === id ? res.data : r)));
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to update reminder');
        }
    };

    const handleSnooze = async (id, minutes) => {
        try {
            const res = await api.put(`/api/reminders/${id}/snooze`, { minutes });
            setReminders(prev => prev.map(r => (r._id === id ? res.data : r)));
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to snooze reminder');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this reminder permanently?')) return;
        try {
            await api.delete(`/api/reminders/${id}`);
            setReminders(prev => prev.filter(r => r._id !== id));
        } catch (err) {
            alert(err.response?.data?.msg || 'Only Admin or the creator can delete this reminder');
        }
    };

    const isSameLocalDay = (d1, d2) =>
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate();

    const stats = useMemo(() => {
        const now = new Date(nowMs);
        let overdue = 0;
        let today = 0;
        let upcoming = 0;
        let completed = 0;

        reminders.forEach(r => {
            if (r.status === 'Completed') {
                completed += 1;
                return;
            }
            const d = new Date(r.remindAt);
            if (d.getTime() <= nowMs) overdue += 1;
            else if (isSameLocalDay(d, now)) today += 1;
            else upcoming += 1;
        });

        return { overdue, today, upcoming, completed };
    }, [reminders, nowMs]);

    const filteredReminders = useMemo(() => {
        const now = new Date(nowMs);
        return reminders.filter(r => {
            const d = new Date(r.remindAt);
            const isComp = r.status === 'Completed';
            const isOverdue = !isComp && d.getTime() <= nowMs;
            const isToday = !isComp && isSameLocalDay(d, now);
            const isUpcoming = !isComp && d.getTime() > nowMs;

            if (filterTab === 'Active' && isComp) return false;
            if (filterTab === 'Overdue' && !isOverdue) return false;
            if (filterTab === 'Today' && !isToday) return false;
            if (filterTab === 'Upcoming' && !isUpcoming) return false;
            if (filterTab === 'Completed' && !isComp) return false;

            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                return (
                    r.title?.toLowerCase().includes(q) ||
                    r.description?.toLowerCase().includes(q) ||
                    r.category?.toLowerCase().includes(q) ||
                    r.createdBy?.fullName?.toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [reminders, filterTab, searchTerm, nowMs]);

    const getAudienceBadge = (rem) => {
        if (rem.audience === 'all_team') return { label: 'Entire Team', icon: Globe, cls: 'bg-purple-500/20 text-purple-200 border-purple-400/35' };
        if (rem.audience === 'all_employees') return { label: 'All Employees', icon: Users, cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35' };
        if (rem.audience === 'specific') {
            const names = (rem.recipients || []).map(u => u.fullName?.split(' ')[0]).filter(Boolean);
            return {
                label: names.length > 0 ? `Team: ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}` : 'Specific Team',
                icon: Users,
                cls: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30'
            };
        }
        return { label: 'Personal', icon: User, cls: 'bg-white/10 text-slate-200 border-white/15' };
    };

    return (
        <div className="space-y-6 pb-20 animate-fade-in">
            {/* Hero Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/25 via-rose-500/20 to-indigo-500/25 border border-amber-400/35 flex items-center justify-center shadow-[0_0_25px_rgba(245,158,11,0.22)] shrink-0">
                        <AlarmClock className="w-6 h-6 text-amber-300" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Smart <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-cyan-400">Reminders</span>
                        </h1>
                        <p className="text-xs font-semibold text-slate-400 mt-0.5">
                            Schedule personal or team reminders with live in-app &amp; device notification bar alerts
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={openCreateModal}
                    className="glass-button px-5 py-3 rounded-2xl flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider min-h-[44px]"
                >
                    <Plus size={16} className="text-cyan-300" />
                    <span>Add Reminder</span>
                </button>
            </div>

            {/* Summary Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                    onClick={() => setFilterTab('Overdue')}
                    className={`glass-card p-4 sm:p-5 border cursor-pointer transition-all ${stats.overdue > 0 ? 'border-rose-500/40 bg-rose-500/[0.06]' : 'border-white/10'}`}
                >
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                        <AlertTriangle size={12} className="text-rose-400" /> Due / Overdue
                    </span>
                    <div className={`text-2xl sm:text-3xl font-black mt-1 font-mono ${stats.overdue > 0 ? 'text-rose-400' : 'text-white'}`}>
                        {stats.overdue}
                    </div>
                </div>
                <div onClick={() => setFilterTab('Today')} className="glass-card p-4 sm:p-5 border border-white/10 cursor-pointer hover:border-amber-400/40">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                        <BellRing size={12} className="text-amber-400" /> Today
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-amber-300 mt-1 font-mono">{stats.today}</div>
                </div>
                <div onClick={() => setFilterTab('Upcoming')} className="glass-card p-4 sm:p-5 border border-white/10 cursor-pointer hover:border-cyan-400/40">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                        <Calendar size={12} className="text-cyan-400" /> Upcoming
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-cyan-300 mt-1 font-mono">{stats.upcoming}</div>
                </div>
                <div onClick={() => setFilterTab('Completed')} className="glass-card p-4 sm:p-5 border border-white/10 cursor-pointer hover:border-emerald-400/40">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                        <CheckCircle2 size={12} className="text-emerald-400" /> Completed
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-emerald-400 mt-1 font-mono">{stats.completed}</div>
                </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="glass-card p-3 flex flex-col lg:flex-row items-center justify-between gap-3 border border-white/10">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search reminders by title, note, category, or teammate..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="glass-input w-full pl-10 pr-4 py-2 text-xs font-medium"
                    />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto w-full lg:w-auto">
                    {['Active', 'Overdue', 'Today', 'Upcoming', 'Completed', 'All'].map(tab => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setFilterTab(tab)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                filterTab === tab
                                    ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                                    : 'bg-white/5 text-slate-300 hover:text-white'
                            }`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>
            </div>

            {/* Reminders List */}
            {loading ? (
                <div className="glass-card py-24 flex flex-col items-center justify-center gap-3">
                    <div className="w-9 h-9 border-2 border-amber-500/30 border-t-amber-400 rounded-full animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading Reminders...</span>
                </div>
            ) : filteredReminders.length === 0 ? (
                <div className="glass-card p-12 text-center border border-dashed border-white/15 space-y-4">
                    <AlarmClock size={42} className="text-slate-600 mx-auto" />
                    <h3 className="text-lg font-bold text-white">No Reminders Found</h3>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        Create a personal or team reminder — everyone assigned gets an instant notification on their phone &amp; desktop right on time.
                    </p>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="glass-button px-6 py-2.5 text-xs font-bold inline-flex items-center gap-2"
                    >
                        <Plus size={15} /> Create First Reminder
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                    {filteredReminders.map((rem) => {
                        const isCompleted = rem.status === 'Completed';
                        const rel = formatRelativeCountdown(rem.remindAt, nowMs, isCompleted);
                        const audienceInfo = getAudienceBadge(rem);
                        const AudIcon = audienceInfo.icon;
                        const canDelete = user?.role === 'admin' || rem.createdBy?._id === user?.id || rem.createdBy?._id === user?._id;

                        return (
                            <motion.div
                                key={rem._id}
                                layout
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={`glass-card glass-card-hover p-5 border flex flex-col justify-between gap-4 transition-all ${
                                    isCompleted
                                        ? 'border-emerald-500/20 opacity-75'
                                        : rel.overdue
                                        ? 'border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.12)]'
                                        : 'border-white/10 hover:border-cyan-400/40'
                                }`}
                            >
                                <div className="space-y-3">
                                    {/* Top Chips */}
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${PRIORITY_STYLE[rem.priority] || PRIORITY_STYLE.Medium}`}>
                                                {rem.priority}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 text-slate-300 border border-white/10">
                                                {rem.category}
                                            </span>
                                            {rem.repeat && rem.repeat !== 'None' && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-400/30 flex items-center gap-1">
                                                    <Repeat size={10} /> {rem.repeat}
                                                </span>
                                            )}
                                        </div>
                                        <span className={`text-[11px] font-black font-mono ${rel.tone}`}>
                                            {rel.text}
                                        </span>
                                    </div>

                                    {/* Title & Description */}
                                    <div>
                                        <h3 className={`text-base font-black tracking-tight ${isCompleted ? 'line-through text-slate-400' : 'text-white'}`}>
                                            {rem.title}
                                        </h3>
                                        {rem.description && (
                                            <p className="text-xs text-slate-300 mt-1 line-clamp-3 leading-relaxed">
                                                {rem.description}
                                            </p>
                                        )}
                                    </div>

                                    {/* Schedule & Audience */}
                                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 text-xs">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                                                <Clock size={13} className="text-amber-400 shrink-0" />
                                                {new Date(rem.remindAt).toLocaleString('en-IN', {
                                                    day: '2-digit',
                                                    month: 'short',
                                                    year: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </span>
                                            {rem.notified && !isCompleted && (
                                                <span className="text-[10px] font-bold text-cyan-300 flex items-center gap-1 shrink-0">
                                                    <BellRing size={11} /> Alerted
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-white/5">
                                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border flex items-center gap-1 ${audienceInfo.cls}`}>
                                                <AudIcon size={11} /> {audienceInfo.label}
                                            </span>
                                            {rem.createdBy?.fullName && (
                                                <span className="text-[10px] text-slate-400 truncate">
                                                    By {rem.createdBy.fullName}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="space-y-2 pt-2 border-t border-white/10">
                                    {!isCompleted && (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">Snooze:</span>
                                            {[
                                                { label: '+15m', min: 15 },
                                                { label: '+1h', min: 60 },
                                                { label: '+1d', min: 1440 }
                                            ].map(s => (
                                                <button
                                                    key={s.label}
                                                    type="button"
                                                    onClick={() => handleSnooze(rem._id, s.min)}
                                                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-amber-500/20 text-[10px] font-bold text-slate-300 hover:text-amber-200 border border-white/10 transition-colors"
                                                >
                                                    {s.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    <div className="flex items-center justify-between gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleToggleComplete(rem._id)}
                                            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                                                isCompleted
                                                    ? 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/15'
                                                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/30'
                                            }`}
                                        >
                                            {isCompleted ? <RotateCcw size={13} /> : <CheckCircle2 size={13} />}
                                            <span>{isCompleted ? 'Reopen' : 'Mark Done'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(rem)}
                                            className="p-2 rounded-xl bg-white/5 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-white/10 transition-colors"
                                            title="Edit Reminder"
                                        >
                                            <Edit3 size={14} />
                                        </button>
                                        {canDelete && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(rem._id)}
                                                className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 border border-white/10 transition-colors"
                                                title="Delete Reminder"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* Create / Edit Reminder Modal */}
            {isModalOpen && (
                <div
                    className="fixed inset-0 z-[80] overflow-y-auto flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-lg"
                    onClick={() => setIsModalOpen(false)}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        onClick={e => e.stopPropagation()}
                        className="bg-[#0b1124] border border-white/20 rounded-2xl sm:rounded-3xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
                    >
                        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.03]">
                            <div className="flex items-center gap-2.5">
                                <AlarmClock className="text-amber-400" size={20} />
                                <h3 className="text-base sm:text-lg font-black text-white">
                                    {editingId ? 'Edit Reminder' : 'Create Smart Reminder'}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="p-5 overflow-y-auto custom-scrollbar space-y-4">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1.5">Reminder Title *</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="e.g. Call Client for Sophos Firewall PO / AMC Renewal"
                                    value={form.title}
                                    onChange={e => setForm({ ...form, title: e.target.value })}
                                    className="glass-input w-full py-2.5 px-3 text-sm"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1.5">Details / Notes (Optional)</label>
                                <textarea
                                    rows={2}
                                    placeholder="Add client phone, quotation no, or instructions..."
                                    value={form.description}
                                    onChange={e => setForm({ ...form, description: e.target.value })}
                                    className="glass-input w-full p-3 text-xs resize-y"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="block text-[11px] font-bold uppercase text-slate-300">Remind Date &amp; Time *</label>
                                <input
                                    required
                                    type="datetime-local"
                                    value={form.remindAt}
                                    onChange={e => setForm({ ...form, remindAt: e.target.value })}
                                    className="glass-input w-full py-2.5 px-3 text-sm bg-slate-900"
                                />
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {[
                                        { id: '15m', label: 'In 15 min' },
                                        { id: '1h', label: 'In 1 hour' },
                                        { id: 'today5pm', label: 'Today 5:00 PM' },
                                        { id: 'tomorrow10am', label: 'Tomorrow 10:00 AM' }
                                    ].map(q => (
                                        <button
                                            key={q.id}
                                            type="button"
                                            onClick={() => applyQuickTime(q.id)}
                                            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 text-[11px] font-bold flex items-center gap-1"
                                        >
                                            <Sparkles size={10} /> {q.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">Category</label>
                                    <select
                                        value={form.category}
                                        onChange={e => setForm({ ...form, category: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs"
                                    >
                                        {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">Priority</label>
                                    <select
                                        value={form.priority}
                                        onChange={e => setForm({ ...form, priority: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs"
                                    >
                                        {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">Repeat</label>
                                    <select
                                        value={form.repeat}
                                        onChange={e => setForm({ ...form, repeat: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs"
                                    >
                                        {REPEATS.map(r => <option key={r} value={r}>{r}</option>)}
                                    </select>
                                </div>
                            </div>

                            {/* Audience Selector */}
                            <div className="space-y-2.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                                <label className="block text-[11px] font-bold uppercase text-amber-300">Send Notification Alert To</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { id: 'personal', label: 'Only Me', icon: User },
                                        { id: 'specific', label: 'Specific Team', icon: Users },
                                        { id: 'all_employees', label: 'All Employees', icon: Users },
                                        { id: 'all_team', label: 'Entire Team (All)', icon: Globe }
                                    ].map(opt => {
                                        const OptIcon = opt.icon;
                                        const active = form.audience === opt.id;
                                        return (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setForm(prev => ({ ...prev, audience: opt.id }))}
                                                className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all ${
                                                    active
                                                        ? 'bg-indigo-500/30 text-white border-cyan-400/50 shadow'
                                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                                }`}
                                            >
                                                <OptIcon size={14} className={active ? 'text-cyan-300' : 'text-slate-400'} />
                                                <span className="truncate">{opt.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {form.audience === 'specific' && (
                                    <div className="pt-2 space-y-1.5">
                                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                            Select Team Members ({form.recipients.length} selected):
                                        </span>
                                        <div className="max-h-36 overflow-y-auto custom-scrollbar flex flex-wrap gap-1.5 p-2 rounded-xl bg-black/30 border border-white/10">
                                            {teamMembers.map(member => {
                                                const selected = form.recipients.includes(member._id);
                                                return (
                                                    <button
                                                        key={member._id}
                                                        type="button"
                                                        onClick={() => toggleRecipient(member._id)}
                                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                                            selected
                                                                ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                                                                : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                                                        }`}
                                                    >
                                                        {member.fullName} {member.role === 'admin' ? '(Admin)' : ''}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2 border-t border-white/10">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2.5 rounded-xl border border-white/10 text-xs font-bold text-slate-300 hover:text-white"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="glass-button px-6 py-2.5 text-xs font-black uppercase tracking-wider"
                                >
                                    {saving ? 'Saving...' : editingId ? 'Update Reminder' : 'Set Reminder'}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}
        </div>
    );
};

export default Reminders;
