const mongoose = require('mongoose');

const ReminderSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: '',
        trim: true
    },
    remindAt: {
        type: Date,
        required: true,
        index: true
    },
    priority: {
        type: String,
        enum: ['Low', 'Medium', 'High', 'Urgent'],
        default: 'Medium'
    },
    category: {
        type: String,
        enum: ['General', 'Follow-up', 'Meeting', 'Payment', 'AMC / Renewal', 'Task', 'Personal'],
        default: 'General'
    },
    repeat: {
        type: String,
        enum: ['None', 'Daily', 'Weekly', 'Monthly'],
        default: 'None'
    },
    audience: {
        type: String,
        enum: ['personal', 'specific', 'all_employees', 'all_team'],
        default: 'personal'
    },
    recipients: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    status: {
        type: String,
        enum: ['Pending', 'Snoozed', 'Completed'],
        default: 'Pending',
        index: true
    },
    notified: {
        type: Boolean,
        default: false,
        index: true
    },
    notifiedAt: {
        type: Date
    },
    completedAt: {
        type: Date
    },
    completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    }
}, { timestamps: true });

module.exports = mongoose.model('Reminder', ReminderSchema);
