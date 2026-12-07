const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    fullName: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    designation: { type: String, required: true }, // Developer, Manager, etc.
    department: { type: String, required: true },
    phone: { type: String },
    address: { type: String, default: '' },
    salary: { type: String, default: '' }, // Legacy text field
    baseSalary: { type: Number, default: 0 }, // Numeric field for Payroll calculation
    weeklyOffDays: {
        type: [Number], // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
        default: [0]    // Default: Sunday off (Mon–Sat working days)
    },
    joinDate: { type: Date, required: true },
    employeeId: { type: String, unique: true },
    profilePicture: { type: String, default: '' },
    role: { type: String, enum: ['admin', 'employee'], default: 'employee' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    permissions: {
        canAddProducts: { type: Boolean, default: false },
        canAddCompanies: { type: Boolean, default: false },
        canViewAllTasks: { type: Boolean, default: false },
        canAddWorkDetails: { type: Boolean, default: true },
        canViewReports: { type: Boolean, default: false },
        canAccessResources: { type: Boolean, default: false }, // Controlled by Admin
        canManagePasswords: { type: Boolean, default: false },
        canViewPasswordDetails: { type: Boolean, default: false } // New permission to view sensitive data
    },
    lastLocation: {
        latitude: String,
        longitude: String,
        address: String,
        timestamp: Date
    },
    lastLogin: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);
