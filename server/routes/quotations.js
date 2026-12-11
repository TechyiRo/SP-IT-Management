const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Quotation = require('../models/Quotation');
const User = require('../models/User');
const { notifyUser, notifyAdmins } = require('../services/notificationService');

// Helper: calculate totals safely on server
const computeQuotationTotals = (items = []) => {
    let subtotal = 0;
    let discountAmount = 0;
    let taxAmount = 0;

    const normalizedItems = items.map(item => {
        const qty = Number(item.qty) || 1;
        const unitPrice = Number(item.unitPrice) || 0;
        const discountPercent = Number(item.discountPercent) || 0;
        const taxPercent = item.taxPercent !== undefined ? Number(item.taxPercent) : 18;

        const baseAmount = qty * unitPrice;
        const itemDiscount = (baseAmount * discountPercent) / 100;
        const taxableAmount = baseAmount - itemDiscount;
        const itemTax = (taxableAmount * taxPercent) / 100;
        const total = taxableAmount + itemTax;

        subtotal += baseAmount;
        discountAmount += itemDiscount;
        taxAmount += itemTax;

        return {
            ...item,
            qty,
            unitPrice,
            discountPercent,
            taxPercent,
            total: Math.round(total * 100) / 100
        };
    });

    const grandTotal = Math.round((subtotal - discountAmount + taxAmount) * 100) / 100;
    return {
        items: normalizedItems,
        subtotal: Math.round(subtotal * 100) / 100,
        discountAmount: Math.round(discountAmount * 100) / 100,
        taxAmount: Math.round(taxAmount * 100) / 100,
        grandTotal
    };
};

const resolveDocType = (type) => {
    if (type === 'Invoice') return 'Invoice';
    if (type === 'DC') return 'DC';
    return 'Quotation';
};

const getDocPrefix = (docType) => {
    if (docType === 'Invoice') return 'INV';
    if (docType === 'DC') return 'DC';
    return 'QT';
};

const getDocLabel = (docType) => {
    if (docType === 'Invoice') return 'Invoice';
    if (docType === 'DC') return 'Delivery Challan';
    return 'Quotation';
};

// @route   GET /api/quotations/next-number
// @desc    Suggest next quotation, invoice, or delivery challan number (?type=Quotation|Invoice|DC)
// @access  Private
router.get('/next-number', auth, async (req, res) => {
    try {
        const docType = resolveDocType(req.query.type);
        const prefix = getDocPrefix(docType);
        const year = new Date().getFullYear();
        const countFilter = docType === 'Invoice'
            ? { docType: 'Invoice' }
            : docType === 'DC'
                ? { docType: 'DC' }
                : { docType: { $nin: ['Invoice', 'DC'] } };
        const count = await Quotation.countDocuments(countFilter);
        let seq = count + 1;
        let candidate = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
        while (await Quotation.exists({ quotationNo: candidate })) {
            seq += 1;
            candidate = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
        }
        res.json({ quotationNo: candidate, docType });
    } catch (err) {
        console.error('Next quotation no error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   GET /api/quotations
// @desc    Get all quotations & invoices (shared across Admin & all Employees)
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        const quotations = await Quotation.find({})
            .populate('company', 'name email phone address contactPerson')
            .populate('createdBy', 'fullName designation')
            .sort({ createdAt: -1 });
        res.json(quotations);
    } catch (err) {
        console.error('Get quotations error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

// @route   POST /api/quotations
// @desc    Create a quotation
// @access  Private
router.post('/', auth, async (req, res) => {
    try {
        const {
            docType, quotationNo, poNumber, date, validUntil, dueDate,
            deliveryDate, challanType, vehicleNo, dispatchedThrough, receiverName, siteAddress,
            company, clientName,
            clientEmail, clientPhone, clientAddress, clientGst,
            subject, items, terms, notes, status, paymentStatus
        } = req.body;

        if (!clientName || !clientName.trim()) {
            return res.status(400).json({ msg: 'Client name is required' });
        }
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ msg: 'At least one item is required' });
        }

        const resolvedDocType = resolveDocType(docType);
        const prefix = getDocPrefix(resolvedDocType);

        let finalQuotationNo = quotationNo?.trim();
        if (!finalQuotationNo) {
            const year = new Date().getFullYear();
            const count = await Quotation.countDocuments() + 1;
            finalQuotationNo = `${prefix}-${year}-${String(count).padStart(4, '0')}`;
        }

        const totals = computeQuotationTotals(items);

        const quotation = new Quotation({
            docType: resolvedDocType,
            quotationNo: finalQuotationNo,
            poNumber: poNumber?.trim() || '',
            date: date || new Date(),
            validUntil: validUntil || undefined,
            dueDate: dueDate || undefined,
            deliveryDate: deliveryDate || undefined,
            challanType: challanType?.trim() || 'Supply / Delivery',
            vehicleNo: vehicleNo?.trim() || '',
            dispatchedThrough: dispatchedThrough?.trim() || '',
            receiverName: receiverName?.trim() || '',
            siteAddress: siteAddress?.trim() || '',
            company: company || undefined,
            clientName: clientName.trim(),
            clientEmail: clientEmail?.trim() || '',
            clientPhone: clientPhone?.trim() || '',
            clientAddress: clientAddress?.trim() || '',
            clientGst: clientGst?.trim() || '',
            subject: subject?.trim() || '',
            ...totals,
            terms: terms || '',
            notes: notes || '',
            paymentStatus: paymentStatus || 'Unpaid',
            status: status || 'Draft',
            createdBy: req.user.id
        });

        await quotation.save();
        const populated = await Quotation.findById(quotation._id)
            .populate('company', 'name email phone address contactPerson')
            .populate('createdBy', 'fullName designation');

        if (req.user.role !== 'admin') {
            const docLabel = getDocLabel(resolvedDocType);
            const totalQty = (populated.items || []).reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
            const summaryText = resolvedDocType === 'DC'
                ? `${totalQty} units across ${populated.items?.length || 0} items`
                : `₹${(populated.grandTotal || 0).toLocaleString('en-IN')}`;
            await notifyAdmins({
                title: `New ${docLabel} Created`,
                message: `${populated.createdBy?.fullName || 'Employee'} created ${populated.quotationNo} for ${populated.clientName} (${summaryText}).`,
                type: 'quotation',
                severity: 'info',
                relatedId: populated._id,
                onModel: 'Quotation'
            });
        }

        res.status(201).json(populated);
    } catch (err) {
        console.error('Create quotation error:', err);
        if (err.code === 11000) {
            return res.status(400).json({ msg: 'Quotation number already exists' });
        }
        res.status(500).json({ msg: err.message || 'Server Error' });
    }
});

// @route   PUT /api/quotations/:id
// @desc    Update a quotation or invoice (shared edit access for Admin & all Employees)
// @access  Private
router.put('/:id', auth, async (req, res) => {
    try {
        const quotation = await Quotation.findById(req.params.id);
        if (!quotation) return res.status(404).json({ msg: 'Quotation not found' });

        const {
            docType, quotationNo, poNumber, date, validUntil, dueDate,
            deliveryDate, challanType, vehicleNo, dispatchedThrough, receiverName, siteAddress,
            company, clientName,
            clientEmail, clientPhone, clientAddress, clientGst,
            subject, items, terms, notes, status, paymentStatus
        } = req.body;

        if (docType === 'Quotation' || docType === 'Invoice' || docType === 'DC') quotation.docType = docType;
        if (quotationNo?.trim()) quotation.quotationNo = quotationNo.trim();
        if (poNumber !== undefined) quotation.poNumber = poNumber.trim();
        if (date) quotation.date = date;
        if (validUntil !== undefined) quotation.validUntil = validUntil || undefined;
        if (dueDate !== undefined) quotation.dueDate = dueDate || undefined;
        if (deliveryDate !== undefined) quotation.deliveryDate = deliveryDate || undefined;
        if (challanType !== undefined) quotation.challanType = challanType.trim() || 'Supply / Delivery';
        if (vehicleNo !== undefined) quotation.vehicleNo = vehicleNo.trim();
        if (dispatchedThrough !== undefined) quotation.dispatchedThrough = dispatchedThrough.trim();
        if (receiverName !== undefined) quotation.receiverName = receiverName.trim();
        if (siteAddress !== undefined) quotation.siteAddress = siteAddress.trim();
        if (company !== undefined) quotation.company = company || undefined;
        if (clientName?.trim()) quotation.clientName = clientName.trim();
        if (clientEmail !== undefined) quotation.clientEmail = clientEmail.trim();
        if (clientPhone !== undefined) quotation.clientPhone = clientPhone.trim();
        if (clientAddress !== undefined) quotation.clientAddress = clientAddress.trim();
        if (clientGst !== undefined) quotation.clientGst = clientGst.trim();
        if (subject !== undefined) quotation.subject = subject.trim();
        if (terms !== undefined) quotation.terms = terms;
        if (notes !== undefined) quotation.notes = notes;
        if (paymentStatus) quotation.paymentStatus = paymentStatus;
        if (status) quotation.status = status;

        if (Array.isArray(items) && items.length > 0) {
            const totals = computeQuotationTotals(items);
            quotation.items = totals.items;
            quotation.subtotal = totals.subtotal;
            quotation.discountAmount = totals.discountAmount;
            quotation.taxAmount = totals.taxAmount;
            quotation.grandTotal = totals.grandTotal;
        }

        await quotation.save();
        const populated = await Quotation.findById(quotation._id)
            .populate('company', 'name email phone address contactPerson')
            .populate('createdBy', 'fullName designation');

        if (req.user.role === 'admin' && quotation.createdBy && quotation.createdBy.toString() !== req.user.id) {
            const docLabel = getDocLabel(quotation.docType);
            await notifyUser(quotation.createdBy, {
                title: `${docLabel} ${quotation.status}`,
                message: `Admin updated ${quotation.quotationNo} (${quotation.clientName}) status to ${quotation.status}.`,
                type: 'quotation',
                severity: (quotation.status === 'Approved' || quotation.status === 'Delivered') ? 'success' : quotation.status === 'Rejected' ? 'danger' : 'info',
                relatedId: quotation._id,
                onModel: 'Quotation'
            });
        } else if (req.user.role !== 'admin') {
            const actor = await User.findById(req.user.id).select('fullName').lean();
            const docLabel = getDocLabel(quotation.docType);
            await notifyAdmins({
                title: `${docLabel} Updated`,
                message: `${actor?.fullName || 'Employee'} updated ${quotation.quotationNo} (${quotation.clientName}) — ${quotation.status}.`,
                type: 'quotation',
                severity: 'info',
                relatedId: quotation._id,
                onModel: 'Quotation'
            });
            // Also notify original creator if another teammate edited their document
            if (quotation.createdBy && quotation.createdBy.toString() !== req.user.id) {
                await notifyUser(quotation.createdBy, {
                    title: `${docLabel} Updated by Teammate`,
                    message: `${actor?.fullName || 'Teammate'} edited ${quotation.quotationNo} (${quotation.clientName}).`,
                    type: 'quotation',
                    severity: 'info',
                    relatedId: quotation._id,
                    onModel: 'Quotation'
                });
            }
        }

        res.json(populated);
    } catch (err) {
        console.error('Update quotation error:', err);
        res.status(500).json({ msg: err.message || 'Server Error' });
    }
});

// @route   DELETE /api/quotations/:id
// @desc    Delete a quotation
// @access  Private
router.delete('/:id', auth, async (req, res) => {
    try {
        const quotation = await Quotation.findById(req.params.id);
        if (!quotation) return res.status(404).json({ msg: 'Quotation not found' });

        if (req.user.role !== 'admin' && quotation.createdBy.toString() !== req.user.id) {
            return res.status(403).json({ msg: 'Not authorized' });
        }

        await Quotation.findByIdAndDelete(req.params.id);
        res.json({ msg: 'Quotation deleted' });
    } catch (err) {
        console.error('Delete quotation error:', err);
        res.status(500).json({ msg: 'Server Error' });
    }
});

module.exports = router;
