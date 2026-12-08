// เส้นทาง API ของรายงานปัญหา
'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/require-auth');
const { listMine } = require('../controllers/report.controller');

const router = express.Router();
router.get('/me', requireAuth, listMine);

module.exports = router;
