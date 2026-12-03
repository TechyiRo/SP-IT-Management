const mongoose = require('mongoose');

const MaterialProductSchema = new mongoose.Schema({
    category: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    brand: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    modelNo: {
        type: String,
        required: true,
        trim: true
    },
    dealerName: {
        type: String,
        default: '',
        trim: true
    },
    price: {
        type: Number,
        required: true,
        default: 0
    },
    sellingPrice: {
        type: Number,
        required: true,
        default: 0
    },
    unit: {
        type: String,
        default: 'Unit',
        trim: true
    },
    description: {
        type: String,
        default: '',
        trim: true
    },
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, { timestamps: true });

module.exports = mongoose.model('MaterialProduct', MaterialProductSchema);
