const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const User = require('../models/User');
require('dotenv').config();

// @route   GET api/auth
// @desc    Get logged in user (fast lean read)
// @access  Private
router.get('/', auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password').lean();
        if (!user) return res.status(401).json({ msg: 'User not found' });
        res.json(user);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/auth/login
// @desc    Authenticate user & get token (non-blocking lastLogin write + lean read)
// @access  Public
router.post('/login', async (req, res) => {
    const username = (req.body.username || '').trim();
    const password = req.body.password || '';

    try {
        const user = await User.findOne({ username }).lean();
        if (!user) {
            return res.status(400).json({ msg: 'Invalid Credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ msg: 'Invalid Credentials' });
        }

        const now = new Date();
        // Update lastLogin asynchronously so login response is never delayed by a DB write round-trip
        User.updateOne({ _id: user._id }, { $set: { lastLogin: now } }).catch(() => {});

        const payload = {
            user: {
                id: user._id.toString(),
                role: user.role
            }
        };

        const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: 360000 });

        const { password: _pwd, ...userResponse } = user;
        userResponse.lastLogin = now;

        res.json({ token, user: userResponse });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
