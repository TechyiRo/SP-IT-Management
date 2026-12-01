import React, { useState, useEffect, useMemo } from 'react';
import axios from '../../api/axios';
import { motion } from 'framer-motion';
import {
    Key, Shield, Eye, EyeOff, Plus, Trash2,
    Building2, Save, Search, Edit3, ShieldAlert,
    ChevronRight, X, Copy, Check, RefreshCw,
    FolderLock, ShieldCheck, MapPin, Info
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const colorStyles = {
    blue: {
        text: 'text-cyan-400',
        border: 'border-cyan-500/30',
        bg: 'bg-cyan-500/10',
        badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
    },
    red: {
        text: 'text-rose-400',
        border: 'border-rose-500/30',
        bg: 'bg-rose-500/10',
        badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    },
    green: {
        text: 'text-emerald-400',
        border: 'border-emerald-500/30',
        bg: 'bg-emerald-500/10',
        badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    },
    purple: {
        text: 'text-fuchsia-400',
        border: 'border-fuchsia-500/30',
        bg: 'bg-fuchsia-500/10',
        badge: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30'
    },
    orange: {
        text: 'text-amber-400',
        border: 'border-amber-500/30',
        bg: 'bg-amber-500/10',
        badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    },
};

const EmployeePasswordManager = () => {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [companies, setCompanies] = useState([]);
    const [allCredentials, setAllCredentials] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Selected company detail modal
    const [activeCompany, setActiveCompany] = useState(null);
    const [companyModalOpen, setCompanyModalOpen] = useState(false);

    // Search & filter
    const [searchTerm, setSearchTerm] = useState('');
    const [filterMode, setFilterMode] = useState('with_creds'); // 'with_creds' | 'all' | 'clients' | 'vendors'
    const [detailSearchTerm, setDetailSearchTerm] = useState('');

    // Visibility & Copy feedback
    const [visiblePasswords, setVisiblePasswords] = useState({});
    const [copiedField, setCopiedField] = useState(null);

    // Add / Edit Modals
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingCredential, setEditingCredential] = useState(null);

    const [formData, setFormData] = useState({
        companyId: '',
        name: '',
        username: '',
        password: '',
        details: '',
        color: 'blue'
    });

    useEffect(() => {
        if (user && user.role !== 'admin' && !user.permissions?.canManagePasswords) {
            alert('You do not have permission to view this page.');
            navigate('/employee');
        }
    }, [user, navigate]);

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

    const enrichedCompanies = useMemo(() => {
        const knownIds = new Set(companies.map(c => c._id));
        const base = companies.map(comp => {
            const creds = companyCredsMap[comp._id] || [];
            return {
                ...comp,
                credentialCount: creds.length,
                credentials: creds
            };
        });

        // Fallback in case any credentials reference a populated company not in companies list
        allCredentials.forEach(cred => {
            if (cred.company && typeof cred.company === 'object' && cred.company._id && !knownIds.has(cred.company._id)) {
                knownIds.add(cred.company._id);
                const creds = companyCredsMap[cred.company._id] || [];
                base.push({
                    ...cred.company,
                    credentialCount: creds.length,
                    credentials: creds
                });
            }
        });

        return base;
    }, [companies, allCredentials, companyCredsMap]);

    const filteredCompanies = useMemo(() => {
        return enrichedCompanies.filter(comp => {
            if (filterMode === 'with_creds' && comp.credentialCount === 0) return false;
            if (filterMode === 'clients' && comp.type !== 'Client') return false;
            if (filterMode === 'vendors' && comp.type !== 'Vendor') return false;

            if (!searchTerm.trim()) return true;
            const term = searchTerm.toLowerCase();
            const matchCompany =
                (comp.name && comp.name.toLowerCase().includes(term)) ||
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

    const totalCredentialsCount = allCredentials.length;
    const companiesWithCredsCount = Object.keys(companyCredsMap).length;

    const handleCopy = (text, keyId, field) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        const token = `${keyId}_${field}`;
        setCopiedField(token);
        setTimeout(() => setCopiedField(null), 2000);
    };

    const toggleVisibility = (id) => {
        setVisiblePasswords(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const openCompanyVault = (company) => {
        setActiveCompany(company);
        setDetailSearchTerm('');
        setCompanyModalOpen(true);
    };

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
            if (activeCompany && activeCompany._id === formData.companyId) {
                const refreshed = await axios.get(`/api/credentials/${formData.companyId}`);
                setActiveCompany(prev => ({ ...prev, credentials: refreshed.data, credentialCount: refreshed.data.length }));
            }
        } catch (err) {
            console.error('Failed to create credential:', err);
            alert('Failed to save credential.');
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (cred) => {
        setEditingCredential({ ...cred });
        setIsEditModalOpen(true);
    };

    const handleUpdateCredential = async (e) => {
        e.preventDefault();
        if (!editingCredential.name || !editingCredential.username || !editingCredential.password) {
            alert('Name, Username, and Password are required');
            return;
        }
        setSaving(true);
        try {
            await axios.put(`/api/credentials/${editingCredential._id}`, editingCredential);
            setIsEditModalOpen(false);
            setEditingCredential(null);
            await loadData();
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

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this credential?')) return;
        try {
            await axios.delete(`/api/credentials/${id}`);
            await loadData();
            if (activeCompany) {
                const refreshed = await axios.get(`/api/credentials/${activeCompany._id}`);
                setActiveCompany(prev => ({ ...prev, credentials: refreshed.data, credentialCount: refreshed.data.length }));
            }
        } catch (err) {
            console.error('Delete failed:', err);
            alert('Failed to delete credential');
        }
    };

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
        <div className="space-y-6 sm:space-y-8 pb-24 animate-fade-in relative">
            {/* Hero Header */}
            <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-5">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-cyan-500/10 to-white/5 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.2)]">
                        <Key className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl lg:text-3xl font-black text-white tracking-tight">
                                Company <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-cyan-300 to-indigo-400">Password Vault</span>
                            </h1>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                Vault
                            </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-400 mt-0.5 flex items-center gap-1.5">
                            <ShieldCheck size={14} className="text-emerald-400" />
                            All saved company credentials organized in card view
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 w-full xl:w-auto">
                    <button
                        onClick={loadData}
                        className="p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 hover:text-white transition-all shadow-sm"
                        title="Refresh Vault Data"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin text-emerald-400' : ''} />
                    </button>
                    <button
                        onClick={() => openAddModal()}
                        className="flex-1 xl:flex-none glass-button py-3 px-6 flex items-center justify-center gap-2 text-xs font-bold shadow-emerald-500/20"
                    >
                        <Plus size={16} />
                        <span>Add New Password</span>
                    </button>
                </div>
            </div>

            {/* Summary Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="glass-card p-5 group hover:border-emerald-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Saved Companies</span>
                            <div className="text-3xl font-black text-white mt-1 font-mono">{companiesWithCredsCount}</div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                            <Building2 size={20} />
                        </div>
                    </div>
                </div>

                <div className="glass-card p-5 group hover:border-cyan-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Total Saved Keys</span>
                            <div className="text-3xl font-black text-white mt-1 font-mono">{totalCredentialsCount}</div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                            <Key size={20} />
                        </div>
                    </div>
                </div>

                <div className="glass-card p-5 group hover:border-indigo-500/30 transition-all">
                    <div className="flex items-center justify-between">
                        <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Directory Nodes</span>
                            <div className="text-3xl font-black text-white mt-1 font-mono">{enrichedCompanies.length}</div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                            <FolderLock size={20} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="glass-card p-2.5 flex flex-col md:flex-row items-center justify-between gap-4 bg-white/[0.02]">
                <div className="relative flex-1 w-full group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 group-focus-within:text-emerald-400 transition-colors" />
                    <input
                        type="text"
                        placeholder="Search company name, username, or credential..."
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

                <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto p-1 bg-white/[0.02] rounded-xl border border-white/5 shrink-0 custom-scrollbar">
                    <button
                        onClick={() => setFilterMode('with_creds')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'with_creds'
                                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        Saved Vault ({companiesWithCredsCount})
                    </button>
                    <button
                        onClick={() => setFilterMode('all')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'all'
                                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        All Companies ({enrichedCompanies.length})
                    </button>
                    <button
                        onClick={() => setFilterMode('clients')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'clients'
                                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        Clients
                    </button>
                    <button
                        onClick={() => setFilterMode('vendors')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            filterMode === 'vendors'
                                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        Vendors
                    </button>
                </div>
            </div>

            {/* Company-Wise Cards Grid */}
            {loading ? (
                <div className="glass-card py-24 flex flex-col items-center justify-center gap-4">
                    <div className="w-10 h-10 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin"></div>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading Saved Passwords...</p>
                </div>
            ) : filteredCompanies.length === 0 ? (
                <div className="glass-card py-20 flex flex-col items-center justify-center text-center p-6 border-dashed border-white/10">
                    <ShieldAlert size={48} className="text-slate-600 mb-3" />
                    <h3 className="text-base font-bold text-white">No Saved Company Cards Found</h3>
                    <p className="text-xs text-slate-400 max-w-sm mt-1">
                        {searchTerm
                            ? `No records match "${searchTerm}".`
                            : 'No saved passwords found in this filter view.'}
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
                                        ? 'border-white/10 hover:border-emerald-400/40 hover:shadow-[0_16px_36px_rgba(16,185,129,0.16)]'
                                        : 'border-white/5 hover:border-white/15 opacity-80 hover:opacity-100'
                                }`}
                            >
                                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>

                                <div>
                                    <div className="flex items-start justify-between gap-3 mb-3.5">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shadow-md transition-transform duration-300 group-hover:scale-105 shrink-0 ${
                                                hasCreds
                                                    ? 'bg-gradient-to-br from-emerald-500/25 to-cyan-500/20 border border-emerald-400/30 text-emerald-300'
                                                    : 'bg-white/[0.04] border border-white/10 text-slate-400'
                                            }`}>
                                                {company.name?.substring(0, 2).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="text-sm font-extrabold text-white truncate group-hover:text-emerald-300 transition-colors" title={company.name}>
                                                    {company.name}
                                                </h3>
                                                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block truncate">
                                                    {company.type || 'Company'} {company.industry ? `• ${company.industry}` : ''}
                                                </span>
                                            </div>
                                        </div>

                                        <div className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold flex items-center gap-1.5 shrink-0 border ${
                                            hasCreds
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                : 'bg-white/[0.03] text-slate-500 border-white/5'
                                        }`}>
                                            <Key size={12} className={hasCreds ? 'text-emerald-400' : 'text-slate-600'} />
                                            <span>{company.credentialCount} {company.credentialCount === 1 ? 'Key' : 'Keys'}</span>
                                        </div>
                                    </div>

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

                                    <div className="space-y-1.5 my-3">
                                        <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block px-1">
                                            Saved Credentials:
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
                                                    <span className="px-1.5 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                                                        +{company.credentials.length - 3} more
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-[11px] text-slate-400 italic">
                                                No credentials saved yet.
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between mt-2">
                                    <span className="text-[10px] font-bold text-slate-400 group-hover:text-slate-300 transition-colors">
                                        {hasCreds ? 'Click to view passwords' : 'Click to add key'}
                                    </span>
                                    <div className="flex items-center gap-1 text-xs font-bold text-emerald-400 group-hover:text-emerald-300 group-hover:translate-x-1 transition-all">
                                        <span>Open Card</span>
                                        <ChevronRight size={14} />
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* Company Credentials Detail Modal */}
            {companyModalOpen && activeCompany && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 backdrop-blur-2xl bg-black/80 animate-fade-in"
                    onClick={() => setCompanyModalOpen(false)}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 15 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-[#0b1021] w-full max-w-4xl flex flex-col rounded-2xl sm:rounded-3xl border border-white/20 shadow-[0_25px_80px_rgba(0,0,0,0.9)] overflow-hidden"
                        style={{ maxHeight: 'min(90dvh, 90vh)', width: 'min(94vw, 56rem)' }}
                    >
                        <div className="p-5 sm:p-6 border-b border-white/[0.08] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white/[0.02] shrink-0">
                            <div className="flex items-center gap-3.5">
                                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500/25 to-cyan-500/20 border border-emerald-400/30 flex items-center justify-center font-black text-base text-emerald-300 shadow-md shrink-0">
                                    {activeCompany.name?.substring(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight truncate">
                                            {activeCompany.name}
                                        </h2>
                                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 shrink-0">
                                            {activeCompany.type || 'Company'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                                        {activeCompany.contactPerson && <span>Contact: <strong className="text-slate-200">{activeCompany.contactPerson}</strong></span>}
                                        {activeCompany.email && <span className="hidden sm:inline">• {activeCompany.email}</span>}
                                        {activeCompany.phone && <span className="hidden sm:inline">• {activeCompany.phone}</span>}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end shrink-0">
                                <button
                                    onClick={() => openAddModal(activeCompany._id)}
                                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-400 hover:to-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg border border-white/20 transition-all"
                                >
                                    <Plus size={15} />
                                    <span>Add Key</span>
                                </button>
                                <button
                                    onClick={() => setCompanyModalOpen(false)}
                                    className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white transition-colors shrink-0"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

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

                        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                            {activeCompanyCredentials.length === 0 ? (
                                <div className="py-16 text-center space-y-3 border border-dashed border-white/10 rounded-2xl p-6 bg-white/[0.01]">
                                    <Key size={36} className="text-slate-600 mx-auto" />
                                    <h4 className="text-sm font-bold text-white">No Stored Keys</h4>
                                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                                        {detailSearchTerm ? `No credentials match "${detailSearchTerm}".` : 'No credentials saved for this company yet.'}
                                    </p>
                                    <button
                                        onClick={() => openAddModal(activeCompany._id)}
                                        className="mt-2 px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold text-xs hover:bg-emerald-500/30 transition-all inline-flex items-center gap-1.5"
                                    >
                                        <Plus size={14} /> Add First Key
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {activeCompanyCredentials.map(cred => {
                                        const theme = colorStyles[cred.color || 'blue'] || colorStyles.blue;
                                        const isCopiedUser = copiedField === `${cred._id}_user`;
                                        const isCopiedPass = copiedField === `${cred._id}_pass`;
                                        const isRevealed = visiblePasswords[cred._id];

                                        return (
                                            <div
                                                key={cred._id}
                                                className="bg-white/[0.03] hover:bg-white/[0.05] rounded-2xl border border-white/10 p-5 transition-all shadow-sm space-y-4 relative overflow-hidden"
                                            >
                                                <div className={`absolute top-0 left-0 w-1.5 h-full ${theme.bg.replace('10', '90')}`}></div>

                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pl-2">
                                                    <div className="flex items-center gap-2.5 flex-wrap">
                                                        <h4 className="text-base font-extrabold text-white tracking-tight">{cred.name}</h4>
                                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase ${theme.badge}`}>
                                                            {cred.color || 'Key'}
                                                        </span>
                                                    </div>

                                                    <div className="flex items-center gap-1.5 self-end sm:self-auto">
                                                        <button
                                                            onClick={() => handleEdit(cred)}
                                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-300 border border-white/10 text-xs font-semibold transition-colors"
                                                        >
                                                            <Edit3 size={13} />
                                                            <span>Edit</span>
                                                        </button>
                                                        <button
                                                            onClick={() => handleDelete(cred._id)}
                                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 text-xs font-semibold transition-colors"
                                                        >
                                                            <Trash2 size={13} />
                                                            <span>Delete</span>
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-2">
                                                    <div className="bg-black/40 rounded-xl p-3 border border-white/[0.06] flex items-center justify-between gap-3">
                                                        <div className="min-w-0 flex-1">
                                                            <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block mb-1">
                                                                Username / Access ID
                                                            </span>
                                                            <div className="font-mono text-xs font-bold text-cyan-300 truncate select-all">
                                                                {cred.username || '—'}
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => handleCopy(cred.username, cred._id, 'user')}
                                                            className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5 shrink-0"
                                                        >
                                                            {isCopiedUser ? <span className="text-emerald-400 flex items-center gap-1 font-bold"><Check size={12} /> Copied</span> : <><Copy size={12} /><span>Copy</span></>}
                                                        </button>
                                                    </div>

                                                    <div className="bg-black/40 rounded-xl p-3 border border-white/[0.06] flex items-center justify-between gap-3">
                                                        <div className="min-w-0 flex-1">
                                                            <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block mb-1">
                                                                Password / Cipher
                                                            </span>
                                                            <div className={`font-mono text-xs font-bold truncate select-all ${cred.isRestricted ? 'text-rose-400 italic' : 'text-white tracking-wider'}`}>
                                                                {cred.isRestricted ? '[Restricted by Admin]' : (isRevealed ? cred.password : '••••••••••••')}
                                                            </div>
                                                        </div>
                                                        {!cred.isRestricted && (
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                <button
                                                                    onClick={() => toggleVisibility(cred._id)}
                                                                    className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white"
                                                                >
                                                                    {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                                                                </button>
                                                                <button
                                                                    onClick={() => handleCopy(cred.password, cred._id, 'pass')}
                                                                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5"
                                                                >
                                                                    {isCopiedPass ? <span className="text-emerald-400 flex items-center gap-1 font-bold"><Check size={12} /> Copied</span> : <><Copy size={12} /><span>Copy</span></>}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {cred.isRestricted ? (
                                                    <div className="pl-2">
                                                        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 italic">
                                                            Sensitive password and notes are masked based on your access permissions.
                                                        </div>
                                                    </div>
                                                ) : cred.details && (
                                                    <div className="pl-2">
                                                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 text-xs text-slate-300 flex items-start gap-2.5">
                                                            <Info size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                                                            <div className="min-w-0 flex-1">
                                                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                                                                    Notes / Access Details:
                                                                </span>
                                                                <pre className="whitespace-pre-wrap leading-relaxed font-mono text-[11px] text-slate-300">{cred.details}</pre>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="pl-2 text-[10px] text-slate-500 flex items-center justify-end gap-1.5">
                                                    <span>Added by: {cred.addedBy?.fullName || 'Team'}</span>
                                                    <span>•</span>
                                                    <span>{new Date(cred.createdAt).toLocaleDateString()}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Add Modal */}
            <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Save New Credential">
                <form onSubmit={handleCreateCredential} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Company *</label>
                        <select
                            required
                            value={formData.companyId}
                            onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                            className="glass-input w-full py-2.5 px-3 text-sm bg-slate-900"
                        >
                            <option value="">-- Select Company --</option>
                            {companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Service / Device Name *</label>
                        <input
                            required
                            type="text"
                            placeholder="e.g. SonicWall Firewall / Office WiFi / AWS Console"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className="glass-input w-full py-2.5 px-3 text-sm"
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Username *</label>
                            <input
                                required
                                type="text"
                                value={formData.username}
                                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Password *</label>
                            <input
                                required
                                type="text"
                                value={formData.password}
                                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Details / IP / Notes</label>
                        <textarea
                            rows={3}
                            value={formData.details}
                            onChange={(e) => setFormData({ ...formData, details: e.target.value })}
                            className="glass-input w-full p-3 text-sm resize-y"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Tag Color</label>
                        <div className="flex gap-2">
                            {Object.keys(colorStyles).map(c => (
                                <button
                                    key={c}
                                    type="button"
                                    onClick={() => setFormData({ ...formData, color: c })}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold border uppercase ${colorStyles[c].badge} ${formData.color === c ? 'ring-2 ring-white' : 'opacity-60'}`}
                                >
                                    {c}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                        <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white">
                            Cancel
                        </button>
                        <button type="submit" disabled={saving} className="glass-button px-6 py-2.5 text-xs font-bold flex items-center gap-2">
                            <Save size={14} /> {saving ? 'Saving...' : 'Save Password'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Edit Modal */}
            <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Edit Credential">
                {editingCredential && (
                    <form onSubmit={handleUpdateCredential} className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Service Name *</label>
                            <input
                                required
                                type="text"
                                value={editingCredential.name}
                                onChange={(e) => setEditingCredential({ ...editingCredential, name: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Username *</label>
                                <input
                                    required
                                    type="text"
                                    value={editingCredential.username}
                                    onChange={(e) => setEditingCredential({ ...editingCredential, username: e.target.value })}
                                    className="glass-input w-full py-2.5 px-3 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Password *</label>
                                <input
                                    required
                                    type="text"
                                    value={editingCredential.password}
                                    onChange={(e) => setEditingCredential({ ...editingCredential, password: e.target.value })}
                                    className="glass-input w-full py-2.5 px-3 text-sm"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Details</label>
                            <textarea
                                rows={3}
                                value={editingCredential.details}
                                onChange={(e) => setEditingCredential({ ...editingCredential, details: e.target.value })}
                                className="glass-input w-full p-3 text-sm resize-y"
                            />
                        </div>
                        <div className="flex justify-end gap-3 pt-3 border-t border-white/10">
                            <button type="button" onClick={() => setIsEditModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white">
                                Cancel
                            </button>
                            <button type="submit" disabled={saving} className="glass-button px-6 py-2.5 text-xs font-bold flex items-center gap-2">
                                <Save size={14} /> {saving ? 'Updating...' : 'Update Password'}
                            </button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
};

export default EmployeePasswordManager;
