import { useState, useEffect, useMemo, useRef } from 'react';
import api from '../../api/axios';
import {
    Send, FileText, Plus, X, Trash2, Building2, ListChecks,
    CheckCircle2, ChevronDown, ChevronUp, Edit2, Paperclip,
    Calendar, Clock, Search, Filter, MoreVertical, Copy,
    Eye, LayoutGrid, Check, AlertCircle, ArrowUpDown,
    Flame, Sparkles, Timer, Layers, ExternalLink, Download,
    RotateCcw, ShieldCheck, ChevronRight, ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const EmployeeWorkLog = () => {
    // -------------------------------------------------------------------------
    // Core Data & State
    // -------------------------------------------------------------------------
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [companies, setCompanies] = useState([]);
    const [highlightedCompanyId, setHighlightedCompanyId] = useState(null);

    // Screen 4: Full-Screen Company Log View State
    const [activeCompanyView, setActiveCompanyView] = useState(null); // Group object or null

    // Work Item Detail Modal State (Opens when a work card inside company view is clicked)
    const [selectedDetailLog, setSelectedDetailLog] = useState(null);
    const [copiedNotes, setCopiedNotes] = useState(false);

    // Screen 2: Center Modal Create/Edit Log Form State
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [editModeId, setEditModeId] = useState(null);

    // Form Data & Validation
    const [formData, setFormData] = useState({
        title: '',
        type: 'Development',
        duration: '',
        description: '',
        company: ''
    });
    const [formErrors, setFormErrors] = useState({});
    const [steps, setSteps] = useState([]);
    const [stepInput, setStepInput] = useState({ text: '', type: 'Development' });
    const [attachments, setAttachments] = useState([]);
    const [existingAttachments, setExistingAttachments] = useState([]);

    // Category / Work Types
    const defaultTypes = ['Development', 'Support', 'Network', 'Meeting', 'Bug Fix', 'Design', 'Testing', 'Documentation'];
    const [workTypes, setWorkTypes] = useState(() => {
        const saved = localStorage.getItem('employeeWorkTypesList');
        return saved ? JSON.parse(saved) : defaultTypes;
    });
    const [showTypeManager, setShowTypeManager] = useState(false);
    const [newTypeInput, setNewTypeInput] = useState('');

    // Company Creation inside Form
    const [isCreatingCompany, setIsCreatingCompany] = useState(false);
    const [newCompany, setNewCompany] = useState({ name: '', type: 'Client' });

    // Image Lightbox & Dialogs
    const [selectedImage, setSelectedImage] = useState(null);
    const [activeMenuId, setActiveMenuId] = useState(null);
    const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState({ open: false, logId: null, title: '' });

    // Toast Notification
    const [toast, setToast] = useState({ show: false, message: '' });
    const toastTimeoutRef = useRef(null);

    // Search Filter for Screen 3 (Company Cards Grid)
    const [companySearchQuery, setCompanySearchQuery] = useState('');

    // Filters for Screen 4 (Full-screen view)
    const [logSearchQuery, setLogSearchQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('All');
    const [dateFilter, setDateFilter] = useState('all'); // 'all', 'today', 'week', 'month', 'custom'
    const [customDateRange, setCustomDateRange] = useState({ start: '', end: '' });
    const [sortBy, setSortBy] = useState('newest'); // 'newest', 'oldest', 'duration'

    // -------------------------------------------------------------------------
    // Initial Fetch & LocalStorage
    // -------------------------------------------------------------------------
    useEffect(() => {
        fetchLogs();
        fetchCompanies();
    }, []);

    useEffect(() => {
        localStorage.setItem('employeeWorkTypesList', JSON.stringify(workTypes));
    }, [workTypes]);

    // Keep selectedDetailLog updated if logs change
    useEffect(() => {
        if (selectedDetailLog) {
            const updated = logs.find(l => l._id === selectedDetailLog._id);
            if (updated) {
                setSelectedDetailLog(updated);
            } else {
                setSelectedDetailLog(null);
            }
        }
    }, [logs]);

    // Lock body scroll only when Modals are open
    useEffect(() => {
        if (isFormOpen || selectedDetailLog || selectedImage) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isFormOpen, selectedDetailLog, selectedImage]);

    // Close action dropdowns when clicking outside
    useEffect(() => {
        const handleDocClick = () => setActiveMenuId(null);
        document.addEventListener('click', handleDocClick);
        return () => document.removeEventListener('click', handleDocClick);
    }, []);

    // Global ESC key listener with prioritized hierarchy
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (selectedImage) {
                    setSelectedImage(null);
                } else if (isFormOpen) {
                    handleAttemptCloseForm();
                } else if (selectedDetailLog) {
                    setSelectedDetailLog(null);
                } else if (activeCompanyView) {
                    setActiveCompanyView(null);
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedImage, isFormOpen, selectedDetailLog, activeCompanyView, formData, steps, attachments]);

    // -------------------------------------------------------------------------
    // API Queries
    // -------------------------------------------------------------------------
    const fetchLogs = async () => {
        try {
            setLoading(true);
            const res = await api.get('/api/work/me');
            setLogs(res.data || []);
        } catch (err) {
            console.error('Error fetching work logs:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchCompanies = async () => {
        try {
            const res = await api.get('/api/resources/companies');
            setCompanies(res.data || []);
        } catch (err) {
            console.error('Failed to fetch companies:', err);
        }
    };

    // -------------------------------------------------------------------------
    // Notification Toast & Copy Helper
    // -------------------------------------------------------------------------
    const showToast = (message) => {
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        setToast({ show: true, message });
        toastTimeoutRef.current = setTimeout(() => {
            setToast({ show: false, message: '' });
        }, 3000);
    };

    const handleCopyNotes = (text) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedNotes(true);
        setTimeout(() => setCopiedNotes(false), 2000);
        showToast('Notes copied with original formatting ✓');
    };

    // -------------------------------------------------------------------------
    // Formatting Helpers
    // -------------------------------------------------------------------------
    const formatDuration = (mins) => {
        if (!mins) return '0m';
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        if (h > 0 && m > 0) return `${h}h ${m}m`;
        if (h > 0) return `${h}h`;
        return `${m}m`;
    };

    const parseDuration = (input) => {
        if (!input) return 0;
        const str = input.toString().trim();
        if (str.includes(':')) {
            const [h, m] = str.split(':').map(Number);
            return (h || 0) * 60 + (m || 0);
        }
        return parseInt(str, 10) || 0;
    };

    const getCategoryTheme = (type) => {
        switch (type) {
            case 'Development':
                return {
                    badge: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
                    dot: 'bg-purple-400',
                    gradient: 'from-purple-500 to-indigo-600'
                };
            case 'Support':
                return {
                    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
                    dot: 'bg-cyan-400',
                    gradient: 'from-cyan-500 to-teal-600'
                };
            case 'Network':
                return {
                    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                    dot: 'bg-emerald-400',
                    gradient: 'from-emerald-500 to-teal-500'
                };
            case 'Meeting':
                return {
                    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
                    dot: 'bg-amber-400',
                    gradient: 'from-amber-500 to-orange-600'
                };
            case 'Bug Fix':
                return {
                    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
                    dot: 'bg-rose-400',
                    gradient: 'from-rose-500 to-red-600'
                };
            case 'Design':
                return {
                    badge: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
                    dot: 'bg-pink-400',
                    gradient: 'from-pink-500 to-rose-600'
                };
            case 'Testing':
                return {
                    badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
                    dot: 'bg-blue-400',
                    gradient: 'from-blue-500 to-cyan-600'
                };
            default:
                return {
                    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
                    dot: 'bg-indigo-400',
                    gradient: 'from-indigo-500 to-purple-600'
                };
        }
    };

    const getFileUrl = (filePath) => {
        const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
        const cleanPath = filePath.startsWith('/') ? filePath.substring(1) : filePath;
        return `${baseUrl}/${cleanPath}`;
    };

    const isImage = (filePath) => {
        return filePath && filePath.match(/\.(jpeg|jpg|gif|png|webp|svg)$/i);
    };

    // -------------------------------------------------------------------------
    // Form Dirty & Reset Logic
    // -------------------------------------------------------------------------
    const isFormDirty = () => {
        return (
            formData.title.trim() !== '' ||
            formData.duration.toString().trim() !== '' ||
            formData.description.trim() !== '' ||
            (formData.company !== '' && (!activeCompanyView || formData.company !== activeCompanyView.id)) ||
            steps.length > 0 ||
            attachments.length > 0
        );
    };

    const resetForm = () => {
        setFormData({
            title: '',
            type: workTypes[0] || 'Development',
            duration: '',
            description: '',
            company: ''
        });
        setFormErrors({});
        setSteps([]);
        setStepInput({ text: '', type: workTypes[0] || 'Development' });
        setAttachments([]);
        setExistingAttachments([]);
        setEditModeId(null);
        setIsCreatingCompany(false);
    };

    const handleAttemptCloseForm = () => {
        if (isFormDirty()) {
            setShowDiscardConfirm(true);
        } else {
            setIsFormOpen(false);
            resetForm();
        }
    };

    const confirmDiscardChanges = () => {
        setShowDiscardConfirm(false);
        setIsFormOpen(false);
        resetForm();
    };

    // -------------------------------------------------------------------------
    // Validation & Submit (SCREEN 2)
    // -------------------------------------------------------------------------
    const validateForm = () => {
        const errors = {};
        if (!formData.title || !formData.title.trim()) {
            errors.title = 'Work title is required';
        }
        const parsedMins = parseDuration(formData.duration);
        if (!formData.duration || parsedMins <= 0) {
            errors.duration = 'Valid duration is required (e.g. 1:30 or 90)';
        }
        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        if (!validateForm()) {
            return;
        }

        try {
            setSubmitting(true);
            // If user typed a step and clicked Submit/Update without clicking + Add Step, include it automatically
            const finalSteps = stepInput.text && stepInput.text.trim()
                ? [
                    ...(Array.isArray(steps) ? steps : []),
                    { text: stepInput.text, type: stepInput.type || 'Development', status: 'Pending' }
                ]
                : (Array.isArray(steps) ? steps : []);

            const submitData = new FormData();
            submitData.append('title', formData.title.trim());
            submitData.append('type', formData.type);
            submitData.append('duration', parseDuration(formData.duration));
            submitData.append('description', formData.description.trim());
            if (formData.company) submitData.append('company', formData.company);
            submitData.append('steps', JSON.stringify(finalSteps));

            if (editModeId) {
                submitData.append('existingAttachments', JSON.stringify(existingAttachments));
            }

            attachments.forEach(file => {
                submitData.append('attachments', file);
            });

            let response;
            if (editModeId) {
                response = await api.put(`/api/work/${editModeId}`, submitData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
            } else {
                response = await api.post('/api/work', submitData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
            }

            // Target company ID for highlight animation
            const targetCompanyKey = formData.company || 'general';

            // Auto-close form & reset
            setIsFormOpen(false);
            resetForm();

            // Refresh logs
            await fetchLogs();

            // Highlight target company card on page
            setHighlightedCompanyId(targetCompanyKey);
            setTimeout(() => setHighlightedCompanyId(null), 3500);

            showToast(editModeId ? 'Work log updated successfully ✓' : 'Work log created successfully ✓');
        } catch (err) {
            console.error('Work log submission error:', err);
            const msg = err.response?.data?.msg || err.response?.data || err.message;
            alert(`Error saving work log: ${msg}`);
        } finally {
            setSubmitting(false);
        }
    };

    // -------------------------------------------------------------------------
    // Steps Management (Reliable functional state updates & formatted code/notes)
    // -------------------------------------------------------------------------
    const handleAddStep = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (!stepInput.text || !stepInput.text.trim()) return;
        setSteps(prev => [
            ...(Array.isArray(prev) ? prev : []),
            { text: stepInput.text, type: stepInput.type || 'Development', status: 'Pending' }
        ]);
        setStepInput(prev => ({ ...prev, text: '' }));
    };

    const removeStep = (index) => {
        setSteps(prev => (Array.isArray(prev) ? prev.filter((_, i) => i !== index) : []));
    };

    const toggleStepStatus = (index) => {
        setSteps(prev => (Array.isArray(prev) ? prev.map((st, i) => {
            if (i === index) {
                return { ...st, status: st.status === 'Completed' ? 'Pending' : 'Completed' };
            }
            return st;
        }) : []));
    };

    // -------------------------------------------------------------------------
    // Company Creation Handler
    // -------------------------------------------------------------------------
    const handleCreateCompany = async () => {
        if (!newCompany.name.trim()) return;
        try {
            const res = await api.post('/api/resources/companies', { ...newCompany, addedBy: 'Employee' });
            setCompanies(prev => [...prev, res.data]);
            setFormData(prev => ({ ...prev, company: res.data._id }));
            setIsCreatingCompany(false);
            setNewCompany({ name: '', type: 'Client' });
            showToast('New company registered ✓');
        } catch (err) {
            alert('Failed to register company');
        }
    };

    // -------------------------------------------------------------------------
    // Category Type Management
    // -------------------------------------------------------------------------
    const handleAddType = (e) => {
        e.preventDefault();
        const val = newTypeInput.trim();
        if (val && !workTypes.includes(val)) {
            const updated = [...workTypes, val];
            setWorkTypes(updated);
            setFormData(prev => ({ ...prev, type: val }));
            setNewTypeInput('');
        }
    };

    const handleRemoveType = (typeToRemove) => {
        const updated = workTypes.filter(t => t !== typeToRemove);
        setWorkTypes(updated);
        if (formData.type === typeToRemove) {
            setFormData(prev => ({ ...prev, type: updated[0] || 'Development' }));
        }
    };

    // -------------------------------------------------------------------------
    // Log Actions: Edit, Duplicate, Delete
    // -------------------------------------------------------------------------
    const handleOpenCreateForm = (preselectedCompanyId = '') => {
        resetForm();
        if (preselectedCompanyId && preselectedCompanyId !== 'general') {
            setFormData(prev => ({ ...prev, company: preselectedCompanyId }));
        }
        setIsFormOpen(true);
    };

    const handleEditClick = (log, e) => {
        if (e) e.stopPropagation();
        setActiveMenuId(null);
        setEditModeId(log._id);
        setFormData({
            title: log.title || '',
            type: log.type || 'Development',
            duration: formatDuration(log.duration) || log.duration || '',
            description: log.description || '',
            company: typeof log.company === 'object' ? log.company?._id : (log.company || '')
        });
        const loadedSteps = Array.isArray(log.steps) ? log.steps.map(s => {
            if (typeof s === 'string') return { text: s, type: log.type || 'Development', status: 'Pending' };
            return {
                text: s.text || '',
                type: s.type || log.type || 'Development',
                status: s.status || 'Pending'
            };
        }) : [];
        setSteps(loadedSteps);
        setStepInput({ text: '', type: workTypes[0] || 'Development' });
        setExistingAttachments(log.attachments || []);
        setAttachments([]);
        setFormErrors({});
        setIsFormOpen(true);
    };

    const handleDuplicateClick = (log, e) => {
        if (e) e.stopPropagation();
        setActiveMenuId(null);
        setEditModeId(null);
        setFormData({
            title: `${log.title} (Copy)`,
            type: log.type || 'Development',
            duration: formatDuration(log.duration) || log.duration || '',
            description: log.description || '',
            company: typeof log.company === 'object' ? log.company?._id : (log.company || '')
        });
        setSteps(log.steps ? JSON.parse(JSON.stringify(log.steps)) : []);
        setExistingAttachments([]);
        setAttachments([]);
        setFormErrors({});
        setIsFormOpen(true);
        showToast('Log duplicated into new draft ✓');
    };

    const handleDeleteRequest = (log, e) => {
        if (e) e.stopPropagation();
        setActiveMenuId(null);
        setShowDeleteConfirm({ open: true, logId: log._id, title: log.title });
    };

    const executeDelete = async () => {
        const { logId } = showDeleteConfirm;
        if (!logId) return;

        try {
            await api.delete(`/api/work/${logId}`);
            setShowDeleteConfirm({ open: false, logId: null, title: '' });
            if (selectedDetailLog && selectedDetailLog._id === logId) {
                setSelectedDetailLog(null);
            }
            fetchLogs();
            showToast('Work log removed ✓');
        } catch (err) {
            console.error('Delete error:', err);
            alert('Failed to delete work log');
        }
    };

    // -------------------------------------------------------------------------
    // SCREEN 3: Company-wise Grouping
    // -------------------------------------------------------------------------
    const companyGroups = useMemo(() => {
        const groupsMap = {};

        logs.forEach(log => {
            let compId = 'general';
            let compName = 'No Company / General';

            if (log.company) {
                if (typeof log.company === 'object') {
                    compId = log.company._id || 'general';
                    compName = log.company.name || 'Unnamed Company';
                } else if (typeof log.company === 'string') {
                    compId = log.company;
                    const found = companies.find(c => c._id === log.company);
                    compName = found ? found.name : 'Client Company';
                }
            }

            if (!groupsMap[compId]) {
                groupsMap[compId] = {
                    id: compId,
                    name: compName,
                    logs: [],
                    totalMinutes: 0,
                    categories: {},
                    latestLog: null
                };
            }

            const group = groupsMap[compId];
            group.logs.push(log);
            group.totalMinutes += log.duration || 0;

            if (log.type) {
                group.categories[log.type] = (group.categories[log.type] || 0) + 1;
            }

            // Check if latest
            if (!group.latestLog || new Date(log.date) > new Date(group.latestLog.date)) {
                group.latestLog = log;
            }
        });

        const list = Object.values(groupsMap);

        // Sort: active/recent companies first
        list.sort((a, b) => {
            const dateA = a.latestLog ? new Date(a.latestLog.date) : new Date(0);
            const dateB = b.latestLog ? new Date(b.latestLog.date) : new Date(0);
            return dateB - dateA;
        });

        return list;
    }, [logs, companies]);

    // Filter company cards by search query
    const filteredCompanyCards = useMemo(() => {
        if (!companySearchQuery.trim()) return companyGroups;
        const q = companySearchQuery.toLowerCase();
        return companyGroups.filter(g => g.name.toLowerCase().includes(q));
    }, [companyGroups, companySearchQuery]);

    // Keep activeCompanyView synced with fresh logs when data refreshes
    const currentActiveGroup = useMemo(() => {
        if (!activeCompanyView) return null;
        return companyGroups.find(g => g.id === activeCompanyView.id) || null;
    }, [companyGroups, activeCompanyView]);

    // -------------------------------------------------------------------------
    // SCREEN 4: Filtering for Active Company
    // -------------------------------------------------------------------------
    const filteredActiveLogs = useMemo(() => {
        if (!currentActiveGroup) return [];
        let list = [...currentActiveGroup.logs];

        // Search in logs
        if (logSearchQuery.trim()) {
            const q = logSearchQuery.toLowerCase();
            list = list.filter(l =>
                l.title?.toLowerCase().includes(q) ||
                l.description?.toLowerCase().includes(q)
            );
        }

        // Category filter
        if (categoryFilter !== 'All') {
            list = list.filter(l => l.type === categoryFilter);
        }

        // Date filter
        const now = new Date();
        const todayStr = now.toDateString();

        if (dateFilter === 'today') {
            list = list.filter(l => new Date(l.date).toDateString() === todayStr);
        } else if (dateFilter === 'week') {
            const diffToMon = (now.getDay() + 6) % 7;
            const startOfWeek = new Date(now);
            startOfWeek.setDate(now.getDate() - diffToMon);
            startOfWeek.setHours(0, 0, 0, 0);
            list = list.filter(l => new Date(l.date) >= startOfWeek);
        } else if (dateFilter === 'month') {
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            list = list.filter(l => new Date(l.date) >= startOfMonth);
        } else if (dateFilter === 'custom' && customDateRange.start && customDateRange.end) {
            const start = new Date(customDateRange.start);
            start.setHours(0, 0, 0, 0);
            const end = new Date(customDateRange.end);
            end.setHours(23, 59, 59, 999);
            list = list.filter(l => {
                const d = new Date(l.date);
                return d >= start && d <= end;
            });
        }

        // Sorting
        list.sort((a, b) => {
            if (sortBy === 'newest') return new Date(b.date) - new Date(a.date);
            if (sortBy === 'oldest') return new Date(a.date) - new Date(b.date);
            if (sortBy === 'duration') return (b.duration || 0) - (a.duration || 0);
            return 0;
        });

        return list;
    }, [currentActiveGroup, logSearchQuery, categoryFilter, dateFilter, customDateRange, sortBy]);

    // Group active logs by date for timeline
    const activeTimelineGroups = useMemo(() => {
        const groups = {};
        const todayStr = new Date().toDateString();
        const yest = new Date();
        yest.setDate(yest.getDate() - 1);
        const yestStr = yest.toDateString();

        filteredActiveLogs.forEach(log => {
            const logDate = new Date(log.date);
            let key;
            if (logDate.toDateString() === todayStr) {
                key = 'Today';
            } else if (logDate.toDateString() === yestStr) {
                key = 'Yesterday';
            } else {
                key = logDate.toLocaleDateString('en-US', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric'
                });
            }

            if (!groups[key]) {
                groups[key] = {
                    title: key,
                    totalMinutes: 0,
                    entries: []
                };
            }
            groups[key].totalMinutes += log.duration || 0;
            groups[key].entries.push(log);
        });

        return Object.values(groups);
    }, [filteredActiveLogs]);

    // -------------------------------------------------------------------------
    // RENDER: Main Component
    // -------------------------------------------------------------------------
    return (
        <div className="space-y-6 sm:space-y-8 pb-20 relative page-container animate-fade-in min-w-0">
            {/* Ambient Glass-Fluid Radial Highlights */}
            <div className="fixed top-20 left-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-[100px] pointer-events-none -z-10" />
            <div className="fixed bottom-20 right-1/4 w-96 h-96 bg-cyan-600/10 rounded-full blur-[100px] pointer-events-none -z-10" />

            {/* =================================================================
                SCREEN 1 & 3 (Main Company List) OR SCREEN 4 (In-flow Client Log View)
                Rendered in-flow inside <main> so the sidebar NEVER overlaps content!
                ================================================================= */}
            {!currentActiveGroup ? (
                <>
                    {/* SCREEN 1: Header with ONE primary button "+ Create Log" */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                        <div>
                            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight italic bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-200 to-slate-400">
                                "Work Log"
                            </h1>
                            <p className="text-xs text-slate-400 uppercase tracking-widest mt-1 font-bold">
                                Client & company aggregated operational logs
                            </p>
                        </div>
                        <button
                            onClick={() => handleOpenCreateForm()}
                            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-600 to-indigo-600 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-purple-500/25 hover:shadow-purple-500/50 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 min-h-[44px] self-start sm:self-auto border border-white/20"
                        >
                            <Plus size={18} className="text-cyan-300" />
                            <span>+ Create Log</span>
                        </button>
                    </div>

                    {/* SCREEN 3: Search Box & Company-wise Cards Grid */}
                    <div className="glass-card p-3 border border-white/10 flex items-center gap-3 shadow-lg shadow-black/20">
                        <Search className="text-slate-500 w-4 h-4 ml-2 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search companies by name..."
                            className="glass-input w-full h-10 text-xs font-semibold placeholder-slate-500 border-none bg-transparent"
                            value={companySearchQuery}
                            onChange={e => setCompanySearchQuery(e.target.value)}
                        />
                        {companySearchQuery && (
                            <button onClick={() => setCompanySearchQuery('')} className="text-slate-400 hover:text-white mr-2">
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Content: Skeleton / Empty State / Cards Grid */}
                    {loading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                            {[1, 2, 3, 4, 5, 6].map(i => (
                                <div key={i} className="glass-card p-6 space-y-4 animate-pulse">
                                    <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-2xl bg-white/10" />
                                        <div className="space-y-2 flex-1">
                                            <div className="h-5 w-3/4 bg-white/10 rounded" />
                                            <div className="h-3 w-1/2 bg-white/5 rounded" />
                                        </div>
                                    </div>
                                    <div className="h-10 w-full bg-white/5 rounded-xl" />
                                </div>
                            ))}
                        </div>
                    ) : filteredCompanyCards.length === 0 ? (
                        <div className="glass-card p-12 text-center max-w-md mx-auto my-12 border border-white/10 space-y-4 shadow-xl">
                            <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-indigo-500/20 to-purple-600/20 border border-white/10 mx-auto flex items-center justify-center text-cyan-400 shadow-xl">
                                <Building2 size={32} />
                            </div>
                            <h3 className="text-xl font-bold text-white">No logs yet — click + Create Log to start</h3>
                            <p className="text-xs text-slate-400 leading-relaxed">
                                Track development, meetings, and deliverables grouped cleanly by company clients.
                            </p>
                            <button
                                onClick={() => handleOpenCreateForm()}
                                className="glass-button px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shadow-lg shadow-purple-500/20 hover:shadow-purple-500/40 mt-2"
                            >
                                <Plus size={16} className="text-cyan-400" /> + Create Log
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                            {filteredCompanyCards.map(group => {
                                const isHighlighted = highlightedCompanyId === group.id;
                                const initial = group.name ? group.name.charAt(0).toUpperCase() : 'C';

                                // Top 2-3 categories
                                const sortedCats = Object.entries(group.categories)
                                    .sort((a, b) => b[1] - a[1])
                                    .slice(0, 3);

                                return (
                                    <motion.div
                                        layout
                                        key={group.id}
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        onClick={() => setActiveCompanyView(group)}
                                        className={`glass-card p-6 relative overflow-hidden group cursor-pointer transition-all duration-300 card-equal-height flex flex-col justify-between border ${
                                            isHighlighted
                                                ? 'border-cyan-400 ring-2 ring-cyan-400/50 shadow-2xl shadow-cyan-500/30 scale-[1.02]'
                                                : 'border-white/10 hover:border-white/25 hover:-translate-y-1 hover:shadow-2xl hover:shadow-purple-500/15'
                                        }`}
                                    >
                                        {/* Fluid Gradient Backlight */}
                                        <div className="absolute top-0 right-0 w-44 h-44 bg-gradient-to-br from-indigo-500 via-purple-600 to-cyan-500 opacity-[0.05] group-hover:opacity-[0.16] blur-2xl -translate-y-1/2 translate-x-1/3 transition-opacity pointer-events-none" />

                                        <div className="space-y-4">
                                            {/* Company Avatar & Name */}
                                            <div className="flex items-center gap-3.5">
                                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-600 to-cyan-500 flex items-center justify-center text-lg font-black text-white shadow-lg shadow-purple-500/20 flex-shrink-0 group-hover:scale-105 transition-transform border border-white/20">
                                                    {initial}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <h3 className="text-base sm:text-lg font-black text-white italic tracking-tight truncate group-hover:text-cyan-300 transition-colors">
                                                        {group.name}
                                                    </h3>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="text-[11px] font-bold text-slate-400">
                                                            {group.logs.length} {group.logs.length === 1 ? 'Work Entry' : 'Work Entries'}
                                                        </span>
                                                        <span className="text-slate-600">•</span>
                                                        <span className="text-[11px] font-mono font-bold text-cyan-300">
                                                            ⏱ {formatDuration(group.totalMinutes)}
                                                        </span>
                                                    </div>
                                                </div>
                                                <ChevronRight size={18} className="text-slate-600 group-hover:text-cyan-400 group-hover:translate-x-1 transition-all flex-shrink-0" />
                                            </div>

                                            {/* Mini Category Badges */}
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                {sortedCats.map(([cat, count]) => {
                                                    const theme = getCategoryTheme(cat);
                                                    return (
                                                        <span
                                                            key={cat}
                                                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${theme.badge}`}
                                                        >
                                                            {cat} ({count})
                                                        </span>
                                                    );
                                                })}
                                            </div>

                                            {/* Small preview of the latest log title */}
                                            {group.latestLog && (
                                                <div className="p-3 bg-white/[0.02] border border-white/5 rounded-xl text-xs space-y-1">
                                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                                                        Latest Work:
                                                    </span>
                                                    <p className="text-slate-200 font-semibold truncate">
                                                        {group.latestLog.title}
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {/* Card Footer: Last Activity Date */}
                                        <div className="pt-4 border-t border-white/5 mt-4 flex items-center justify-between text-xs text-slate-500">
                                            <span className="text-[11px]">
                                                Last: {group.latestLog ? new Date(group.latestLog.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Never'}
                                            </span>
                                            <span className="text-cyan-400 text-[11px] font-bold group-hover:underline">
                                                View Works →
                                            </span>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </div>
                    )}
                </>
            ) : (
                /* =================================================================
                   SCREEN 4: Client Log View (In-flow within main area, never overlaps sidebar)
                   Shows work items as CLEAN COMPACT CARDS (Not open by default)
                   ================================================================= */
                <motion.div
                    key={currentActiveGroup.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    className="space-y-6"
                >
                    {/* Header & Filter Panel (Glassfluid Sticky Container) */}
                    <div className="glass-card rounded-2xl sm:rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
                        {/* Top Bar */}
                        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-white/10 bg-[#0b1020]/70 backdrop-blur-2xl flex items-center justify-between gap-4">
                            {/* Left: Back + Avatar + Name + Totals */}
                            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                <button
                                    onClick={() => setActiveCompanyView(null)}
                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0 border border-white/10"
                                    title="Back to company list"
                                >
                                    <ArrowLeft size={20} />
                                </button>
                                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-600 to-cyan-500 flex items-center justify-center text-lg sm:text-xl font-black text-white shadow-md flex-shrink-0 border border-white/20">
                                    {currentActiveGroup.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-lg sm:text-2xl font-black text-white italic tracking-tight truncate">
                                        {currentActiveGroup.name}
                                    </h2>
                                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mt-0.5">
                                        <span>{currentActiveGroup.logs.length} Works</span>
                                        <span>•</span>
                                        <span className="text-cyan-300 font-mono">⏱ {formatDuration(currentActiveGroup.totalMinutes)}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Right: + Add Work button & Close (X) button */}
                            <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0">
                                <button
                                    onClick={() => handleOpenCreateForm(currentActiveGroup.id)}
                                    className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-black text-xs uppercase tracking-wider shadow-md hover:shadow-purple-500/40 flex items-center gap-2 min-h-[40px] border border-white/20"
                                >
                                    <Plus size={16} className="text-cyan-300" />
                                    <span className="hidden sm:inline">Add Work</span>
                                </button>
                                <button
                                    onClick={() => setActiveCompanyView(null)}
                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors border border-white/10"
                                    aria-label="Back to company list"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>

                        {/* Filter Row (Search, Category, Date, Sort) */}
                        <div className="px-4 sm:px-6 py-3.5 bg-[#0a0f1d]/70 space-y-2.5">
                            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                                {/* Search in logs */}
                                <div className="relative flex-1 min-w-0">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 pointer-events-none" />
                                    <input
                                        type="text"
                                        placeholder="Search work logs by title, notes, or category..."
                                        className="glass-input w-full pl-9 pr-3 h-10 text-xs font-medium placeholder-slate-500"
                                        value={logSearchQuery}
                                        onChange={e => setLogSearchQuery(e.target.value)}
                                    />
                                </div>

                                {/* Category Dropdown */}
                                <select
                                    className="glass-input h-10 text-xs font-medium bg-slate-900 border-white/10 px-3 cursor-pointer min-w-[130px]"
                                    value={categoryFilter}
                                    onChange={e => setCategoryFilter(e.target.value)}
                                >
                                    <option value="All">All Categories</option>
                                    {workTypes.map(t => <option key={t} value={t}>{t}</option>)}
                                </select>

                                {/* Sort Dropdown */}
                                <select
                                    className="glass-input h-10 text-xs font-medium bg-slate-900 border-white/10 px-3 cursor-pointer min-w-[120px]"
                                    value={sortBy}
                                    onChange={e => setSortBy(e.target.value)}
                                >
                                    <option value="newest">Sort: Newest</option>
                                    <option value="oldest">Sort: Oldest</option>
                                    <option value="duration">Sort: Duration</option>
                                </select>
                            </div>

                            {/* Date Filter Chips */}
                            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar pt-1">
                                <span className="text-[10px] font-black uppercase text-slate-500 mr-1 flex items-center gap-1 flex-shrink-0">
                                    <Calendar size={11} /> Date:
                                </span>
                                {[
                                    { id: 'all', label: 'All' },
                                    { id: 'today', label: 'Today' },
                                    { id: 'week', label: 'This Week' },
                                    { id: 'month', label: 'This Month' },
                                    { id: 'custom', label: 'Custom' }
                                ].map(chip => (
                                    <button
                                        key={chip.id}
                                        onClick={() => setDateFilter(chip.id)}
                                        className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all flex-shrink-0 ${
                                            dateFilter === chip.id
                                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                                : 'bg-white/5 text-slate-400 hover:text-white border border-white/5'
                                        }`}
                                    >
                                        {chip.label}
                                    </button>
                                ))}
                            </div>

                            {/* Custom Date Pickers */}
                            {dateFilter === 'custom' && (
                                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                                    <span className="text-slate-400">From:</span>
                                    <input
                                        type="date"
                                        className="glass-input h-8 text-xs px-2 bg-slate-900"
                                        value={customDateRange.start}
                                        onChange={e => setCustomDateRange({ ...customDateRange, start: e.target.value })}
                                    />
                                    <span className="text-slate-400">To:</span>
                                    <input
                                        type="date"
                                        className="glass-input h-8 text-xs px-2 bg-slate-900"
                                        value={customDateRange.end}
                                        onChange={e => setCustomDateRange({ ...customDateRange, end: e.target.value })}
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Timeline: Compact Clean Work Cards */}
                    <div className="space-y-8">
                        {filteredActiveLogs.length === 0 ? (
                            <div className="glass-card p-12 text-center text-slate-500 text-xs font-bold uppercase tracking-wider border border-white/10">
                                No works found matching filter
                            </div>
                        ) : (
                            activeTimelineGroups.map((group, gIdx) => (
                                <div key={gIdx} className="space-y-4">
                                    {/* Date Group Header */}
                                    <div className="flex items-center gap-3">
                                        <div className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500/20 via-purple-600/20 to-cyan-500/20 border border-white/10 flex items-center gap-2 shadow-sm">
                                            <Calendar size={14} className="text-cyan-400" />
                                            <span className="text-xs font-black text-white uppercase tracking-wider">
                                                {group.title}
                                            </span>
                                        </div>
                                        <div className="h-[1px] flex-1 bg-gradient-to-r from-white/10 to-transparent" />
                                        <span className="text-xs font-mono font-bold text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
                                            ⏱ Total: {formatDuration(group.totalMinutes)}
                                        </span>
                                    </div>

                                    {/* Timeline Entries with vertical gradient connector */}
                                    <div className="relative pl-5 sm:pl-8 space-y-4">
                                        <div className="absolute left-2 sm:left-3.5 top-3 bottom-3 w-[2px] bg-gradient-to-b from-indigo-500 via-purple-500 to-cyan-500/30" />

                                        {/* Work Cards Reflowed Cleanly */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {group.entries.map(log => {
                                                const theme = getCategoryTheme(log.type);
                                                const totalSteps = log.steps?.length || 0;
                                                const completedSteps = log.steps?.filter(s => s.status === 'Completed').length || 0;

                                                return (
                                                    <motion.div
                                                        key={log._id}
                                                        whileHover={{ y: -3, scale: 1.01 }}
                                                        onClick={() => setSelectedDetailLog(log)}
                                                        className="glass-card glass-card-hover p-5 relative overflow-hidden group cursor-pointer border border-white/10 hover:border-cyan-400/40 rounded-2xl transition-all duration-300 shadow-lg shadow-black/30 hover:shadow-cyan-500/15 flex flex-col justify-between"
                                                    >
                                                        {/* Fluid Glass Glow Backdrop */}
                                                        <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${theme.gradient} opacity-[0.05] group-hover:opacity-[0.15] blur-xl -translate-y-1/2 translate-x-1/3 transition-opacity pointer-events-none`} />

                                                        <div>
                                                            {/* Top Row: Category, Duration, Edit & Menu */}
                                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                                <div className="flex items-center gap-2 flex-wrap min-w-0">
                                                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${theme.badge}`}>
                                                                        {log.type}
                                                                    </span>
                                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-cyan-300">
                                                                        <Timer size={12} className="text-cyan-400" /> {formatDuration(log.duration)}
                                                                    </span>
                                                                </div>

                                                                {/* Quick Edit & Menu */}
                                                                <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                                                                    <button
                                                                        onClick={(e) => handleEditClick(log, e)}
                                                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-300 hover:bg-amber-400/10 transition-colors"
                                                                        title="Edit Work Log"
                                                                    >
                                                                        <Edit2 size={13} />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => setActiveMenuId(activeMenuId === log._id ? null : log._id)}
                                                                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                                                                    >
                                                                        <MoreVertical size={14} />
                                                                    </button>

                                                                    <AnimatePresence>
                                                                        {activeMenuId === log._id && (
                                                                            <motion.div
                                                                                initial={{ opacity: 0, scale: 0.9, y: 4 }}
                                                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                                                exit={{ opacity: 0, scale: 0.9, y: 4 }}
                                                                                className="absolute right-3 top-10 w-36 rounded-xl bg-[#0b1020]/95 backdrop-blur-xl border border-white/15 shadow-2xl p-1 z-30 space-y-0.5"
                                                                            >
                                                                                <button
                                                                                    onClick={(e) => handleEditClick(log, e)}
                                                                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 rounded-lg text-left"
                                                                                >
                                                                                    <Edit2 size={13} className="text-amber-400" /> Edit
                                                                                </button>
                                                                                <button
                                                                                    onClick={(e) => handleDuplicateClick(log, e)}
                                                                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/10 rounded-lg text-left"
                                                                                >
                                                                                    <Copy size={13} className="text-purple-400" /> Duplicate
                                                                                </button>
                                                                                <div className="h-[1px] bg-white/10 my-1" />
                                                                                <button
                                                                                    onClick={(e) => handleDeleteRequest(log, e)}
                                                                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/15 rounded-lg text-left"
                                                                                >
                                                                                    <Trash2 size={13} /> Delete
                                                                                </button>
                                                                            </motion.div>
                                                                        )}
                                                                    </AnimatePresence>
                                                                </div>
                                                            </div>

                                                            {/* Work Title */}
                                                            <h4 className="text-base font-black text-white group-hover:text-cyan-300 transition-colors tracking-tight line-clamp-1 mb-2">
                                                                {log.title}
                                                            </h4>

                                                            {/* Clamped Notes Snippet */}
                                                            {log.description && (
                                                                <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-3">
                                                                    {log.description}
                                                                </p>
                                                            )}
                                                        </div>

                                                        {/* Card Bottom Meta (Indicators + Open CTA) */}
                                                        <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                                                            <div className="flex items-center gap-2.5">
                                                                {totalSteps > 0 && (
                                                                    <span className="flex items-center gap-1 text-slate-300">
                                                                        <ListChecks size={12} className="text-cyan-400" />
                                                                        {completedSteps}/{totalSteps} Steps
                                                                    </span>
                                                                )}
                                                                {log.attachments && log.attachments.length > 0 && (
                                                                    <span className="flex items-center gap-1 text-emerald-400">
                                                                        <Paperclip size={12} />
                                                                        {log.attachments.length} {log.attachments.length === 1 ? 'File' : 'Files'}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <span className="text-cyan-400 font-bold group-hover:translate-x-1 transition-transform flex items-center gap-1">
                                                                View Details →
                                                            </span>
                                                        </div>
                                                    </motion.div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </motion.div>
            )}

            {/* =================================================================
                FULL WORK LOG DETAIL MODAL (Opens when a work card is clicked)
                Renders complete formatted notes (exact copy-pasted format intact)
                with glassfluid liquid styling & quick edit access!
                ================================================================= */}
            <AnimatePresence>
                {selectedDetailLog && (
                    <div className="fixed inset-0 z-[60] overflow-y-auto flex items-center justify-center p-3 sm:p-5 safe-pt safe-pb">
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.22 }}
                            onClick={() => setSelectedDetailLog(null)}
                            className="fixed inset-0 bg-black/85 backdrop-blur-xl"
                            aria-hidden="true"
                        />

                        {/* Liquid Glass Fluid Modal Container */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.94, y: 15 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 15 }}
                            transition={{ duration: 0.25, ease: 'easeOut' }}
                            role="dialog"
                            aria-modal="true"
                            className="relative w-full max-w-3xl max-h-[92dvh] bg-gradient-to-br from-[#0c1224] via-[#090e1c] to-[#0d162d] border border-white/20 rounded-3xl shadow-2xl shadow-purple-500/10 overflow-hidden flex flex-col z-10 my-auto"
                            style={{ width: 'min(94vw, 760px)' }}
                        >
                            {/* Glass Fluid Shiny Top Highlight Border */}
                            <div className="absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400/60 to-purple-500/60 pointer-events-none" />

                            {/* Sticky Modal Header */}
                            <div className="px-6 py-5 border-b border-white/10 bg-[#090e1c]/90 backdrop-blur-2xl flex items-start justify-between gap-4 sticky top-0 z-20 flex-shrink-0">
                                <div className="space-y-1.5 min-w-0">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${getCategoryTheme(selectedDetailLog.type).badge}`}>
                                            {selectedDetailLog.type}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-cyan-300">
                                            <Timer size={12} className="text-cyan-400" /> {formatDuration(selectedDetailLog.duration)}
                                        </span>
                                        <span className="text-slate-400 text-xs font-mono">
                                            {new Date(selectedDetailLog.date).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} at {new Date(selectedDetailLog.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                    <h3 className="text-lg sm:text-2xl font-black text-white italic tracking-tight break-words">
                                        {selectedDetailLog.title}
                                    </h3>
                                </div>

                                <button
                                    onClick={() => setSelectedDetailLog(null)}
                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors flex-shrink-0 border border-white/5"
                                    aria-label="Close details"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Modal Body: Scrollable Work Detail */}
                            <div className="p-6 sm:p-7 space-y-6 overflow-y-auto custom-scrollbar flex-1">
                                {/* Action Bar: Quick Edit, Copy Notes, Duplicate, Delete */}
                                <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => {
                                                const log = selectedDetailLog;
                                                setSelectedDetailLog(null);
                                                handleEditClick(log);
                                            }}
                                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-md shadow-purple-500/20 transition-all min-h-[38px]"
                                        >
                                            <Edit2 size={13} className="text-amber-300" />
                                            <span>Edit This Work</span>
                                        </button>
                                        <button
                                            onClick={() => handleCopyNotes(selectedDetailLog.description || '')}
                                            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors min-h-[38px]"
                                            title="Copy description in original formatting"
                                        >
                                            {copiedNotes ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} className="text-cyan-400" />}
                                            <span>{copiedNotes ? 'Copied ✓' : 'Copy Notes'}</span>
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-1.5 ml-auto">
                                        <button
                                            onClick={(e) => {
                                                const log = selectedDetailLog;
                                                handleDuplicateClick(log, e);
                                            }}
                                            className="p-2 rounded-xl text-slate-400 hover:text-purple-300 hover:bg-purple-500/10 transition-colors"
                                            title="Duplicate Work Log"
                                        >
                                            <Copy size={15} />
                                        </button>
                                        <button
                                            onClick={(e) => {
                                                const log = selectedDetailLog;
                                                handleDeleteRequest(log, e);
                                            }}
                                            className="p-2 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                            title="Delete Work Log"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </div>

                                {/* Full Description: Preserves original format, bullets, newlines, tabs */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                                            <FileText size={14} className="text-cyan-400" /> Work Description & Notes
                                        </label>
                                        <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
                                            Original formatting preserved
                                        </span>
                                    </div>

                                    <div className="relative rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-white/[0.04] to-white/[0.01] border border-white/10 shadow-inner group/notes">
                                        <pre className="whitespace-pre-wrap font-mono text-xs sm:text-sm text-slate-200 leading-relaxed break-words select-text selection:bg-purple-500/40 selection:text-white">{selectedDetailLog.description || 'No detailed notes logged for this entry.'}</pre>
                                    </div>
                                </div>

                                {/* Steps / Tasks Section */}
                                {selectedDetailLog.steps && selectedDetailLog.steps.length > 0 && (
                                    <div className="space-y-3 p-4 sm:p-5 rounded-2xl bg-white/[0.02] border border-white/5">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-bold text-slate-200 flex items-center gap-1.5">
                                                <ListChecks size={14} className="text-cyan-400" />
                                                Execution Steps ({selectedDetailLog.steps.filter(s => s.status === 'Completed').length}/{selectedDetailLog.steps.length} Completed)
                                            </span>
                                            <span className="text-slate-400 font-mono text-[11px]">
                                                {Math.round((selectedDetailLog.steps.filter(s => s.status === 'Completed').length / selectedDetailLog.steps.length) * 100)}%
                                            </span>
                                        </div>

                                        <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-cyan-500 to-purple-500 rounded-full transition-all duration-500"
                                                style={{
                                                    width: `${Math.round((selectedDetailLog.steps.filter(s => s.status === 'Completed').length / selectedDetailLog.steps.length) * 100)}%`
                                                }}
                                            />
                                        </div>

                                        <div className="space-y-2.5 pt-1">
                                            {selectedDetailLog.steps.map((st, i) => {
                                                const stepText = typeof st === 'string' ? st : (st.text || '');
                                                const stepType = typeof st === 'object' ? (st.type || 'Deliverable') : 'Deliverable';
                                                const isDone = typeof st === 'object' ? st.status === 'Completed' : false;
                                                return (
                                                    <div key={i} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 hover:border-cyan-500/20 transition-all">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <CheckCircle2 size={15} className={`flex-shrink-0 ${isDone ? 'text-emerald-400' : 'text-slate-500'}`} />
                                                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/5 text-cyan-300 border border-white/5">
                                                                    {stepType}
                                                                </span>
                                                                <span className={`text-[10px] font-bold ${isDone ? 'text-emerald-400' : 'text-slate-400'}`}>
                                                                    {isDone ? 'Completed' : 'Pending'}
                                                                </span>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopyNotes(stepText)}
                                                                title="Copy step code/notes"
                                                                className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-400 hover:text-cyan-300 text-[10px] font-mono flex items-center gap-1 transition-colors flex-shrink-0"
                                                            >
                                                                <Copy size={11} /> Copy
                                                            </button>
                                                        </div>
                                                        <pre className={`text-xs font-mono leading-relaxed whitespace-pre-wrap break-words select-text p-2.5 rounded-lg bg-black/40 border border-white/5 ${
                                                            isDone ? 'line-through text-slate-400' : 'text-slate-200'
                                                        }`}>{stepText}</pre>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Attachments Section */}
                                {selectedDetailLog.attachments && selectedDetailLog.attachments.length > 0 && (
                                    <div className="space-y-2.5 p-4 sm:p-5 rounded-2xl bg-white/[0.02] border border-white/5">
                                        <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                                            <Paperclip size={14} className="text-emerald-400" />
                                            Deliverables & Attachments ({selectedDetailLog.attachments.length})
                                        </label>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {selectedDetailLog.attachments.map((att, i) => {
                                                const fileName = att.split(/[\\/]/).pop();
                                                const fileUrl = getFileUrl(att);
                                                const isImg = isImage(att);
                                                return (
                                                    <div
                                                        key={i}
                                                        onClick={() => isImg ? setSelectedImage(fileUrl) : window.open(fileUrl, '_blank')}
                                                        className="p-3 bg-white/5 rounded-xl border border-white/5 hover:border-cyan-400/40 transition-all cursor-pointer group flex items-center gap-3"
                                                    >
                                                        <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 flex-shrink-0">
                                                            <Paperclip size={18} />
                                                        </div>
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-xs font-bold text-slate-200 truncate group-hover:text-cyan-300">
                                                                {fileName}
                                                            </p>
                                                            <span className="text-[10px] text-slate-500 uppercase">
                                                                {isImg ? 'Click for image preview' : 'Click to open / download'}
                                                            </span>
                                                        </div>
                                                        <ExternalLink size={13} className="text-slate-500 group-hover:text-cyan-400 flex-shrink-0" />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="p-4 sm:p-5 border-t border-white/10 bg-[#090e1c]/90 flex items-center justify-between">
                                <span className="text-xs text-slate-500 font-mono">
                                    ID: {selectedDetailLog._id?.substring(0, 8)}...
                                </span>
                                <button
                                    onClick={() => setSelectedDetailLog(null)}
                                    className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-bold transition-colors"
                                >
                                    Close View
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* =================================================================
                SCREEN 2: Create Log Form (Center Popup Modal)
                ================================================================= */}
            <AnimatePresence>
                {isFormOpen && (
                    <div className="fixed inset-0 z-[60] overflow-y-auto flex items-center justify-center p-3 sm:p-5 safe-pt safe-pb">
                        {/* Dark blurred backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                            onClick={handleAttemptCloseForm}
                            className="fixed inset-0 bg-black/85 backdrop-blur-md"
                            aria-hidden="true"
                        />

                        {/* Center Modal Dialog (Max 720px, ~90% on mobile, Zoom-in + Fade 250ms) */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.94, y: 15 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 15 }}
                            transition={{ duration: 0.25, ease: 'easeOut' }}
                            role="dialog"
                            aria-modal="true"
                            className="relative w-full max-w-[720px] max-h-[90dvh] bg-[#0b1020] border border-white/15 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col z-10 my-auto"
                            style={{ width: 'min(92vw, 720px)' }}
                        >
                            {/* Sticky Modal Header with Close (X) */}
                            <div className="flex items-center justify-between px-6 py-4 sm:py-5 border-b border-white/10 bg-[#0b1020]/95 backdrop-blur-xl sticky top-0 z-20 flex-shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md">
                                        <FileText size={18} />
                                    </div>
                                    <div>
                                        <h3 className="text-lg sm:text-xl font-black text-white italic tracking-tight">
                                            {editModeId ? 'Modify Work Log' : 'Create Work Log'}
                                        </h3>
                                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                            Operational output & step deliverables
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={handleAttemptCloseForm}
                                    className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                                    aria-label="Close dialog"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Modal Body: Form (Scrollable) */}
                            <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5 sm:space-y-6 overflow-y-auto custom-scrollbar flex-1">
                                {/* Work Title */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center justify-between">
                                        <span>Work Title <span className="text-rose-400">*</span></span>
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="What did you work on? (e.g. Implement OAuth Flow)"
                                        className={`glass-input w-full h-12 text-sm font-semibold transition-all ${
                                            formErrors.title ? 'border-rose-500/80 ring-1 ring-rose-500/50 bg-rose-500/5' : ''
                                        }`}
                                        value={formData.title}
                                        onChange={e => {
                                            setFormData({ ...formData, title: e.target.value });
                                            if (formErrors.title) setFormErrors({ ...formErrors, title: null });
                                        }}
                                    />
                                    {formErrors.title && (
                                        <p className="text-[11px] font-semibold text-rose-400 flex items-center gap-1 mt-1">
                                            <AlertCircle size={12} /> {formErrors.title}
                                        </p>
                                    )}
                                </div>

                                {/* Category & Duration Row */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Category Select & Dynamic Type Manager */}
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-black text-slate-300 uppercase tracking-wider">
                                                Work Category
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => setShowTypeManager(!showTypeManager)}
                                                className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 uppercase tracking-wider"
                                            >
                                                {showTypeManager ? 'Done' : '+ Manage'}
                                            </button>
                                        </div>

                                        {showTypeManager ? (
                                            <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3 space-y-2 animate-fade-in">
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        placeholder="New category..."
                                                        className="glass-input flex-1 h-9 text-xs"
                                                        value={newTypeInput}
                                                        onChange={e => setNewTypeInput(e.target.value)}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleAddType}
                                                        className="px-3 bg-cyan-600 hover:bg-cyan-500 rounded-lg text-white text-xs font-bold"
                                                    >
                                                        Add
                                                    </button>
                                                </div>
                                                <div className="max-h-24 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                                                    {workTypes.map(t => (
                                                        <div key={t} className="flex justify-between items-center text-xs bg-white/5 p-1 rounded-lg">
                                                            <span className="text-slate-300">{t}</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveType(t)}
                                                                className="text-rose-400 hover:text-rose-300 p-1"
                                                            >
                                                                <Trash2 size={11} />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : (
                                            <select
                                                className="glass-input w-full h-12 text-sm font-semibold bg-slate-900 border-white/10 cursor-pointer"
                                                value={formData.type}
                                                onChange={e => setFormData({ ...formData, type: e.target.value })}
                                            >
                                                {workTypes.map(t => <option key={t} value={t}>{t}</option>)}
                                            </select>
                                        )}
                                    </div>

                                    {/* Duration Input */}
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center justify-between">
                                            <span>Duration <span className="text-rose-400">*</span></span>
                                            <span className="text-[10px] text-slate-500 font-mono">e.g. 1:30 or 90</span>
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="e.g. 1:30 or 90"
                                            className={`glass-input w-full h-12 text-sm font-semibold transition-all ${
                                                formErrors.duration ? 'border-rose-500/80 ring-1 ring-rose-500/50 bg-rose-500/5' : ''
                                            }`}
                                            value={formData.duration}
                                            onChange={e => {
                                                setFormData({ ...formData, duration: e.target.value });
                                                if (formErrors.duration) setFormErrors({ ...formErrors, duration: null });
                                            }}
                                        />
                                        {formErrors.duration && (
                                            <p className="text-[11px] font-semibold text-rose-400 flex items-center gap-1 mt-1">
                                                <AlertCircle size={12} /> {formErrors.duration}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Company Selection (Fixed misaligned padding) */}
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-black text-slate-300 uppercase tracking-wider">
                                            Company Client (Optional)
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setIsCreatingCompany(!isCreatingCompany)}
                                            className="text-[10px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 uppercase tracking-wider"
                                        >
                                            <Plus size={12} /> {isCreatingCompany ? 'Cancel' : '+ New Company'}
                                        </button>
                                    </div>

                                    {isCreatingCompany ? (
                                        <div className="bg-slate-900/90 border border-white/10 rounded-xl p-3.5 space-y-3 animate-fade-in">
                                            <input
                                                type="text"
                                                placeholder="Company Name"
                                                className="glass-input w-full h-10 text-xs"
                                                value={newCompany.name}
                                                onChange={e => setNewCompany({ ...newCompany, name: e.target.value })}
                                            />
                                            <div className="flex gap-2">
                                                <select
                                                    className="glass-input flex-1 h-9 text-xs bg-slate-900"
                                                    value={newCompany.type}
                                                    onChange={e => setNewCompany({ ...newCompany, type: e.target.value })}
                                                >
                                                    <option value="Client">Client</option>
                                                    <option value="Vendor">Vendor</option>
                                                    <option value="Partner">Partner</option>
                                                </select>
                                                <button
                                                    type="button"
                                                    onClick={handleCreateCompany}
                                                    className="px-4 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white text-xs font-bold"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="relative">
                                            <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" size={16} />
                                            <select
                                                className="glass-input w-full h-12 pl-10 pr-4 text-sm font-semibold bg-slate-900 border-white/10 cursor-pointer"
                                                value={formData.company}
                                                onChange={e => setFormData({ ...formData, company: e.target.value })}
                                            >
                                                <option value="">Select Company (Optional)</option>
                                                {companies.map(c => (
                                                    <option key={c._id} value={c._id}>{c.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                </div>

                                {/* Detailed Description */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-300 uppercase tracking-wider">
                                        Detailed Description & Notes
                                    </label>
                                    <textarea
                                        rows={4}
                                        placeholder="Outline key accomplishments, issues resolved, or deliverables..."
                                        className="glass-input w-full p-3.5 text-sm font-medium resize-y leading-relaxed font-sans"
                                        value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    />
                                </div>

                                {/* Steps Checklist (Preserves exact multi-line code/note formatting) */}
                                <div className="space-y-3 p-4 bg-white/[0.02] border border-white/5 rounded-2xl">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center gap-2">
                                            <ListChecks size={16} className="text-cyan-400" /> Steps / Tasks Completed
                                        </label>
                                        <span className="text-[10px] text-slate-500 font-mono">
                                            Multi-line format & code preserved
                                        </span>
                                    </div>

                                    <div className="space-y-2">
                                        <textarea
                                            rows={4}
                                            placeholder="Paste formatted notes, configs, code, or step details... (Enter = new line, Ctrl+Enter = Add Step)"
                                            className="glass-input w-full p-3 text-xs font-mono leading-relaxed whitespace-pre-wrap resize-y min-h-[90px]"
                                            value={stepInput.text}
                                            onChange={e => setStepInput(prev => ({ ...prev, text: e.target.value }))}
                                            onKeyDown={e => {
                                                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                                    e.preventDefault();
                                                    handleAddStep();
                                                }
                                            }}
                                        />
                                        <div className="flex items-center gap-2">
                                            <select
                                                className="glass-input flex-1 h-10 text-xs bg-slate-900 border-white/10 px-3 cursor-pointer"
                                                value={stepInput.type}
                                                onChange={e => setStepInput(prev => ({ ...prev, type: e.target.value }))}
                                            >
                                                {workTypes.map(t => <option key={t} value={t}>{t}</option>)}
                                            </select>
                                            <button
                                                type="button"
                                                onClick={handleAddStep}
                                                className="px-4 h-10 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                                            >
                                                <Plus size={14} /> Add Step
                                            </button>
                                        </div>
                                    </div>

                                    {steps.length > 0 && (
                                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar pt-1">
                                            {steps.map((step, idx) => (
                                                <div
                                                    key={idx}
                                                    className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-2"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleStepStatus(idx)}
                                                                className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors flex-shrink-0 ${
                                                                    step.status === 'Completed'
                                                                        ? 'bg-cyan-500 border-cyan-400 text-black'
                                                                        : 'border-slate-600 hover:border-slate-400'
                                                                }`}
                                                            >
                                                                {step.status === 'Completed' && <Check size={12} strokeWidth={3} />}
                                                            </button>
                                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/10 text-cyan-300">
                                                                {step.type}
                                                            </span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => removeStep(idx)}
                                                            className="text-slate-500 hover:text-rose-400 p-1"
                                                            title="Remove step"
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>
                                                    <pre className={`text-xs font-mono leading-relaxed whitespace-pre-wrap break-words select-text p-2.5 rounded-lg bg-black/35 border border-white/5 ${
                                                        step.status === 'Completed' ? 'line-through text-slate-500' : 'text-slate-200'
                                                    }`}>{step.text}</pre>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Attachments */}
                                <div className="space-y-2.5 p-4 bg-white/[0.02] border border-white/5 rounded-2xl">
                                    <label className="text-xs font-black text-slate-300 uppercase tracking-wider flex items-center gap-2">
                                        <Paperclip size={16} className="text-purple-400" /> Attachments
                                    </label>

                                    {/* Existing Attachments on Edit */}
                                    {editModeId && existingAttachments.length > 0 && (
                                        <div className="space-y-1.5 mb-2">
                                            <span className="text-[10px] font-bold text-slate-500 uppercase">Existing Uploads:</span>
                                            {existingAttachments.map((att, i) => (
                                                <div key={i} className="flex justify-between items-center text-xs bg-white/5 p-2 rounded-lg border border-white/5">
                                                    <span className="text-cyan-400 truncate pr-2">{att.split(/[\\/]/).pop()}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setExistingAttachments(existingAttachments.filter(a => a !== att))}
                                                        className="text-rose-400 hover:text-rose-300 p-1"
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <input
                                        type="file"
                                        multiple
                                        onChange={e => setAttachments(Array.from(e.target.files || []))}
                                        className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-purple-600/20 file:text-purple-300 hover:file:bg-purple-600/30 cursor-pointer"
                                    />
                                    {attachments.length > 0 && (
                                        <p className="text-[11px] text-cyan-400 font-medium">
                                            {attachments.length} new file(s) selected
                                        </p>
                                    )}
                                </div>

                                {/* Submit Actions */}
                                <div className="pt-4 border-t border-white/10 flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={handleAttemptCloseForm}
                                        disabled={submitting}
                                        className="px-5 py-3 rounded-xl border border-white/10 text-slate-400 hover:text-white hover:bg-white/5 text-xs font-black uppercase tracking-wider transition-colors min-h-[44px]"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="flex-1 glass-button py-3 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-purple-500/25 text-xs font-black uppercase tracking-wider min-h-[44px] disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                        {submitting ? (
                                            <>
                                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                                <span>Submitting...</span>
                                            </>
                                        ) : (
                                            <>
                                                {editModeId ? <Edit2 size={16} /> : <Send size={16} />}
                                                <span>{editModeId ? 'UPDATE LOG' : 'SUBMIT LOG'}</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* =================================================================
                Lightbox Image Viewer
                ================================================================= */}
            <AnimatePresence>
                {selectedImage && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[80] flex items-center justify-center bg-black/95 backdrop-blur-md p-4"
                        onClick={() => setSelectedImage(null)}
                    >
                        <button
                            onClick={() => setSelectedImage(null)}
                            className="absolute top-6 right-6 text-slate-400 hover:text-white bg-white/10 p-2 rounded-full backdrop-blur-sm"
                            aria-label="Close preview"
                        >
                            <X size={24} />
                        </button>
                        <img
                            src={selectedImage}
                            alt="Attachment Full Preview"
                            className="max-w-full max-h-[90vh] object-contain rounded-xl border border-white/10 shadow-2xl"
                            onClick={e => e.stopPropagation()}
                        />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* =================================================================
                Discard Changes Confirmation Dialog
                ================================================================= */}
            <AnimatePresence>
                {showDiscardConfirm && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowDiscardConfirm(false)}
                            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="relative w-full max-w-sm rounded-2xl bg-[#0b1020] border border-white/15 p-6 shadow-2xl z-10 text-center space-y-4"
                        >
                            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mx-auto flex items-center justify-center">
                                <AlertCircle size={24} />
                            </div>
                            <h4 className="text-lg font-black text-white">Discard changes?</h4>
                            <p className="text-xs text-slate-400">
                                You have unsaved work in this log. Are you sure you want to discard your input?
                            </p>
                            <div className="flex items-center gap-3 pt-2">
                                <button
                                    onClick={() => setShowDiscardConfirm(false)}
                                    className="flex-1 py-2.5 rounded-xl border border-white/10 text-slate-300 hover:text-white text-xs font-bold"
                                >
                                    Keep Editing
                                </button>
                                <button
                                    onClick={confirmDiscardChanges}
                                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30"
                                >
                                    Discard
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* =================================================================
                Delete Confirmation Dialog
                ================================================================= */}
            <AnimatePresence>
                {showDeleteConfirm.open && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowDeleteConfirm({ open: false, logId: null, title: '' })}
                            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="relative w-full max-w-sm rounded-2xl bg-[#0b1020] border border-white/15 p-6 shadow-2xl z-10 text-center space-y-4"
                        >
                            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 mx-auto flex items-center justify-center">
                                <Trash2 size={24} />
                            </div>
                            <h4 className="text-lg font-black text-white">Delete Work Log?</h4>
                            <p className="text-xs text-slate-400">
                                Are you sure you want to remove <span className="text-white font-bold">"{showDeleteConfirm.title}"</span>? This action cannot be undone.
                            </p>
                            <div className="flex items-center gap-3 pt-2">
                                <button
                                    onClick={() => setShowDeleteConfirm({ open: false, logId: null, title: '' })}
                                    className="flex-1 py-2.5 rounded-xl border border-white/10 text-slate-300 hover:text-white text-xs font-bold"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={executeDelete}
                                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30"
                                >
                                    Delete
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* =================================================================
                Toast Notification (Auto-Dismiss after 3s)
                ================================================================= */}
            <AnimatePresence>
                {toast.show && (
                    <motion.div
                        initial={{ opacity: 0, y: -20, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -20, scale: 0.9 }}
                        transition={{ duration: 0.25 }}
                        className="fixed top-6 right-6 z-[90] flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-[#0b1020]/95 backdrop-blur-xl border border-emerald-500/40 text-white shadow-2xl shadow-emerald-500/20"
                    >
                        <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                            <Check size={14} strokeWidth={3} />
                        </div>
                        <span className="text-xs font-bold text-slate-100">{toast.message}</span>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default EmployeeWorkLog;
