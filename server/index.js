const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const dns = require('dns');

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
app.use(express.json());
// Forced restart check
app.use('/uploads', express.static('uploads'));

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB Connected'))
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
