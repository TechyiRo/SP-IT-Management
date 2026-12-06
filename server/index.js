const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const dns = require('dns');
const zlib = require('zlib');

// Fix for querySrv ECONNREFUSED with MongoDB Atlas on some ISPs / local DNS
try {
    dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch (e) {
    console.error('DNS setup error:', e);
}

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Lightweight native Gzip compression for JSON/text responses >= 1 KB (cuts mobile payload size 70-85%)
app.use((req, res, next) => {
    const acceptEncoding = req.headers['accept-encoding'] || '';
    if (!acceptEncoding.includes('gzip')) return next();

    const originalJson = res.json.bind(res);
    res.json = (body) => {
        try {
            const payload = JSON.stringify(body);
            if (!payload || payload.length < 1024) {
                return originalJson(body);
            }
            zlib.gzip(Buffer.from(payload), { level: 6 }, (err, compressed) => {
                if (err || res.headersSent) {
                    if (!res.headersSent) return originalJson(body);
                    return;
                }
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.setHeader('Content-Encoding', 'gzip');
                res.setHeader('Vary', 'Accept-Encoding');
                res.setHeader('Content-Length', compressed.length);
                res.end(compressed);
            });
        } catch {
            return originalJson(body);
        }
    };
    next();
});

// Fast health / pre-warm endpoint (wakes cloud server & confirms DB readiness)
app.get('/api/health', (req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1, ts: Date.now() });
});

// Forced restart check
app.use('/uploads', express.static('uploads', { maxAge: '7d' }));

// Connect to MongoDB with tuned high-throughput connection pool
mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: 20,
    minPoolSize: 3,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 20000
})
    .then(() => console.log('MongoDB Connected (Pooled)'))
    .catch(err => console.log(err));

// Routes (to be imported)
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/resources', require('./routes/resources'));
app.use('/api/work', require('./routes/work'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/tracking', require('./routes/tracking'));
app.use('/api/payroll', require('./routes/payroll'));
app.use('/api/credentials', require('./routes/credentials'));
app.use('/api/vendors', require('./routes/vendors'));
app.use('/api/prices', require('./routes/prices'));
app.use('/api/holidays', require('./routes/holidays'));
app.use('/api/material-source', require('./routes/materialSource'));
app.use('/api/quotations', require('./routes/quotations'));
app.use('/api/reminders', require('./routes/reminders'));
app.get('/', (req, res) => {
    res.send('SP IT Management API Running');
});

const PORT = process.env.PORT || 5000;

// WhatsApp Bot Init
// try {
//     const whatsappService = require('./services/whatsappService');
//     whatsappService.initialize();
// } catch (err) {
//     console.error('Failed to start WhatsApp Service:', err);
// }

// Initialize Cron Jobs
const { initializeCronJobs } = require('./services/cronService');
initializeCronJobs();

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
