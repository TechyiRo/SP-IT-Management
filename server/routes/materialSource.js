const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const MaterialCategory = require('../models/MaterialCategory');
const MaterialProduct = require('../models/MaterialProduct');

// @route   GET /api/material-source/overview
// @desc    Get all categories with brand summaries & product counts, plus all products
// @access  Private
router.get('/overview', auth, async (req, res) => {
    try {
        const [categories, products] = await Promise.all([
            MaterialCategory.find().sort({ order: 1, name: 1 }).lean(),
            MaterialProduct.find().populate('addedBy', 'fullName').sort({ category: 1, brand: 1, name: 1 }).lean()
        ]);

        // Merge categories/brands that may exist in products even if not in MaterialCategory yet
        const catMap = {};
        categories.forEach((cat, idx) => {
            const key = cat.name.trim().toLowerCase();
            catMap[key] = {
                _id: cat._id,
                name: cat.name.trim(),
                description: cat.description || '',
                icon: cat.icon || '',
                color: cat.color || '#06b6d4',
                order: typeof cat.order === 'number' ? cat.order : idx,
                brands: (cat.brands || []).map(b => ({ name: b.name.trim(), notes: b.notes || '' })),
                productCount: 0
            };
        });

        let fallbackOrder = categories.length + 100;
        products.forEach(p => {
            const catName = (p.category || 'Uncategorized').trim();
            const brandName = (p.brand || 'General').trim();
            const key = catName.toLowerCase();

            if (!catMap[key]) {
                catMap[key] = {
                    _id: null,
                    name: catName,
                    description: '',
                    icon: '',
                    color: '#06b6d4',
                    order: fallbackOrder++,
                    brands: [{ name: brandName, notes: '' }],
                    productCount: 0
                };
            }
            catMap[key].productCount += 1;

            const hasBrand = catMap[key].brands.some(b => b.name.toLowerCase() === brandName.toLowerCase());
            if (!hasBrand) {
                catMap[key].brands.push({ name: brandName, notes: '' });
            }
        });

        // Compute product count per brand inside each category
        const enrichedCategories = Object.values(catMap).map(cat => {
            const catProducts = products.filter(p => (p.category || '').trim().toLowerCase() === cat.name.toLowerCase());
            const enrichedBrands = cat.brands.map(b => ({
                ...b,
                productCount: catProducts.filter(p => (p.brand || '').trim().toLowerCase() === b.name.toLowerCase()).length
            }));
            return {
                ...cat,
                brands: enrichedBrands,
                productCount: catProducts.length
            };
        }).sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));

        res.json({ categories: enrichedCategories, products });
    } catch (err) {
        console.error('Material source overview error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   POST /api/material-source/categories
// @desc    Create a new material category (with optional initial brands)
// @access  Private
router.post('/categories', auth, async (req, res) => {
    try {
        const { name, description, brands, icon, color } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ msg: 'Category name is required' });
        }

        const existing = await MaterialCategory.findOne({
            name: { $regex: new RegExp(`^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });
        if (existing) {
            return res.status(400).json({ msg: 'Category already exists' });
        }

        const formattedBrands = Array.isArray(brands)
            ? brands
                .map(b => typeof b === 'string' ? { name: b.trim() } : { name: (b.name || '').trim(), notes: b.notes || '' })
                .filter(b => b.name)
            : [];

        const maxCat = await MaterialCategory.findOne().sort({ order: -1 }).select('order').lean();
        const nextOrder = typeof maxCat?.order === 'number' ? maxCat.order + 1 : 0;

        const category = new MaterialCategory({
            name: name.trim(),
            description: description || '',
            icon: (icon || '').trim(),
            color: (color || '#06b6d4').trim(),
            order: nextOrder,
            brands: formattedBrands,
            createdBy: req.user.id
        });
        await category.save();
        res.status(201).json(category);
    } catch (err) {
        console.error('Create category error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   POST /api/material-source/categories/brand
// @desc    Add a brand/company sub-card to a category (creating category doc if needed)
// @access  Private
router.post('/categories/brand', auth, async (req, res) => {
    try {
        const { categoryName, brandName, notes } = req.body;
        if (!categoryName || !categoryName.trim() || !brandName || !brandName.trim()) {
            return res.status(400).json({ msg: 'Category name and Brand name are required' });
        }

        let category = await MaterialCategory.findOne({
            name: { $regex: new RegExp(`^${categoryName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });

        if (!category) {
            category = new MaterialCategory({
                name: categoryName.trim(),
                brands: [{ name: brandName.trim(), notes: notes || '' }],
                createdBy: req.user.id
            });
        } else {
            const exists = category.brands.some(b => b.name.toLowerCase() === brandName.trim().toLowerCase());
            if (exists) {
                return res.status(400).json({ msg: 'Brand already exists in this category' });
            }
            category.brands.push({ name: brandName.trim(), notes: notes || '' });
        }

        await category.save();
        res.json(category);
    } catch (err) {
        console.error('Add brand error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   PUT /api/material-source/categories/edit
// @desc    Edit a Main Category Card (rename + color + icon + description) and sync linked products
// @access  Private
router.put('/categories/edit', auth, async (req, res) => {
    try {
        const { id, originalName, name, description, icon, color } = req.body;
        const newName = (name || '').trim();
        if (!newName) {
            return res.status(400).json({ msg: 'Category name is required' });
        }

        const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        let catDoc = null;
        if (id) {
            catDoc = await MaterialCategory.findById(id);
        }
        const lookupName = (originalName || '').trim();
        if (!catDoc && lookupName) {
            catDoc = await MaterialCategory.findOne({
                name: { $regex: new RegExp(`^${escapeRegex(lookupName)}$`, 'i') }
            });
        }

        const oldName = catDoc ? catDoc.name : lookupName;

        // Check duplicate category name collision (ignoring current doc)
        const duplicate = await MaterialCategory.findOne({
            name: { $regex: new RegExp(`^${escapeRegex(newName)}$`, 'i') },
            ...(catDoc ? { _id: { $ne: catDoc._id } } : {})
        });
        if (duplicate) {
            return res.status(400).json({ msg: 'Another category with this name already exists' });
        }

        if (!catDoc) {
            const maxCat = await MaterialCategory.findOne().sort({ order: -1 }).select('order').lean();
            const nextOrder = typeof maxCat?.order === 'number' ? maxCat.order + 1 : 0;
            catDoc = new MaterialCategory({
                name: newName,
                description: (description || '').trim(),
                icon: (icon || '').trim(),
                color: (color || '#06b6d4').trim(),
                order: nextOrder,
                brands: [],
                createdBy: req.user.id
            });
        } else {
            catDoc.name = newName;
            if (description !== undefined) catDoc.description = String(description).trim();
            if (icon !== undefined) catDoc.icon = String(icon).trim();
            if (color !== undefined) catDoc.color = String(color).trim() || '#06b6d4';
        }

        await catDoc.save();

        // Sync category name on all linked MaterialProducts if renamed
        if (oldName && oldName.toLowerCase() !== newName.toLowerCase()) {
            await MaterialProduct.updateMany(
                { category: { $regex: new RegExp(`^${escapeRegex(oldName)}$`, 'i') } },
                { $set: { category: newName } }
            );
        }

        res.json(catDoc);
    } catch (err) {
        console.error('Edit category error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   PUT /api/material-source/categories/reorder
// @desc    Persist drag-and-drop order of main Material Source category cards
// @access  Private
router.put('/categories/reorder', auth, async (req, res) => {
    try {
        const { orderedNames } = req.body;
        if (!Array.isArray(orderedNames) || orderedNames.length === 0) {
            return res.status(400).json({ msg: 'orderedNames array is required' });
        }

        await Promise.all(
            orderedNames.map((rawName, idx) => {
                const trimmed = String(rawName || '').trim();
                if (!trimmed) return Promise.resolve();
                return MaterialCategory.findOneAndUpdate(
                    { name: { $regex: new RegExp(`^${trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } },
                    { $set: { order: idx }, $setOnInsert: { name: trimmed, brands: [], createdBy: req.user.id } },
                    { upsert: true, new: true }
                );
            })
        );

        res.json({ msg: 'Category card order updated' });
    } catch (err) {
        console.error('Reorder categories error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   PUT /api/material-source/categories/brands/reorder
// @desc    Persist drag-and-drop order of Company / Brand sub-cards within a category
// @access  Private
router.put('/categories/brands/reorder', auth, async (req, res) => {
    try {
        const { categoryName, orderedBrands } = req.body;
        if (!categoryName?.trim() || !Array.isArray(orderedBrands) || orderedBrands.length === 0) {
            return res.status(400).json({ msg: 'categoryName and orderedBrands array are required' });
        }

        const catTrim = categoryName.trim();
        let catDoc = await MaterialCategory.findOne({
            name: { $regex: new RegExp(`^${catTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });

        if (!catDoc) {
            catDoc = new MaterialCategory({
                name: catTrim,
                brands: orderedBrands.map(name => ({ name: String(name).trim(), notes: '' })).filter(b => b.name),
                createdBy: req.user.id
            });
        } else {
            const notesByLower = new Map();
            (catDoc.brands || []).forEach(b => notesByLower.set(b.name.trim().toLowerCase(), b.notes || ''));

            const nextBrands = [];
            const seen = new Set();
            orderedBrands.forEach(raw => {
                const name = String(raw || '').trim();
                const lower = name.toLowerCase();
                if (!name || seen.has(lower)) return;
                seen.add(lower);
                nextBrands.push({ name, notes: notesByLower.get(lower) || '' });
            });

            // Keep any existing brands not included in orderedBrands at the end
            (catDoc.brands || []).forEach(b => {
                const lower = b.name.trim().toLowerCase();
                if (!seen.has(lower)) {
                    seen.add(lower);
                    nextBrands.push({ name: b.name.trim(), notes: b.notes || '' });
                }
            });

            catDoc.brands = nextBrands;
        }

        await catDoc.save();
        res.json(catDoc);
    } catch (err) {
        console.error('Reorder brands error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   DELETE /api/material-source/categories/:id
// @desc    Delete a category (Admin only)
// @access  Private
router.delete('/categories/:id', auth, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ msg: 'Access denied. Admins only.' });
        }
        const cat = await MaterialCategory.findById(req.params.id);
        if (!cat) return res.status(404).json({ msg: 'Category not found' });

        await MaterialProduct.deleteMany({
            category: { $regex: new RegExp(`^${cat.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });
        await MaterialCategory.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Category and its products removed' });
    } catch (err) {
        console.error('Delete category error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   GET /api/material-source/products
// @desc    Get material products (optional filter by category, brand, search)
// @access  Private
router.get('/products', auth, async (req, res) => {
    try {
        const { category, brand } = req.query;
        const query = {};
        if (category) query.category = { $regex: new RegExp(`^${category.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
        if (brand) query.brand = { $regex: new RegExp(`^${brand.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };

        const products = await MaterialProduct.find(query).populate('addedBy', 'fullName').sort({ name: 1 });
        res.json(products);
    } catch (err) {
        console.error('Get material products error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   POST /api/material-source/products
// @desc    Create a new material product (ensures category + brand exist in MaterialCategory)
// @access  Private
router.post('/products', auth, async (req, res) => {
    try {
        const { category, brand, name, modelNo, dealerName, price, sellingPrice, unit, description } = req.body;
        if (!category?.trim() || !brand?.trim() || !name?.trim() || !modelNo?.trim()) {
            return res.status(400).json({ msg: 'Category, Brand/Company, Product Name, and Model No are required' });
        }

        const catTrim = category.trim();
        const brandTrim = brand.trim();

        // Ensure MaterialCategory and Brand exist cleanly
        let catDoc = await MaterialCategory.findOne({
            name: { $regex: new RegExp(`^${catTrim.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });
        if (!catDoc) {
            catDoc = new MaterialCategory({
                name: catTrim,
                brands: [{ name: brandTrim }],
                createdBy: req.user.id
            });
            await catDoc.save();
        } else if (!catDoc.brands.some(b => b.name.toLowerCase() === brandTrim.toLowerCase())) {
            catDoc.brands.push({ name: brandTrim });
            await catDoc.save();
        }

        const product = new MaterialProduct({
            category: catDoc.name,
            brand: brandTrim,
            name: name.trim(),
            modelNo: modelNo.trim(),
            dealerName: dealerName?.trim() || '',
            price: Number(price) || 0,
            sellingPrice: Number(sellingPrice) || 0,
            unit: unit?.trim() || 'Unit',
            description: description?.trim() || '',
            addedBy: req.user.id
        });

        await product.save();
        const populated = await MaterialProduct.findById(product._id).populate('addedBy', 'fullName');
        res.status(201).json(populated);
    } catch (err) {
        console.error('Create material product error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   PUT /api/material-source/products/:id
// @desc    Update a material product
// @access  Private
router.put('/products/:id', auth, async (req, res) => {
    try {
        const { category, brand, name, modelNo, dealerName, price, sellingPrice, unit, description } = req.body;
        let product = await MaterialProduct.findById(req.params.id);
        if (!product) return res.status(404).json({ msg: 'Product not found' });

        if (category?.trim()) product.category = category.trim();
        if (brand?.trim()) product.brand = brand.trim();
        if (name?.trim()) product.name = name.trim();
        if (modelNo?.trim()) product.modelNo = modelNo.trim();
        if (dealerName !== undefined) product.dealerName = dealerName.trim();
        if (price !== undefined) product.price = Number(price) || 0;
        if (sellingPrice !== undefined) product.sellingPrice = Number(sellingPrice) || 0;
        if (unit !== undefined) product.unit = unit.trim() || 'Unit';
        if (description !== undefined) product.description = description.trim();

        await product.save();
        const populated = await MaterialProduct.findById(product._id).populate('addedBy', 'fullName');
        res.json(populated);
    } catch (err) {
        console.error('Update material product error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   DELETE /api/material-source/products/:id
// @desc    Delete a material product (Admin or creator)
// @access  Private
router.delete('/products/:id', auth, async (req, res) => {
    try {
        const product = await MaterialProduct.findById(req.params.id);
        if (!product) return res.status(404).json({ msg: 'Product not found' });

        if (req.user.role !== 'admin' && product.addedBy?.toString() !== req.user.id) {
            return res.status(403).json({ msg: 'Access denied' });
        }

        await MaterialProduct.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Product removed' });
    } catch (err) {
        console.error('Delete material product error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

module.exports = router;
