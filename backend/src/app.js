
'use strict';

// Import Express
const express = require('express');

// Import Health Check Routes
const healthRoutes = require('./routes/health.routes');

// Import Auth Routes
const authRoutes = require('./routes/auth.routes');

// Import Session Middleware
const { sessionMiddleware } = require('./config/session');

// Create Express Application
const app = express();

// Import Profile Routes
const profileRoutes = require('./routes/profile.routes');

// Import Avatar Service
const {
    AVATAR_DIR
} = require('./services/avatar.service');

// Middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// API Routes
app.use('/api/health', healthRoutes);

// Root Route
app.get('/', (req, res) => {
    return res.status(200).json({
        status: 'ok',
        message: 'Welcome to UniGO! Backend API',
        version: '1.0.0'
    });
});

// Session Middleware
app.use(sessionMiddleware);

// Auth Routes
app.use('/api/auth', authRoutes);

// API Version 1 Routes
app.use('/api/v1/auth', authRoutes);

// Profile Routes
app.use('/api/v1/profiles', profileRoutes);

// Serve Avatar Files
app.use(
    '/uploads/avatars',
    express.static(AVATAR_DIR, {
        index: false,
        dotfiles: 'deny',
        setHeaders(res) {
            res.setHeader(
                'X-Content-Type-Options',
                'nosniff'
            );
        }
    })
);

// 404 - Route Not Found
app.use((req, res) => {
    return res.status(404).json({
        status: 'error',
        message: 'API route not found'
    });
});

// Export Express Application
module.exports = app;
