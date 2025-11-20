// index.js
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { redact } = require('./redactor');
const db = require('./db');
const cache = require('./cache');
const analyzerRoutes = require('./routes/analyzer');

// Initialize cache
cache.initCache();

const UPLOAD_LIMIT_BYTES = 5 * 1024 * 1024; // 5 MB

// Initialize DB
db.init();
console.log('Connected to SQLite database');

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '..', 'client', 'dist'))); // serve built client if deployed

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Mount analyzer routes
app.use('/api/analyze', analyzerRoutes);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_LIMIT_BYTES }
});

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const { originalname, buffer, size } = req.file;

    // compute raw sha
    const rawSha = sha256(buffer);

    // exact duplicate?
    const existing = await db.getUploadBySha(rawSha);
    if (existing) {
      return res.json({ cached: true, upload: existing });
    }

    const text = buffer.toString('utf8');
    // redaction
    const { sanitized, redactionCounts, sanitizedFingerprint } = redact(text);
    const sanitizedHash = sha256(Buffer.from(sanitized));

    // sanitized duplicate?
    const existingSan = await db.getUploadBySanitizedHash(sanitizedHash);
    if (existingSan) {
      return res.json({ cached: true, upload: existingSan });
    }

    // create upload record
    const uploadRecord = await db.createUpload({
      filename: originalname,
      size,
      sha256: rawSha,
      sanitized_hash: sanitizedHash,
      raw_text: text,
      sanitized_text: sanitized,
      redaction_json: redactionCounts
    });

    res.json({ cached: false, upload: uploadRecord });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/uploads', async (req, res) => {
  try {
    const rows = await db.getAllUploads();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/uploads/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const upload = await db.getUploadById(id);
    if (!upload) return res.status(404).json({ error: 'Upload not found' });
    res.json(upload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/uploads/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.deleteUpload(id);
    res.json({ success: true, message: 'Upload deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Global error handling
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[UNCAUGHT EXCEPTION]', error);
  process.exit(1);
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);
});

