import React, { useState, useEffect, useMemo } from 'react';
import axios from '../../api/axios';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Key, Shield, Eye, EyeOff, Plus, Trash2, 
    Building2, Save, Search, Edit3, ShieldAlert, 
    Globe, Terminal, Cpu, Zap, ChevronRight, X,
    Copy, Check, ExternalLink, Lock, RefreshCw,
    FolderLock, Sparkles, Filter, ShieldCheck,
    Phone, Mail, MapPin, Hash, Info
} from 'lucide-react';
import Modal from '../../components/ui/Modal';

const colorStyles = {
    blue: { 
        text: 'text-cyan-400', 
        border: 'border-cyan-500/30', 
        glow: 'shadow-cyan-500/20', 
        bg: 'bg-cyan-500/10',
        badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
    },
    red: { 
        text: 'text-rose-400', 
        border: 'border-rose-500/30', 
        glow: 'shadow-rose-500/20', 
        bg: 'bg-rose-500/10',
        badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    },
    green: { 
        text: 'text-emerald-400', 
        border: 'border-emerald-500/30', 
        glow: 'shadow-emerald-500/20', 
        bg: 'bg-emerald-500/10',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    },
    purple: { 
        text: 'text-fuchsia-400', 
        border: 'border-fuchsia-500/30', 
        glow: 'shadow-fuchsia-500/20', 
        bg: 'bg-fuchsia-500/10',
        badge: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30'
    },
    orange: { 
        text: 'text-amber-400', 
        border: 'border-amber-500/30', 
        glow: 'shadow-amber-500/20', 
        bg: 'bg-amber-500/10',
        badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    },
};

const PasswordManager = () => {
    // Data states
    const [companies, setCompanies] = useState([]);
    const [allCredentials, setAllCredentials] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Selected company for detail modal / drawer
    const [activeCompany, setActiveCompany] = useState(null);
    const [companyModalOpen, setCompanyModalOpen] = useState(false);

    // Filter and search
    const [searchTerm, setSearchTerm] = useState('');
    const [filterMode, setFilterMode] = useState('with_creds'); // 'with_creds', 'all', 'clients', 'vendors'
    const [detailSearchTerm, setDetailSearchTerm] = useState('');

    // Credential visibility & copy tracking
    const [visiblePasswords, setVisiblePasswords] = useState({});
    const [copiedField, setCopiedField] = useState(null);

    // Add / Edit Modal states
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingCredential, setEditingCredential] = useState(null);

    // Form data for new credential
    const [formData, setFormData] = useState({
        companyId: '',
        name: '',
        username: '',
        password: '',
        details: '',
        color: 'blue'
    });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [companiesRes, credsRes] = await Promise.all([
                axios.get('/api/resources/companies'),
                axios.get('/api/credentials')
            ]);
            setCompanies(companiesRes.data || []);
            setAllCredentials(credsRes.data || []);
        } catch (err) {
            console.error('Failed to load vault data:', err);
        } finally {
            setLoading(false);
        }
    };

    // Helper: Map company ID to its credentials list
    const companyCredsMap = useMemo(() => {
        const map = {};
        allCredentials.forEach(cred => {
            const cid = typeof cred.company === 'object' ? cred.company?._id : cred.company;
            if (cid) {
                if (!map[cid]) map[cid] = [];
                map[cid].push(cred);
            }
        });
        return map;
    }, [allCredentials]);

    // Companies enriched with credential count
    const enrichedCompanies = useMemo(() => {
        return companies.map(comp => {
            const creds = companyCredsMap[comp._id] || [];
            return {
                ...comp,
                credentialCount: creds.length,
                credentials: creds
            };
        });
    }, [companies, companyCredsMap]);

    // Filtered companies based on search and tab filter
    const filteredCompanies = useMemo(() => {
        return enrichedCompanies.filter(comp => {
            // Tab filter
            if (filterMode === 'with_creds' && comp.credentialCount === 0) return false;
            if (filterMode === 'clients' && comp.type !== 'Client') return false;
            if (filterMode === 'vendors' && comp.type !== 'Vendor') return false;

            // Search filter: match company name, email, contact, or any credential name/username in this company
            if (!searchTerm.trim()) return true;
            const term = searchTerm.toLowerCase();
            const matchCompany = (comp.name && comp.name.toLowerCase().includes(term)) ||
                (comp.city && comp.city.toLowerCase().includes(term)) ||
                (comp.email && comp.email.toLowerCase().includes(term)) ||
                (comp.contactPerson && comp.contactPerson.toLowerCase().includes(term));

            const matchCreds = comp.credentials.some(c => 
                (c.name && c.name.toLowerCase().includes(term)) ||
                (c.username && c.username.toLowerCase().includes(term)) ||
                (c.details && c.details.toLowerCase().includes(term))
            );

            return matchCompany || matchCreds;
        });
    }, [enrichedCompanies, filterMode, searchTerm]);

    // Total stats
    const totalCredentialsCount = allCredentials.length;
    const companiesWithCredsCount = Object.keys(companyCredsMap).length;

    // Handle Copy to clipboard
    const handleCopy = (text, keyId, field) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        const token = `${keyId}_${field}`;
        setCopiedField(token);
        setTimeout(() => setCopiedField(null), 2000);
    };

    // Toggle password visibility
    const toggleVisibility = (id) => {
        setVisiblePasswords(prev => ({ ...prev, [id]: !prev[id] }));
    };

    // Open detail modal for a specific company
    const openCompanyVault = (company) => {
        setActiveCompany(company);
        setDetailSearchTerm('');
        setCompanyModalOpen(true);
    };

    // Open Add Modal
    const openAddModal = (companyId = '') => {
        setFormData({
            companyId: companyId || (activeCompany ? activeCompany._id : (companies[0]?._id || '')),
            name: '',
            username: '',
            password: '',
            details: '',
            color: 'blue'
        });
        setIsAddModalOpen(true);
    };

    // Generate random strong password
    const generatePassword = () => {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}';
        let generated = '';
        for (let i = 0; i < 16; i++) {
            generated += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        setFormData(prev => ({ ...prev, password: generated }));
        if (editingCredential) {
            setEditingCredential(prev => ({ ...prev, password: generated }));
        }
    };

    // Submit New Credential
    const handleCreateCredential = async (e) => {
        e.preventDefault();
        if (!formData.companyId || !formData.name || !formData.username || !formData.password) {
            alert('Please fill in all required fields (Company, Key Name, Username, and Password)');
            return;
        }

        setSaving(true);
        try {
            await axios.post('/api/credentials', {
                companyId: formData.companyId,
                credentials: [{
                    name: formData.name,
                    username: formData.username,
                    password: formData.password,
                    details: formData.details,
                    color: formData.color
                }]
            });
            setIsAddModalOpen(false);
            await loadData();
            // If active company is open, update active company
            if (activeCompany && activeCompany._id === formData.companyId) {
                const refreshed = await axios.get(`/api/credentials/${formData.companyId}`);
                setActiveCompany(prev => ({ ...prev, credentials: refreshed.data, credentialCount: refreshed.data.length }));
            }
        } catch (err) {
            console.error('Failed to create credential:', err);
            alert('Failed to save credential. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    // Open Edit Modal
    const handleEdit = (cred) => {
        setEditingCredential({ ...cred });
        setIsEditModalOpen(true);
    };

    // Submit Credential Update
    const handleUpdateCredential = async (e) => {
        e.preventDefault();
        if (!editingCredential.name || !editingCredential.username || !editingCredential.password) {
            alert('Please fill in all required fields');
            return;
        }

        setSaving(true);
        try {
            const res = await axios.put(`/api/credentials/${editingCredential._id}`, editingCredential);
            setIsEditModalOpen(false);
            setEditingCredential(null);
            await loadData();

            // Refresh active company list if open
            if (activeCompany) {
                const refreshed = await axios.get(`/api/credentials/${activeCompany._id}`);
                setActiveCompany(prev => ({ ...prev, credentials: refreshed.data, credentialCount: refreshed.data.length }));
            }
        } catch (err) {
            console.error('Update failed:', err);
            alert('Failed to update credential');
        } finally {
            setSaving(false);
        }
    };

    // Delete Credential
    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this credential fragment permanently?')) return;
        try {
            await axios.delete(`/api/credentials/${id}`);
            await loadData();

            // Refresh active company list if open
            if (activeCompany) {
                const refreshed = await axios.get(`/api/credentials/${activeCompany._id}`);
                setActiveCompany(prev => ({ ...prev, credentials: refreshed.data, credentialCount: refreshed.data.length }));
            }
        } catch (err) {
            console.error('Delete failed:', err);
            alert('Failed to delete credential');
        }
    };

    // Filter active company credentials for the detail modal
    const activeCompanyCredentials = useMemo(() => {
        if (!activeCompany) return [];
        const creds = companyCredsMap[activeCompany._id] || [];
        if (!detailSearchTerm.trim()) return creds;
        const term = detailSearchTerm.toLowerCase();
        return creds.filter(c => 
            (c.name && c.name.toLowerCase().includes(term)) ||
            (c.username && c.username.toLowerCase().includes(term)) ||
            (c.details && c.details.toLowerCase().includes(term))
        );
    }, [activeCompany, companyCredsMap, detailSearchTerm]);

    return (
        <div className="space-y-8 pb-32 animate-fade-in relative">
            {/* ══════════════════════════════════════════════════
               HERO HEADER & VAULT METRICS
            ══════════════════════════════════════════════════ */}
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6">
                <div>
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500/20 via-purple-500/10 to-white/5 border border-indigo-500/30 flex items-center justify-center shadow-[0_0_25px_rgba(99,102,241,0.25)]">
                            <Key className="w-6 h-6 text-indigo-400" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl lg:text-3xl font-black text-white tracking-tight">
                                    Enterprise <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-300 to-cyan-400">Key Vault</span>
                                </h1>
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                                    AES-256
                                </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-400 mt-0.5 flex items-center gap-1.5">
                                <ShieldCheck size={14} className="text-emerald-400" />
                                Secure Encrypted Credential Vault & Company Access Management
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right Top Actions */}
                <div className="flex items-center gap-3 w-full xl:w-auto">
                    <button
                        onClick={loadData}
                        className="p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white transition-all shadow-sm"
                        title="Refresh Vault Data"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin text-indigo-400' : ''} />
                    </button>
                    <button
                        onClick={() => openAddModal()}
                        className="flex-1 xl:flex-none glass-button py-3 px-6 flex items-center justify-center gap-2 text-xs font-bold shadow-indigo-500/25"
                    >
                        <Plus size={16} />
                        <span>Deposit New Key</span>
                    </button>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
               METRIC TILES ROW
            ══════════════════════════════════════════════════ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-5 group hover:border-indigo-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Companies with Keys</span>
                            <div className="text-3xl font-black text-white mt-1 font-mono">{companiesWithCredsCount}</div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform">
                            <Building2 size={20} />
                        </div>
                    </div>
                    <div className="mt-3 text-[11px] font-medium text-slate-400 flex items-center gap-1">
                        <span className="text-indigo-400 font-bold">{companiesWithCredsCount}</span> of {companies.length} nodes protected
                    </div>
                </div>

                <div className="glass-card p-5 group hover:border-cyan-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Total Encrypted Keys</span>
                            <div className="text-3xl font-black text-white mt-1 font-mono">{totalCredentialsCount}</div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform">
                            <Key size={20} />
                        </div>
                    </div>
                    <div className="mt-3 text-[11px] font-medium text-slate-400 flex items-center gap-1">
                        <span className="text-cyan-400 font-bold">100%</span> Encrypted storage
                    </div>
                </div>

                <div className="glass-card p-5 group hover:border-emerald-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Total Companies</span>
                            <div className="text-3xl font-black text-white mt-1 font-mono">{companies.length}</div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
                            <FolderLock size={20} />
                        </div>
                    </div>
                    <div className="mt-3 text-[11px] font-medium text-slate-400">
                        Clients & Vendors directory
                    </div>
                </div>

                <div className="glass-card p-5 group hover:border-amber-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Access Protocol</span>
                            <div className="text-lg font-black text-white mt-1 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                Zero Trust
                            </div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
                            <Shield size={20} />
                        </div>
                    </div>
                    <div className="mt-3 text-[11px] font-medium text-slate-400">
                        Role-based access active
                    </div>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
               SEARCH & FILTER BAR
            ══════════════════════════════════════════════════ */}
            <div className="glass-card p-2.5 flex flex-col md:flex-row items-center justify-between gap-4 bg-white/[0.02]">
                {/* Search Input */}
                <div className="relative flex-1 w-full group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 group-focus-within:text-indigo-400 transition-colors" />
                    <input
                        type="text"
                        placeholder="Search company name, username, or credential identifier..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="glass-input w-full pl-11 pr-4 py-2.5 text-xs font-medium placeholder-slate-500"
                    />
                    {searchTerm && (
                        <button 
                            onClick={() => setSearchTerm('')} 
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto p-1 bg-white/[0.02] rounded-xl border border-white/5 shrink-0 custom-scrollbar">
                    <button
                        onClick={() => setFilterMode('with_creds')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'with_creds' 
                                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        Vault Active ({companiesWithCredsCount})
                    </button>
                    <button
                        onClick={() => setFilterMode('all')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'all' 
                                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        All Companies ({companies.length})
                    </button>
                    <button
                        onClick={() => setFilterMode('clients')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'clients' 
                                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        Clients
                    </button>
                    <button
                        onClick={() => setFilterMode('vendors')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'vendors' 
                                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        Vendors
                    </button>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
               COMPANY CARDS GRID (PRIMARY DISPLAY)
            ══════════════════════════════════════════════════ */}
            {loading ? (
                <div className="glass-card py-28 flex flex-col items-center justify-center gap-4">
                    <div className="w-10 h-10 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin"></div>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading Enterprise Vault Nodes...</p>
                </div>
            ) : filteredCompanies.length === 0 ? (
                <div className="glass-card py-24 flex flex-col items-center justify-center text-center p-6 border-dashed border-white/10">
                    <ShieldAlert size={48} className="text-slate-600 mb-3" />
                    <h3 className="text-base font-bold text-white">No Companies Found</h3>
                    <p className="text-xs text-slate-400 max-w-sm mt-1">
                        {searchTerm 
                            ? `No records match "${searchTerm}". Try a different search term or clear the filter.` 
                            : 'No companies match the selected filter category.'}
                    </p>
                    <button
                        onClick={() => { setSearchTerm(''); setFilterMode('all'); }}
                        className="mt-4 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-300 hover:text-white transition-all"
                    >
                        Show All Companies
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
                    {filteredCompanies.map(company => {
                        const hasCreds = company.credentialCount > 0;
                        return (
                            <motion.div
                                key={company._id}
                                layout
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                onClick={() => openCompanyVault(company)}
                                className={`glass-card glass-card-hover group cursor-pointer p-5 flex flex-col justify-between transition-all duration-300 relative ${
                                    hasCreds 
                                        ? 'border-white/10 hover:border-indigo-400/40 hover:shadow-[0_16px_36px_rgba(99,102,241,0.18)]' 
                                        : 'border-white/5 hover:border-white/15 opacity-80 hover:opacity-100'
                                }`}
                            >
                                {/* Top Specular Highlight */}
                                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>

                                <div>
                                    {/* Card Header: Avatar & Credentials Count Badge */}
                                    <div className="flex items-start justify-between gap-3 mb-3.5">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shadow-md transition-transform duration-300 group-hover:scale-105 shrink-0 ${
                                                hasCreds 
                                                    ? 'bg-gradient-to-br from-indigo-500/25 to-purple-500/20 border border-indigo-400/30 text-indigo-300' 
                                                    : 'bg-white/[0.04] border border-white/10 text-slate-400'
                                            }`}>
                                                {company.name?.substring(0, 2).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="text-sm font-extrabold text-white truncate group-hover:text-indigo-300 transition-colors" title={company.name}>
                                                    {company.name}
                                                </h3>
                                                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
                                                    {company.type || 'Company'} {company.industry ? `• ${company.industry}` : ''}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Stored Keys Count Badge */}
                                        <div className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 shrink-0 border ${
                                            hasCreds 
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.2)]' 
                                                : 'bg-white/[0.03] text-slate-500 border-white/5'
                                        }`}>
                                            <Key size={12} className={hasCreds ? 'text-emerald-400' : 'text-slate-600'} />
                                            <span>{company.credentialCount} {company.credentialCount === 1 ? 'Key' : 'Keys'}</span>
                                        </div>
                                    </div>

                                    {/* City / Contact Snippet */}
                                    {(company.city || company.contactPerson) && (
                                        <div className="flex items-center gap-3 text-[11px] text-slate-400 mb-3 px-1">
                                            {company.city && (
                                                <span className="flex items-center gap-1 truncate">
                                                    <MapPin size={11} className="text-slate-500 shrink-0" />
                                                    {company.city}
                                                </span>
                                            )}
                                            {company.contactPerson && (
                                                <span className="truncate text-slate-400">
                                                    • {company.contactPerson}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {/* Preview of Stored Credential Names */}
                                    <div className="space-y-1.5 my-3">
                                        <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block px-1">
                                            Saved Vault Keys:
                                        </span>
                                        {hasCreds ? (
                                            <div className="flex flex-wrap gap-1.5 max-h-16 overflow-hidden">
                                                {company.credentials.slice(0, 3).map(cred => (
                                                    <span 
                                                        key={cred._id}
                                                        className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-white/[0.04] text-slate-300 border border-white/10 truncate max-w-[140px]"
                                                        title={cred.name}
                                                    >
                                                        {cred.name}
                                                    </span>
                                                ))}
                                                {company.credentials.length > 3 && (
                                                    <span className="px-1.5 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                                                        +{company.credentials.length - 3} more
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-[11px] text-slate-400 italic">
                                                No credentials deposited yet.
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Card Bottom Action Button */}
                                <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between mt-2">
                                    <span className="text-[10px] font-bold text-slate-400 group-hover:text-slate-300 transition-colors">
                                        {hasCreds ? 'Click to inspect keys' : 'Click to add initial key'}
                                    </span>
                                    <div className="flex items-center gap-1 text-xs font-bold text-indigo-400 group-hover:text-indigo-300 group-hover:translate-x-1 transition-all">
                                        <span>Open Vault</span>
                                        <ChevronRight size={14} />
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* ══════════════════════════════════════════════════
               COMPANY CREDENTIALS DETAIL MODAL / DRAWER
            ══════════════════════════════════════════════════ */}
            {companyModalOpen && activeCompany && (
                <div 
                    className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 backdrop-blur-2xl bg-black/80 animate-fade-in"
                    onClick={() => setCompanyModalOpen(false)}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 15 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 15 }}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-[#0b1021] w-full max-w-4xl flex flex-col rounded-2xl sm:rounded-3xl border border-white/20 shadow-[0_25px_80px_rgba(0,0,0,0.9)] overflow-hidden"
                        style={{ maxHeight: 'min(90dvh, 90vh)', width: 'min(94vw, 56rem)' }}
                    >
                        {/* Modal Header */}
                        <div className="p-5 sm:p-6 border-b border-white/[0.08] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white/[0.02] shrink-0">
                            <div className="flex items-center gap-3.5">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500/25 to-purple-500/20 border border-indigo-400/30 flex items-center justify-center font-black text-base text-indigo-300 shadow-md shrink-0">
                                    {activeCompany.name?.substring(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight truncate">
                                            {activeCompany.name}
                                        </h2>
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 shrink-0">
                                            {activeCompany.type || 'Company'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                                        {activeCompany.contactPerson && (
                                            <span>Contact: <strong className="text-slate-200">{activeCompany.contactPerson}</strong></span>
                                        )}
                                        {activeCompany.email && (
                                            <span className="hidden sm:inline text-slate-400">• {activeCompany.email}</span>
                                        )}
                                        {activeCompany.phone && (
                                            <span className="hidden sm:inline text-slate-400">• {activeCompany.phone}</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Actions & Close */}
                            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
                                <button
                                    onClick={() => openAddModal(activeCompany._id)}
                                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-indigo-500/25 border border-white/20 transition-all"
                                >
                                    <Plus size={15} />
                                    <span>Add Key</span>
                                </button>
                                <button
                                    onClick={() => setCompanyModalOpen(false)}
                                    className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/10 active:scale-95 border border-white/10 text-slate-400 hover:text-white transition-colors shrink-0"
                                    aria-label="Close modal"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Search & Filter within this company */}
                        <div className="p-3.5 px-6 border-b border-white/[0.06] bg-white/[0.01] flex items-center justify-between gap-4 shrink-0">
                            <div className="relative flex-1">
                                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 w-3.5 h-3.5" />
                                <input
                                    type="text"
                                    placeholder={`Filter keys for ${activeCompany.name}...`}
                                    value={detailSearchTerm}
                                    onChange={(e) => setDetailSearchTerm(e.target.value)}
                                    className="glass-input w-full pl-9 py-2 text-xs font-medium placeholder-slate-500"
                                />
                            </div>
                            <span className="text-xs font-bold text-slate-400 shrink-0">
                                {activeCompanyCredentials.length} {activeCompanyCredentials.length === 1 ? 'Key Stored' : 'Keys Stored'}
                            </span>
                        </div>

                        {/* Full-width clean credentials list */}
                        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                            {activeCompanyCredentials.length === 0 ? (
                                <div className="py-16 text-center space-y-3 border border-dashed border-white/10 rounded-2xl p-6 bg-white/[0.01]">
                                    <Key size={36} className="text-slate-600 mx-auto" />
                                    <h4 className="text-sm font-bold text-white">No Stored Keys</h4>
                                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                                        {detailSearchTerm 
                                            ? `No credentials match "${detailSearchTerm}".` 
                                            : 'No credentials have been deposited for this company yet.'}
                                    </p>
                                    <button
                                        onClick={() => openAddModal(activeCompany._id)}
                                        className="mt-2 px-4 py-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold text-xs hover:bg-indigo-500/30 transition-all inline-flex items-center gap-1.5"
                                    >
                                        <Plus size={14} /> Add First Key
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {activeCompanyCredentials.map((cred) => {
                                        const theme = colorStyles[cred.color || 'blue'] || colorStyles.blue;
                                        const isCopiedUser = copiedField === `${cred._id}_user`;
                                        const isCopiedPass = copiedField === `${cred._id}_pass`;
                                        const isRevealed = visiblePasswords[cred._id];

                                        return (
                                            <div
                                                key={cred._id}
                                                className="bg-white/[0.03] hover:bg-white/[0.05] rounded-2xl border border-white/10 p-5 transition-all shadow-sm space-y-4 relative overflow-hidden"
                                            >
                                                {/* Left Accent Bar */}
                                                <div className={`absolute top-0 left-0 w-1.5 h-full ${theme.bg.replace('10', '90')}`}></div>

                                                {/* Row 1: Key Identifier & Actions */}
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pl-2">
                                                    <div className="flex items-center gap-2.5 flex-wrap">
                                                        <h4 className="text-base font-extrabold text-white tracking-tight">
                                                            {cred.name}
                                                        </h4>
                                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase ${theme.badge}`}>
                                                            {cred.color || 'Key'}
                                                        </span>
                                                        <span className="text-[10px] font-mono text-slate-500">
                                                            ID: #{cred._id.slice(-6).toUpperCase()}
                                                        </span>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 self-end sm:self-auto">
                                                        <button
                                                            onClick={() => handleEdit(cred)}
                                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-300 border border-white/10 text-xs font-semibold transition-colors"
                                                            title="Edit Key"
                                                        >
                                                            <Edit3 size={13} />
                                                            <span>Edit</span>
                                                        </button>
                                                        <button
                                                            onClick={() => handleDelete(cred._id)}
                                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 border border-rose-500/20 text-xs font-semibold transition-colors"
                                                            title="Delete Key"
                                                        >
                                                            <Trash2 size={13} />
                                                            <span>Delete</span>
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Row 2: Clean Two-Column Access Grid */}
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-2">
                                                    {/* Username / Login ID Field */}
                                                    <div className="bg-black/40 rounded-xl p-3 border border-white/[0.06] flex items-center justify-between gap-3">
                                                        <div className="min-w-0 flex-1">
                                                            <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block mb-1">
                                                                Username / Access ID
                                                            </span>
                                                            <div className="font-mono text-xs font-bold text-indigo-300 truncate select-all">
                                                                {cred.username || '—'}
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => handleCopy(cred.username, cred._id, 'user')}
                                                            className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0"
                                                            title="Copy Username"
                                                        >
                                                            {isCopiedUser ? (
                                                                <span className="text-emerald-400 flex items-center gap-1 font-bold">
                                                                    <Check size={12} /> Copied!
                                                                </span>
                                                            ) : (
                                                                <>
                                                                    <Copy size={12} />
                                                                    <span>Copy</span>
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>

                                                    {/* Password / Secret Cipher Field */}
                                                    <div className="bg-black/40 rounded-xl p-3 border border-white/[0.06] flex items-center justify-between gap-3">
                                                        <div className="min-w-0 flex-1">
                                                            <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block mb-1">
                                                                Password / Cipher
                                                            </span>
                                                            <div className="font-mono text-xs font-bold text-white tracking-wider truncate select-all">
                                                                {isRevealed ? cred.password : '••••••••••••'}
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                onClick={() => toggleVisibility(cred._id)}
                                                                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs transition-colors"
                                                                title={isRevealed ? "Hide Password" : "Reveal Password"}
                                                            >
                                                                {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                                            </button>
                                                            <button
                                                                onClick={() => handleCopy(cred.password, cred._id, 'pass')}
                                                                className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                                                                title="Copy Password"
                                                            >
                                                                {isCopiedPass ? (
                                                                    <span className="text-emerald-400 flex items-center gap-1 font-bold">
                                                                        <Check size={12} /> Copied!
                                                                    </span>
                                                                ) : (
                                                                    <>
                                                                        <Copy size={12} />
                                                                        <span>Copy</span>
                                                                    </>
                                                                )}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Row 3: Notes / Access Details (if any) */}
                                                {cred.details && (
                                                    <div className="pl-2">
                                                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 text-xs text-slate-300 flex items-start gap-2.5">
                                                            <Info size={14} className="text-indigo-400 shrink-0 mt-0.5" />
                                                            <div className="min-w-0 flex-1">
                                                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                                                                    Notes / Access Details:
                                                                </span>
                                                                <p className="whitespace-pre-line leading-relaxed font-mono text-[11px] text-slate-300">
                                                                    {cred.details}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Row 4: Audit Footnote */}
                                                <div className="pl-2 pt-2 border-t border-white/[0.04] flex items-center justify-between text-[11px] text-slate-400">
                                                    <span>Deposited by: <strong className="text-slate-300">{cred.addedBy?.fullName || 'Administrator'}</strong></span>
                                                    <span>{cred.createdAt ? new Date(cred.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 px-6 border-t border-white/[0.08] bg-white/[0.02] flex items-center justify-between shrink-0">
                            <span className="text-xs text-slate-400 font-medium">
                                AES-256 Encrypted Storage • SP SYSTEMS Key Vault
                            </span>
                            <button
                                onClick={() => setCompanyModalOpen(false)}
                                className="px-5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all shadow-sm"
                            >
                                Close
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}

            {/* ══════════════════════════════════════════════════
               ADD CREDENTIAL MODAL
            ══════════════════════════════════════════════════ */}
            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Deposit New Vault Key"
            >
                <form onSubmit={handleCreateCredential} className="space-y-4">
                    {/* Company Selector */}
                    <div>
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                            Target Company / Enterprise Node *
                        </label>
                        <select
                            value={formData.companyId}
                            onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                            className="glass-input w-full bg-[#0a0f1d] text-white border border-white/15"
                            required
                        >
                            <option value="" disabled>-- Select Company --</option>
                            {companies.map(c => (
                                <option key={c._id} value={c._id} className="bg-slate-900 text-white">
                                    {c.name} ({companyCredsMap[c._id]?.length || 0} existing keys)
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Key Name / Identifier */}
                    <div>
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                            Key Identifier / Service Name *
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Windows Server 2012 R2, Hikvision NVR, cPanel"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className="glass-input w-full"
                            required
                        />
                    </div>

                    {/* Username & Password Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                                Username / Access ID *
                            </label>
                            <input
                                type="text"
                                placeholder="administrator or admin@domain.com"
                                value={formData.username}
                                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                className="glass-input w-full font-mono text-xs"
                                required
                            />
                        </div>
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                                    Password / Cipher *
                                </label>
                                <button
                                    type="button"
                                    onClick={generatePassword}
                                    className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                                >
                                    <Sparkles size={11} /> Generate
                                </button>
                            </div>
                            <input
                                type="text"
                                placeholder="Enter secret password"
                                value={formData.password}
                                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                className="glass-input w-full font-mono text-xs"
                                required
                            />
                        </div>
                    </div>

                    {/* Additional Notes / Details */}
                    <div>
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                            Access Details, IP, Port or Notes (Optional)
                        </label>
                        <textarea
                            rows={3}
                            placeholder="e.g. IP: 192.168.1.100:8080, Port 3389, AnyDesk ID: 123 456 789"
                            value={formData.details}
                            onChange={(e) => setFormData({ ...formData, details: e.target.value })}
                            className="glass-input w-full text-xs"
                        />
                    </div>

                    {/* Color Tag Selector */}
                    <div>
                        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
                            Color Tag
                        </label>
                        <div className="flex items-center gap-3">
                            {Object.keys(colorStyles).map(color => (
                                <button
                                    key={color}
                                    type="button"
                                    onClick={() => setFormData({ ...formData, color })}
                                    className={`w-8 h-8 rounded-xl border-2 transition-all flex items-center justify-center capitalize ${
                                        formData.color === color 
                                            ? 'border-white scale-110 shadow-lg' 
                                            : 'border-white/10 opacity-50 hover:opacity-100'
                                    }`}
                                >
                                    <div className={`w-3.5 h-3.5 rounded-lg ${colorStyles[color].bg.replace('10', '90')}`}></div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Submit Button */}
                    <div className="pt-3">
                        <button
                            type="submit"
                            disabled={saving}
                            className="glass-button w-full py-3 flex items-center justify-center gap-2 text-xs font-bold"
                        >
                            {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Save size={16} />}
                            <span>{saving ? 'Encrypting & Storing...' : 'Deposit Vault Key'}</span>
                        </button>
                    </div>
                </form>
            </Modal>

            {/* ══════════════════════════════════════════════════
               EDIT CREDENTIAL MODAL
            ══════════════════════════════════════════════════ */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={() => { setIsEditModalOpen(false); setEditingCredential(null); }}
                title="Edit Credential Fragment"
            >
                {editingCredential && (
                    <form onSubmit={handleUpdateCredential} className="space-y-4">
                        <div>
                            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                                Key Identifier / Service Name *
                            </label>
                            <input
                                type="text"
                                value={editingCredential.name}
                                onChange={(e) => setEditingCredential({ ...editingCredential, name: e.target.value })}
                                className="glass-input w-full"
                                required
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                                    Username / Access ID *
                                </label>
                                <input
                                    type="text"
                                    value={editingCredential.username}
                                    onChange={(e) => setEditingCredential({ ...editingCredential, username: e.target.value })}
                                    className="glass-input w-full font-mono text-xs"
                                    required
                                />
                            </div>
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                                        Password / Cipher *
                                    </label>
                                    <button
                                        type="button"
                                        onClick={generatePassword}
                                        className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
                                    >
                                        <Sparkles size={11} /> Generate
                                    </button>
                                </div>
                                <input
                                    type="text"
                                    value={editingCredential.password}
                                    onChange={(e) => setEditingCredential({ ...editingCredential, password: e.target.value })}
                                    className="glass-input w-full font-mono text-xs"
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-1.5">
                                Access Details, IP, Port or Notes
                            </label>
                            <textarea
                                rows={3}
                                value={editingCredential.details || ''}
                                onChange={(e) => setEditingCredential({ ...editingCredential, details: e.target.value })}
                                className="glass-input w-full text-xs"
                            />
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
                                Color Tag
                            </label>
                            <div className="flex items-center gap-3">
                                {Object.keys(colorStyles).map(color => (
                                    <button
                                        key={color}
                                        type="button"
                                        onClick={() => setEditingCredential({ ...editingCredential, color })}
                                        className={`w-8 h-8 rounded-xl border-2 transition-all flex items-center justify-center capitalize ${
                                            editingCredential.color === color 
                                                ? 'border-white scale-110 shadow-lg' 
                                                : 'border-white/10 opacity-50 hover:opacity-100'
                                        }`}
                                    >
                                        <div className={`w-3.5 h-3.5 rounded-lg ${colorStyles[color].bg.replace('10', '90')}`}></div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="pt-3">
                            <button
                                type="submit"
                                disabled={saving}
                                className="glass-button w-full py-3 flex items-center justify-center gap-2 text-xs font-bold"
                            >
                                {saving ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Save size={16} />}
                                <span>{saving ? 'Updating...' : 'Save Changes'}</span>
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
};

export default PasswordManager;
