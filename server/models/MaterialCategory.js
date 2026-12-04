const mongoose = require('mongoose');

const MaterialCategorySchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    description: {
        type: String,
        default: '',
        trim: true
    },
    order: {
        type: Number,
        default: 0
    },
    brands: [{
        name: { type: String, required: true, trim: true },
        notes: { type: String, default: '', trim: true }
    }],
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, { timestamps: true });

module.exports = mongoose.model('MaterialCategory', MaterialCategorySchema);
