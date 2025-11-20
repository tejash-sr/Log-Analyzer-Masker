// test-server.js - Test the analyzer endpoint directly
require('dotenv').config();
const http = require('http');
const express = require('express');
const db = require('./db');
const analyzerRoutes = require('./routes/analyzer');

console.log('Step 1: Initializing database');
db.init();

console.log('Step 2: Setting up Express app');
const app = express();
app.use(express.json({ limit: '50mb' }));

console.log('Step 3: Adding logging middleware');
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

console.log('Step 4: Mounting analyzer routes');
app.use('/api/analyze', analyzerRoutes);

console.log('Step 5: Adding error handler');
app.use((err, req, res, next) => {
  console.error('Express error:', err);
  res.status(500).json({ error: err.message });
});

console.log('Step 6: Starting server');
const PORT = 4001;
const server = app.listen(PORT, () => {
  console.log(`Server ready on port ${PORT}`);
});

console.log('Step 7: Setting up process handlers');

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Received SIGINT');
  server.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM');
  server.close();
  process.exit(0);
});

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
  console.error('Stack:', reason.stack);
});

process.on('uncaughtException', (error) => {
  console.error('[UNCAUGHT EXCEPTION]', error);
  console.error('Stack:', error.stack);
  process.exit(1);
});

console.log('Server initialized successfully');
