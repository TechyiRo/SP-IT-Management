import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../api/axios';
import {
    FileSpreadsheet, Plus, Search, Trash2, Edit3, Eye, Download,
    Copy, Building2, Calendar, Check, X, Layers, Package,
    IndianRupee, Printer, Sparkles, CheckCircle2, Clock, AlertCircle
} from 'lucide-react';
import { motion } from 'framer-motion';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const DEFAULT_TERMS = `1. Prices quoted are exclusive/inclusive of GST as specified per line item.
2. Payment Terms: 50% advance with Purchase Order, 50% on delivery.
3. Delivery: 3-5 business days from confirmation of Purchase Order.
4. Warranty: Standard OEM manufacturer warranty applies.`;

const STATUS_BADGE = {
    Draft: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    Sent: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    Approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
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
    const [statusFilter, setStatusFilter] = useState('All');

    // Builder Modal State
    const [isBuilderOpen, setIsBuilderOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);

    // Preview Modal State
    const [previewQuotation, setPreviewQuotation] = useState(null);

    // Material Source Quick Picker inside Builder
    const [pickerCategory, setPickerCategory] = useState('All');
    const [pickerBrand, setPickerBrand] = useState('All');
    const [pickerProductId, setPickerProductId] = useState('');

    // Form State
    const [form, setForm] = useState({
        quotationNo: '',
        date: new Date().toISOString().split('T')[0],
        validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
        company: '',
        clientName: '',
        clientEmail: '',
        clientPhone: '',
        clientAddress: '',
        clientGst: '',
        subject: '',
        status: 'Draft',
        terms: DEFAULT_TERMS,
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

    const openCreateBuilder = async (prefillProduct = null) => {
        setEditingId(null);
        let nextNo = `QT-${new Date().getFullYear()}-0001`;
        try {
            const res = await api.get('/api/quotations/next-number');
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
            quotationNo: nextNo,
            date: new Date().toISOString().split('T')[0],
            validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
            company: '',
            clientName: '',
            clientEmail: '',
            clientPhone: '',
            clientAddress: '',
            clientGst: '',
            subject: prefillProduct ? `Quotation for ${prefillProduct.category} - ${prefillProduct.brand}` : '',
            status: 'Draft',
            terms: DEFAULT_TERMS,
            notes: '',
            items: initialItems
        });
        setPickerCategory('All');
        setPickerBrand('All');
        setPickerProductId('');
        setIsBuilderOpen(true);
    };

    const openEditBuilder = (q) => {
        setEditingId(q._id);
        setForm({
            quotationNo: q.quotationNo || '',
            date: q.date ? new Date(q.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            validUntil: q.validUntil ? new Date(q.validUntil).toISOString().split('T')[0] : '',
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject || '',
            status: q.status || 'Draft',
            terms: q.terms ?? DEFAULT_TERMS,
            notes: q.notes || '',
            items: (q.items || []).map(it => ({ ...it }))
        });
        setIsBuilderOpen(true);
    };

    const handleDuplicateQuotation = async (q) => {
        let nextNo = `${q.quotationNo}-COPY`;
        try {
            const res = await api.get('/api/quotations/next-number');
            if (res.data?.quotationNo) nextNo = res.data.quotationNo;
        } catch (e) { /* fallback */ }

        setEditingId(null);
        setForm({
            quotationNo: nextNo,
            date: new Date().toISOString().split('T')[0],
            validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject || '',
            status: 'Draft',
            terms: q.terms ?? DEFAULT_TERMS,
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

    const handleDownloadPDF = (q) => {
        const doc = new jsPDF();

        // Header Banner
        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, 210, 34, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(20);
        doc.setFont('helvetica', 'bold');
        doc.text('SP IT TECHNOLOGIES', 14, 16);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text('Enterprise IT Infrastructure, Security & Solutions', 14, 23);

        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(56, 189, 248);
        doc.text('QUOTATION', 196, 16, { align: 'right' });
        doc.setFontSize(9);
        doc.setTextColor(226, 232, 240);
        doc.text(`No: ${q.quotationNo}`, 196, 23, { align: 'right' });
        doc.text(`Date: ${new Date(q.date).toLocaleDateString()}`, 196, 29, { align: 'right' });

        // Client Info
        doc.setTextColor(30, 41, 59);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text('BILL TO / CLIENT:', 14, 46);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(q.clientName || '', 14, 52);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);

        let yPos = 58;
        if (q.clientAddress) { doc.text(q.clientAddress, 14, yPos); yPos += 5; }
        if (q.clientPhone) { doc.text(`Phone: ${q.clientPhone}`, 14, yPos); yPos += 5; }
        if (q.clientEmail) { doc.text(`Email: ${q.clientEmail}`, 14, yPos); yPos += 5; }
        if (q.clientGst) { doc.text(`GSTIN: ${q.clientGst}`, 14, yPos); yPos += 5; }

        if (q.validUntil) {
            doc.text(`Valid Until: ${new Date(q.validUntil).toLocaleDateString()}`, 196, 46, { align: 'right' });
        }
        doc.text(`Status: ${q.status}`, 196, 52, { align: 'right' });

        if (q.subject) {
            yPos = Math.max(yPos + 4, 72);
            doc.setFont('helvetica', 'bold');
            doc.text(`Subject: ${q.subject}`, 14, yPos);
            yPos += 6;
        } else {
            yPos = Math.max(yPos + 4, 72);
        }

        const tableColumn = ['#', 'Product / Item', 'Model No', 'Qty', 'Rate (Rs)', 'Disc%', 'GST%', 'Amount (Rs)'];
        const tableRows = (q.items || []).map((item, idx) => [
            idx + 1,
            `${item.name}${item.brand ? ` (${item.brand})` : ''}`,
            item.modelNo || '-',
            `${item.qty} ${item.unit || ''}`.trim(),
            Number(item.unitPrice || 0).toLocaleString('en-IN'),
            `${item.discountPercent || 0}%`,
            `${item.taxPercent ?? 18}%`,
            Number(item.total ?? computeLineTotal(item)).toLocaleString('en-IN', { minimumFractionDigits: 2 })
        ]);

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: yPos,
            theme: 'grid',
            headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8 },
            styles: { fontSize: 8, cellPadding: 3 },
            columnStyles: {
                0: { halign: 'center', cellWidth: 10 },
                3: { halign: 'center' },
                4: { halign: 'right' },
                5: { halign: 'center' },
                6: { halign: 'center' },
                7: { halign: 'right' }
            }
        });

        const finalY = (doc.lastAutoTable?.finalY || yPos + 30) + 10;
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`Subtotal: Rs. ${Number(q.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 196, finalY, { align: 'right' });
        doc.text(`Discount: -Rs. ${Number(q.discountAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 196, finalY + 5, { align: 'right' });
        doc.text(`GST Tax: +Rs. ${Number(q.taxAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 196, finalY + 10, { align: 'right' });
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text(`Grand Total: Rs. ${Number(q.grandTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 196, finalY + 18, { align: 'right' });

        if (q.terms) {
            const termsY = finalY + 28;
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('Terms & Conditions:', 14, termsY);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            const lines = doc.splitTextToSize(q.terms, 180);
            doc.text(lines, 14, termsY + 5);
        }

        doc.save(`${q.quotationNo || 'Quotation'}_${(q.clientName || 'Client').replace(/\s+/g, '_')}.pdf`);
    };

    const filteredQuotations = useMemo(() => {
        return quotations.filter(q => {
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
    }, [quotations, statusFilter, searchTerm]);

    const stats = useMemo(() => {
        const total = quotations.length;
        const approved = quotations.filter(q => q.status === 'Approved');
        const sent = quotations.filter(q => q.status === 'Sent');
        const totalValue = quotations.reduce((acc, q) => acc + (q.grandTotal || 0), 0);
        const approvedValue = approved.reduce((acc, q) => acc + (q.grandTotal || 0), 0);
        return { total, approvedCount: approved.length, sentCount: sent.length, totalValue, approvedValue };
    }, [quotations]);

    const formatCurrency = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

    return (
        <div className="space-y-6 sm:space-y-8 pb-24 animate-fade-in relative">
            {/* Hero Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500/25 via-purple-500/15 to-cyan-500/20 border border-indigo-400/30 flex items-center justify-center shadow-[0_0_25px_rgba(99,102,241,0.25)]">
                        <FileSpreadsheet className="w-6 h-6 text-cyan-300" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            Quotation <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">Studio</span>
                        </h1>
                        <p className="text-xs font-semibold text-slate-400 mt-0.5">
                            Create, manage & export client quotations directly from Material Source
                        </p>
                    </div>
                </div>

                <button
                    onClick={() => openCreateBuilder()}
                    className="glass-button px-6 py-3 rounded-2xl flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-500/25 min-h-[44px]"
                >
                    <Plus size={16} className="text-cyan-300" />
                    <span>+ Create Quotation</span>
                </button>
            </div>

            {/* Summary Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Quotations</span>
                    <div className="text-2xl sm:text-3xl font-black text-white mt-1 font-mono">{stats.total}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Sent / Active</span>
                    <div className="text-2xl sm:text-3xl font-black text-cyan-400 mt-1 font-mono">{stats.sentCount}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Approved Value</span>
                    <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 font-mono truncate">{formatCurrency(stats.approvedValue)}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Pipeline</span>
                    <div className="text-xl sm:text-2xl font-black text-indigo-300 mt-1 font-mono truncate">{formatCurrency(stats.totalValue)}</div>
                </div>
            </div>

            {/* Search & Status Filter */}
            <div className="glass-card p-3 flex flex-col md:flex-row items-center justify-between gap-3 border border-white/10">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 pointer-events-none" />
                    <input
                        type="text"
                        placeholder="Search by Quotation No, Client, Subject, or Product..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="glass-input w-full pl-10 pr-4 py-2 text-xs font-medium"
                    />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
                    {['All', 'Draft', 'Sent', 'Approved', 'Rejected'].map(st => (
                        <button
                            key={st}
                            onClick={() => setStatusFilter(st)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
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
                    {filteredQuotations.map(q => (
                        <motion.div
                            key={q._id}
                            layout
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="glass-card glass-card-hover p-5 border border-white/10 hover:border-cyan-400/40 flex flex-col justify-between space-y-4"
                        >
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-mono font-black text-cyan-300 bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/20">
                                        {q.quotationNo}
                                    </span>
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
                                <span className="text-[11px] text-slate-500">
                                    {new Date(q.date).toLocaleDateString()}
                                </span>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => setPreviewQuotation(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-cyan-500/15 text-slate-300 hover:text-cyan-300 transition-colors"
                                        title="Preview Quotation"
                                    >
                                        <Eye size={14} />
                                    </button>
                                    <button
                                        onClick={() => handleDownloadPDF(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-emerald-500/15 text-slate-300 hover:text-emerald-300 transition-colors"
                                        title="Download PDF"
                                    >
                                        <Download size={14} />
                                    </button>
                                    <button
                                        onClick={() => openEditBuilder(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-amber-500/15 text-slate-300 hover:text-amber-300 transition-colors"
                                        title="Edit"
                                    >
                                        <Edit3 size={14} />
                                    </button>
                                    <button
                                        onClick={() => handleDuplicateQuotation(q)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-purple-500/15 text-slate-300 hover:text-purple-300 transition-colors"
                                        title="Duplicate"
                                    >
                                        <Copy size={14} />
                                    </button>
                                    <button
                                        onClick={() => handleDeleteQuotation(q._id)}
                                        className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/15 text-slate-300 hover:text-rose-400 transition-colors"
                                        title="Delete"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    ))}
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
                        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02] shrink-0">
                            <div className="flex items-center gap-3">
                                <FileSpreadsheet className="text-cyan-400" size={22} />
                                <div>
                                    <h3 className="text-lg font-black text-white">
                                        {editingId ? `Edit Quotation (${form.quotationNo})` : 'Create New Quotation'}
                                    </h3>
                                    <p className="text-[11px] text-slate-400">
                                        Select client, pick products from Material Source or add custom items
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsBuilderOpen(false)}
                                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Builder Body */}
                        <form onSubmit={handleSaveQuotation} className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                            {/* Row 1: Meta + Status */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Quotation No *</label>
                                    <input
                                        required
                                        type="text"
                                        value={form.quotationNo}
                                        onChange={e => setForm({ ...form, quotationNo: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs font-mono font-bold text-cyan-300"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Date</label>
                                    <input
                                        type="date"
                                        value={form.date}
                                        onChange={e => setForm({ ...form, date: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs bg-slate-900"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Valid Until</label>
                                    <input
                                        type="date"
                                        value={form.validUntil}
                                        onChange={e => setForm({ ...form, validUntil: e.target.value })}
                                        className="glass-input w-full py-2 px-3 text-xs bg-slate-900"
                                    />
                                </div>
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
                                        <option value="Rejected">Rejected</option>
                                    </select>
                                </div>
                            </div>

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
                                            {saving ? 'Saving...' : editingId ? 'Update Quotation' : 'Save Quotation'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}

            {/* =================================================================
                PREVIEW MODAL
                ================================================================= */}
            {previewQuotation && (
                <div
                    className="fixed inset-0 z-[80] overflow-y-auto flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xl"
                    onClick={() => setPreviewQuotation(null)}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        onClick={e => e.stopPropagation()}
                        className="bg-[#0b1020] border border-white/20 rounded-2xl sm:rounded-3xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
                    >
                        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
                            <div className="flex items-center gap-3">
                                <span className="font-mono font-black text-cyan-300">{previewQuotation.quotationNo}</span>
                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${STATUS_BADGE[previewQuotation.status] || STATUS_BADGE.Draft}`}>
                                    {previewQuotation.status}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => handleDownloadPDF(previewQuotation)}
                                    className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5"
                                >
                                    <Download size={14} /> Download PDF
                                </button>
                                <button
                                    onClick={() => setPreviewQuotation(null)}
                                    className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6 text-sm">
                            <div className="flex flex-col sm:flex-row justify-between gap-4 pb-4 border-b border-white/10">
                                <div>
                                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Prepared For</span>
                                    <h3 className="text-xl font-black text-white">{previewQuotation.clientName}</h3>
                                    {previewQuotation.clientAddress && <p className="text-xs text-slate-400 mt-1">{previewQuotation.clientAddress}</p>}
                                    <div className="text-xs text-slate-400 mt-1 space-x-3">
                                        {previewQuotation.clientPhone && <span>📞 {previewQuotation.clientPhone}</span>}
                                        {previewQuotation.clientEmail && <span>✉ {previewQuotation.clientEmail}</span>}
                                    </div>
                                </div>
                                <div className="sm:text-right text-xs text-slate-400 space-y-1">
                                    <p>Date: <strong className="text-white">{new Date(previewQuotation.date).toLocaleDateString()}</strong></p>
                                    {previewQuotation.validUntil && (
                                        <p>Valid Until: <strong className="text-white">{new Date(previewQuotation.validUntil).toLocaleDateString()}</strong></p>
                                    )}
                                    {previewQuotation.createdBy?.fullName && (
                                        <p>Prepared By: <strong className="text-cyan-300">{previewQuotation.createdBy.fullName}</strong></p>
                                    )}
                                </div>
                            </div>

                            {previewQuotation.subject && (
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-xs">
                                    <span className="text-slate-400 font-bold uppercase mr-2">Subject:</span>
                                    <span className="text-white font-semibold">{previewQuotation.subject}</span>
                                </div>
                            )}

                            <div className="overflow-x-auto rounded-xl border border-white/10">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-white/5 border-b border-white/10 text-slate-400 uppercase text-[10px]">
                                        <tr>
                                            <th className="py-3 px-4">#</th>
                                            <th className="py-3 px-4">Item</th>
                                            <th className="py-3 px-3">Model No</th>
                                            <th className="py-3 px-3 text-center">Qty</th>
                                            <th className="py-3 px-3 text-right">Rate</th>
                                            <th className="py-3 px-3 text-center">GST</th>
                                            <th className="py-3 px-4 text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {(previewQuotation.items || []).map((it, idx) => (
                                            <tr key={idx}>
                                                <td className="py-3 px-4 text-slate-500">{idx + 1}</td>
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-white">{it.name}</div>
                                                    {it.description && <div className="text-[11px] text-slate-400">{it.description}</div>}
                                                </td>
                                                <td className="py-3 px-3 font-mono text-cyan-300">{it.modelNo || '-'}</td>
                                                <td className="py-3 px-3 text-center">{it.qty}</td>
                                                <td className="py-3 px-3 text-right font-mono">{formatCurrency(it.unitPrice)}</td>
                                                <td className="py-3 px-3 text-center">{it.taxPercent ?? 18}%</td>
                                                <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400">
                                                    {formatCurrency(it.total ?? computeLineTotal(it))}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="flex flex-col sm:flex-row justify-between gap-4 pt-2">
                                <div className="flex-1">
                                    {previewQuotation.terms && (
                                        <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/5 text-xs text-slate-400">
                                            <span className="font-bold text-slate-300 uppercase block mb-1">Terms & Conditions</span>
                                            <pre className="whitespace-pre-wrap font-sans leading-relaxed">{previewQuotation.terms}</pre>
                                        </div>
                                    )}
                                </div>
                                <div className="sm:w-64 p-4 rounded-xl bg-black/40 border border-white/10 space-y-1.5 text-xs">
                                    <div className="flex justify-between text-slate-400">
                                        <span>Subtotal:</span>
                                        <span className="font-mono text-white">{formatCurrency(previewQuotation.subtotal)}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-400">
                                        <span>Discount:</span>
                                        <span className="font-mono text-amber-400">-{formatCurrency(previewQuotation.discountAmount)}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-400">
                                        <span>GST Tax:</span>
                                        <span className="font-mono text-cyan-300">+{formatCurrency(previewQuotation.taxAmount)}</span>
                                    </div>
                                    <div className="h-[1px] bg-white/10 my-1.5" />
                                    <div className="flex justify-between font-black text-base">
                                        <span className="text-white">Grand Total:</span>
                                        <span className="font-mono text-emerald-400">{formatCurrency(previewQuotation.grandTotal)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </div>
    );
};

export default Quotations;
