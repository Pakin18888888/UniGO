// ผูกเส้นทาง API และส่วนตรวจคำขอก่อนส่งเข้าแต่ละบริการ

'use strict';

// Import Express
const express = require('express');

// Import Path
const path = require('node:path');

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
const userRoutes = require('./routes/user.routes');

// Import Avatar Service
const {
    AVATAR_DIR
} = require('./services/avatar.service');
const { PROFILE_COVER_DIR } = require('./services/profile-cover.service');

// Import Post Routes
const postRoutes = require('./routes/post.routes');
const commentRoutes = require('./routes/comment.routes');
const hashtagRoutes = require('./routes/hashtag.routes');
const reportRoutes = require('./routes/report.routes');
const portfolioRoutes = require('./routes/portfolio.routes');
const adminRoutes = require('./routes/admin.routes');
const universityRoutes = require('./routes/university.routes');
const examRoutes = require('./routes/exam.routes');
const chatRoutes = require('./routes/chat.routes');
const { optionalAuth } = require('./middleware/optional-auth');

// Import Post Controller
const {
    servePostImage
} = require('./controllers/post.controller');

// Serve Frontend Files
const frontendDir = path.resolve(
    __dirname,
    '../../frontend'
);

// Serve Frontend Static Files
app.use('/frontend', express.static(frontendDir, {
    dotfiles: 'deny',
    index: 'index.html',
    // ตั้งค่า header ที่ต้องแนบกับผลตอบกลับ
    setHeaders(res) {
      // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ

        // เรียก res.setHeader() โดยส่ง “X-Content-Type-Options”, “nosniff”
        res.setHeader('X-Content-Type-Options', 'nosniff');
    }
}));
// Middleware
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// API Routes
app.use('/api/health', healthRoutes);

// Root Route
app.get('/', (req, res) => {
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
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

// User Routes
app.use('/api/v1/users', userRoutes);

// Hashtag and Report Routes
app.use('/api/v1/hashtags', hashtagRoutes);

// Portfolio Routes
app.use('/api/v1/reports', reportRoutes);

// Portfolio Routes
app.use('/api/v1/portfolios', portfolioRoutes);

// Admin API
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/universities', universityRoutes);
app.use('/api/v1/exams', examRoutes);
app.use('/api/v1/chat', chatRoutes);

// Serve Avatar Files
app.use(
    '/uploads/avatars',
    express.static(AVATAR_DIR, {
        index: false,
        dotfiles: 'deny',
        // ตั้งค่า header ที่ต้องแนบกับผลตอบกลับ
        setHeaders(res) {
          // ค่าที่รับมา: res = ตัวส่งผลตอบกลับไปหน้าเว็บ

            // เรียก res.setHeader() โดยส่ง “X-Content-Type-Options”, “nosniff”
            res.setHeader(
                'X-Content-Type-Options',
                'nosniff'
            );
        }
    })
);

app.use('/uploads/profile-covers', express.static(PROFILE_COVER_DIR, {
    index: false,
    dotfiles: 'deny',
    // ตั้งค่า header ที่ต้องแนบกับผลตอบกลับ
    setHeaders(res) { res.setHeader('X-Content-Type-Options', 'nosniff'); }
}));

// Serve Post Files
app.use('/api/v1/posts', postRoutes);
app.use('/api/v1/comments', commentRoutes);

// Serve Post Images
app.get(
    '/uploads/posts/:filename',
    servePostImage
);

app.get(
    '/uploads/portfolio/:filename',
    optionalAuth,
    require('./controllers/portfolio.controller').serveImage
);

// 404 - Route Not Found
app.use((req, res) => {
    // ส่ง แปลงผลตอบกลับเป็นข้อมูล JavaScript กลับไปให้ส่วนที่เรียกฟังก์ชันนี้
    return res.status(404).json({
        status: 'error',
        message: 'API route not found'
    });
});

// Export Express Application
module.exports = app;
