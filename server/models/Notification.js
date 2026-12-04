const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    title: {
        type: String,
        default: ''
    },
    message: {
        type: String,
        required: true
    },
    severity: {
        type: String,
        enum: ['info', 'success', 'warning', 'danger'],
        default: 'info'
    },
    read: {
        type: Boolean,
        default: false
    },
    type: {
        type: String,
        enum: [
            'task_assigned',
            'task_updated',
            'attendance_checkin',
            'attendance_checkout',
            'attendance_approval',
            'attendance_status',
            'leave_request',
            'location_verified',
            'payroll',
            'quotation',
            'reminder',
            'general'
        ],
        default: 'general'
    },
    relatedId: {
        type: mongoose.Schema.Types.ObjectId,
        refPath: 'onModel'
    },
    onModel: {
        type: String,
        enum: ['Task', 'Attendance', 'Payroll', 'Quotation', 'WorkLog', 'Reminder']
    }
}, { timestamps: true });

module.exports = mongoose.model('Notification', NotificationSchema);
