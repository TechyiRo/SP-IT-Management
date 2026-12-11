import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import api from '../../api/axios';
import {
    FileSpreadsheet, Plus, Search, Trash2, Edit3, Eye, Download,
    Copy, Building2, X, Layers, Receipt, ArrowRightLeft, Loader2, Truck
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

const DEFAULT_DC_TERMS = `1. Please verify all delivered items, quantities, and serial numbers upon receipt.
2. Any transit damage or discrepancy must be reported within 24 hours of delivery.
3. Goods delivered are covered under standard OEM manufacturer warranty unless stated otherwise.
4. This is a Delivery Challan for material movement only and not a Tax Invoice.`;

const CHALLAN_TYPES = [
    'Supply / Delivery',
    'Non-Returnable',
    'Returnable',
    'Site Installation',
    'Demo / Trial',
    'Warranty Replacement'
];

const resolveDocType = (type) => {
    if (type === 'Invoice') return 'Invoice';
    if (type === 'DC') return 'DC';
    return 'Quotation';
};

const getDocPrefix = (type) => {
    if (type === 'Invoice') return 'INV';
    if (type === 'DC') return 'DC';
    return 'QT';
};

const getDocLabel = (type) => {
    if (type === 'Invoice') return 'Invoice';
    if (type === 'DC') return 'Delivery Challan';
    return 'Quotation';
};

const swapDocPrefix = (rawNo, targetType) => {
    const prefix = getDocPrefix(targetType);
    if (!rawNo) return `${prefix}-${new Date().getFullYear()}-0001`;
    if (/^(QT|INV|DC)-/i.test(rawNo)) {
        return rawNo.replace(/^(QT|INV|DC)-/i, `${prefix}-`);
    }
    return rawNo;
};

const STATUS_BADGE = {
    Draft: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    Sent: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    Approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    Dispatched: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    Delivered: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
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
        deliveryDate: new Date().toISOString().split('T')[0],
        challanType: 'Supply / Delivery',
        vehicleNo: '',
        dispatchedThrough: '',
        receiverName: '',
        siteAddress: '',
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
        serialNo: '',
        description: '',
        qty: 1,
        unit: 'Unit',
        unitPrice: 0,
        discountPercent: 0,
        taxPercent: 18
    });

    const getDefaultTermsForType = (type) => {
        if (type === 'Invoice') return DEFAULT_INVOICE_TERMS;
        if (type === 'DC') return DEFAULT_DC_TERMS;
        return DEFAULT_QUOTATION_TERMS;
    };

    const openCreateBuilder = async (prefillProduct = null, initialDocType = 'Quotation') => {
        const targetType = resolveDocType(initialDocType);
        const prefix = getDocPrefix(targetType);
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
                serialNo: '',
                description: prefillProduct.description || '',
                qty: 1,
                unit: prefillProduct.unit || 'Unit',
                unitPrice: Number(prefillProduct.sellingPrice) || 0,
                discountPercent: 0,
                taxPercent: 18
            }]
            : [createEmptyItem()];

        const todayStr = new Date().toISOString().split('T')[0];
        setForm({
            docType: targetType,
            quotationNo: nextNo,
            poNumber: '',
            date: todayStr,
            validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
            dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
            deliveryDate: todayStr,
            challanType: 'Supply / Delivery',
            vehicleNo: '',
            dispatchedThrough: '',
            receiverName: '',
            siteAddress: '',
            company: '',
            clientName: '',
            clientEmail: '',
            clientPhone: '',
            clientAddress: '',
            clientGst: '',
            subject: prefillProduct ? `${getDocLabel(targetType)} for ${prefillProduct.category} - ${prefillProduct.brand}` : '',
            status: targetType === 'DC' ? 'Dispatched' : 'Draft',
            paymentStatus: 'Unpaid',
            terms: getDefaultTermsForType(targetType),
            notes: '',
            items: initialItems
        });
        setPickerCategory('All');
        setPickerBrand('All');
        setPickerProductId('');
        setIsBuilderOpen(true);
    };

    const handleSwitchBuilderDocType = async (nextType) => {
        const resolved = resolveDocType(nextType);
        let updatedNo = form.quotationNo;
        if (!editingId) {
            try {
                const res = await api.get(`/api/quotations/next-number?type=${resolved}`);
                if (res.data?.quotationNo) updatedNo = res.data.quotationNo;
            } catch {
                updatedNo = swapDocPrefix(form.quotationNo, resolved);
            }
        } else {
            updatedNo = swapDocPrefix(form.quotationNo, resolved);
        }
        setForm(prev => ({
            ...prev,
            docType: resolved,
            quotationNo: updatedNo,
            status: resolved === 'DC' && prev.status === 'Draft' ? 'Dispatched' : prev.status,
            terms:
                prev.terms === DEFAULT_QUOTATION_TERMS ||
                prev.terms === DEFAULT_INVOICE_TERMS ||
                prev.terms === DEFAULT_DC_TERMS ||
                !prev.terms
                    ? getDefaultTermsForType(resolved)
                    : prev.terms
        }));
    };

    const openEditBuilder = (q) => {
        setEditingId(q._id);
        const type = resolveDocType(q.docType);
        setForm({
            docType: type,
            quotationNo: q.quotationNo || '',
            poNumber: q.poNumber || '',
            date: q.date ? new Date(q.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            validUntil: q.validUntil ? new Date(q.validUntil).toISOString().split('T')[0] : '',
            dueDate: q.dueDate ? new Date(q.dueDate).toISOString().split('T')[0] : '',
            deliveryDate: q.deliveryDate ? new Date(q.deliveryDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            challanType: q.challanType || 'Supply / Delivery',
            vehicleNo: q.vehicleNo || '',
            dispatchedThrough: q.dispatchedThrough || '',
            receiverName: q.receiverName || '',
            siteAddress: q.siteAddress || '',
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject || '',
            status: q.status || 'Draft',
            paymentStatus: q.paymentStatus || 'Unpaid',
            terms: q.terms ?? getDefaultTermsForType(type),
            notes: q.notes || '',
            items: (q.items || []).map(it => ({ serialNo: '', ...it }))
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
            deliveryDate: new Date().toISOString().split('T')[0],
            challanType: 'Supply / Delivery',
            vehicleNo: '',
            dispatchedThrough: '',
            receiverName: '',
            siteAddress: '',
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: (q.subject || '').replace(/quotation|delivery challan/i, 'Invoice'),
            status: 'Sent',
            paymentStatus: 'Unpaid',
            terms: DEFAULT_INVOICE_TERMS,
            notes: q.notes || `Converted from ${q.quotationNo}`,
            items: (q.items || []).map(it => ({ serialNo: '', ...it }))
        });
        setIsBuilderOpen(true);
    };

    const handleConvertToDC = async (q) => {
        let nextNo = `DC-${new Date().getFullYear()}-0001`;
        try {
            const res = await api.get('/api/quotations/next-number?type=DC');
            if (res.data?.quotationNo) nextNo = res.data.quotationNo;
        } catch (e) { /* fallback */ }

        const todayStr = new Date().toISOString().split('T')[0];
        setEditingId(null);
        setForm({
            docType: 'DC',
            quotationNo: nextNo,
            poNumber: q.poNumber || q.quotationNo || '',
            date: todayStr,
            validUntil: '',
            dueDate: '',
            deliveryDate: todayStr,
            challanType: 'Supply / Delivery',
            vehicleNo: '',
            dispatchedThrough: '',
            receiverName: '',
            siteAddress: q.siteAddress || q.clientAddress || '',
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject
                ? q.subject.replace(/quotation|invoice|proposal/i, 'Delivery Challan')
                : `Material Delivery against ${q.quotationNo}`,
            status: 'Dispatched',
            paymentStatus: 'Unpaid',
            terms: DEFAULT_DC_TERMS,
            notes: q.notes || `Delivery Challan generated from ${q.quotationNo}`,
            items: (q.items || []).map(it => ({ serialNo: '', ...it }))
        });
        setIsBuilderOpen(true);
    };

    const handleDuplicateQuotation = async (q) => {
        const type = resolveDocType(q.docType);
        let nextNo = `${q.quotationNo}-COPY`;
        try {
            const res = await api.get(`/api/quotations/next-number?type=${type}`);
            if (res.data?.quotationNo) nextNo = res.data.quotationNo;
        } catch (e) { /* fallback */ }

        const todayStr = new Date().toISOString().split('T')[0];
        setEditingId(null);
        setForm({
            docType: type,
            quotationNo: nextNo,
            poNumber: q.poNumber || '',
            date: todayStr,
            validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
            dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
            deliveryDate: todayStr,
            challanType: q.challanType || 'Supply / Delivery',
            vehicleNo: q.vehicleNo || '',
            dispatchedThrough: q.dispatchedThrough || '',
            receiverName: q.receiverName || '',
            siteAddress: q.siteAddress || '',
            company: typeof q.company === 'object' ? q.company?._id || '' : q.company || '',
            clientName: q.clientName || '',
            clientEmail: q.clientEmail || '',
            clientPhone: q.clientPhone || '',
            clientAddress: q.clientAddress || '',
            clientGst: q.clientGst || '',
            subject: q.subject || '',
            status: type === 'DC' ? 'Dispatched' : 'Draft',
            paymentStatus: 'Unpaid',
            terms: q.terms ?? getDefaultTermsForType(type),
            notes: q.notes || '',
            items: (q.items || []).map(it => ({ serialNo: '', ...it }))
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
            serialNo: '',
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
        let totalQuantity = 0;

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
            totalQuantity += qty;
        });

        const grandTotal = subtotal - discountAmount + taxAmount;
        return { subtotal, discountAmount, taxAmount, grandTotal, totalQuantity };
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
        if (!window.confirm('Delete this document permanently?')) return;
        try {
            await api.delete(`/api/quotations/${id}`);
            if (previewQuotation?._id === id) setPreviewQuotation(null);
            await fetchAllData();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to delete document');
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
                const finalNo = swapDocPrefix(data.quotationNo, mode);
                const safeClient = (data.clientName || 'Client').replace(/[^a-zA-Z0-9_-]+/g, '_');
                const filePrefix = mode === 'DC' ? 'DeliveryChallan' : mode;
                await downloadLiquidGlassPdf(hiddenPdfRef.current, `${filePrefix}_${finalNo}_${safeClient}.pdf`);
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
            const type = resolveDocType(q.docType);
            if (docTypeFilter !== 'All' && type !== docTypeFilter) return false;
            if (statusFilter !== 'All' && q.status !== statusFilter) return false;
            if (!searchTerm.trim()) return true;
            const s = searchTerm.toLowerCase();
            return (
                q.quotationNo?.toLowerCase().includes(s) ||
                q.clientName?.toLowerCase().includes(s) ||
                q.subject?.toLowerCase().includes(s) ||
                q.poNumber?.toLowerCase().includes(s) ||
                q.vehicleNo?.toLowerCase().includes(s) ||
                q.items?.some(it => it.name?.toLowerCase().includes(s) || it.modelNo?.toLowerCase().includes(s) || it.serialNo?.toLowerCase().includes(s))
            );
        });
    }, [quotations, docTypeFilter, statusFilter, searchTerm]);

    const stats = useMemo(() => {
        const total = quotations.length;
        const invoiceCount = quotations.filter(q => q.docType === 'Invoice').length;
        const dcCount = quotations.filter(q => q.docType === 'DC').length;
        const quotationCount = total - invoiceCount - dcCount;
        const commercialDocs = quotations.filter(q => q.docType !== 'DC');
        const approved = commercialDocs.filter(q => q.status === 'Approved' || q.status === 'Paid');
        const totalValue = commercialDocs.reduce((acc, q) => acc + (q.grandTotal || 0), 0);
        const approvedValue = approved.reduce((acc, q) => acc + (q.grandTotal || 0), 0);
        return { total, quotationCount, invoiceCount, dcCount, totalValue, approvedValue };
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
                            Quotation, Invoice &amp; <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-400">DC Studio</span>
                        </h1>
                        <p className="text-xs font-semibold text-slate-400 mt-0.5">
                            Generate Liquid Glass Quotations, Tax Invoices &amp; Delivery Challans (DC) with SP IT branding and PDF export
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
                    <button
                        type="button"
                        onClick={() => openCreateBuilder(null, 'DC')}
                        className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white border border-amber-300/40 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-wider shadow-lg shadow-amber-500/25 min-h-[44px] flex-1 sm:flex-initial transition-all"
                    >
                        <Truck size={16} />
                        <span>Create DC</span>
                    </button>
                </div>
            </div>

            {/* Summary Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Quotations</span>
                    <div className="text-2xl sm:text-3xl font-black text-cyan-300 mt-1 font-mono">{stats.quotationCount}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Invoices</span>
                    <div className="text-2xl sm:text-3xl font-black text-emerald-300 mt-1 font-mono">{stats.invoiceCount}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Delivery Challans</span>
                    <div className="text-2xl sm:text-3xl font-black text-amber-300 mt-1 font-mono">{stats.dcCount}</div>
                </div>
                <div className="glass-card p-5 border border-white/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Approved / Paid</span>
                    <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 font-mono truncate">{formatCurrency(stats.approvedValue)}</div>
                </div>
                <div className="glass-card p-5 border border-white/10 col-span-2 sm:col-span-1">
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
                        placeholder="Search by Number, Client, Subject, PO, Vehicle or Product..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="glass-input w-full pl-10 pr-4 py-2 text-xs font-medium"
                    />
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                        {['All', 'Quotation', 'Invoice', 'DC'].map(dt => (
                            <button
                                key={dt}
                                type="button"
                                onClick={() => setDocTypeFilter(dt)}
                                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                                    docTypeFilter === dt
                                        ? (dt === 'Invoice'
                                            ? 'bg-emerald-500 text-slate-950'
                                            : dt === 'DC'
                                                ? 'bg-amber-500 text-slate-950'
                                                : 'bg-cyan-500 text-slate-950')
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                {dt === 'All' ? 'All Docs' : dt === 'DC' ? 'DCs' : `${dt}s`}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto">
                        {['All', 'Draft', 'Sent', 'Approved', 'Dispatched', 'Delivered', 'Paid', 'Rejected'].map(st => (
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
                    {docTypeFilter === 'DC' ? (
                        <Truck size={42} className="text-amber-500/60 mx-auto" />
                    ) : (
                        <FileSpreadsheet size={42} className="text-slate-600 mx-auto" />
                    )}
                    <h3 className="text-lg font-bold text-white">
                        {docTypeFilter === 'DC'
                            ? 'No Delivery Challans Found'
                            : docTypeFilter === 'Invoice'
                                ? 'No Tax Invoices Found'
                                : 'No Documents Found'}
                    </h3>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                        Create a Quotation, Tax Invoice, or Delivery Challan (DC) directly by picking products from Material Source or adding custom items.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button onClick={() => openCreateBuilder(null, 'Quotation')} className="glass-button px-5 py-2.5 text-xs font-bold inline-flex items-center gap-2">
                            <Plus size={15} /> Create Quotation
                        </button>
                        <button
                            onClick={() => openCreateBuilder(null, 'DC')}
                            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-bold inline-flex items-center gap-2"
                        >
                            <Truck size={15} /> Create DC
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                    {filteredQuotations.map(q => {
                        const docType = resolveDocType(q.docType);
                        const isInv = docType === 'Invoice';
                        const isDC = docType === 'DC';
                        const totalUnits = (q.items || []).reduce((acc, it) => acc + (Number(it.qty) || 0), 0);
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
                                                : isDC
                                                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
                                                    : 'bg-indigo-500/20 text-cyan-200 border-cyan-400/35'
                                        }`}>
                                            {isInv ? 'Invoice' : isDC ? 'DC' : 'Quotation'}
                                        </span>
                                        <span className={`text-xs font-mono font-black px-2.5 py-0.5 rounded-lg border ${
                                            isDC
                                                ? 'text-amber-300 bg-amber-500/10 border-amber-500/20'
                                                : 'text-cyan-300 bg-cyan-500/10 border-cyan-500/20'
                                        }`}>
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
                                    {isDC ? (
                                        <>
                                            <div>
                                                <span className="text-[10px] text-slate-400 uppercase block">Total Dispatched</span>
                                                <span className="text-lg font-black font-mono text-amber-300">
                                                    {totalUnits} {totalUnits === 1 ? 'Unit' : 'Units'}
                                                </span>
                                            </div>
                                            <div className="text-right">
                                                <span className="text-[10px] text-slate-400 uppercase block">{q.challanType || 'Delivery'}</span>
                                                <span className="text-xs font-bold text-slate-200">{q.items?.length || 0} line items</span>
                                            </div>
                                        </>
                                    ) : (
                                        <>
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
                                        </>
                                    )}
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
                                        title={`Download ${getDocLabel(docType)} PDF`}
                                    >
                                        {exportingPdf && pdfExportJob?.data?._id === q._id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                                    </button>
                                    {!isInv && !isDC && (
                                        <button
                                            type="button"
                                            onClick={() => handleConvertToInvoice(q)}
                                            className="p-2 rounded-lg bg-white/5 hover:bg-teal-500/20 text-slate-300 hover:text-teal-300 transition-colors"
                                            title="Convert to Tax Invoice"
                                        >
                                            <ArrowRightLeft size={14} />
                                        </button>
                                    )}
                                    {!isDC && (
                                        <button
                                            type="button"
                                            onClick={() => handleConvertToDC(q)}
                                            className="p-2 rounded-lg bg-white/5 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 transition-colors"
                                            title="Generate Delivery Challan (DC)"
                                        >
                                            <Truck size={14} />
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
                                ) : form.docType === 'DC' ? (
                                    <Truck className="text-amber-400" size={22} />
                                ) : (
                                    <FileSpreadsheet className="text-cyan-400" size={22} />
                                )}
                                <div>
                                    <h3 className="text-lg font-black text-white">
                                        {editingId
                                            ? `Edit ${getDocLabel(form.docType)} (${form.quotationNo})`
                                            : `Create New ${getDocLabel(form.docType)}`}
                                    </h3>
                                    <p className="text-[11px] text-slate-400">
                                        Switch between Quotation, Tax Invoice &amp; Delivery Challan (DC) anytime — exports in Liquid Glass PDF
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="flex items-center p-1 rounded-xl bg-white/5 border border-white/15">
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchBuilderDocType('Quotation')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                                            form.docType === 'Quotation'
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
                                    <button
                                        type="button"
                                        onClick={() => handleSwitchBuilderDocType('DC')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                                            form.docType === 'DC'
                                                ? 'bg-amber-500 text-slate-950 shadow'
                                                : 'text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        Delivery Challan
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
                                        {form.docType === 'Invoice' ? 'Invoice No *' : form.docType === 'DC' ? 'DC / Challan No *' : 'Quotation No *'}
                                    </label>
                                    <input
                                        required
                                        type="text"
                                        value={form.quotationNo}
                                        onChange={e => setForm({ ...form, quotationNo: e.target.value })}
                                        className={`glass-input w-full py-2 px-3 text-xs font-mono font-bold ${form.docType === 'DC' ? 'text-amber-300' : 'text-cyan-300'}`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                                        {form.docType === 'DC' ? 'Challan Date' : 'Issue Date'}
                                    </label>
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
                                ) : form.docType === 'DC' ? (
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Delivery / Dispatch Date</label>
                                        <input
                                            type="date"
                                            value={form.deliveryDate}
                                            onChange={e => setForm({ ...form, deliveryDate: e.target.value })}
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
                                        <option value="Dispatched">Dispatched</option>
                                        <option value="Delivered">Delivered</option>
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

                            {form.docType === 'DC' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-amber-500/[0.06] border border-amber-400/25">
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-amber-300 mb-1">Challan Type</label>
                                        <select
                                            value={form.challanType}
                                            onChange={e => setForm({ ...form, challanType: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs bg-slate-900 font-bold"
                                        >
                                            {CHALLAN_TYPES.map(ct => (
                                                <option key={ct} value={ct}>{ct}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-amber-300 mb-1">PO / Invoice / QT Ref No</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. PO-2026-441 or QT-2026-0001"
                                            value={form.poNumber}
                                            onChange={e => setForm({ ...form, poNumber: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-amber-300 mb-1">Dispatched Through / Mode</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Hand Delivery / Technician / Courier"
                                            value={form.dispatchedThrough}
                                            onChange={e => setForm({ ...form, dispatchedThrough: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-amber-300 mb-1">Vehicle / Docket / AWB No</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. MH-12-AB-1234"
                                            value={form.vehicleNo}
                                            onChange={e => setForm({ ...form, vehicleNo: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-amber-300 mb-1">Receiver / Contact Person</label>
                                        <input
                                            type="text"
                                            placeholder="Site engineer / store contact"
                                            value={form.receiverName}
                                            onChange={e => setForm({ ...form, receiverName: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-amber-300 mb-1">Delivery / Site Address (If Different)</label>
                                        <input
                                            type="text"
                                            placeholder="Leave blank to use Client Address"
                                            value={form.siteAddress}
                                            onChange={e => setForm({ ...form, siteAddress: e.target.value })}
                                            className="glass-input w-full py-2 px-3 text-xs"
                                        />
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
                                    placeholder={
                                        form.docType === 'DC'
                                            ? 'Delivery Purpose / Subject (e.g. Material Dispatch for Firewall & Switch Installation)'
                                            : 'Quotation / Invoice Subject (e.g. Proposal for Firewall & Network Upgrade)'
                                    }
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
                                    {form.docType === 'DC' ? `Dispatched Items (${form.items.length})` : `${getDocLabel(form.docType)} Items (${form.items.length})`}
                                </h4>
                                <div className="space-y-2.5">
                                    {form.items.map((item, idx) => (
                                        <div key={idx} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                                            {form.docType === 'DC' ? (
                                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                                                    <div className="sm:col-span-4">
                                                        <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Item / Material Name *</label>
                                                        <input
                                                            required
                                                            type="text"
                                                            placeholder="Product or material name"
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
                                                    <div className="sm:col-span-3">
                                                        <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Serial No / Asset Tag</label>
                                                        <input
                                                            type="text"
                                                            placeholder="S/N or Remarks"
                                                            value={item.serialNo || ''}
                                                            onChange={e => handleItemChange(idx, 'serialNo', e.target.value)}
                                                            className="glass-input w-full py-1.5 px-2.5 text-xs font-mono text-amber-200"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-1">
                                                        <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Unit</label>
                                                        <input
                                                            type="text"
                                                            placeholder="Unit"
                                                            value={item.unit || 'Unit'}
                                                            onChange={e => handleItemChange(idx, 'unit', e.target.value)}
                                                            className="glass-input w-full py-1.5 px-2 text-xs text-center"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-1">
                                                        <label className="text-[9px] uppercase text-slate-500 block mb-0.5">Qty</label>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            value={item.qty}
                                                            onChange={e => handleItemChange(idx, 'qty', e.target.value)}
                                                            className="glass-input w-full py-1.5 px-2 text-xs text-center font-mono font-bold text-amber-300"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-1 flex items-end justify-end pt-3 sm:pt-4">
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
                                            ) : (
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
                                            )}
                                            <div className="flex items-center justify-between gap-3 text-[11px]">
                                                <input
                                                    type="text"
                                                    placeholder="Item description / specs (optional)"
                                                    value={item.description || ''}
                                                    onChange={e => handleItemChange(idx, 'description', e.target.value)}
                                                    className="glass-input flex-1 py-1 px-2.5 text-[11px] text-slate-300"
                                                />
                                                {form.docType !== 'DC' && (
                                                    <span className="hidden sm:inline font-mono font-bold text-cyan-300 shrink-0">
                                                        Line Total: {formatCurrency(computeLineTotal(item))}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Row 5: Terms + Grand Summary */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                <div className="lg:col-span-7 space-y-3">
                                    <div>
                                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                                            {form.docType === 'DC' ? 'Delivery Terms & Instructions' : 'Terms & Conditions'}
                                        </label>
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
                                    {form.docType === 'DC' ? (
                                        <div className="space-y-2 text-xs">
                                            <div className="flex justify-between text-slate-400">
                                                <span>Total Line Items</span>
                                                <span className="font-mono font-bold text-white">{form.items.length}</span>
                                            </div>
                                            <div className="flex justify-between text-slate-400">
                                                <span>Challan Type</span>
                                                <span className="font-bold text-amber-300">{form.challanType || 'Supply / Delivery'}</span>
                                            </div>
                                            <div className="flex justify-between text-slate-400">
                                                <span>Dispatched Via</span>
                                                <span className="font-bold text-slate-200">{form.dispatchedThrough || 'Standard Delivery'}</span>
                                            </div>
                                            <div className="h-[1px] bg-white/10 my-2" />
                                            <div className="flex justify-between items-center text-base font-black">
                                                <span className="text-white">Total Quantity</span>
                                                <span className="font-mono text-amber-400 text-xl">
                                                    {summaryTotals.totalQuantity} {summaryTotals.totalQuantity === 1 ? 'Unit' : 'Units'}
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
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
                                    )}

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
                                            {saving ? 'Saving...' : editingId ? `Update ${getDocLabel(form.docType)}` : `Save ${getDocLabel(form.docType)}`}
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
                                <span className={`font-mono font-black text-sm ${previewMode === 'DC' ? 'text-amber-300' : 'text-cyan-300'}`}>
                                    {swapDocPrefix(previewQuotation.quotationNo, previewMode)}
                                </span>
                                {/* Instant Quotation / Invoice / Delivery Challan Format Toggle */}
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
                                    <button
                                        type="button"
                                        onClick={() => setPreviewMode('DC')}
                                        className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase transition-all ${
                                            previewMode === 'DC'
                                                ? 'bg-amber-500 text-slate-950'
                                                : 'text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        Delivery Challan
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
                                    disabled={exportingPdf}
                                    onClick={() => handleDownloadPDF(previewQuotation, 'DC')}
                                    className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {exportingPdf && pdfExportJob?.mode === 'DC' ? <Loader2 size={14} className="animate-spin" /> : <Truck size={14} />}
                                    <span>DC PDF</span>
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
