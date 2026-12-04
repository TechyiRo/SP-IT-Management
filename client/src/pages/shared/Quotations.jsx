import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import api from '../../api/axios';
import {
    FileSpreadsheet, Plus, Search, Trash2, Edit3, Eye, Download,
    Copy, Building2, X, Layers, Receipt, ArrowRightLeft, Loader2
} from 'lucide-react';
import { motion } from 'framer-motion';
import QuotationInvoiceDocument from '../../components/quotations/QuotationInvoiceDocument';
import { downloadLiquidGlassPdf } from '../../utils/generateQuotationPdf';

const DEFAULT_QUOTATION_TERMS = `1. Prices quoted are exclusive/inclusive of GST as specified per line item.
2. Payment Terms: 50% advance with Purchase Order, 50% on delivery.
3. Delivery: 3-5 business days from confirmation of Purchase Order.
4. Warranty: Standard OEM manufacturer warranty applies.`;

const DEFAULT_INVOICE_TERMS = `1. Please make payment on or before the due date quoting the Invoice Number.
2. Goods once sold will be covered under standard OEM manufacturer warranty.
3. All disputes are subject to Pune jurisdiction.`;

const STATUS_BADGE = {
    Draft: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    Sent: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    Approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    Paid: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    Rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
};

const Quotations = () => {
    const location = useLocation();

    const [quotations, setQuotations] = useState([]);
    const [companies, setCompanies] = useState([]);
    const [materialCategories, setMaterialCategories] = useState([]);
    const [materialProducts, setMaterialProducts] = useState([]);
    const [loading, setLoading] = useState(true);

    const [searchTerm, setSearchTerm] = useState('');
    const [docTypeFilter, setDocTypeFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All');

    // Builder Modal State
    const [isBuilderOpen, setIsBuilderOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);

    // Preview Modal State
    const [previewQuotation, setPreviewQuotation] = useState(null);
    const [previewMode, setPreviewMode] = useState('Quotation');

    // Off-screen pixel-exact Liquid Glass PDF export state
    const [pdfExportJob, setPdfExportJob] = useState(null); // { data, mode }
    const [exportingPdf, setExportingPdf] = useState(false);
    const hiddenPdfRef = useRef(null);

    // Material Source Quick Picker inside Builder
    const [pickerCategory, setPickerCategory] = useState('All');
    const [pickerBrand, setPickerBrand] = useState('All');
    const [pickerProductId, setPickerProductId] = useState('');

    // Form State
    const [form, setForm] = useState({
        docType: 'Quotation',
        quotationNo: '',
        poNumber: '',
        date: new Date().toISOString().split('T')[0],
        validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        company: '',
        clientName: '',
        clientEmail: '',
        clientPhone: '',
        clientAddress: '',
        clientGst: '',
        subject: '',
        status: 'Draft',
        paymentStatus: 'Unpaid',
        terms: DEFAULT_QUOTATION_TERMS,
        notes: '',
        items: []
    });

    useEffect(() => {
        fetchAllData();
    }, []);

    // Auto-open builder if navigated with prefillProduct from Material Source
    useEffect(() => {
        const prefill = location.state?.prefillProduct;
        if (prefill) {
            openCreateBuilder(prefill);
            window.history.replaceState({}, document.title);
        }
    }, [location.state]);

    const fetchAllData = async () => {
        setLoading(true);
        try {
            const [qRes, compRes, matRes] = await Promise.all([
                api.get('/api/quotations'),
                api.get('/api/resources/companies'),
                api.get('/api/material-source/overview')
            ]);
            setQuotations(qRes.data || []);
            setCompanies(compRes.data || []);
            setMaterialCategories(matRes.data?.categories || []);
            setMaterialProducts(matRes.data?.products || []);
        } catch (err) {
            console.error('Failed to load quotation data:', err);
        } finally {
            setLoading(false);
        }
    };

    const createEmptyItem = () => ({
        materialProduct: undefined,
        category: '',
        brand: '',
        name: '',
        modelNo: '',
        description: '',
        qty: 1,
        unit: 'Unit',
        unitPrice: 0,
        discountPercent: 0,
        taxPercent: 18
    });

    const openCreateBuilder = async (prefillProduct = null, initialDocType = 'Quotation') => {
        const targetType = initialDocType === 'Invoice' ? 'Invoice' : 'Quotation';
        const prefix = targetType === 'Invoice' ? 'INV' : 'QT';
        setEditingId(null);
        let nextNo = `${prefix}-${new Date().getFullYear()}-0001`;
        try {
            const res = await api.get(`/api/quotations/next-number?type=${targetType}`);
            if (res.data?.quotationNo) nextNo = res.data.quotationNo;
        } catch (e) { /* fallback */ }

        const initialItems = prefillProduct
            ? [{
                materialProduct: prefillProduct._id,
                category: prefillProduct.category || '',
                brand: prefillProduct.brand || '',
                name: prefillProduct.name || '',
                modelNo: prefillProduct.modelNo || '',
                description: prefillProduct.description || '',
                qty: 1,
                unit: prefillProduct.unit || 'Unit',
                unitPrice: Number(prefillProduct.sellingPrice) || 0,
                discountPercent: 0,
                taxPercent: 18
            }]
            : [createEmptyItem()];

        setForm({
            docType: targetType,
            quotationNo: nextNo,
            poNumber: '',
            date: new Date().toISOString().split('T')[0],
            validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
            dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
            company: '',
            clientName: '',
            clientEmail: '',
            clientPhone: '',
            clientAddress: '',
            clientGst: '',
            subject: prefillProduct ? `${targetType} for ${prefillProduct.category} - ${prefillProduct.brand}` : '',
            status: 'Draft',
            paymentStatus: 'Unpaid',
            terms: targetType === 'Invoice' ? DEFAULT_INVOICE_TERMS : DEFAULT_QUOTATION_TERMS,
            notes: '',
            items: initialItems
        });
        setPickerCategory('All');
        setPickerBrand('All');
        setPickerProductId('');
        setIsBuilderOpen(true);
    };

    const handleSwitchBuilderDocType = async (nextType) => {
        const isInv = nextType === 'Invoice';
        let updatedNo = form.quotationNo;
        if (!editingId) {
            try {
                const res = await api.get(`/api/quotations/next-number?type=${nextType}`);
                if (res.data?.quotationNo) updatedNo = res.data.quotationNo;
            } catch {
                updatedNo = isInv
                    ? form.quotationNo.replace(/^QT-/i, 'INV-')
                    : form.quotationNo.replace(/^INV-/i, 'QT-');
            }
        } else {
            updatedNo = isInv
                ? form.quotationNo.replace(/^QT-/i, 'INV-')
                : form.quotationNo.replace(/^INV-/i, 'QT-');
        }
        setForm(prev => ({
            ...prev,
            docType: nextType,
            quotationNo: updatedNo,
            terms:
                prev.terms === DEFAULT_QUOTATION_TERMS || prev.terms === DEFAULT_INVOICE_TERMS
                    ? (isInv ? DEFAULT_INVOICE_TERMS : DEFAULT_QUOTATION_TERMS)
                    : prev.terms
        }));
    };

    const openEditBuilder = (q) => {
        setEditingId(q._id);
        const type = q.docType === 'Invoice' ? 'Invoice' : 'Quotation';
        setForm({
            docType: type,
            quotationNo: q.quotationNo || '',
            poNumber: q.poNumber || '',
            date: q.date ? new Date(q.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            validUntil: q.validUntil ? new Date(q.validUntil).toISOString().split('T')[0] : '',
            dueDate: q.dueDate ? new Date(q.dueDate).toISOString().split('T')[0] : '',
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject || '',
            status: q.status || 'Draft',
            paymentStatus: q.paymentStatus || 'Unpaid',
            terms: q.terms ?? (type === 'Invoice' ? DEFAULT_INVOICE_TERMS : DEFAULT_QUOTATION_TERMS),
            notes: q.notes || '',
            items: (q.items || []).map(it => ({ ...it }))
        });
        setIsBuilderOpen(true);
    };

    const handleConvertToInvoice = async (q) => {
        let nextNo = `INV-${new Date().getFullYear()}-0001`;
        try {
            const res = await api.get('/api/quotations/next-number?type=Invoice');
            if (res.data?.quotationNo) nextNo = res.data.quotationNo;
        } catch (e) { /* fallback */ }

        setEditingId(null);
        setForm({
            docType: 'Invoice',
            quotationNo: nextNo,
            poNumber: q.poNumber || '',
            date: new Date().toISOString().split('T')[0],
            validUntil: '',
            dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: (q.subject || '').replace(/quotation/i, 'Invoice'),
            status: 'Sent',
            paymentStatus: 'Unpaid',
            terms: DEFAULT_INVOICE_TERMS,
            notes: q.notes || `Converted from ${q.quotationNo}`,
            items: (q.items || []).map(it => ({ ...it }))
        });
        setIsBuilderOpen(true);
    };

    const handleDuplicateQuotation = async (q) => {
        const type = q.docType === 'Invoice' ? 'Invoice' : 'Quotation';
        let nextNo = `${q.quotationNo}-COPY`;
        try {
            const res = await api.get(`/api/quotations/next-number?type=${type}`);
            if (res.data?.quotationNo) nextNo = res.data.quotationNo;
        } catch (e) { /* fallback */ }

        setEditingId(null);
        setForm({
            docType: type,
            quotationNo: nextNo,
            poNumber: q.poNumber || '',
            date: new Date().toISOString().split('T')[0],
            validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
            dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject || '',
            status: 'Draft',
            paymentStatus: 'Unpaid',
            terms: q.terms ?? (type === 'Invoice' ? DEFAULT_INVOICE_TERMS : DEFAULT_QUOTATION_TERMS),
            notes: q.notes || '',
            items: (q.items || []).map(it => ({ ...it }))
        });
        setIsBuilderOpen(true);
    };

    // Company Auto-Fill
    const handleCompanySelect = (companyId) => {
        const comp = companies.find(c => c._id === companyId);
        if (!comp) {
            setForm(prev => ({ ...prev, company: '' }));
            return;
        }
        setForm(prev => ({
            ...prev,
            company: comp._id,
            clientName: comp.name || prev.clientName,
            clientEmail: comp.email || '',
            clientPhone: comp.phone || '',
            clientAddress: [comp.address, comp.city, comp.country].filter(Boolean).join(', ')
        }));
    };

    // Material Picker Filtered Brands & Products
    const pickerBrands = useMemo(() => {
        if (pickerCategory === 'All') {
            const set = new Set();
            materialProducts.forEach(p => { if (p.brand) set.add(p.brand); });
            return Array.from(set).sort();
        }
        const cat = materialCategories.find(c => c.name === pickerCategory);
        return cat ? cat.brands.map(b => b.name).sort() : [];
    }, [pickerCategory, materialCategories, materialProducts]);

    const pickerFilteredProducts = useMemo(() => {
        return materialProducts.filter(p => {
            if (pickerCategory !== 'All' && p.category !== pickerCategory) return false;
            if (pickerBrand !== 'All' && p.brand !== pickerBrand) return false;
            return true;
        });
    }, [materialProducts, pickerCategory, pickerBrand]);

    const handleAddMaterialProduct = () => {
        const prod = materialProducts.find(p => p._id === pickerProductId);
        if (!prod) return;
        const newItem = {
            materialProduct: prod._id,
            category: prod.category || '',
            brand: prod.brand || '',
            name: prod.name || '',
            modelNo: prod.modelNo || '',
            description: prod.description || '',
            qty: 1,
            unit: prod.unit || 'Unit',
            unitPrice: Number(prod.sellingPrice) || 0,
            discountPercent: 0,
            taxPercent: 18
        };
        setForm(prev => {
            const cleaned = prev.items.filter(it => it.name.trim() !== '' || Number(it.unitPrice) > 0);
            return { ...prev, items: [...cleaned, newItem] };
        });
        setPickerProductId('');
    };

    const handleItemChange = (idx, field, value) => {
        setForm(prev => ({
            ...prev,
            items: prev.items.map((item, i) => i === idx ? { ...item, [field]: value } : item)
        }));
    };

    const handleRemoveItem = (idx) => {
        setForm(prev => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== idx)
        }));
    };

    // Live Totals
    const summaryTotals = useMemo(() => {
        let subtotal = 0;
        let discountAmount = 0;
        let taxAmount = 0;

        form.items.forEach(item => {
            const qty = Number(item.qty) || 0;
            const unitPrice = Number(item.unitPrice) || 0;
            const discPct = Number(item.discountPercent) || 0;
            const taxPct = item.taxPercent !== undefined ? Number(item.taxPercent) : 18;

            const base = qty * unitPrice;
            const disc = (base * discPct) / 100;
            const taxable = base - disc;
            const tax = (taxable * taxPct) / 100;

            subtotal += base;
            discountAmount += disc;
            taxAmount += tax;
        });

        const grandTotal = subtotal - discountAmount + taxAmount;
        return { subtotal, discountAmount, taxAmount, grandTotal };
    }, [form.items]);

    const computeLineTotal = (item) => {
        const base = (Number(item.qty) || 0) * (Number(item.unitPrice) || 0);
        const disc = (base * (Number(item.discountPercent) || 0)) / 100;
        const taxable = base - disc;
        const tax = (taxable * (item.taxPercent !== undefined ? Number(item.taxPercent) : 18)) / 100;
        return taxable + tax;
    };

    const handleSaveQuotation = async (e) => {
        e.preventDefault();
        if (!form.clientName.trim()) {
            alert('Please enter or select a Client Name.');
            return;
        }
        const validItems = form.items.filter(it => it.name && it.name.trim());
        if (validItems.length === 0) {
            alert('Please add at least one product or line item.');
            return;
        }

        setSaving(true);
        try {
            const payload = { ...form, items: validItems };
            if (editingId) {
                await api.put(`/api/quotations/${editingId}`, payload);
            } else {
                await api.post('/api/quotations', payload);
            }
            setIsBuilderOpen(false);
            await fetchAllData();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to save quotation');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteQuotation = async (id) => {
        if (!window.confirm('Delete this quotation permanently?')) return;
        try {
            await api.delete(`/api/quotations/${id}`);
            if (previewQuotation?._id === id) setPreviewQuotation(null);
            await fetchAllData();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to delete quotation');
        }
    };

    // Trigger off-screen Liquid Glass A4 capture whenever pdfExportJob is set
    useEffect(() => {
        if (!pdfExportJob) return;
        let cancelled = false;
        const runExport = async () => {
            try {
                // Wait two animation frames so React renders the exact 794px Liquid Glass template cleanly
                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                if (cancelled || !hiddenPdfRef.current) return;
                const { data, mode } = pdfExportJob;
                const rawNo = data.quotationNo || (mode === 'Invoice' ? 'INV-2026-0001' : 'QT-2026-0001');
                const finalNo = mode === 'Invoice' ? rawNo.replace(/^QT-/i, 'INV-') : rawNo.replace(/^INV-/i, 'QT-');
                const safeClient = (data.clientName || 'Client').replace(/[^a-zA-Z0-9_-]+/g, '_');
                await downloadLiquidGlassPdf(hiddenPdfRef.current, `${mode}_${finalNo}_${safeClient}.pdf`);
            } catch (err) {
                console.error('Liquid Glass PDF export error:', err);
                alert('Failed to generate PDF. Please try again.');
            } finally {
                if (!cancelled) {
                    setExportingPdf(false);
                    setPdfExportJob(null);
                }
            }
        };
        runExport();
        return () => { cancelled = true; };
    }, [pdfExportJob]);

    const handleDownloadPDF = (q, modeOverride = null) => {
        if (exportingPdf) return;
        const mode = modeOverride || q.docType || 'Quotation';
        setExportingPdf(true);
        setPdfExportJob({ data: q, mode });
    };

    const openPreview = (q, modeOverride = null) => {
        setPreviewMode(modeOverride || q.docType || 'Quotation');
        setPreviewQuotation(q);
    };

    const filteredQuotations = useMemo(() => {
        return quotations.filter(q => {
            const type = q.docType === 'Invoice' ? 'Invoice' : 'Quotation';
            if (docTypeFilter !== 'All' && type !== docTypeFilter) return false;
            if (statusFilter !== 'All' && q.status !== statusFilter) return false;
            if (!searchTerm.trim()) return true;
            const s = searchTerm.toLowerCase();
            return (
                q.quotationNo?.toLowerCase().includes(s) ||
                q.clientName?.toLowerCase().includes(s) ||
                q.subject?.toLowerCase().includes(s) ||
                q.items?.some(it => it.name?.toLowerCase().includes(s) || it.modelNo?.toLowerCase().includes(s))
            );
        });
    }, [quotations, docTypeFilter, statusFilter, searchTerm]);

    const stats = useMemo(() => {
        const total = quotations.length;
        const invoiceCount = quotations.filter(q => q.docType === 'Invoice').length;
        const quotationCount = total - invoiceCount;
        const approved = quotations.filter(q => q.status === 'Approved' || q.status === 'Paid');
        const totalValue = quotations.reduce((acc, q) => acc + (q.grandTotal || 0), 0);
        const approvedValue = approved.reduce((acc, q) => acc + (q.grandTotal || 0), 0);
        return { total, quotationCount, invoiceCount, totalValue, approvedValue };
    }, [quotations]);

    const formatCurrency = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

    return (
        <div className="space-y-6 sm:space-y-8 pb-24 animate-fade-in relative">
            {/* Hero Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500/25 via-purple-500/15 to-cyan-500/20 border border-indigo-400/30 flex items-center justify-center shadow-[0_0_25px_rgba(99,102,241,0.25)] shrink-0">
                        <FileSpreadsheet className="w-6 h-6 text-cyan-300" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Quotation &amp; <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-emerald-400">Invoice Studio</span>
                        </h1>
                        <p className="text-xs font-semibold text-slate-400 mt-0.5">
                            Generate Liquid Glass Quotations &amp; Tax Invoices with SP IT branding and PDF export
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => openCreateBuilder(null, 'Quotation')}
                        className="glass-button px-5 py-3 rounded-2xl flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-500/25 min-h-[44px] flex-1 sm:flex-initial"
                    >
                        <Plus size={16} className="text-cyan-300" />
                        <span>Create Quotation</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => openCreateBuilder(null, 'Invoice')}
                        className="px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white border border-emerald-300/35 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider shadow-lg shadow-emerald-500/25 min-h-[44px] flex-1 sm:flex-initial transition-all"
                    >
                        <Receipt size={16} />
                        <span>Create Invoice</span>
                    </button>
                </div>
            </div>

            {/* Summary Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Quotations</span>
                    <div className="text-2xl sm:text-3xl font-black text-cyan-300 mt-1 font-mono">{stats.quotationCount}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Invoices</span>
                    <div className="text-2xl sm:text-3xl font-black text-emerald-300 mt-1 font-mono">{stats.invoiceCount}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Approved / Paid</span>
                    <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 font-mono truncate">{formatCurrency(stats.approvedValue)}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Pipeline</span>
                    <div className="text-xl sm:text-2xl font-black text-indigo-300 mt-1 font-mono truncate">{formatCurrency(stats.totalValue)}</div>
                </div>
            </div>

            {/* Search, Type & Status Filter */}
            <div className="glass-card p-3 flex flex-col lg:flex-row items-center justify-between gap-3 border border-white/10">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search by Number, Client, Subject, or Product..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="glass-input w-full pl-10 pr-4 py-2 text-xs font-medium"
                    />
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                        {['All', 'Quotation', 'Invoice'].map(dt => (
                            <button
                                key={dt}
                                type="button"
                                onClick={() => setDocTypeFilter(dt)}
                                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                                    docTypeFilter === dt
                                        ? (dt === 'Invoice' ? 'bg-emerald-500 text-slate-950' : 'bg-cyan-500 text-slate-950')
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                {dt === 'All' ? 'All Docs' : `${dt}s`}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto">
                        {['All', 'Draft', 'Sent', 'Approved', 'Paid', 'Rejected'].map(st => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                    statusFilter === st
                                        ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                                        : 'bg-white/5 text-slate-400 hover:text-white'
                                }`}
                            >
                                {st}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Quotations Grid */}
            {loading ? (
                <div className="glass-card py-24 flex flex-col items-center justify-center gap-3">
                    <div className="w-9 h-9 border-2 border-indigo-500/30 border-t-indigo-400 rounded-full animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading Quotations...</span>
                </div>
            ) : filteredQuotations.length === 0 ? (
                <div className="glass-card p-12 text-center border border-dashed border-white/15 space-y-4">
                    <FileSpreadsheet size={42} className="text-slate-600 mx-auto" />
                    <h3 className="text-lg font-bold text-white">No Quotations Found</h3>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        Create your first client quotation directly by selecting products from Material Source or adding custom items.
                    </p>
                    <button onClick={() => openCreateBuilder()} className="glass-button px-6 py-2.5 text-xs font-bold inline-flex items-center gap-2">
                        <Plus size={15} /> Create Quotation
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                    {filteredQuotations.map(q => {
                        const isInv = q.docType === 'Invoice';
                        return (
                        <motion.div
                            key={q._id}
                            layout
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="glass-card glass-card-hover p-5 border border-white/10 hover:border-cyan-400/40 flex flex-col justify-between space-y-4"
                        >
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1.5">
                                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${
                                            isInv
                                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
                                                : 'bg-indigo-500/20 text-cyan-200 border-cyan-400/35'
                                        }`}>
                                            {isInv ? 'Invoice' : 'Quotation'}
                                        </span>
                                        <span className="text-xs font-mono font-black text-cyan-300 bg-cyan-500/10 px-2.5 py-0.5 rounded-lg border border-cyan-500/20">
                                            {q.quotationNo}
                                        </span>
                                    </div>
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${STATUS_BADGE[q.status] || STATUS_BADGE.Draft}`}>
                                        {q.status}
                                    </span>
                                </div>

                                <div>
                                    <h3 className="text-base font-black text-white truncate" title={q.clientName}>
                                        {q.clientName}
                                    </h3>
                                    {q.subject && (
                                        <p className="text-xs text-slate-400 truncate mt-0.5">{q.subject}</p>
                                    )}
                                </div>

                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between">
                                    <div>
                                        <span className="text-[10px] text-slate-400 uppercase block">Grand Total</span>
                                        <span className="text-lg font-black font-mono text-emerald-400">
                                            {formatCurrency(q.grandTotal)}
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[10px] text-slate-400 uppercase block">Items</span>
                                        <span className="text-xs font-bold text-slate-200">{q.items?.length || 0} line items</span>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <span className="text-[11px] text-slate-400 block">
                                        {new Date(q.date).toLocaleDateString()}
                                    </span>
                                    {q.createdBy?.fullName && (
                                        <span className="text-[10px] text-cyan-300/90 font-semibold truncate block">
                                            By {q.createdBy.fullName}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => openPreview(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-cyan-500/15 text-slate-300 hover:text-cyan-300 transition-colors"
                                        title="Liquid Glass Preview"
                                    >
                                        <Eye size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={exportingPdf}
                                        onClick={() => handleDownloadPDF(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-emerald-500/15 text-slate-300 hover:text-emerald-300 transition-colors disabled:opacity-50"
                                        title={`Download ${isInv ? 'Invoice' : 'Quotation'} PDF`}
                                    >
                                        {exportingPdf && pdfExportJob?.data?._id === q._id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                                    </button>
                                    {!isInv && (
                                        <button
                                            type="button"
                                            onClick={() => handleConvertToInvoice(q)}
                                            className="p-2 rounded-lg bg-white/5 hover:bg-teal-500/20 text-slate-300 hover:text-teal-300 transition-colors"
                                            title="Convert to Tax Invoice"
                                        >
                                            <ArrowRightLeft size={14} />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => openEditBuilder(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-amber-500/15 text-slate-300 hover:text-amber-300 transition-colors"
                                        title="Edit"
                                    >
                                        <Edit3 size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDuplicateQuotation(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-purple-500/15 text-slate-300 hover:text-purple-300 transition-colors"
                                        title="Duplicate"
                                    >
                                        <Copy size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteQuotation(q._id)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/15 text-slate-300 hover:text-rose-400 transition-colors"
                                        title="Delete"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                        );
                    })}
                </div>
            )}

            {/* =================================================================
                CREATE / EDIT QUOTATION BUILDER MODAL
                ================================================================= */}
            {isBuilderOpen && (
                <div className="fixed inset-0 z-[70] overflow-y-auto flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-lg">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="bg-[#0b1020] border border-white/20 rounded-2xl sm:rounded-3xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
                    >
                        {/* Modal Header */}
                        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/[0.02] shrink-0">
                            <div className="flex items-center gap-3">
                                {form.docType === 'Invoice' ? (
                                    <Receipt className="text-emerald-400" size={22} />
                                ) : (
                                    <FileSpreadsheet className="text-cyan-400" size={22} />
                                )}
                                <div>
                                    <h3 className="text-lg font-black text-white">
                                        {editingId
                                            ? `Edit ${form.docType} (${form.quotationNo})`
                                            : `Create New ${form.docType}`}
                                    </h3>
                                    <p className="text-[11px] text-slate-400">
                                        Switch between Quotation &amp; Tax Invoice anytime — exports in Liquid Glass PDF
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="flex items-center p-1 rounded-xl bg-white/5 border border-white/15">
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchBuilderDocType('Quotation')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                                            form.docType !== 'Invoice'
                                                ? 'bg-cyan-500 text-slate-950 shadow'
                                                : 'text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        Quotation
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchBuilderDocType('Invoice')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                                            form.docType === 'Invoice'
                                                ? 'bg-emerald-500 text-slate-950 shadow'
                                                : 'text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        Tax Invoice
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsBuilderOpen(false)}
                                    className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Builder Body */}
                        <form onSubmit={handleSaveQuotation} className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                            {/* Row 1: Meta + Status */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                                        {form.docType === 'Invoice' ? 'Invoice No *' : 'Quotation No *'}
                                    </label>
                                    <input
                                        required
                                        type="text"
                                        value={form.quotationNo}
                                        onChange={e => setForm({ ...form, quotationNo: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs font-mono font-bold text-cyan-300"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Issue Date</label>
                                    <input
                                        type="date"
                                        value={form.date}
                                        onChange={e => setForm({ ...form, date: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs bg-slate-900"
                                    />
                                </div>
                                {form.docType === 'Invoice' ? (
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Due Date</label>
                                        <input
                                            type="date"
                                            value={form.dueDate}
                                            onChange={e => setForm({ ...form, dueDate: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs bg-slate-900"
                                        />
                                    </div>
                                ) : (
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Valid Until</label>
                                        <input
                                            type="date"
                                            value={form.validUntil}
                                            onChange={e => setForm({ ...form, validUntil: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs bg-slate-900"
                                        />
                                    </div>
                                )}
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Status</label>
                                    <select
                                        value={form.status}
                                        onChange={e => setForm({ ...form, status: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs bg-slate-900 font-bold"
                                    >
                                        <option value="Draft">Draft</option>
                                        <option value="Sent">Sent</option>
                                        <option value="Approved">Approved</option>
                                        <option value="Paid">Paid</option>
                                        <option value="Rejected">Rejected</option>
                                    </select>
                                </div>
                            </div>

                            {form.docType === 'Invoice' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-emerald-500/[0.06] border border-emerald-400/25">
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-emerald-300 mb-1">PO / Reference No (Optional)</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. PO-2026-441"
                                            value={form.poNumber}
                                            onChange={e => setForm({ ...form, poNumber: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-emerald-300 mb-1">Payment Status</label>
                                        <select
                                            value={form.paymentStatus}
                                            onChange={e => setForm({ ...form, paymentStatus: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs bg-slate-900 font-bold"
                                        >
                                            <option value="Unpaid">Unpaid</option>
                                            <option value="Partial">Partially Paid</option>
                                            <option value="Paid">Paid</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* Row 2: Client Information */}
                            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                                        <Building2 size={15} className="text-indigo-400" /> Client Details
                                    </span>
                                    <select
                                        value={form.company}
                                        onChange={e => handleCompanySelect(e.target.value)}
                                        className="glass-input py-1.5 px-3 text-xs bg-slate-900 sm:w-64"
                                    >
                                        <option value="">-- Pick Existing Company (Optional) --</option>
                                        {companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                                    </select>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    <input
                                        required
                                        type="text"
                                        placeholder="Client / Company Name *"
                                        value={form.clientName}
                                        onChange={e => setForm({ ...form, clientName: e.target.value })}
                                        className="glass-input py-2 px-3 text-xs"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Phone Number"
                                        value={form.clientPhone}
                                        onChange={e => setForm({ ...form, clientPhone: e.target.value })}
                                        className="glass-input py-2 px-3 text-xs"
                                    />
                                    <input
                                        type="email"
                                        placeholder="Email Address"
                                        value={form.clientEmail}
                                        onChange={e => setForm({ ...form, clientEmail: e.target.value })}
                                        className="glass-input py-2 px-3 text-xs"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Client Address"
                                        value={form.clientAddress}
                                        onChange={e => setForm({ ...form, clientAddress: e.target.value })}
                                        className="glass-input py-2 px-3 text-xs sm:col-span-2"
                                    />
                                    <input
                                        type="text"
                                        placeholder="GSTIN (Optional)"
                                        value={form.clientGst}
                                        onChange={e => setForm({ ...form, clientGst: e.target.value })}
                                        className="glass-input py-2 px-3 text-xs font-mono"
                                    />
                                </div>
                                <input
                                    type="text"
                                    placeholder="Quotation Subject (e.g. Proposal for Firewall & Network Upgrade)"
                                    value={form.subject}
                                    onChange={e => setForm({ ...form, subject: e.target.value })}
                                    className="glass-input w-full py-2 px-3 text-xs"
                                />
                            </div>

                            {/* Row 3: Quick Add from Material Source */}
                            <div className="p-4 rounded-2xl bg-indigo-500/[0.06] border border-indigo-400/20 space-y-3">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                    <span className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                                        <Layers size={15} /> Quick Pick from Material Source
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setForm(prev => ({ ...prev, items: [...prev.items, createEmptyItem()] }))}
                                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5"
                                    >
                                        <Plus size={13} /> Add Custom Row
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                    <select
                                        value={pickerCategory}
                                        onChange={e => { setPickerCategory(e.target.value); setPickerBrand('All'); setPickerProductId(''); }}
                                        className="glass-input sm:col-span-3 py-2 px-3 text-xs bg-slate-900"
                                    >
                                        <option value="All">All Categories</option>
                                        {materialCategories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                                    </select>

                                    <select
                                        value={pickerBrand}
                                        onChange={e => { setPickerBrand(e.target.value); setPickerProductId(''); }}
                                        className="glass-input sm:col-span-3 py-2 px-3 text-xs bg-slate-900"
                                    >
                                        <option value="All">All Brands</option>
                                        {pickerBrands.map(b => <option key={b} value={b}>{b}</option>)}
                                    </select>

                                    <select
                                        value={pickerProductId}
                                        onChange={e => setPickerProductId(e.target.value)}
                                        className="glass-input sm:col-span-4 py-2 px-3 text-xs bg-slate-900"
                                    >
                                        <option value="">-- Choose Material Product --</option>
                                        {pickerFilteredProducts.map(p => (
                                            <option key={p._id} value={p._id}>
                                                {p.name} ({p.modelNo}) — ₹{p.sellingPrice}
                                            </option>
                                        ))}
                                    </select>

                                    <button
                                        type="button"
                                        onClick={handleAddMaterialProduct}
                                        disabled={!pickerProductId}
                                        className="sm:col-span-2 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-40 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center justify-center gap-1"
                                    >
                                        <Plus size={14} /> Add
                                    </button>
                                </div>
                            </div>

                            {/* Row 4: Line Items */}
                            <div className="space-y-3">
                                <h4 className="text-xs font-black uppercase tracking-wider text-slate-300">
                                    Quotation Items ({form.items.length})
                                </h4>
                                <div className="space-y-2.5">
                                    {form.items.map((item, idx) => (
                                        <div key={idx} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                                <div className="sm:col-span-4">
                                                    <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Product / Service Name *</label>
                                                    <input
                                                        required
                                                        type="text"
                                                        placeholder="Product or service name"
                                                        value={item.name}
                                                        onChange={e => handleItemChange(idx, 'name', e.target.value)}
                                                        className="glass-input w-full py-1.5 px-2.5 text-xs font-bold"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Model No</label>
                                                    <input
                                                        type="text"
                                                        placeholder="Model"
                                                        value={item.modelNo}
                                                        onChange={e => handleItemChange(idx, 'modelNo', e.target.value)}
                                                        className="glass-input w-full py-1.5 px-2.5 text-xs font-mono"
                                                    />
                                                </div>
                                                <div className="sm:col-span-1">
                                                    <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Qty</label>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={item.qty}
                                                        onChange={e => handleItemChange(idx, 'qty', e.target.value)}
                                                        className="glass-input w-full py-1.5 px-2 text-xs text-center font-mono"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Rate (₹)</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        value={item.unitPrice}
                                                        onChange={e => handleItemChange(idx, 'unitPrice', e.target.value)}
                                                        className="glass-input w-full py-1.5 px-2.5 text-xs font-mono text-emerald-300"
                                                    />
                                                </div>
                                                <div className="sm:col-span-1">
                                                    <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Disc%</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        value={item.discountPercent}
                                                        onChange={e => handleItemChange(idx, 'discountPercent', e.target.value)}
                                                        className="glass-input w-full py-1.5 px-2 text-xs text-center font-mono"
                                                    />
                                                </div>
                                                <div className="sm:col-span-1">
                                                    <label className="text-[9px] uppercase text-slate-500 block mb-0.5">GST%</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        value={item.taxPercent}
                                                        onChange={e => handleItemChange(idx, 'taxPercent', e.target.value)}
                                                        className="glass-input w-full py-1.5 px-2 text-xs text-center font-mono"
                                                    />
                                                </div>
                                                <div className="sm:col-span-1 flex items-end justify-between sm:justify-end gap-2 pt-3 sm:pt-4">
                                                    <span className="text-xs font-mono font-bold text-white sm:hidden">
                                                        {formatCurrency(computeLineTotal(item))}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveItem(idx)}
                                                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                                                        title="Remove row"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between gap-3 text-[11px]">
                                                <input
                                                    type="text"
                                                    placeholder="Item description / specs (optional)"
                                                    value={item.description || ''}
                                                    onChange={e => handleItemChange(idx, 'description', e.target.value)}
                                                    className="glass-input flex-1 py-1 px-2.5 text-[11px] text-slate-300"
                                                />
                                                <span className="hidden sm:inline font-mono font-bold text-cyan-300 shrink-0">
                                                    Line Total: {formatCurrency(computeLineTotal(item))}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Row 5: Terms + Grand Summary */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                <div className="lg:col-span-7 space-y-3">
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Terms & Conditions</label>
                                        <textarea
                                            rows={4}
                                            value={form.terms}
                                            onChange={e => setForm({ ...form, terms: e.target.value })}
                                            className="glass-input w-full p-3 text-xs leading-relaxed resize-y"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Internal / Client Notes</label>
                                        <input
                                            type="text"
                                            placeholder="Optional remarks..."
                                            value={form.notes}
                                            onChange={e => setForm({ ...form, notes: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs"
                                        />
                                    </div>
                                </div>

                                <div className="lg:col-span-5 p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2.5 flex flex-col justify-between">
                                    <div className="space-y-2 text-xs">
                                        <div className="flex justify-between text-slate-400">
                                            <span>Subtotal</span>
                                            <span className="font-mono font-bold text-white">{formatCurrency(summaryTotals.subtotal)}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-400">
                                            <span>Discount</span>
                                            <span className="font-mono text-amber-400">- {formatCurrency(summaryTotals.discountAmount)}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-400">
                                            <span>GST / Tax</span>
                                            <span className="font-mono text-cyan-300">+ {formatCurrency(summaryTotals.taxAmount)}</span>
                                        </div>
                                        <div className="h-[1px] bg-white/10 my-2" />
                                        <div className="flex justify-between items-center text-base font-black">
                                            <span className="text-white">Grand Total</span>
                                            <span className="font-mono text-emerald-400 text-xl">{formatCurrency(summaryTotals.grandTotal)}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2.5 pt-4">
                                        <button
                                            type="button"
                                            onClick={() => setIsBuilderOpen(false)}
                                            className="px-4 py-2.5 rounded-xl border border-white/10 text-xs font-bold text-slate-400 hover:text-white"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={saving}
                                            className="flex-1 glass-button py-2.5 rounded-xl text-xs font-black uppercase tracking-wider"
                                        >
                                            {saving ? 'Saving...' : editingId ? `Update ${form.docType}` : `Save ${form.docType}`}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}

            {/* =================================================================
                LIQUID GLASS A4 PREVIEW MODAL (QUOTATION & INVOICE + PDF DOWNLOAD)
                ================================================================= */}
            {previewQuotation && (
                <div
                    className="fixed inset-0 z-[80] overflow-y-auto flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-xl"
                    onClick={() => setPreviewQuotation(null)}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        onClick={e => e.stopPropagation()}
                        className="bg-[#0b1020] border border-white/20 rounded-2xl sm:rounded-3xl w-full max-w-[920px] max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl"
                    >
                        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5 bg-white/[0.03] shrink-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <span className="font-mono font-black text-cyan-300 text-sm">
                                    {previewMode === 'Invoice'
                                        ? previewQuotation.quotationNo.replace(/^QT-/i, 'INV-')
                                        : previewQuotation.quotationNo.replace(/^INV-/i, 'QT-')}
                                </span>
                                {/* Instant Quotation / Invoice Format Toggle */}
                                <div className="flex items-center p-0.5 rounded-xl bg-white/5 border border-white/15">
                                    <button
                                        type="button"
                                        onClick={() => setPreviewMode('Quotation')}
                                        className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase transition-all ${
                                            previewMode === 'Quotation'
                                                ? 'bg-cyan-500 text-slate-950'
                                                : 'text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        Quotation
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewMode('Invoice')}
                                        className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase transition-all ${
                                            previewMode === 'Invoice'
                                                ? 'bg-emerald-500 text-slate-950'
                                                : 'text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        Tax Invoice
                                    </button>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <button
                                    type="button"
                                    disabled={exportingPdf}
                                    onClick={() => handleDownloadPDF(previewQuotation, 'Quotation')}
                                    className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/35 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {exportingPdf && pdfExportJob?.mode === 'Quotation' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                                    <span>Quotation PDF</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={exportingPdf}
                                    onClick={() => handleDownloadPDF(previewQuotation, 'Invoice')}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {exportingPdf && pdfExportJob?.mode === 'Invoice' ? <Loader2 size={14} className="animate-spin" /> : <Receipt size={14} />}
                                    <span>Invoice PDF</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPreviewQuotation(null)}
                                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                                    aria-label="Close preview"
                                >
                                    <X size={17} />
                                </button>
                            </div>
                        </div>

                        {/* Exact Liquid Glass A4 Document Preview (Scrollable cleanly on mobile & desktop) */}
                        <div className="p-3 sm:p-6 overflow-auto custom-scrollbar flex-1 bg-slate-950/70">
                            <div className="w-fit mx-auto rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                                <QuotationInvoiceDocument data={previewQuotation} modeOverride={previewMode} />
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Off-screen 794px A4 Liquid Glass PDF Capture Portal (Pixel-identical PDF on mobile & desktop) */}
            {pdfExportJob && typeof document !== 'undefined' && createPortal(
                <div
                    style={{
                        position: 'fixed',
                        left: '-10000px',
                        top: 0,
                        width: '794px',
                        zIndex: -1,
                        pointerEvents: 'none'
                    }}
                    aria-hidden="true"
                >
                    <QuotationInvoiceDocument
                        ref={hiddenPdfRef}
                        data={pdfExportJob.data}
                        modeOverride={pdfExportJob.mode}
                    />
                </div>,
                document.body
            )}
        </div>
    );
};

export default Quotations;
