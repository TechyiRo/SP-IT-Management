import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios';
import {
    Layers, Plus, Search, ChevronRight, ArrowLeft, Edit3, Trash2,
    Shield, Cpu, Package, Building2, Tag, IndianRupee, X, Check,
    Sparkles, FileSpreadsheet, FolderPlus, GripVertical
} from 'lucide-react';
import { motion } from 'framer-motion';
import Modal from '../ui/Modal';
import { useAuth } from '../../context/AuthContext';
import { MaterialCategoryIcon, CategoryAppearancePicker } from './materialIconRegistry';

const MaterialSourcePanel = ({ onCategoryViewChange }) => {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);

    // Drill-down navigation state
    const [selectedCategory, setSelectedCategory] = useState(null); // category name string or null
    const [selectedBrand, setSelectedBrand] = useState(null); // brand name string or null ('ALL' / null = all in category)
    const [searchTerm, setSearchTerm] = useState('');

    // Modals
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingCategoryTarget, setEditingCategoryTarget] = useState(null); // { id, originalName } when editing
    const [categoryForm, setCategoryForm] = useState({ name: '', description: '', initialBrands: '', icon: '', color: '#06b6d4' });

    const [isBrandModalOpen, setIsBrandModalOpen] = useState(false);
    const [brandForm, setBrandForm] = useState({ categoryName: '', brandName: '', notes: '' });

    const [isProductModalOpen, setIsProductModalOpen] = useState(false);
    const [editingProductId, setEditingProductId] = useState(null);
    const [productForm, setProductForm] = useState({
        category: '',
        brand: '',
        name: '',
        modelNo: '',
        dealerName: '',
        price: '',
        sellingPrice: '',
        unit: 'Unit',
        description: ''
    });

    const [saving, setSaving] = useState(false);
    const [expandedDescId, setExpandedDescId] = useState(null);

    // Drag & Drop Card Reordering State (Material Source Only)
    const [draggedCategory, setDraggedCategory] = useState(null);
    const [dragOverCategory, setDragOverCategory] = useState(null);
    const [draggedBrand, setDraggedBrand] = useState(null);
    const [dragOverBrand, setDragOverBrand] = useState(null);
    const justDraggedRef = useRef(false);
    const touchDragRef = useRef({ type: null, source: null, target: null });

    useEffect(() => {
        fetchOverview();
    }, []);

    // Notify parent Resources page so Resource Management header & tabs hide when a Main Card is opened
    useEffect(() => {
        onCategoryViewChange?.(Boolean(selectedCategory));
        return () => onCategoryViewChange?.(false);
    }, [selectedCategory, onCategoryViewChange]);

    const fetchOverview = async () => {
        setLoading(true);
        try {
            const res = await api.get('/api/material-source/overview');
            setCategories(res.data?.categories || []);
            setProducts(res.data?.products || []);
        } catch (err) {
            console.error('Failed to load Material Source:', err);
        } finally {
            setLoading(false);
        }
    };

    // Quick create starter categories (1-click)
    const handleQuickSetupCategory = async (name, brands, description) => {
        try {
            await api.post('/api/material-source/categories', { name, brands, description });
            await fetchOverview();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to create category');
        }
    };

    // Open Add or Edit Main Category Modal
    const openCreateCategoryModal = () => {
        setEditingCategoryTarget(null);
        setCategoryForm({ name: '', description: '', initialBrands: '', icon: '', color: '#06b6d4' });
        setIsCategoryModalOpen(true);
    };

    const openEditCategoryModal = (catObj, e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        setEditingCategoryTarget({ id: catObj._id || null, originalName: catObj.name });
        setCategoryForm({
            name: catObj.name || '',
            description: catObj.description || '',
            initialBrands: '',
            icon: catObj.icon || '',
            color: catObj.color || '#06b6d4'
        });
        setIsCategoryModalOpen(true);
    };

    // Create or Edit Main Category Card
    const handleSaveCategory = async (e) => {
        e.preventDefault();
        if (!categoryForm.name.trim()) return;
        setSaving(true);
        try {
            if (editingCategoryTarget) {
                const newName = categoryForm.name.trim();
                await api.put('/api/material-source/categories/edit', {
                    id: editingCategoryTarget.id,
                    originalName: editingCategoryTarget.originalName,
                    name: newName,
                    description: categoryForm.description.trim(),
                    icon: categoryForm.icon || '',
                    color: categoryForm.color || '#06b6d4'
                });
                if (selectedCategory && selectedCategory.toLowerCase() === editingCategoryTarget.originalName.toLowerCase()) {
                    setSelectedCategory(newName);
                }
            } else {
                const brands = categoryForm.initialBrands
                    .split(',')
                    .map(b => b.trim())
                    .filter(Boolean);
                await api.post('/api/material-source/categories', {
                    name: categoryForm.name.trim(),
                    description: categoryForm.description.trim(),
                    icon: categoryForm.icon || '',
                    color: categoryForm.color || '#06b6d4',
                    brands
                });
            }
            setIsCategoryModalOpen(false);
            setEditingCategoryTarget(null);
            setCategoryForm({ name: '', description: '', initialBrands: '', icon: '', color: '#06b6d4' });
            await fetchOverview();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to save category');
        } finally {
            setSaving(false);
        }
    };

    // Create Brand Sub-Card
    const handleCreateBrand = async (e) => {
        e.preventDefault();
        if (!brandForm.brandName.trim()) return;
        setSaving(true);
        try {
            await api.post('/api/material-source/categories/brand', {
                categoryName: brandForm.categoryName || selectedCategory,
                brandName: brandForm.brandName.trim(),
                notes: brandForm.notes.trim()
            });
            setIsBrandModalOpen(false);
            setBrandForm({ categoryName: '', brandName: '', notes: '' });
            await fetchOverview();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to add company/brand');
        } finally {
            setSaving(false);
        }
    };

    // Create / Edit Product
    const openAddProductModal = (cat = '', br = '') => {
        setEditingProductId(null);
        setProductForm({
            category: cat || selectedCategory || (categories[0]?.name || ''),
            brand: br || (selectedBrand && selectedBrand !== 'ALL' ? selectedBrand : ''),
            name: '',
            modelNo: '',
            dealerName: '',
            price: '',
            sellingPrice: '',
            unit: 'Unit',
            description: ''
        });
        setIsProductModalOpen(true);
    };

    const openEditProductModal = (prod) => {
        setEditingProductId(prod._id);
        setProductForm({
            category: prod.category || '',
            brand: prod.brand || '',
            name: prod.name || '',
            modelNo: prod.modelNo || '',
            dealerName: prod.dealerName || '',
            price: prod.price ?? '',
            sellingPrice: prod.sellingPrice ?? '',
            unit: prod.unit || 'Unit',
            description: prod.description || ''
        });
        setIsProductModalOpen(true);
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        if (!productForm.category.trim() || !productForm.brand.trim() || !productForm.name.trim() || !productForm.modelNo.trim()) {
            alert('Category, Brand/Company, Product Name, and Model No are required.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                ...productForm,
                price: Number(productForm.price) || 0,
                sellingPrice: Number(productForm.sellingPrice) || 0
            };
            if (editingProductId) {
                await api.put(`/api/material-source/products/${editingProductId}`, payload);
            } else {
                await api.post('/api/material-source/products', payload);
            }
            setIsProductModalOpen(false);
            await fetchOverview();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to save product');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteProduct = async (prodId) => {
        if (!window.confirm('Delete this product from Material Source?')) return;
        try {
            await api.delete(`/api/material-source/products/${prodId}`);
            await fetchOverview();
        } catch (err) {
            alert(err.response?.data?.msg || 'Failed to delete product');
        }
    };

    const handleDeleteCategory = async (catObj, e) => {
        e.stopPropagation();
        if (!catObj._id) return;
        if (!window.confirm(`Delete category "${catObj.name}" and ALL its products?`)) return;
        try {
            await api.delete(`/api/material-source/categories/${catObj._id}`);
            if (selectedCategory === catObj.name) {
                setSelectedCategory(null);
                setSelectedBrand(null);
            }
            await fetchOverview();
        } catch (err) {
            alert(err.response?.data?.msg || 'Only Admins can delete categories');
        }
    };

    const handleAddToQuotation = (prod) => {
        const basePath = user?.role === 'admin' ? '/admin/quotations' : '/employee/quotations';
        navigate(basePath, { state: { prefillProduct: prod } });
    };

    // Reorder Level 1 Main Category Cards (optimistic UI + persist to DB)
    const reorderCategories = async (sourceName, targetName) => {
        if (!sourceName || !targetName || sourceName === targetName) return;
        const fromIdx = categories.findIndex(c => c.name === sourceName);
        const toIdx = categories.findIndex(c => c.name === targetName);
        if (fromIdx === -1 || toIdx === -1) return;

        const next = [...categories];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        setCategories(next);

        try {
            await api.put('/api/material-source/categories/reorder', {
                orderedNames: next.map(c => c.name)
            });
        } catch (err) {
            console.error('Failed to save category order:', err);
        }
    };

    // Reorder Level 2 Brand / Company Sub-Cards inside active Category
    const reorderBrands = async (sourceBrand, targetBrand) => {
        if (!selectedCategory || !sourceBrand || !targetBrand || sourceBrand === targetBrand) return;
        const catIdx = categories.findIndex(c => c.name.toLowerCase() === selectedCategory.toLowerCase());
        if (catIdx === -1) return;

        const currentBrands = [...(categories[catIdx].brands || [])];
        const fromIdx = currentBrands.findIndex(b => b.name === sourceBrand);
        const toIdx = currentBrands.findIndex(b => b.name === targetBrand);
        if (fromIdx === -1 || toIdx === -1) return;

        const [moved] = currentBrands.splice(fromIdx, 1);
        currentBrands.splice(toIdx, 0, moved);

        const nextCategories = categories.map((c, idx) =>
            idx === catIdx ? { ...c, brands: currentBrands } : c
        );
        setCategories(nextCategories);

        try {
            await api.put('/api/material-source/categories/brands/reorder', {
                categoryName: selectedCategory,
                orderedBrands: currentBrands.map(b => b.name)
            });
        } catch (err) {
            console.error('Failed to save brand order:', err);
        }
    };

    // Mobile Touch Drag Handlers for Grip Handles
    const handleTouchDragStart = (type, name, e) => {
        if (searchTerm.trim()) return;
        e.stopPropagation();
        touchDragRef.current = { type, source: name, target: name };
        if (type === 'category') {
            setDraggedCategory(name);
            setDragOverCategory(name);
        } else {
            setDraggedBrand(name);
            setDragOverBrand(name);
        }
    };

    const handleTouchDragMove = (e) => {
        if (!touchDragRef.current.type || !e.touches?.[0]) return;
        const touch = e.touches[0];
        const el = document.elementFromPoint(touch.clientX, touch.clientY);
        if (!el) return;
        if (touchDragRef.current.type === 'category') {
            const card = el.closest('[data-cat-card]');
            const targetName = card?.getAttribute('data-cat-card');
            if (targetName && targetName !== touchDragRef.current.target) {
                touchDragRef.current.target = targetName;
                setDragOverCategory(targetName);
            }
        } else {
            const card = el.closest('[data-brand-card]');
            const targetName = card?.getAttribute('data-brand-card');
            if (targetName && targetName !== touchDragRef.current.target) {
                touchDragRef.current.target = targetName;
                setDragOverBrand(targetName);
            }
        }
    };

    const handleTouchDragEnd = () => {
        const { type, source, target } = touchDragRef.current;
        if (type && source && target && source !== target) {
            justDraggedRef.current = true;
            setTimeout(() => { justDraggedRef.current = false; }, 180);
            if (type === 'category') reorderCategories(source, target);
            else reorderBrands(source, target);
        }
        touchDragRef.current = { type: null, source: null, target: null };
        setDraggedCategory(null);
        setDragOverCategory(null);
        setDraggedBrand(null);
        setDragOverBrand(null);
    };

    // Active Category object
    const activeCategoryObj = useMemo(() => {
        if (!selectedCategory) return null;
        return categories.find(c => c.name.toLowerCase() === selectedCategory.toLowerCase()) || null;
    }, [categories, selectedCategory]);

    // Existing Dealer Names for quick autocomplete suggestions
    const knownDealers = useMemo(() => {
        const set = new Set();
        products.forEach(p => {
            if (p.dealerName?.trim()) set.add(p.dealerName.trim());
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [products]);

    // Filtered Categories on Level 1
    const filteredCategories = useMemo(() => {
        if (!searchTerm.trim()) return categories;
        const q = searchTerm.toLowerCase();
        return categories.filter(cat =>
            cat.name.toLowerCase().includes(q) ||
            cat.brands.some(b => b.name.toLowerCase().includes(q)) ||
            products.some(p =>
                p.category?.toLowerCase() === cat.name.toLowerCase() &&
                (p.name?.toLowerCase().includes(q) ||
                    p.modelNo?.toLowerCase().includes(q) ||
                    p.brand?.toLowerCase().includes(q) ||
                    p.dealerName?.toLowerCase().includes(q))
            )
        );
    }, [categories, products, searchTerm]);

    // Products shown inside Level 2 (Category view, filtered by Brand if selected)
    const activeCategoryProducts = useMemo(() => {
        if (!selectedCategory) return [];
        let list = products.filter(p => (p.category || '').toLowerCase() === selectedCategory.toLowerCase());
        if (selectedBrand && selectedBrand !== 'ALL') {
            list = list.filter(p => (p.brand || '').toLowerCase() === selectedBrand.toLowerCase());
        }
        if (searchTerm.trim()) {
            const q = searchTerm.toLowerCase();
            list = list.filter(p =>
                p.name?.toLowerCase().includes(q) ||
                p.modelNo?.toLowerCase().includes(q) ||
                p.brand?.toLowerCase().includes(q) ||
                p.dealerName?.toLowerCase().includes(q)
            );
        }
        return list;
    }, [products, selectedCategory, selectedBrand, searchTerm]);

    // Global product matches when searching on Level 1
    const globalSearchProducts = useMemo(() => {
        if (selectedCategory || !searchTerm.trim()) return [];
        const q = searchTerm.toLowerCase();
        return products.filter(p =>
            p.name?.toLowerCase().includes(q) ||
            p.modelNo?.toLowerCase().includes(q) ||
            p.brand?.toLowerCase().includes(q) ||
            p.category?.toLowerCase().includes(q) ||
            p.dealerName?.toLowerCase().includes(q)
        );
    }, [products, selectedCategory, searchTerm]);

    const formatCurrency = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Top Toolbar: Breadcrumbs + Search + Actions */}
            <div className="glass-card p-4 sm:p-5 border border-white/10 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Breadcrumb Navigation */}
                    <div className="flex items-center gap-2 flex-wrap">
                        {selectedCategory && (
                            <button
                                onClick={() => {
                                    if (selectedBrand) setSelectedBrand(null);
                                    else setSelectedCategory(null);
                                }}
                                className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors mr-1"
                                title="Go back"
                            >
                                <ArrowLeft size={16} />
                            </button>
                        )}
                        <button
                            onClick={() => { setSelectedCategory(null); setSelectedBrand(null); }}
                            className={`text-sm font-black uppercase tracking-wider px-3 py-1.5 rounded-xl transition-colors ${
                                !selectedCategory ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            Material Source
                        </button>
                        {selectedCategory && (
                            <>
                                <ChevronRight size={16} className="text-slate-600" />
                                <button
                                    onClick={() => setSelectedBrand(null)}
                                    className="text-sm font-black uppercase tracking-wider px-3 py-1.5 rounded-xl transition-colors flex items-center gap-2 border"
                                    style={{
                                        backgroundColor: !selectedBrand ? `${activeCategoryObj?.color || '#06b6d4'}26` : 'rgba(255,255,255,0.04)',
                                        borderColor: !selectedBrand ? `${activeCategoryObj?.color || '#06b6d4'}55` : 'rgba(255,255,255,0.1)',
                                        color: !selectedBrand ? (activeCategoryObj?.color || '#67e8f9') : '#e2e8f0'
                                    }}
                                >
                                    <MaterialCategoryIcon
                                        iconId={activeCategoryObj?.icon}
                                        categoryName={selectedCategory}
                                        size={15}
                                    />
                                    <span>{selectedCategory}</span>
                                </button>
                            </>
                        )}
                        {selectedBrand && selectedBrand !== 'ALL' && (
                            <>
                                <ChevronRight size={16} className="text-slate-600" />
                                <span className="text-sm font-black uppercase tracking-wider px-3 py-1.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/30">
                                    {selectedBrand}
                                </span>
                            </>
                        )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        {!selectedCategory ? (
                            <>
                                <button
                                    onClick={openCreateCategoryModal}
                                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white flex items-center gap-2 transition-all"
                                >
                                    <FolderPlus size={15} className="text-cyan-400" />
                                    <span>Add Category</span>
                                </button>
                                <button
                                    onClick={() => openAddProductModal()}
                                    className="glass-button px-5 py-2.5 text-xs font-bold flex items-center gap-2"
                                >
                                    <Plus size={15} />
                                    <span>Add Product</span>
                                </button>
                            </>
                        ) : (
                            <>
                                {activeCategoryObj && (
                                    <button
                                        onClick={(e) => openEditCategoryModal(activeCategoryObj, e)}
                                        className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 hover:text-white flex items-center gap-1.5 transition-all"
                                        title="Edit Category Name, Color & Icon"
                                    >
                                        <Edit3 size={14} className="text-amber-300" />
                                        <span>Edit Card</span>
                                    </button>
                                )}
                                <button
                                    onClick={() => {
                                        setBrandForm({ categoryName: selectedCategory, brandName: '', notes: '' });
                                        setIsBrandModalOpen(true);
                                    }}
                                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-white flex items-center gap-2 transition-all"
                                >
                                    <Building2 size={15} className="text-purple-400" />
                                    <span>Add Brand / Company</span>
                                </button>
                                <button
                                    onClick={() => openAddProductModal(selectedCategory, selectedBrand)}
                                    className="glass-button px-5 py-2.5 text-xs font-bold flex items-center gap-2"
                                >
                                    <Plus size={15} />
                                    <span>Add {selectedBrand && selectedBrand !== 'ALL' ? selectedBrand : selectedCategory} Product</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* Search Box */}
                <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4 pointer-events-none" />
                    <input
                        type="text"
                        placeholder={selectedCategory
                            ? `Search ${selectedCategory} products by name, model no, company, or dealer...`
                            : 'Search Material Source categories, brands, products, model no, or dealer name...'}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="glass-input w-full pl-11 pr-9 py-2.5 text-xs sm:text-sm font-medium placeholder-slate-500"
                    />
                    {searchTerm && (
                        <button
                            onClick={() => setSearchTerm('')}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>

            {/* Loading State */}
            {loading ? (
                <div className="glass-card py-24 flex flex-col items-center justify-center gap-3">
                    <div className="w-9 h-9 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading Material Source...</span>
                </div>
            ) : !selectedCategory ? (
                /* =============================================================
                   LEVEL 1: MAIN CATEGORY CARDS (Firewall, Switches, Routers...)
                   ============================================================= */
                <div className="space-y-6">
                    {filteredCategories.length === 0 ? (
                        <div className="glass-card p-10 text-center border border-dashed border-white/15 space-y-5">
                            <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-cyan-400 mx-auto">
                                <Layers size={30} />
                            </div>
                            <div className="space-y-1.5">
                                <h3 className="text-lg font-black text-white">No Material Categories Yet</h3>
                                <p className="text-xs text-slate-400 max-w-md mx-auto">
                                    Create category-wise Material Source cards (e.g. Firewall with SonicWall, Fortinet, Sophos sub-cards) and manage Proper Name, Model No, Price & Selling Price.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                                <button
                                    onClick={() => handleQuickSetupCategory('Firewall', ['SonicWall', 'Fortinet', 'Sophos'], 'Enterprise Network Firewalls & Security Appliances')}
                                    className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 transition-all"
                                >
                                    <Sparkles size={13} /> Quick Create: Firewall (SonicWall, Fortinet, Sophos)
                                </button>
                                <button
                                    onClick={() => handleQuickSetupCategory('Switch', ['Cisco', 'Aruba', 'D-Link', 'TP-Link'], 'Managed & Unmanaged Network Switches')}
                                    className="px-4 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 text-xs font-bold flex items-center gap-1.5 transition-all"
                                >
                                    <Sparkles size={13} /> Quick Create: Switch
                                </button>
                                <button
                                    onClick={openCreateCategoryModal}
                                    className="glass-button px-5 py-2 text-xs font-bold flex items-center gap-1.5"
                                >
                                    <Plus size={14} /> Custom Category
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {!searchTerm.trim() && filteredCategories.length > 1 && (
                                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                                    <span className="flex items-center gap-1.5 font-semibold">
                                        <GripVertical size={13} className="text-cyan-400" />
                                        Drag and drop cards to arrange their position
                                    </span>
                                </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                                {filteredCategories.map(cat => {
                                    const canDrag = !searchTerm.trim();
                                    const isDragging = draggedCategory === cat.name;
                                    const isDragOver = dragOverCategory === cat.name && draggedCategory && draggedCategory !== cat.name;
                                    const cardColor = cat.color || '#06b6d4';
                                    return (
                                        <div
                                            key={cat.name}
                                            data-cat-card={cat.name}
                                            draggable={canDrag}
                                            onDragStart={(e) => {
                                                if (!canDrag) return;
                                                setDraggedCategory(cat.name);
                                                e.dataTransfer.effectAllowed = 'move';
                                                e.dataTransfer.setData('text/plain', cat.name);
                                            }}
                                            onDragOver={(e) => {
                                                if (!canDrag || !draggedCategory) return;
                                                e.preventDefault();
                                                e.dataTransfer.dropEffect = 'move';
                                                if (dragOverCategory !== cat.name) setDragOverCategory(cat.name);
                                            }}
                                            onDragLeave={() => {
                                                if (dragOverCategory === cat.name) setDragOverCategory(null);
                                            }}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                const src = draggedCategory || e.dataTransfer.getData('text/plain');
                                                if (src && src !== cat.name) {
                                                    justDraggedRef.current = true;
                                                    setTimeout(() => { justDraggedRef.current = false; }, 180);
                                                    reorderCategories(src, cat.name);
                                                }
                                                setDraggedCategory(null);
                                                setDragOverCategory(null);
                                            }}
                                            onDragEnd={() => {
                                                setDraggedCategory(null);
                                                setDragOverCategory(null);
                                            }}
                                            onClick={() => {
                                                if (justDraggedRef.current) return;
                                                setSelectedCategory(cat.name);
                                                setSelectedBrand(null);
                                            }}
                                            style={{
                                                borderColor: isDragOver ? '#22d3ee' : `${cardColor}38`,
                                                background: isDragOver
                                                    ? undefined
                                                    : `linear-gradient(145deg, ${cardColor}14 0%, rgba(15, 23, 42, 0.72) 55%, rgba(8, 13, 28, 0.85) 100%)`
                                            }}
                                            className={`glass-card glass-card-hover p-6 relative overflow-hidden group cursor-pointer border flex flex-col justify-between transition-all duration-200 ${
                                                isDragOver
                                                    ? 'border-cyan-400 ring-2 ring-cyan-400/60 scale-[1.02] bg-cyan-500/10'
                                                    : isDragging
                                                    ? 'opacity-50 scale-[0.98]'
                                                    : ''
                                            }`}
                                        >
                                            <div
                                                className="absolute top-0 right-0 w-36 h-36 blur-2xl -translate-y-1/2 translate-x-1/3 pointer-events-none rounded-full"
                                                style={{ backgroundColor: `${cardColor}28` }}
                                            />

                                            <div className="space-y-4">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        {canDrag && (
                                                            <div
                                                                onClick={(e) => e.stopPropagation()}
                                                                onTouchStart={(e) => handleTouchDragStart('category', cat.name, e)}
                                                                onTouchMove={handleTouchDragMove}
                                                                onTouchEnd={handleTouchDragEnd}
                                                                title="Drag to move card"
                                                                style={{ touchAction: 'none' }}
                                                                className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-cyan-300 hover:bg-white/10 cursor-grab active:cursor-grabbing shrink-0 transition-colors"
                                                            >
                                                                <GripVertical size={16} />
                                                            </div>
                                                        )}
                                                        <div
                                                            className="w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-lg"
                                                            style={{
                                                                backgroundColor: `${cardColor}22`,
                                                                borderColor: `${cardColor}55`,
                                                                color: cardColor
                                                            }}
                                                        >
                                                            <MaterialCategoryIcon iconId={cat.icon} categoryName={cat.name} size={23} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <h3 className="text-lg font-black text-white tracking-tight truncate transition-colors">
                                                                {cat.name}
                                                            </h3>
                                                            <span className="text-xs font-semibold text-slate-400">
                                                                {cat.brands.length} {cat.brands.length === 1 ? 'Company' : 'Companies'} • {cat.productCount} Products
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => openEditCategoryModal(cat, e)}
                                                            className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
                                                            title="Edit Card Name, Color & Icon"
                                                        >
                                                            <Edit3 size={14} />
                                                        </button>
                                                        {user?.role === 'admin' && cat._id && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleDeleteCategory(cat, e)}
                                                                className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                                                title="Delete Category"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {cat.description && (
                                                    <p className="text-xs text-slate-400 line-clamp-2">{cat.description}</p>
                                                )}

                                                {/* Sub-Card Brand Preview Tags */}
                                                <div className="space-y-1.5">
                                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                                                        Company Sub-Cards:
                                                    </span>
                                                    {cat.brands.length > 0 ? (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {cat.brands.map(b => (
                                                                <span
                                                                    key={b.name}
                                                                    className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-[11px] font-bold text-slate-200 flex items-center gap-1.5"
                                                                >
                                                                    <span>{b.name}</span>
                                                                    <span className="text-[10px] font-mono" style={{ color: cardColor }}>({b.productCount})</span>
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-slate-500 italic">No company brands added yet</span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between text-xs">
                                                <span className="text-slate-400">Click to open {cat.name}</span>
                                                <span
                                                    className="font-bold flex items-center gap-1 group-hover:translate-x-1 transition-transform"
                                                    style={{ color: cardColor }}
                                                >
                                                    View List <ChevronRight size={14} />
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Matching Products Quick Results if Searching on Top Level */}
                    {globalSearchProducts.length > 0 && (
                        <div className="glass-card p-5 border border-cyan-500/20 space-y-4">
                            <h3 className="text-sm font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                                <Search size={15} /> Matching Products ({globalSearchProducts.length})
                            </h3>
                            <div className="overflow-x-auto custom-scrollbar">
                                <table className="w-full min-w-[760px] text-left text-xs">
                                    <thead className="border-b border-white/10 text-slate-400 uppercase text-[10px]">
                                        <tr>
                                            <th className="py-2.5 px-3 whitespace-nowrap">Product Name</th>
                                            <th className="py-2.5 px-3 whitespace-nowrap">Category / Brand</th>
                                            <th className="py-2.5 px-3 whitespace-nowrap">Model No</th>
                                            <th className="py-2.5 px-3 whitespace-nowrap">Dealer Name</th>
                                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Price</th>
                                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Selling Price</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {globalSearchProducts.map(p => (
                                            <tr
                                                key={p._id}
                                                onClick={() => { setSelectedCategory(p.category); setSelectedBrand(p.brand); setSearchTerm(''); }}
                                                className="hover:bg-white/5 cursor-pointer"
                                            >
                                                <td className="py-2.5 px-3 font-bold text-white max-w-[230px]">
                                                    <div className="truncate" title={p.name}>{p.name}</div>
                                                </td>
                                                <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{p.category} • <span className="text-cyan-300">{p.brand}</span></td>
                                                <td className="py-2.5 px-3 font-mono text-indigo-300 whitespace-nowrap">{p.modelNo}</td>
                                                <td className="py-2.5 px-3 text-amber-300 font-semibold whitespace-nowrap">{p.dealerName || '—'}</td>
                                                <td className="py-2.5 px-3 font-mono text-slate-300 text-right whitespace-nowrap">{formatCurrency(p.price)}</td>
                                                <td className="py-2.5 px-3 font-mono font-bold text-emerald-400 text-right whitespace-nowrap">{formatCurrency(p.sellingPrice)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                /* =============================================================
                   LEVEL 2 & 3: BRAND SUB-CARDS + CATEGORY/BRAND PRODUCT LIST
                   ============================================================= */
                <div className="space-y-6">
                    {/* Sub-Card Grid: Companies / Brands under this Category (e.g. SonicWall, Fortinet, Sophos) */}
                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
                                {selectedCategory} Companies / Brands Sub-Cards
                            </h3>
                            <span className="text-xs text-slate-400">
                                Select a company card to filter or view full {selectedCategory} list below
                            </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                            {/* "All" Card for complete category product list */}
                            <div
                                onClick={() => setSelectedBrand(null)}
                                className={`glass-card p-4 cursor-pointer transition-all border ${
                                    !selectedBrand
                                        ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/15'
                                        : 'border-white/10 hover:border-white/25'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-white/10 flex items-center justify-center text-cyan-300">
                                        <Layers size={16} />
                                    </div>
                                    <span className="text-xs font-mono font-bold text-cyan-300">
                                        {activeCategoryObj?.productCount || 0}
                                    </span>
                                </div>
                                <div className="font-black text-sm text-white truncate">All {selectedCategory}</div>
                                <div className="text-[10px] text-slate-400 mt-0.5">Complete list</div>
                            </div>

                            {/* Individual Brand / Company Cards (Draggable & Droppable) */}
                            {(activeCategoryObj?.brands || []).map(brand => {
                                const isActive = selectedBrand?.toLowerCase() === brand.name.toLowerCase();
                                const isDragging = draggedBrand === brand.name;
                                const isDragOver = dragOverBrand === brand.name && draggedBrand && draggedBrand !== brand.name;
                                return (
                                    <div
                                        key={brand.name}
                                        data-brand-card={brand.name}
                                        draggable
                                        onDragStart={(e) => {
                                            setDraggedBrand(brand.name);
                                            e.dataTransfer.effectAllowed = 'move';
                                            e.dataTransfer.setData('text/plain', brand.name);
                                        }}
                                        onDragOver={(e) => {
                                            if (!draggedBrand) return;
                                            e.preventDefault();
                                            e.dataTransfer.dropEffect = 'move';
                                            if (dragOverBrand !== brand.name) setDragOverBrand(brand.name);
                                        }}
                                        onDragLeave={() => {
                                            if (dragOverBrand === brand.name) setDragOverBrand(null);
                                        }}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            const src = draggedBrand || e.dataTransfer.getData('text/plain');
                                            if (src && src !== brand.name) {
                                                justDraggedRef.current = true;
                                                setTimeout(() => { justDraggedRef.current = false; }, 180);
                                                reorderBrands(src, brand.name);
                                            }
                                            setDraggedBrand(null);
                                            setDragOverBrand(null);
                                        }}
                                        onDragEnd={() => {
                                            setDraggedBrand(null);
                                            setDragOverBrand(null);
                                        }}
                                        onClick={() => {
                                            if (justDraggedRef.current) return;
                                            setSelectedBrand(brand.name);
                                        }}
                                        className={`glass-card p-4 cursor-pointer transition-all border ${
                                            isDragOver
                                                ? 'border-cyan-400 ring-2 ring-cyan-400/60 scale-[1.03] bg-cyan-500/10'
                                                : isDragging
                                                ? 'opacity-50 scale-[0.96] border-purple-400/60'
                                                : isActive
                                                ? 'border-purple-400 bg-purple-500/15 shadow-lg shadow-purple-500/20'
                                                : 'border-white/10 hover:border-purple-400/40'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-2 gap-1">
                                            <div className="flex items-center gap-1.5">
                                                <div
                                                    onClick={(e) => e.stopPropagation()}
                                                    onTouchStart={(e) => handleTouchDragStart('brand', brand.name, e)}
                                                    onTouchMove={handleTouchDragMove}
                                                    onTouchEnd={handleTouchDragEnd}
                                                    title="Drag to move company card"
                                                    style={{ touchAction: 'none' }}
                                                    className="p-1 -ml-1 rounded text-slate-500 hover:text-cyan-300 cursor-grab active:cursor-grabbing"
                                                >
                                                    <GripVertical size={14} />
                                                </div>
                                                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-500/25 to-indigo-500/20 border border-white/15 flex items-center justify-center font-black text-xs text-purple-200">
                                                    {brand.name.substring(0, 2).toUpperCase()}
                                                </div>
                                            </div>
                                            <span className="text-xs font-mono font-bold text-emerald-400">
                                                {brand.productCount} Items
                                            </span>
                                        </div>
                                        <div className="font-black text-sm text-white truncate" title={brand.name}>{brand.name}</div>
                                        <div className="text-[10px] text-slate-400 mt-0.5 truncate">{selectedCategory} Vendor</div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Product Catalog Table / Cards for Selected Category (+ Optional Brand Filter) */}
                    <div className="glass-card border border-white/10 overflow-hidden">
                        <div className="px-5 py-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/[0.02]">
                            <div>
                                <h3 className="text-base font-black text-white flex items-center gap-2">
                                    <Package size={18} className="text-cyan-400" />
                                    {selectedBrand ? `${selectedBrand} ${selectedCategory} Products` : `All ${selectedCategory} Products`}
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Showing {activeCategoryProducts.length} {activeCategoryProducts.length === 1 ? 'product' : 'products'} with Proper Name, Model No, Dealer Name, Price &amp; Selling Price
                                </p>
                            </div>
                            <button
                                onClick={() => openAddProductModal(selectedCategory, selectedBrand)}
                                className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
                            >
                                <Plus size={14} /> Add Product
                            </button>
                        </div>

                        {activeCategoryProducts.length === 0 ? (
                            <div className="py-16 text-center space-y-3 p-6">
                                <Cpu size={40} className="text-slate-600 mx-auto" />
                                <h4 className="text-sm font-bold text-white">
                                    No Products Found {selectedBrand ? `under ${selectedBrand}` : `in ${selectedCategory}`}
                                </h4>
                                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                                    Add your first product with Proper Name, Model No, Purchase Price, and Selling Price.
                                </p>
                                <button
                                    onClick={() => openAddProductModal(selectedCategory, selectedBrand)}
                                    className="glass-button px-5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 mt-2"
                                >
                                    <Plus size={14} /> Add {selectedBrand || selectedCategory} Product
                                </button>
                            </div>
                        ) : (
                            <>
                                {/* Desktop / Tablet Table */}
                                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                                    <table className="w-full min-w-[920px] text-left border-collapse">
                                        <thead className="bg-white/[0.03] border-b border-white/10 text-[11px] font-black uppercase tracking-wider text-slate-400">
                                            <tr>
                                                <th className="py-3.5 px-4 w-[240px] max-w-[240px] whitespace-nowrap">Proper Name</th>
                                                <th className="py-3.5 px-3 whitespace-nowrap">Brand</th>
                                                <th className="py-3.5 px-3 whitespace-nowrap">Model No</th>
                                                <th className="py-3.5 px-3 whitespace-nowrap">Dealer</th>
                                                <th className="py-3.5 px-3 text-right whitespace-nowrap">Price</th>
                                                <th className="py-3.5 px-3 text-right whitespace-nowrap">Selling Price</th>
                                                <th className="py-3.5 px-3 text-right whitespace-nowrap">Margin</th>
                                                <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/[0.06] text-sm">
                                            {activeCategoryProducts.map(prod => {
                                                const profit = (prod.sellingPrice || 0) - (prod.price || 0);
                                                const marginPct = prod.sellingPrice > 0
                                                    ? ((profit / prod.sellingPrice) * 100).toFixed(1)
                                                    : '0.0';
                                                const isExpanded = expandedDescId === prod._id;

                                                return (
                                                    <tr key={prod._id} className="hover:bg-white/[0.03] transition-colors align-middle">
                                                        <td className="py-3.5 px-4 w-[240px] max-w-[240px]">
                                                            <div className="font-bold text-white text-[13px] truncate" title={prod.name}>
                                                                {prod.name}
                                                            </div>
                                                            {prod.description && (
                                                                <div
                                                                    onClick={() => setExpandedDescId(isExpanded ? null : prod._id)}
                                                                    title={prod.description}
                                                                    className={`text-[11px] text-slate-400 mt-0.5 cursor-pointer hover:text-slate-200 transition-colors ${
                                                                        isExpanded ? 'whitespace-normal leading-relaxed' : 'truncate max-w-[215px]'
                                                                    }`}
                                                                >
                                                                    {prod.description}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-3.5 px-3 whitespace-nowrap">
                                                            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-300 border border-purple-500/25 text-xs font-bold inline-block whitespace-nowrap">
                                                                {prod.brand}
                                                            </span>
                                                        </td>
                                                        <td className="py-3.5 px-3 font-mono text-xs font-bold text-cyan-300 whitespace-nowrap">
                                                            {prod.modelNo}
                                                        </td>
                                                        <td className="py-3.5 px-3 whitespace-nowrap">
                                                            {prod.dealerName ? (
                                                                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/25 text-xs font-bold inline-block whitespace-nowrap">
                                                                    {prod.dealerName}
                                                                </span>
                                                            ) : (
                                                                <span className="text-xs text-slate-500">—</span>
                                                            )}
                                                        </td>
                                                        <td className="py-3.5 px-3 font-mono text-[13px] text-slate-300 font-semibold text-right whitespace-nowrap">
                                                            {formatCurrency(prod.price)}
                                                        </td>
                                                        <td className="py-3.5 px-3 font-mono text-emerald-400 font-black text-sm text-right whitespace-nowrap">
                                                            {formatCurrency(prod.sellingPrice)}
                                                        </td>
                                                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                                                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold inline-block whitespace-nowrap ${
                                                                profit >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                                                            }`}>
                                                                {profit >= 0 ? '+' : ''}{formatCurrency(profit)} ({marginPct}%)
                                                            </span>
                                                        </td>
                                                        <td className="py-3.5 px-4 whitespace-nowrap">
                                                            <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleAddToQuotation(prod)}
                                                                    className="px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/25 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                                                    title="Create Quotation with this product"
                                                                >
                                                                    <FileSpreadsheet size={13} /> Quote
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditProductModal(prod)}
                                                                    className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-amber-300 transition-colors shrink-0"
                                                                    title="Edit Product"
                                                                >
                                                                    <Edit3 size={14} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteProduct(prod._id)}
                                                                    className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 transition-colors shrink-0"
                                                                    title="Delete Product"
                                                                >
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile Cards View */}
                                <div className="md:hidden divide-y divide-white/10">
                                    {activeCategoryProducts.map(prod => (
                                        <div key={prod._id} className="p-4 space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 text-[10px] font-bold">
                                                        {prod.brand}
                                                    </span>
                                                    <h4 className="font-bold text-white text-sm mt-1">{prod.name}</h4>
                                                    <p className="text-xs font-mono text-cyan-300 mt-0.5">Model: {prod.modelNo}</p>
                                                    {prod.dealerName && (
                                                        <p className="text-xs text-amber-300 font-semibold mt-1">
                                                            Dealer: {prod.dealerName}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <button onClick={() => openEditProductModal(prod)} className="p-2 rounded-lg bg-white/5 text-slate-300">
                                                        <Edit3 size={14} />
                                                    </button>
                                                    <button onClick={() => handleDeleteProduct(prod._id)} className="p-2 rounded-lg bg-rose-500/10 text-rose-400">
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                                                    <span className="text-[10px] text-slate-400 block">Price</span>
                                                    <span className="font-mono font-bold text-slate-200">{formatCurrency(prod.price)}</span>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                                                    <span className="text-[10px] text-slate-400 block">Selling Price</span>
                                                    <span className="font-mono font-black text-emerald-400">{formatCurrency(prod.sellingPrice)}</span>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => handleAddToQuotation(prod)}
                                                className="w-full py-2 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 text-xs font-bold flex items-center justify-center gap-1.5"
                                            >
                                                <FileSpreadsheet size={13} /> Use in Quotation
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Modal: Add / Edit Main Category Card (Name + Color + 1,700+ Icons) */}
            <Modal
                isOpen={isCategoryModalOpen}
                onClose={() => { setIsCategoryModalOpen(false); setEditingCategoryTarget(null); }}
                title={editingCategoryTarget ? `Edit Card: ${editingCategoryTarget.originalName}` : 'Add Material Category'}
            >
                <form onSubmit={handleSaveCategory} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Main Card Name *</label>
                        <input
                            required
                            type="text"
                            placeholder="e.g. Firewall, Access Point, Switch, Face Access, CCTV Camera, OS..."
                            value={categoryForm.name}
                            onChange={e => setCategoryForm({ ...categoryForm, name: e.target.value })}
                            className="glass-input w-full py-2.5 px-3 text-sm"
                        />
                    </div>
                    {!editingCategoryTarget && (
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">
                                Company / Brand Sub-Cards (comma separated)
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. SonicWall, Fortinet, Sophos"
                                value={categoryForm.initialBrands}
                                onChange={e => setCategoryForm({ ...categoryForm, initialBrands: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                        </div>
                    )}
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Description (Optional)</label>
                        <textarea
                            rows={2}
                            placeholder="Short description for this category..."
                            value={categoryForm.description}
                            onChange={e => setCategoryForm({ ...categoryForm, description: e.target.value })}
                            className="glass-input w-full p-3 text-sm resize-none"
                        />
                    </div>

                    {/* Color Palette + 1,700+ Searchable IT / OS / Hardware Icons */}
                    <CategoryAppearancePicker
                        icon={categoryForm.icon}
                        color={categoryForm.color}
                        previewName={categoryForm.name}
                        onChangeIcon={(nextIcon) => setCategoryForm(prev => ({ ...prev, icon: nextIcon }))}
                        onChangeColor={(nextColor) => setCategoryForm(prev => ({ ...prev, color: nextColor }))}
                    />

                    <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
                        <button
                            type="button"
                            onClick={() => { setIsCategoryModalOpen(false); setEditingCategoryTarget(null); }}
                            className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                        >
                            Cancel
                        </button>
                        <button type="submit" disabled={saving} className="glass-button px-5 py-2.5 text-xs font-bold">
                            {saving ? 'Saving...' : editingCategoryTarget ? 'Save Changes' : 'Create Category'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Add Brand / Company Sub-Card */}
            <Modal isOpen={isBrandModalOpen} onClose={() => setIsBrandModalOpen(false)} title={`Add Company / Brand to ${brandForm.categoryName || selectedCategory}`}>
                <form onSubmit={handleCreateBrand} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Brand / Company Name *</label>
                        <input
                            required
                            type="text"
                            placeholder="e.g. SonicWall, Fortinet, Sophos, Cisco"
                            value={brandForm.brandName}
                            onChange={e => setBrandForm({ ...brandForm, brandName: e.target.value })}
                            className="glass-input w-full py-2.5 px-3 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Notes (Optional)</label>
                        <input
                            type="text"
                            placeholder="Partner tier or notes..."
                            value={brandForm.notes}
                            onChange={e => setBrandForm({ ...brandForm, notes: e.target.value })}
                            className="glass-input w-full py-2.5 px-3 text-sm"
                        />
                    </div>
                    <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
                        <button type="button" onClick={() => setIsBrandModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white">
                            Cancel
                        </button>
                        <button type="submit" disabled={saving} className="glass-button px-5 py-2.5 text-xs font-bold">
                            {saving ? 'Adding...' : 'Add Brand Card'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Add / Edit Material Product */}
            <Modal
                isOpen={isProductModalOpen}
                onClose={() => setIsProductModalOpen(false)}
                title={editingProductId ? 'Edit Material Product' : 'Add Material Product'}
            >
                <form onSubmit={handleSaveProduct} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Category *</label>
                            <input
                                required
                                list="ms-categories-list"
                                placeholder="e.g. Firewall"
                                value={productForm.category}
                                onChange={e => setProductForm({ ...productForm, category: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                            <datalist id="ms-categories-list">
                                {categories.map(c => <option key={c.name} value={c.name} />)}
                            </datalist>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Company / Brand *</label>
                            <input
                                required
                                list="ms-brands-list"
                                placeholder="e.g. SonicWall"
                                value={productForm.brand}
                                onChange={e => setProductForm({ ...productForm, brand: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                            <datalist id="ms-brands-list">
                                {(categories.find(c => c.name.toLowerCase() === productForm.category?.toLowerCase())?.brands || []).map(b => (
                                    <option key={b.name} value={b.name} />
                                ))}
                            </datalist>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Proper Name *</label>
                            <input
                                required
                                type="text"
                                placeholder="e.g. SonicWall TZ270 TotalSecure"
                                value={productForm.name}
                                onChange={e => setProductForm({ ...productForm, name: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Model No *</label>
                            <input
                                required
                                type="text"
                                placeholder="e.g. 02-SSC-2821"
                                value={productForm.modelNo}
                                onChange={e => setProductForm({ ...productForm, modelNo: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm font-mono"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-amber-300 uppercase mb-1.5">Dealer / Distributor Name (Price Source)</label>
                        <input
                            type="text"
                            list="ms-dealers-list"
                            placeholder="e.g. Ingram Micro, Redington, Savex, Local Dealer Name..."
                            value={productForm.dealerName}
                            onChange={e => setProductForm({ ...productForm, dealerName: e.target.value })}
                            className="glass-input w-full py-2.5 px-3 text-sm"
                        />
                        <datalist id="ms-dealers-list">
                            {knownDealers.map(d => <option key={d} value={d} />)}
                        </datalist>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Price (₹) *</label>
                            <input
                                required
                                type="number"
                                min="0"
                                step="any"
                                placeholder="0"
                                value={productForm.price}
                                onChange={e => setProductForm({ ...productForm, price: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Selling Price (₹) *</label>
                            <input
                                required
                                type="number"
                                min="0"
                                step="any"
                                placeholder="0"
                                value={productForm.sellingPrice}
                                onChange={e => setProductForm({ ...productForm, sellingPrice: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm font-mono text-emerald-300"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Unit</label>
                            <input
                                type="text"
                                placeholder="Unit / Pcs / Box"
                                value={productForm.unit}
                                onChange={e => setProductForm({ ...productForm, unit: e.target.value })}
                                className="glass-input w-full py-2.5 px-3 text-sm"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Specifications / Description</label>
                        <textarea
                            rows={2}
                            placeholder="Optional specs, throughput, license duration..."
                            value={productForm.description}
                            onChange={e => setProductForm({ ...productForm, description: e.target.value })}
                            className="glass-input w-full p-3 text-sm resize-y"
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
                        <button type="button" onClick={() => setIsProductModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white">
                            Cancel
                        </button>
                        <button type="submit" disabled={saving} className="glass-button px-6 py-2.5 text-xs font-bold">
                            {saving ? 'Saving...' : editingProductId ? 'Update Product' : 'Save Product'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default MaterialSourcePanel;
