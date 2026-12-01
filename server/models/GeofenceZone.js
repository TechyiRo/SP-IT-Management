const mongoose = require('mongoose');

const GeofenceZoneSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    address: { type: String, default: '', trim: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    radiusMeters: { type: Number, default: 200, min: 10 },
    isActive: { type: Boolean, default: true },
    strictMode: { type: Boolean, default: false }, // false = any valid GPS auto-approves & logs distance; true = must be inside radius
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

module.exports = mongoose.model('GeofenceZone', GeofenceZoneSchema);
