const mongoose = require('mongoose');

const LocationSnapshotSchema = new mongoose.Schema({
    latitude: { type: Number },
    longitude: { type: Number },
    accuracy: { type: Number },
    address: { type: String, default: '' },
    mapUrl: { type: String, default: '' },
    zoneName: { type: String, default: '' },
    distanceMeters: { type: Number },
    isValidLocation: { type: Boolean, default: false },
    capturedAt: { type: Date }
}, { _id: false });

const AttendanceSchema = new mongoose.Schema({
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true }, // Normalized to midnight

    // Check-In Request / Record
    checkIn: {
        time: { type: Date },
        status: {
            type: String,
            enum: ['Pending', 'Approved', 'Rejected']
        },
        remarks: { type: String },
        location: LocationSnapshotSchema,
        isAutoApproved: { type: Boolean, default: false }
    },

    // Check-Out Request / Record
    checkOut: {
        time: { type: Date },
        status: {
            type: String,
            enum: ['Pending', 'Approved', 'Rejected']
        },
        remarks: { type: String },
        location: LocationSnapshotSchema,
        isAutoApproved: { type: Boolean, default: false }
    },

    // Half-Day Request
    halfDay: {
        isRequested: { type: Boolean, default: false },
        type: { type: String, enum: ['First Half', 'Second Half'] },
        reason: { type: String },
        attachment: { type: String },
        status: {
            type: String,
            enum: ['Pending', 'Approved', 'Rejected'],
            default: 'Pending'
        }
    },

    // Full Day Leave Request
    leave: {
        isRequested: { type: Boolean, default: false },
        reason: { type: String },
        attachment: { type: String },
        status: {
            type: String,
            enum: ['Pending', 'Approved', 'Rejected'],
            default: 'Pending'
        }
    },

    // Overall Status for the day
    status: {
        type: String,
        enum: [
            'Present', 'Absent', 'Half Day', 'On Leave', 'Full Day',
            'Pending Check-In', 'Pending Check-Out', 'Pending Half-Day', 'Pending Leave',
            'Checked-Out', 'Rejected', 'Holiday', 'Forgot Check-Out', 'Over Work'
        ],
        default: 'Absent'
    },

    // Handle forgotten checkouts
    forgotCheckOut: { type: Boolean, default: false },
    overtimeRequest: {
        isRequested: { type: Boolean, default: false },
        minutes: { type: Number, default: 0 },
        reason: { type: String },
        status: {
            type: String,
            enum: ['Pending', 'Approved', 'Rejected'],
            default: 'Pending'
        }
    },

    duration: { type: Number, default: 0 }, // In minutes (for payroll calculation)
    durationSeconds: { type: Number, default: 0 }, // Exact elapsed seconds
    location: { type: String }, // Legacy Google Maps URL captured at Check-In

    // Permanent Location Verification Status for Admin Payroll Verification
    locationVerification: {
        status: {
            type: String,
            enum: ['GPS Verified', 'Admin Verified', 'Flagged', 'Unverified'],
            default: 'Unverified'
        },
        verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        verifiedAt: { type: Date },
        note: { type: String, default: '' }
    },

    adminRemarks: { type: String },
    actionLog: [{
        action: String,
        admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now }
    }]
}, { timestamps: true });

AttendanceSchema.index({ employee: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', AttendanceSchema);
