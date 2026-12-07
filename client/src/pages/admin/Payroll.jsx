import { useState, useEffect, useMemo } from 'react';
import {
    IndianRupee, Calculator, Calendar, Search, Users, Eye, X,
    CheckCircle, AlertCircle, CheckCircle2, RefreshCcw, MapPin,
    ExternalLink, Plus, Trash2, Sparkles, SlidersHorizontal,
    CalendarHeart, Gift, Clock, ShieldCheck
} from 'lucide-react';
import api from '../../api/axios';

const MONTHS = [
    { value: '01', label: 'January' },
    { value: '02', label: 'February' },
    { value: '03', label: 'March' },
    { value: '04', label: 'April' },
    { value: '05', label: 'May' },
    { value: '06', label: 'June' },
    { value: '07', label: 'July' },
    { value: '08', label: 'August' },
    { value: '09', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' }
];

const WEEKDAYS = [
    { id: 0, short: 'Sun', full: 'Sunday' },
    { id: 1, short: 'Mon', full: 'Monday' },
    { id: 2, short: 'Tue', full: 'Tuesday' },
    { id: 3, short: 'Wed', full: 'Wednesday' },
    { id: 4, short: 'Thu', full: 'Thursday' },
    { id: 5, short: 'Fri', full: 'Friday' },
    { id: 6, short: 'Sat', full: 'Saturday' }
];

const normalizeOffDays = (days) => {
    if (!Array.isArray(days) || days.length === 0) return [0];
    return Array.from(new Set(days.map(Number).filter(n => n >= 0 && n <= 6))).sort((a, b) => a - b);
};

const isSatSunSchedule = (days) => {
    const norm = normalizeOffDays(days);
    return norm.length === 2 && norm.includes(0) && norm.includes(6);
};

const isSunOnlySchedule = (days) => {
    const norm = normalizeOffDays(days);
    return norm.length === 1 && norm[0] === 0;
};

const computeEmployeeMonthCounts = (empId, weeklyOffDays, monthStr, yearStr, monthHolidays) => {
    const m = parseInt(monthStr, 10);
    const y = parseInt(yearStr, 10);
    const totalDays = new Date(y, m, 0).getDate();
    const offSet = new Set(normalizeOffDays(weeklyOffDays));

    const holidayDays = new Set();
    (monthHolidays || []).forEach((h) => {
        const applies = h.scope !== 'specific' || (h.employees || []).some(e => (typeof e === 'object' ? e._id : e) === empId);
        if (!applies) return;
        const key = h.dateKey || new Date(h.date).toISOString().slice(0, 10);
        const dayNum = parseInt(key.slice(8, 10), 10);
        if (dayNum >= 1 && dayNum <= totalDays) holidayDays.add(dayNum);
    });

    let weeklyOffs = 0;
    let extraHolidays = 0;
    for (let i = 1; i <= totalDays; i++) {
        const dow = new Date(y, m - 1, i).getDay();
        if (offSet.has(dow)) weeklyOffs += 1;
        else if (holidayDays.has(i)) extraHolidays += 1;
    }

    const totalOffs = weeklyOffs + extraHolidays;
    return {
        totalDays,
        weeklyOffs,
        extraHolidays,
        totalOffs,
        workingDays: Math.max(0, totalDays - totalOffs)
    };
};

const Payroll = () => {
    const currentDate = new Date();
    const [month, setMonth] = useState(String(currentDate.getMonth() + 1).padStart(2, '0'));
    const [year, setYear] = useState(String(currentDate.getFullYear()));
    const [searchTerm, setSearchTerm] = useState('');
    const [scheduleFilter, setScheduleFilter] = useState('All'); // All | SunOnly | SatSun | Custom

    const [employees, setEmployees] = useState([]);
    const [monthHolidays, setMonthHolidays] = useState([]);
    const [loading, setLoading] = useState(true);
    const [processingAll, setProcessingAll] = useState(false);
    const [finalizingAll, setFinalizingAll] = useState(false);
    const [savingScheduleId, setSavingScheduleId] = useState(null);

    // Breakdown Modal State
    const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
    const [breakdownData, setBreakdownData] = useState(null);
    const [breakdownLoading, setBreakdownLoading] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [togglingHolidayDate, setTogglingHolidayDate] = useState(null);

    // Add Monthly Holiday Modal State
    const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
    const [savingHoliday, setSavingHoliday] = useState(false);
    const [holidayForm, setHolidayForm] = useState({
        date: `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`,
        title: '',
        type: 'Festival',
        scope: 'all',
        employees: []
    });

    // Custom Weekly Off Modal State
    const [customScheduleEmp, setCustomScheduleEmp] = useState(null);
    const [customOffDays, setCustomOffDays] = useState([0]);

    useEffect(() => {
        fetchData();
    }, [month, year]);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [userRes, payrollRes, holidayRes] = await Promise.all([
                api.get('/api/users'),
                api.get(`/api/payroll/admin/all-status?month=${month}&year=${year}`),
                api.get(`/api/holidays?month=${month}&year=${year}`)
            ]);

            const activeEmployees = (userRes.data || []).filter(u => u.role === 'employee' && u.status === 'active');
            const payrolls = payrollRes.data || [];

            const merged = activeEmployees.map(emp => {
                const payroll = payrolls.find(p => p.employee === emp._id);
                return {
                    ...emp,
                    weeklyOffDays: normalizeOffDays(emp.weeklyOffDays),
                    payroll: payroll || null,
                    status: payroll ? payroll.status : 'Not Generated'
                };
            });

            setEmployees(merged);
            setMonthHolidays(holidayRes.data || []);
        } catch (err) {
            console.error('Error fetching payroll data:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleQuickScheduleChange = async (empId, nextOffDays) => {
        setSavingScheduleId(empId);
        try {
            const res = await api.put(`/api/payroll/employee-schedule/${empId}`, {
                weeklyOffDays: nextOffDays,
                month,
                year
            });
            setEmployees(prev =>
                prev.map(e => (e._id === empId ? { ...e, weeklyOffDays: normalizeOffDays(res.data.weeklyOffDays) } : e))
            );
            // If breakdown modal is open for this employee, refresh live breakdown
            if (isBreakdownOpen && breakdownData?.user?.id === empId) {
                const br = await api.get(`/api/payroll/breakdown/${empId}?month=${month}&year=${year}`, { bypassCache: true });
                setBreakdownData(prev => ({ ...br.data, existing: prev?.existing }));
            }
            // Refresh payroll totals
            const payrollRes = await api.get(`/api/payroll/admin/all-status?month=${month}&year=${year}`, { bypassCache: true });
            const payrolls = payrollRes.data || [];
            setEmployees(prev =>
                prev.map(e => {
                    const p = payrolls.find(x => x.employee === e._id);
                    return { ...e, payroll: p || null, status: p ? p.status : 'Not Generated' };
                })
            );
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to update weekly holiday schedule');
        } finally {
            setSavingScheduleId(null);
        }
    };

    const openCustomScheduleModal = (emp) => {
        setCustomScheduleEmp(emp);
        setCustomOffDays(normalizeOffDays(emp.weeklyOffDays));
    };

    const handleSaveCustomSchedule = async () => {
        if (!customScheduleEmp || customOffDays.length === 0) {
            alert('Please select at least 1 weekly off day.');
            return;
        }
        await handleQuickScheduleChange(customScheduleEmp._id, customOffDays);
        setCustomScheduleEmp(null);
    };

    const openAddHolidayModal = () => {
        const defaultDay = month === String(currentDate.getMonth() + 1).padStart(2, '0') && year === String(currentDate.getFullYear())
            ? String(currentDate.getDate()).padStart(2, '0')
            : '01';
        setHolidayForm({
            date: `${year}-${month}-${defaultDay}`,
            title: '',
            type: 'Festival',
            scope: 'all',
            employees: []
        });
        setIsHolidayModalOpen(true);
    };

    const handleCreateHoliday = async (e) => {
        e.preventDefault();
        if (!holidayForm.title.trim() || !holidayForm.date) return;
        if (holidayForm.scope === 'specific' && holidayForm.employees.length === 0) {
            alert('Please select at least one employee for this holiday.');
            return;
        }

        setSavingHoliday(true);
        try {
            await api.post('/api/holidays', holidayForm);
            setIsHolidayModalOpen(false);
            await fetchData();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to add holiday');
        } finally {
            setSavingHoliday(false);
        }
    };

    const handleDeleteHoliday = async (holidayId) => {
        if (!window.confirm('Remove this holiday from the month? Payroll working days will update automatically.')) return;
        try {
            await api.delete(`/api/holidays/${holidayId}`);
            await fetchData();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to delete holiday');
        }
    };

    const handleGenerateAll = async () => {
        setProcessingAll(true);
        try {
            for (const emp of employees) {
                if (emp.status === 'Not Generated' || emp.status === 'Draft') {
                    await api.post('/api/payroll/generate', {
                        userId: emp._id,
                        month,
                        year,
                        bonus: emp.payroll?.bonus || 0,
                        deductions: emp.payroll?.deductions || 0,
                        status: 'Draft'
                    });
                }
            }
            alert('Drafts generated with exact working days, weekly offs & monthly holidays!');
            await fetchData();
        } catch (err) {
            console.error('Error in batch generate:', err);
            alert('Batch generation failed.');
        } finally {
            setProcessingAll(false);
        }
    };

    const handleFinalizeAll = async () => {
        if (!window.confirm('Finalize all DRAFT salaries? Employees will immediately see them in My Salary.')) return;
        setFinalizingAll(true);
        try {
            await api.post('/api/payroll/finalize-all', { month, year });
            alert('All draft salaries finalized!');
            await fetchData();
        } catch (err) {
            console.error('Error in batch finalize:', err);
            alert('Batch finalization failed.');
        } finally {
            setFinalizingAll(false);
        }
    };

    const handleUpdateFinancials = async (userId, bonus, deductions) => {
        try {
            await api.post('/api/payroll/generate', {
                userId,
                month,
                year,
                bonus,
                deductions,
                status: 'Draft'
            });
            await fetchData();
        } catch (err) {
            console.error('Error updating financials:', err);
        }
    };

    const handleViewBreakdown = async (emp) => {
        setIsBreakdownOpen(true);
        setBreakdownLoading(true);
        setBreakdownData(null);
        try {
            const res = await api.get(`/api/payroll/breakdown/${emp._id}?month=${month}&year=${year}`, { bypassCache: true });
            setBreakdownData({
                ...res.data,
                existing: emp.payroll
            });
        } catch (err) {
            console.error('Error fetching breakdown:', err);
        } finally {
            setBreakdownLoading(false);
        }
    };

    const handleGrantDayHoliday = async (userId, dateKey, grant) => {
        setTogglingHolidayDate(dateKey);
        try {
            const res = await api.post('/api/payroll/grant-employee-holiday', { userId, dateKey, grant });
            setBreakdownData(prev => ({
                ...res.data,
                existing: prev?.existing
            }));
            fetchData();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to update holiday');
        } finally {
            setTogglingHolidayDate(null);
        }
    };

    const handleVerifyBreakdownLocation = async (attendanceId, status) => {
        if (!attendanceId) return;
        try {
            await api.put(`/api/attendance/${attendanceId}/verify-location`, { status });
            setBreakdownData(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    breakdown: prev.breakdown.map(d =>
                        d.attendanceId === attendanceId
                            ? { ...d, locationVerification: { ...(d.locationVerification || {}), status } }
                            : d
                    )
                };
            });
        } catch {
            alert('Failed to verify location');
        }
    };

    const handleGenerateSingle = async (userId, bonus, deductions, status = 'Finalized') => {
        setGenerating(true);
        try {
            await api.post('/api/payroll/generate', {
                userId,
                month,
                year,
                bonus,
                deductions,
                status
            });
            setIsBreakdownOpen(false);
            await fetchData();
        } catch (err) {
            console.error('Error generating single:', err);
        } finally {
            setGenerating(false);
        }
    };

    const filteredEmployees = useMemo(() => {
        return employees.filter(emp => {
            if (searchTerm.trim() && !emp.fullName.toLowerCase().includes(searchTerm.toLowerCase()) && !emp.designation?.toLowerCase().includes(searchTerm.toLowerCase())) {
                return false;
            }
            if (scheduleFilter === 'SunOnly' && !isSunOnlySchedule(emp.weeklyOffDays)) return false;
            if (scheduleFilter === 'SatSun' && !isSatSunSchedule(emp.weeklyOffDays)) return false;
            if (scheduleFilter === 'Custom' && (isSunOnlySchedule(emp.weeklyOffDays) || isSatSunSchedule(emp.weeklyOffDays))) return false;
            return true;
        });
    }, [employees, searchTerm, scheduleFilter]);

    const totalPayout = employees.reduce((acc, emp) => acc + (emp.payroll?.netSalary || 0), 0);
    const draftCount = employees.filter(emp => emp.status === 'Draft').length;
    const finalizedCount = employees.filter(emp => emp.status === 'Finalized' || emp.status === 'Paid').length;
    const satSunCount = employees.filter(emp => isSatSunSchedule(emp.weeklyOffDays)).length;
    const monthLabel = MONTHS.find(m => m.value === month)?.label || month;

    return (
        <div className="space-y-6 pb-20 animate-fade-in">
            {/* ══════════════════════════════════════════════════
                EXECUTIVE HEADER & CONTROLS
            ══════════════════════════════════════════════════ */}
            <div className="glass-card p-5 sm:p-6 border border-white/10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-5">
                <div className="flex items-center gap-4">
                    <div className="w-13 h-13 p-3 rounded-2xl bg-gradient-to-br from-emerald-500/30 via-teal-500/20 to-cyan-500/25 border border-emerald-400/35 shadow-[0_0_25px_rgba(16,185,129,0.22)] shrink-0">
                        <IndianRupee className="w-7 h-7 text-emerald-300" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Advanced <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">Payroll Console</span>
                        </h1>
                        <p className="text-xs font-semibold text-slate-400 mt-0.5">
                            Mon–Sat / Mon–Fri per-employee weekly offs, monthly holidays &amp; exact working-day calculation
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
                    {/* Month & Year Picker */}
                    <div className="flex items-center gap-2 bg-slate-900/90 px-3 py-2 rounded-2xl border border-white/15">
                        <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                        <select value={month} onChange={(e) => setMonth(e.target.value)} className="bg-transparent text-white outline-none border-none font-bold text-xs cursor-pointer">
                            {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                        </select>
                        <div className="w-px h-4 bg-white/15" />
                        <select value={year} onChange={(e) => setYear(e.target.value)} className="bg-transparent text-white outline-none border-none font-bold text-xs cursor-pointer">
                            <option value="2027">2027</option>
                            <option value="2026">2026</option>
                            <option value="2025">2025</option>
                        </select>
                    </div>

                    <button
                        type="button"
                        onClick={openAddHolidayModal}
                        className="px-4 py-2.5 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/35 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all"
                    >
                        <CalendarHeart size={15} />
                        <span>Add Holiday</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleGenerateAll}
                        disabled={processingAll}
                        className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
                    >
                        <RefreshCcw className={`w-3.5 h-3.5 ${processingAll ? 'animate-spin' : ''}`} />
                        <span>Sync Drafts</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleFinalizeAll}
                        disabled={finalizingAll || draftCount === 0}
                        className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-45"
                    >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Finalize ({draftCount})</span>
                    </button>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
                4 KPI METRIC CARDS
            ══════════════════════════════════════════════════ */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-5 border border-white/10 flex justify-between items-center">
                    <div>
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Active Staff</p>
                        <h4 className="text-2xl sm:text-3xl font-black text-white mt-1 font-mono">{employees.length}</h4>
                        <p className="text-[10px] text-cyan-300 font-bold mt-1">
                            {satSunCount} Sat+Sun • {employees.length - satSunCount} Sun Only
                        </p>
                    </div>
                    <div className="p-3 bg-blue-500/15 rounded-2xl text-blue-400 border border-blue-400/20">
                        <Users className="w-5 h-5" />
                    </div>
                </div>

                <div className="glass-card p-5 border border-white/10 flex justify-between items-center">
                    <div>
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">{monthLabel} Holidays</p>
                        <h4 className="text-2xl sm:text-3xl font-black text-cyan-300 mt-1 font-mono">{monthHolidays.length}</h4>
                        <p className="text-[10px] text-slate-400 font-semibold mt-1">Extra paid holidays</p>
                    </div>
                    <div className="p-3 bg-cyan-500/15 rounded-2xl text-cyan-300 border border-cyan-400/20">
                        <CalendarHeart className="w-5 h-5" />
                    </div>
                </div>

                <div className="glass-card p-5 border border-white/10 flex justify-between items-center">
                    <div>
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Draft / Finalized</p>
                        <h4 className="text-2xl sm:text-3xl font-black text-white mt-1 font-mono">
                            <span className="text-amber-300">{draftCount}</span>
                            <span className="text-slate-600 mx-1">/</span>
                            <span className="text-emerald-400">{finalizedCount}</span>
                        </h4>
                        <p className="text-[10px] text-slate-400 font-semibold mt-1">Payroll status</p>
                    </div>
                    <div className="p-3 bg-amber-500/15 rounded-2xl text-amber-300 border border-amber-400/20">
                        <Calculator className="w-5 h-5" />
                    </div>
                </div>

                <div className="glass-card p-5 border border-emerald-500/25 bg-emerald-500/[0.04] flex justify-between items-center">
                    <div>
                        <p className="text-[10px] font-black uppercase text-emerald-300 tracking-widest">Total Payout</p>
                        <h4 className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 font-mono truncate">
                            ₹{totalPayout.toLocaleString('en-IN')}
                        </h4>
                        <p className="text-[10px] text-slate-400 font-semibold mt-1">{monthLabel} {year}</p>
                    </div>
                    <div className="p-3 bg-emerald-500/20 rounded-2xl text-emerald-300 border border-emerald-400/30">
                        <IndianRupee className="w-5 h-5" />
                    </div>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
                MONTHLY HOLIDAYS MANAGER STRIP
            ══════════════════════════════════════════════════ */}
            <div className="glass-card p-4 sm:p-5 border border-cyan-400/20 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                            <Gift size={16} />
                        </div>
                        <div>
                            <h2 className="text-sm font-black text-white uppercase tracking-wider">
                                {monthLabel} {year} Declared Holidays
                            </h2>
                            <p className="text-[11px] text-slate-400">
                                Holidays added here automatically adjust working days &amp; recalculate payroll (Mon–Sat / Mon–Fri)
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={openAddHolidayModal}
                        className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/35 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
                    >
                        <Plus size={14} /> Add {monthLabel} Holiday
                    </button>
                </div>

                {monthHolidays.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-dashed border-white/10 text-xs text-slate-400 flex items-center justify-between flex-wrap gap-2">
                        <span>No extra festival or company holidays added for {monthLabel} {year} yet. Weekly offs apply automatically per employee.</span>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2.5">
                        {monthHolidays.map((h) => {
                            const dt = h.dateKey ? new Date(`${h.dateKey}T00:00:00`) : new Date(h.date);
                            const isSpecific = h.scope === 'specific';
                            const empNames = (h.employees || []).map(e => e.fullName?.split(' ')[0]).filter(Boolean);
                            return (
                                <div
                                    key={h._id}
                                    className="px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-500/15 to-indigo-500/15 border border-cyan-400/30 flex items-center gap-3 text-xs"
                                >
                                    <div className="text-center px-2 py-1 rounded-lg bg-slate-950/70 border border-white/10 leading-tight">
                                        <div className="text-[10px] font-black text-cyan-300 uppercase">
                                            {dt.toLocaleDateString('en-IN', { month: 'short' })}
                                        </div>
                                        <div className="text-sm font-black text-white font-mono">
                                            {String(dt.getDate()).padStart(2, '0')}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="font-black text-white flex items-center gap-1.5">
                                            <span>{h.title}</span>
                                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] uppercase text-cyan-200">
                                                {h.type}
                                            </span>
                                        </div>
                                        <div className="text-[10px] text-slate-300 mt-0.5">
                                            {dt.toLocaleDateString('en-IN', { weekday: 'long' })} •{' '}
                                            {isSpecific
                                                ? `For: ${empNames.slice(0, 3).join(', ')}${empNames.length > 3 ? ` +${empNames.length - 3}` : ''}`
                                                : 'All Employees'}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteHoliday(h._id)}
                                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition-colors"
                                        title="Remove Holiday"
                                    >
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ══════════════════════════════════════════════════
                EMPLOYEE PAYROLL ROSTER + WEEKLY OFF SELECTOR
            ══════════════════════════════════════════════════ */}
            <div className="glass-card border border-white/10 overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 bg-white/[0.02]">
                    <div>
                        <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2.5">
                            <span className="w-1.5 h-6 bg-emerald-400 rounded-full inline-block" />
                            Employee Payroll &amp; Weekly Holiday Roster
                        </h2>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            Assign <strong>Sat + Sun</strong> (5-day) or <strong>Sun Only</strong> (Mon–Sat) per employee with 1 click
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                        <div className="relative flex-1 lg:w-64">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Search employee..."
                                className="glass-input w-full pl-10 pr-3 py-2 text-xs"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                            {[
                                { id: 'All', label: 'All' },
                                { id: 'SunOnly', label: 'Sun Only' },
                                { id: 'SatSun', label: 'Sat + Sun' }
                            ].map(f => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setScheduleFilter(f.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                                        scheduleFilter === f.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                                    }`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Desktop Table */}
                <div className="hidden lg:block overflow-x-auto custom-scrollbar">
                    <table className="w-full min-w-[1040px] text-left border-collapse">
                        <thead className="bg-white/[0.03] border-b border-white/10 text-[10px] uppercase text-slate-400 font-black tracking-wider">
                            <tr>
                                <th className="py-3.5 px-4 whitespace-nowrap">Employee</th>
                                <th className="py-3.5 px-3 whitespace-nowrap">Weekly Holiday Rule</th>
                                <th className="py-3.5 px-3 whitespace-nowrap">Month Calendar</th>
                                <th className="py-3.5 px-3 text-right whitespace-nowrap">Base Salary</th>
                                <th className="py-3.5 px-3 whitespace-nowrap">Bonus (+)</th>
                                <th className="py-3.5 px-3 whitespace-nowrap">Deduct (-)</th>
                                <th className="py-3.5 px-3 text-right whitespace-nowrap">Net Payable</th>
                                <th className="py-3.5 px-3 text-center whitespace-nowrap">Status</th>
                                <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06] text-sm">
                            {loading ? (
                                <tr><td colSpan="9" className="p-16 text-center text-emerald-400 font-bold">Loading payroll roster...</td></tr>
                            ) : filteredEmployees.length === 0 ? (
                                <tr><td colSpan="9" className="p-16 text-center text-slate-400 font-bold">No matching employees found.</td></tr>
                            ) : filteredEmployees.map((emp) => {
                                const counts = computeEmployeeMonthCounts(emp._id, emp.weeklyOffDays, month, year, monthHolidays);
                                const isSatSun = isSatSunSchedule(emp.weeklyOffDays);
                                const isSunOnly = isSunOnlySchedule(emp.weeklyOffDays);
                                const isSavingThis = savingScheduleId === emp._id;

                                return (
                                    <tr key={emp._id} className="hover:bg-white/[0.03] transition-colors">
                                        <td className="py-3.5 px-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-9 h-9 bg-gradient-to-br from-emerald-500 to-cyan-600 rounded-xl flex items-center justify-center text-white font-black text-xs shrink-0">
                                                    {emp.fullName.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="font-bold text-white text-sm truncate max-w-[160px]">{emp.fullName}</div>
                                                    <div className="text-[10px] text-slate-400 uppercase font-semibold truncate max-w-[160px]">{emp.designation}</div>
                                                </div>
                                            </div>
                                        </td>

                                        {/* 1-Click Weekly Off Schedule Toggle */}
                                        <td className="py-3.5 px-3 whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-white/10">
                                                <button
                                                    type="button"
                                                    disabled={isSavingThis}
                                                    onClick={() => handleQuickScheduleChange(emp._id, [0])}
                                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                                                        isSunOnly
                                                            ? 'bg-cyan-500 text-slate-950 shadow'
                                                            : 'text-slate-300 hover:text-white'
                                                    }`}
                                                    title="Mon–Sat Working, Only Sunday Off"
                                                >
                                                    Sun Only
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isSavingThis}
                                                    onClick={() => handleQuickScheduleChange(emp._id, [0, 6])}
                                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                                                        isSatSun
                                                            ? 'bg-purple-500 text-white shadow'
                                                            : 'text-slate-300 hover:text-white'
                                                    }`}
                                                    title="Mon–Fri Working, Saturday & Sunday Off"
                                                >
                                                    Sat + Sun
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isSavingThis}
                                                    onClick={() => openCustomScheduleModal(emp)}
                                                    className={`p-1 rounded-lg text-[10px] transition-all ${
                                                        !isSunOnly && !isSatSun
                                                            ? 'bg-amber-500 text-slate-950'
                                                            : 'text-slate-400 hover:text-white hover:bg-white/10'
                                                    }`}
                                                    title="Custom Weekly Off Days"
                                                >
                                                    <SlidersHorizontal size={12} />
                                                </button>
                                            </div>
                                        </td>

                                        {/* Live Working Days & Holidays Summary */}
                                        <td className="py-3.5 px-3 whitespace-nowrap">
                                            <div className="text-xs font-bold text-white font-mono">
                                                {counts.workingDays} <span className="text-slate-400 font-sans font-semibold text-[10px]">Work Days</span>
                                            </div>
                                            <div className="text-[10px] text-cyan-300 font-semibold">
                                                {counts.weeklyOffs} W/Off {counts.extraHolidays > 0 ? `+ ${counts.extraHolidays} Hol` : ''}
                                            </div>
                                        </td>

                                        <td className="py-3.5 px-3 text-right font-mono font-bold text-slate-200 whitespace-nowrap">
                                            ₹{(emp.baseSalary || 0).toLocaleString('en-IN')}
                                        </td>

                                        <td className="py-3.5 px-3 whitespace-nowrap">
                                            <input
                                                type="number"
                                                key={`bonus-${emp._id}-${emp.payroll?.bonus || 0}`}
                                                className="w-20 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1 text-emerald-300 font-mono font-bold text-xs outline-none focus:border-emerald-400"
                                                defaultValue={emp.payroll?.bonus || 0}
                                                onBlur={(e) => handleUpdateFinancials(emp._id, e.target.value, emp.payroll?.deductions || 0)}
                                            />
                                        </td>

                                        <td className="py-3.5 px-3 whitespace-nowrap">
                                            <input
                                                type="number"
                                                key={`ded-${emp._id}-${emp.payroll?.deductions || 0}`}
                                                className="w-20 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1 text-rose-300 font-mono font-bold text-xs outline-none focus:border-rose-400"
                                                defaultValue={emp.payroll?.deductions || 0}
                                                onBlur={(e) => handleUpdateFinancials(emp._id, emp.payroll?.bonus || 0, e.target.value)}
                                            />
                                        </td>

                                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                                            <div className="font-mono font-black text-emerald-400 text-base">
                                                ₹{(emp.payroll?.netSalary || 0).toLocaleString('en-IN')}
                                            </div>
                                        </td>

                                        <td className="py-3.5 px-3 text-center whitespace-nowrap">
                                            <span className={`px-2.5 py-1 rounded-full text-[10px] uppercase font-black border ${
                                                emp.status === 'Finalized' || emp.status === 'Paid'
                                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                                    : emp.status === 'Draft'
                                                    ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                                    : 'bg-white/5 text-slate-400 border-white/10'
                                            }`}>
                                                {emp.status}
                                            </span>
                                        </td>

                                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleViewBreakdown(emp)}
                                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 text-[11px] font-bold inline-flex items-center gap-1"
                                                    title="View Daily Breakdown & Grant Holidays"
                                                >
                                                    <Eye size={13} /> Details
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleUpdateFinancials(emp._id, emp.payroll?.bonus || 0, emp.payroll?.deductions || 0)}
                                                    className="p-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/25"
                                                    title="Recalculate Salary"
                                                >
                                                    <RefreshCcw size={13} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Mobile / Tablet Responsive Cards */}
                <div className="lg:hidden divide-y divide-white/10">
                    {loading ? (
                        <div className="p-10 text-center text-emerald-400 font-bold text-sm">Loading payroll...</div>
                    ) : filteredEmployees.map((emp) => {
                        const counts = computeEmployeeMonthCounts(emp._id, emp.weeklyOffDays, month, year, monthHolidays);
                        const isSatSun = isSatSunSchedule(emp.weeklyOffDays);
                        const isSunOnly = isSunOnlySchedule(emp.weeklyOffDays);

                        return (
                            <div key={emp._id} className="p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-cyan-600 rounded-xl flex items-center justify-center text-white font-black text-sm shrink-0">
                                            {emp.fullName.charAt(0).toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-black text-white text-sm truncate">{emp.fullName}</div>
                                            <div className="text-[11px] text-slate-300 truncate">{emp.designation}</div>
                                        </div>
                                    </div>
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase font-black border shrink-0 ${
                                        emp.status === 'Finalized' || emp.status === 'Paid'
                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                            : emp.status === 'Draft'
                                            ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                            : 'bg-white/5 text-slate-300 border-white/10'
                                    }`}>
                                        {emp.status}
                                    </span>
                                </div>

                                {/* Mobile Weekly Off Selector */}
                                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                                    <div className="text-[11px] text-slate-200 font-bold">
                                        {counts.workingDays} Work • {counts.totalOffs} Off
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => handleQuickScheduleChange(emp._id, [0])}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${isSunOnly ? 'bg-cyan-500 text-slate-950' : 'bg-white/10 text-slate-200'}`}
                                        >
                                            Sun Only
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleQuickScheduleChange(emp._id, [0, 6])}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${isSatSun ? 'bg-purple-500 text-white' : 'bg-white/10 text-slate-200'}`}
                                        >
                                            Sat+Sun
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openCustomScheduleModal(emp)}
                                            className="p-1.5 rounded-lg bg-white/10 text-slate-200"
                                        >
                                            <SlidersHorizontal size={12} />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="p-2.5 rounded-xl bg-black/30 border border-white/10">
                                        <span className="text-[10px] text-slate-400 block">Base Salary</span>
                                        <span className="font-mono font-bold text-white">₹{(emp.baseSalary || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
                                        <span className="text-[10px] text-emerald-300 block">Net Payable</span>
                                        <span className="font-mono font-black text-emerald-400">₹{(emp.payroll?.netSalary || 0).toLocaleString('en-IN')}</span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handleViewBreakdown(emp)}
                                        className="flex-1 py-2 rounded-xl bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 text-xs font-bold flex items-center justify-center gap-1.5"
                                    >
                                        <Eye size={14} /> Daily Breakdown &amp; Holidays
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleUpdateFinancials(emp._id, emp.payroll?.bonus || 0, emp.payroll?.deductions || 0)}
                                        className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                                    >
                                        <RefreshCcw size={14} />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
                MODAL 1: ADD MONTHLY HOLIDAY (ALL OR SPECIFIC EMPLOYEES)
            ══════════════════════════════════════════════════ */}
            {isHolidayModalOpen && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-lg" onClick={() => setIsHolidayModalOpen(false)}>
                    <div onClick={e => e.stopPropagation()} className="bg-[#0b1226] border border-white/20 rounded-2xl sm:rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl">
                        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.03]">
                            <div className="flex items-center gap-2.5">
                                <CalendarHeart className="text-cyan-400" size={20} />
                                <h3 className="text-base font-black text-white">Add Monthly Paid Holiday</h3>
                            </div>
                            <button type="button" onClick={() => setIsHolidayModalOpen(false)} className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center text-white">
                                <X size={17} />
                            </button>
                        </div>

                        <form onSubmit={handleCreateHoliday} className="p-5 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">Holiday Date *</label>
                                    <input
                                        required
                                        type="date"
                                        value={holidayForm.date}
                                        onChange={e => setHolidayForm({ ...holidayForm, date: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-sm bg-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">Holiday Type</label>
                                    <select
                                        value={holidayForm.type}
                                        onChange={e => setHolidayForm({ ...holidayForm, type: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs"
                                    >
                                        <option value="Festival">Festival</option>
                                        <option value="Public">Public Holiday</option>
                                        <option value="Company">Company Off</option>
                                        <option value="Optional">Optional / Special</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-300 mb-1">Holiday Name *</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="e.g. Diwali, Republic Day, Ganesh Chaturthi, Team Off"
                                    value={holidayForm.title}
                                    onChange={e => setHolidayForm({ ...holidayForm, title: e.target.value })}
                                    className="glass-input w-full py-2.5 px-3 text-sm"
                                />
                            </div>

                            <div className="space-y-2.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                                <label className="block text-[11px] font-bold uppercase text-cyan-300">Apply Holiday To</label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setHolidayForm(prev => ({ ...prev, scope: 'all', employees: [] }))}
                                        className={`py-2 px-3 rounded-xl text-xs font-bold border ${
                                            holidayForm.scope === 'all'
                                                ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                                                : 'bg-white/5 text-slate-200 border-white/10'
                                        }`}
                                    >
                                        All Employees
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setHolidayForm(prev => ({ ...prev, scope: 'specific' }))}
                                        className={`py-2 px-3 rounded-xl text-xs font-bold border ${
                                            holidayForm.scope === 'specific'
                                                ? 'bg-purple-500 text-white border-purple-300'
                                                : 'bg-white/5 text-slate-200 border-white/10'
                                        }`}
                                    >
                                        Specific Employees
                                    </button>
                                </div>

                                {holidayForm.scope === 'specific' && (
                                    <div className="max-h-36 overflow-y-auto custom-scrollbar flex flex-wrap gap-1.5 p-2 rounded-xl bg-black/30 border border-white/10">
                                        {employees.map(emp => {
                                            const selected = holidayForm.employees.includes(emp._id);
                                            return (
                                                <button
                                                    key={emp._id}
                                                    type="button"
                                                    onClick={() =>
                                                        setHolidayForm(prev => ({
                                                            ...prev,
                                                            employees: selected
                                                                ? prev.employees.filter(id => id !== emp._id)
                                                                : [...prev.employees, emp._id]
                                                        }))
                                                    }
                                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                                                        selected
                                                            ? 'bg-purple-500 text-white border-purple-300'
                                                            : 'bg-white/5 text-slate-200 border-white/10'
                                                    }`}
                                                >
                                                    {emp.fullName}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2 border-t border-white/10">
                                <button type="button" onClick={() => setIsHolidayModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-300">
                                    Cancel
                                </button>
                                <button type="submit" disabled={savingHoliday} className="glass-button px-6 py-2.5 text-xs font-black uppercase">
                                    {savingHoliday ? 'Adding...' : 'Save Holiday'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════
                MODAL 2: CUSTOM WEEKLY OFF DAYS PER EMPLOYEE
            ══════════════════════════════════════════════════ */}
            {customScheduleEmp && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 backdrop-blur-lg" onClick={() => setCustomScheduleEmp(null)}>
                    <div onClick={e => e.stopPropagation()} className="bg-[#0b1226] border border-white/20 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-black text-white">Weekly Off Schedule</h3>
                                <p className="text-xs text-cyan-300 font-semibold">{customScheduleEmp.fullName}</p>
                            </div>
                            <button type="button" onClick={() => setCustomScheduleEmp(null)} className="p-2 rounded-xl bg-white/5 text-slate-300">
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setCustomOffDays([0])}
                                className="flex-1 py-2 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-xs font-bold"
                            >
                                Only Sunday (Mon–Sat)
                            </button>
                            <button
                                type="button"
                                onClick={() => setCustomOffDays([0, 6])}
                                className="flex-1 py-2 rounded-xl bg-purple-500/15 border border-purple-400/30 text-purple-200 text-xs font-bold"
                            >
                                Sat + Sun (Mon–Fri)
                            </button>
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-400 mb-2">Tap days to mark as Weekly Off:</label>
                            <div className="grid grid-cols-7 gap-1.5">
                                {WEEKDAYS.map(day => {
                                    const active = customOffDays.includes(day.id);
                                    return (
                                        <button
                                            key={day.id}
                                            type="button"
                                            onClick={() =>
                                                setCustomOffDays(prev =>
                                                    active ? prev.filter(d => d !== day.id) : [...prev, day.id].sort((a, b) => a - b)
                                                )
                                            }
                                            className={`py-2.5 rounded-xl text-xs font-black border transition-all ${
                                                active
                                                    ? 'bg-purple-500 text-white border-purple-300 shadow'
                                                    : 'bg-white/5 text-slate-300 border-white/10'
                                            }`}
                                        >
                                            {day.short}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                            <button type="button" onClick={() => setCustomScheduleEmp(null)} className="px-4 py-2 text-xs font-bold text-slate-300">
                                Cancel
                            </button>
                            <button type="button" onClick={handleSaveCustomSchedule} className="glass-button px-5 py-2 text-xs font-black uppercase">
                                Save Schedule
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════
                MODAL 3: DAILY BREAKDOWN & PER-DAY HOLIDAY GRANT
            ══════════════════════════════════════════════════ */}
            {isBreakdownOpen && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-lg" onClick={() => setIsBreakdownOpen(false)}>
                    <div onClick={e => e.stopPropagation()} className="bg-[#0b1124] border border-white/20 rounded-2xl sm:rounded-3xl w-full max-w-6xl max-h-[92dvh] overflow-hidden flex flex-col shadow-2xl">
                        <div className="p-4 sm:p-6 border-b border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center bg-white/[0.03] gap-4 shrink-0">
                            <div>
                                <h3 className="text-xl sm:text-2xl font-black text-white flex items-center gap-3">
                                    <div className="p-2 bg-emerald-500/20 border border-emerald-400/35 rounded-xl text-emerald-300">
                                        <Calculator className="w-5 h-5" />
                                    </div>
                                    Salary <span className="text-emerald-400">Breakdown</span>
                                </h3>
                                {breakdownData && (
                                    <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                                        <span className="font-black text-white">{breakdownData.user.name}</span>
                                        <span className="text-slate-500">•</span>
                                        <span className="text-cyan-300 font-bold">{monthLabel} {year}</span>
                                        <span className="text-slate-500">•</span>
                                        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-white/5 border border-white/10">
                                            <button
                                                type="button"
                                                onClick={() => handleQuickScheduleChange(breakdownData.user.id, [0])}
                                                className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                                    isSunOnlySchedule(breakdownData.user.weeklyOffDays) ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                                                }`}
                                            >
                                                Sun Only
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleQuickScheduleChange(breakdownData.user.id, [0, 6])}
                                                className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                                    isSatSunSchedule(breakdownData.user.weeklyOffDays) ? 'bg-purple-500 text-white' : 'text-slate-300'
                                                }`}
                                            >
                                                Sat + Sun
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center gap-2.5 w-full md:w-auto">
                                {breakdownData && (
                                    <button
                                        type="button"
                                        onClick={() => handleGenerateSingle(breakdownData.user.id, breakdownData.existing?.bonus || 0, breakdownData.existing?.deductions || 0, 'Finalized')}
                                        disabled={generating}
                                        className="flex-1 md:flex-none bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                                    >
                                        <CheckCircle className="w-4 h-4" />
                                        {generating ? 'Saving...' : 'Finalize Salary'}
                                    </button>
                                )}
                                <button type="button" onClick={() => setIsBreakdownOpen(false)} className="p-2.5 bg-white/5 hover:bg-rose-500/20 rounded-xl text-slate-300 hover:text-rose-300 border border-white/10">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1">
                            {breakdownLoading ? (
                                <div className="py-20 flex flex-col items-center gap-4">
                                    <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-400 rounded-full animate-spin" />
                                    <div className="text-xs font-black text-emerald-400 uppercase tracking-widest">Calculating Accurate Payroll...</div>
                                </div>
                            ) : breakdownData ? (
                                <div className="space-y-6">
                                    {/* 6 Accurate Summary Cards */}
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                                        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/30">
                                            <div className="text-[10px] text-emerald-300 uppercase font-black">Calculated Net</div>
                                            <div className="text-xl font-black text-white mt-1 font-mono">₹{breakdownData.summary.netSalary.toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-400/25">
                                            <div className="text-[10px] text-cyan-300 uppercase font-black">Working Days</div>
                                            <div className="text-xl font-black text-white mt-1 font-mono">{breakdownData.summary.workingDays}</div>
                                            <div className="text-[10px] text-slate-400">of {breakdownData.summary.totalDays} days</div>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-400/25">
                                            <div className="text-[10px] text-purple-300 uppercase font-black">Offs + Holidays</div>
                                            <div className="text-xl font-black text-white mt-1 font-mono">{breakdownData.summary.holidays}</div>
                                            <div className="text-[10px] text-slate-400">{breakdownData.summary.weeklyOffs} W/Off + {breakdownData.summary.monthlyHolidays} Hol</div>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                                            <div className="text-[10px] text-slate-300 uppercase font-black">Present / Absent</div>
                                            <div className="text-xl font-black text-white mt-1 font-mono">
                                                <span className="text-emerald-400">{breakdownData.summary.presentDays}</span>
                                                <span className="text-slate-600 mx-1">/</span>
                                                <span className="text-rose-400">{breakdownData.summary.absentDays ?? 0}</span>
                                            </div>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/25">
                                            <div className="text-[10px] text-rose-300 uppercase font-black">Absence Cuts</div>
                                            <div className="text-xl font-black text-rose-300 mt-1 font-mono">-₹{breakdownData.summary.totalCuts.toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-400/25">
                                            <div className="text-[10px] text-indigo-300 uppercase font-black">Daily Rate / OT</div>
                                            <div className="text-lg font-black text-white mt-1 font-mono">₹{breakdownData.summary.dailyRate.toLocaleString('en-IN')}</div>
                                            <div className="text-[10px] text-purple-300 font-mono">OT: +₹{breakdownData.summary.totalOvertimePay.toLocaleString('en-IN')}</div>
                                        </div>
                                    </div>

                                    {/* Daily Attendance & Holiday Table */}
                                    <div className="border border-white/10 rounded-2xl overflow-x-auto custom-scrollbar bg-slate-900/40">
                                        <table className="w-full min-w-[900px] text-left text-xs border-collapse">
                                            <thead className="bg-white/5 border-b border-white/10 uppercase text-[10px] font-black text-slate-400">
                                                <tr>
                                                    <th className="p-3.5 whitespace-nowrap">Date</th>
                                                    <th className="p-3.5 whitespace-nowrap">Status / Holiday</th>
                                                    <th className="p-3.5 whitespace-nowrap">In / Out</th>
                                                    <th className="p-3.5 whitespace-nowrap">GPS Location</th>
                                                    <th className="p-3.5 whitespace-nowrap">Duration</th>
                                                    <th className="p-3.5 text-right whitespace-nowrap">Cut</th>
                                                    <th className="p-3.5 text-right whitespace-nowrap">OT</th>
                                                    <th className="p-3.5 text-right whitespace-nowrap">Earned</th>
                                                    <th className="p-3.5 text-right whitespace-nowrap">Holiday Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5">
                                                {breakdownData.breakdown.map((day, idx) => {
                                                    const vStatus = day.locationVerification?.status || 'Unverified';
                                                    const isBusy = togglingHolidayDate === day.dateKey;
                                                    return (
                                                        <tr
                                                            key={idx}
                                                            className={`transition-colors ${
                                                                day.status === 'Weekly Off'
                                                                    ? 'bg-purple-500/[0.04]'
                                                                    : day.status === 'Holiday'
                                                                    ? 'bg-cyan-500/[0.05]'
                                                                    : 'hover:bg-white/[0.03]'
                                                            }`}
                                                        >
                                                            <td className="p-3.5 whitespace-nowrap">
                                                                <div className="text-white font-black">{new Date(day.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</div>
                                                                <div className="text-[10px] text-slate-400 uppercase">{new Date(day.date).toLocaleDateString('en-GB', { weekday: 'short' })}</div>
                                                            </td>
                                                            <td className="p-3.5 whitespace-nowrap">
                                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] uppercase font-black border inline-block ${
                                                                    day.status === 'Present' || day.status === 'Checked-Out' || day.status === 'Over Work' || day.status === 'Full Day'
                                                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                                                        : day.status === 'Holiday'
                                                                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                                                                        : day.status === 'Weekly Off'
                                                                        ? 'bg-purple-500/15 text-purple-300 border-purple-400/30'
                                                                        : day.status === 'Upcoming'
                                                                        ? 'bg-slate-500/10 text-slate-400 border-white/10'
                                                                        : day.status === 'Absent' || day.status === 'Forgot Check-Out'
                                                                        ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                                                                        : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                                                }`}>
                                                                    {day.holidayLabel || day.status}
                                                                </span>
                                                            </td>
                                                            <td className="p-3.5 text-slate-300 font-mono whitespace-nowrap">
                                                                {day.checkIn ? (
                                                                    <span>
                                                                        <span className="text-emerald-400">{new Date(day.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                        {' → '}
                                                                        <span className="text-rose-300">{day.checkOut ? new Date(day.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}</span>
                                                                    </span>
                                                                ) : <span className="text-slate-600">—</span>}
                                                            </td>
                                                            <td className="p-3.5 whitespace-nowrap">
                                                                {day.checkInLocation?.mapUrl ? (
                                                                    <div className="flex items-center gap-1.5">
                                                                        <a href={day.checkInLocation.mapUrl} target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline inline-flex items-center gap-0.5">
                                                                            <MapPin size={11} /> In <ExternalLink size={9} />
                                                                        </a>
                                                                        {day.checkOutLocation?.mapUrl && (
                                                                            <a href={day.checkOutLocation.mapUrl} target="_blank" rel="noreferrer" className="text-purple-400 hover:underline inline-flex items-center gap-0.5">
                                                                                Out <ExternalLink size={9} />
                                                                            </a>
                                                                        )}
                                                                        {day.attendanceId && vStatus !== 'Admin Verified' && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleVerifyBreakdownLocation(day.attendanceId, 'Admin Verified')}
                                                                                className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold"
                                                                            >
                                                                                ✓ Verify
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                ) : <span className="text-slate-600">—</span>}
                                                            </td>
                                                            <td className="p-3.5 font-mono text-slate-200 whitespace-nowrap">
                                                                {day.durationSeconds > 0
                                                                    ? `${Math.floor(day.durationSeconds / 3600)}h ${Math.floor((day.durationSeconds % 3600) / 60)}m`
                                                                    : (day.hours > 0 ? `${day.hours}h` : '—')}
                                                            </td>
                                                            <td className="p-3.5 text-right font-mono font-bold text-rose-400 whitespace-nowrap">
                                                                {day.cutAmount > 0 ? `-₹${day.cutAmount}` : '—'}
                                                            </td>
                                                            <td className="p-3.5 text-right font-mono font-bold text-purple-300 whitespace-nowrap">
                                                                {day.overtimePay > 0 ? `+₹${day.overtimePay}` : '—'}
                                                            </td>
                                                            <td className="p-3.5 text-right font-mono font-black text-emerald-400 whitespace-nowrap">
                                                                {day.dailyPay > 0 ? `₹${day.dailyPay.toLocaleString('en-IN')}` : (day.isWeeklyOff || day.isCompanyHoliday ? 'Paid Off' : '₹0')}
                                                            </td>
                                                            <td className="p-3.5 text-right whitespace-nowrap">
                                                                {!day.isWeeklyOff && (
                                                                    day.status === 'Holiday' && day.attendanceId ? (
                                                                        <button
                                                                            type="button"
                                                                            disabled={isBusy}
                                                                            onClick={() => handleGrantDayHoliday(breakdownData.user.id, day.dateKey, false)}
                                                                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/25 text-[10px] font-bold"
                                                                        >
                                                                            {isBusy ? '...' : 'Undo Holiday'}
                                                                        </button>
                                                                    ) : !day.isCompanyHoliday ? (
                                                                        <button
                                                                            type="button"
                                                                            disabled={isBusy}
                                                                            onClick={() => handleGrantDayHoliday(breakdownData.user.id, day.dateKey, true)}
                                                                            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold"
                                                                        >
                                                                            {isBusy ? '...' : '+ Give Holiday'}
                                                                        </button>
                                                                    ) : (
                                                                        <span className="text-[10px] text-cyan-300 font-semibold">Month Hol.</span>
                                                                    )
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center py-20">
                                    <AlertCircle className="w-14 h-14 text-slate-600 mx-auto mb-3" />
                                    <p className="text-slate-400 font-bold text-sm">Failed to load detailed breakdown.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Payroll;
