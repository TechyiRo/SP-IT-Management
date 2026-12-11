const mongoose = require('mongoose');

const QuotationItemSchema = new mongoose.Schema({
    materialProduct: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialProduct' },
    category: { type: String, default: '' },
    brand: { type: String, default: '' },
    name: { type: String, required: true, trim: true },
    modelNo: { type: String, default: '', trim: true },
    serialNo: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    qty: { type: Number, required: true, default: 1, min: 1 },
    unit: { type: String, default: 'Unit', trim: true },
    unitPrice: { type: Number, required: true, default: 0 },
    discountPercent: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 18 },
    total: { type: Number, required: true, default: 0 }
}, { _id: false });

const QuotationSchema = new mongoose.Schema({
    docType: {
        type: String,
        enum: ['Quotation', 'Invoice', 'DC'],
        default: 'Quotation'
    },
    quotationNo: { type: String, required: true, unique: true, trim: true },
    poNumber: { type: String, default: '', trim: true },
    date: { type: Date, default: Date.now },
    validUntil: { type: Date },
    dueDate: { type: Date },
    deliveryDate: { type: Date },
    challanType: { type: String, default: 'Supply / Delivery', trim: true },
    vehicleNo: { type: String, default: '', trim: true },
    dispatchedThrough: { type: String, default: '', trim: true },
    receiverName: { type: String, default: '', trim: true },
    siteAddress: { type: String, default: '', trim: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
    clientName: { type: String, required: true, trim: true },
    clientEmail: { type: String, default: '', trim: true },
    clientPhone: { type: String, default: '', trim: true },
    clientAddress: { type: String, default: '', trim: true },
    clientGst: { type: String, default: '', trim: true },
    subject: { type: String, default: '', trim: true },
    items: [QuotationItemSchema],
    subtotal: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    terms: { type: String, default: '' },
    notes: { type: String, default: '' },
    paymentStatus: {
        type: String,
        enum: ['Unpaid', 'Partial', 'Paid'],
        default: 'Unpaid'
    },
    status: {
        type: String,
        enum: ['Draft', 'Sent', 'Approved', 'Dispatched', 'Delivered', 'Rejected', 'Paid'],
        default: 'Draft'
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

module.exports = mongoose.model('Quotation', QuotationSchema);
