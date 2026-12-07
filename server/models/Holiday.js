const mongoose = require('mongoose');

const HolidaySchema = new mongoose.Schema({
    date: { type: Date, required: true, index: true }, // Normalized to local midnight
    dateKey: { type: String, index: true },            // "YYYY-MM-DD" for timezone-safe matching
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    type: {
        type: String,
        enum: ['Public', 'Company', 'Festival', 'Optional'],
        default: 'Public'
    },
    scope: {
        type: String,
        enum: ['all', 'specific'],
        default: 'all'
    },
    employees: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('Holiday', HolidaySchema);
