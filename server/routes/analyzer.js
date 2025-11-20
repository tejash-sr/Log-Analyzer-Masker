// routes/analyzer.js - API endpoints for log analysis
const express = require('express');
const router = express.Router();
const { analyzeLog, analyzeCriticalErrors, compareAnalysis, generateInsights } = require('../analyzer');
const cache = require('../cache');
const { validateGeminiApiKey, getErrorLinesForApi, extractErrorsForApi } = require('../error-parser');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/plain' || file.originalname.endsWith('.log')) {
      cb(null, true);
    } else {
      cb(new Error('Only .log and .txt files are allowed'));
    }
  },
});

/**
 * POST /api/analyze
 * Analyze provided log content
 */
router.post('/', async (req, res) => {
  console.log('[Route /api/analyze POST] Request received');
  try {
    const { logContent } = req.body;
    console.log('[Route /api/analyze POST] logContent length:', logContent?.length);

    if (!logContent) {
      return res.status(400).json({
        success: false,
        error: 'Log content is required',
      });
    }

    console.log('[Route /api/analyze POST] Calling analyzeLog...');
    const result = await analyzeLog(logContent);
    console.log('[Route /api/analyze POST] Got result, sending response...');
    res.json(result);
  } catch (error) {
    console.error('[Route /api/analyze POST] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/analyze/errors-only
 * Analyze only error lines from log content (optimized for API efficiency)
 */
router.post('/errors-only', async (req, res) => {
  console.log('[Route /api/analyze/errors-only POST] Request received');
  try {
    const { logContent, severityFilter } = req.body;
    
    if (!logContent) {
      return res.status(400).json({
        success: false,
        error: 'Log content is required',
      });
    }

    // Extract error analysis metadata
    const errorAnalysis = extractErrorsForApi(logContent, { severityFilter });
    
    if (errorAnalysis.metadata.totalErrorLines === 0) {
      return res.json({
        success: true,
        analysis: {
          summary: 'No errors found in the provided log content',
          errorCount: 0,
          errorsFound: [],
          patterns: [],
          rootCauses: [],
          solutions: [],
          overallHealthScore: 100
        },
        metadata: errorAnalysis.metadata,
        optimized: true
      });
    }

    // Use the optimized analyzer that works with error lines only
    console.log(`[Route /api/analyze/errors-only] Analyzing ${errorAnalysis.metadata.totalErrorLines} error lines...`);
    const result = await analyzeLog(logContent);
    
    // Add error extraction metadata to the response
    const enhancedResult = {
      ...result,
      errorExtractionMetadata: errorAnalysis.metadata,
      optimizedForErrors: true,
      apiEfficiency: {
        originalLines: errorAnalysis.metadata.totalLogLines,
        errorLines: errorAnalysis.metadata.totalErrorLines,
        reductionPercentage: (100 - parseFloat(errorAnalysis.metadata.errorPercentage)).toFixed(1) + '%'
      }
    };
    
    res.json(enhancedResult);
  } catch (error) {
    console.error('[Route /api/analyze/errors-only] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/analyze/critical
 * Analyze only critical and high severity errors
 */
router.post('/critical', async (req, res) => {
  console.log('[Route /api/analyze/critical POST] Request received');
  try {
    const { logContent } = req.body;
    
    if (!logContent) {
      return res.status(400).json({
        success: false,
        error: 'Log content is required',
      });
    }

    console.log('[Route /api/analyze/critical] Analyzing critical errors...');
    const result = await analyzeCriticalErrors(logContent);
    res.json(result);
  } catch (error) {
    console.error('[Route /api/analyze/critical] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/analyze/extract-errors
 * Extract error lines from log content without full analysis
 */
router.post('/extract-errors', async (req, res) => {
  try {
    const { logContent, options = {} } = req.body;
    
    if (!logContent) {
      return res.status(400).json({
        success: false,
        error: 'Log content is required',
      });
    }

    const errorAnalysis = extractErrorsForApi(logContent, options);
    
    res.json({
      success: true,
      errorLines: errorAnalysis.errorLines,
      formattedForApi: errorAnalysis.formattedForApi,
      errorLinesOnly: errorAnalysis.errorLinesOnly,
      metadata: errorAnalysis.metadata
    });
  } catch (error) {
    console.error('[Route /api/analyze/extract-errors] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/analyze/upload
 * Analyze uploaded log file
 */
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
    }

    const logContent = req.file.buffer.toString('utf-8');
    const result = await analyzeLog(logContent);

    res.json({
      ...result,
      fileInfo: {
        originalName: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
      },
    });
  } catch (error) {
    console.error('Upload analyze route error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/analyze/compare
 * Compare multiple logs
 */
router.post('/compare', async (req, res) => {
  try {
    const { logs } = req.body;

    if (!Array.isArray(logs) || logs.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Array of logs is required',
      });
    }

    if (logs.some((log) => typeof log !== 'string')) {
      return res.status(400).json({
        success: false,
        error: 'All logs must be strings',
      });
    }

    const result = await compareAnalysis(logs);
    res.json(result);
  } catch (error) {
    console.error('Compare analyze route error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/analyze/insights
 * Generate optimization insights
 */
router.post('/insights', async (req, res) => {
  try {
    const { logContent } = req.body;

    if (!logContent) {
      return res.status(400).json({
        success: false,
        error: 'Log content is required',
      });
    }

    const result = await generateInsights(logContent);
    res.json(result);
  } catch (error) {
    console.error('Insights route error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/analyze/help
 * Get help and usage information
 */
router.get('/help', (req, res) => {
  res.json({
    endpoints: [
      {
        method: 'POST',
        path: '/api/analyze',
        description: 'Analyze complete log content (includes all log lines)',
        body: {
          logContent: 'string (the log to analyze)',
        },
        example: {
          logContent: 'Error: Connection timeout at 2024-01-15 10:30:45',
        },
        efficiency: 'Standard - processes full log content'
      },
      {
        method: 'POST',
        path: '/api/analyze/errors-only',
        description: 'Analyze only error lines from log content (optimized for API efficiency)',
        body: {
          logContent: 'string (the log to analyze)',
          severityFilter: 'string (optional: CRITICAL, HIGH, MEDIUM, LOW)'
        },
        example: {
          logContent: 'Full log content...',
          severityFilter: 'CRITICAL'
        },
        efficiency: 'High - sends only error lines to API, reducing cost and improving speed'
      },
      {
        method: 'POST',
        path: '/api/analyze/critical',
        description: 'Analyze only critical and high severity errors',
        body: {
          logContent: 'string (the log to analyze)',
        },
        efficiency: 'Highest - focuses only on most urgent issues'
      },
      {
        method: 'POST',
        path: '/api/analyze/extract-errors',
        description: 'Extract error lines without full AI analysis',
        body: {
          logContent: 'string (the log to analyze)',
          options: 'object (extraction options)'
        },
        returns: 'Raw error lines and metadata',
        efficiency: 'No AI cost - local processing only'
      },
      {
        method: 'POST',
        path: '/api/analyze/upload',
        description: 'Upload and analyze a log file',
        body: 'multipart/form-data with "file" field',
        example: 'Send a .log or .txt file',
      },
      {
        method: 'POST',
        path: '/api/analyze/compare',
        description: 'Compare multiple logs for patterns and trends',
        body: {
          logs: ['log1 content', 'log2 content'],
        },
      },
      {
        method: 'POST',
        path: '/api/analyze/insights',
        description: 'Generate optimization insights for a log',
        body: {
          logContent: 'string (the log to analyze)',
        },
      },
    ],
    optimizationFeatures: {
      errorExtraction: {
        description: 'Extract only error lines to reduce API payload',
        benefits: [
          'Reduced API costs (less data sent)',
          'Faster analysis (focused on problems)',
          'Lower token usage',
          'More precise results'
        ],
        usage: 'Use /errors-only or /critical endpoints'
      },
      severityFiltering: {
        description: 'Filter errors by severity level',
        levels: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'],
        usage: 'Add severityFilter parameter to requests'
      }
    },
    requirements: [
      'GEMINI_API_KEY environment variable must be set',
      'Google Gemini API key with generative-ai access',
    ],
    features: [
      'Error and exception identification',
      'Severity level classification',
      'Root cause analysis',
      'Actionable solutions',
      'Preventive measures',
      'Monitoring suggestions',
      'Comparative analysis across multiple logs',
      'Performance optimization insights',
      'API cost optimization through error line extraction'
    ],
    aiModel: 'Google Gemini Pro',
  });
});

/**
 * GET /api/analyze/cache/stats
 * Get cache statistics
 */
router.get('/cache/stats', (req, res) => {
  try {
    const stats = cache.getCacheStats();
    res.json({
      success: true,
      cache: stats,
    });
  } catch (error) {
    console.error('Cache stats route error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/analyze/validate-key
 * Validate Gemini API key
 */
router.get('/validate-key', (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    const validation = validateGeminiApiKey(apiKey);
    
    res.json({
      success: true,
      validation,
      mockModeEnabled: process.env.MOCK_MODE === 'true' || process.env.MOCK_MODE === '1',
      keyLength: apiKey ? apiKey.length : 0,
      keyPrefix: apiKey ? apiKey.substring(0, 10) + '...' : 'NOT SET'
    });
  } catch (error) {
    console.error('API key validation error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * DELETE /api/analyze/cache/clear
 * Clear all cache
 */
router.delete('/cache/clear', (req, res) => {
  try {
    const result = cache.clearCache();
    res.json({
      success: result,
      message: result ? 'Cache cleared successfully' : 'Failed to clear cache',
    });
  } catch (error) {
    console.error('Cache clear route error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

module.exports = router;
