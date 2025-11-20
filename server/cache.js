// cache.js - In-memory and persistent cache for error analyses and solutions
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CACHE_DIR = path.join(__dirname, '.cache');
const CACHE_INDEX_FILE = path.join(CACHE_DIR, 'index.json');

// Ensure cache directory exists
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

// In-memory cache
let cacheIndex = {};

/**
 * Initialize cache from disk
 */
function initCache() {
  try {
    if (fs.existsSync(CACHE_INDEX_FILE)) {
      cacheIndex = JSON.parse(fs.readFileSync(CACHE_INDEX_FILE, 'utf-8'));
      console.log(`[Cache] Loaded ${Object.keys(cacheIndex).length} cached analyses`);
    }
  } catch (err) {
    console.error('[Cache] Error loading cache index:', err.message);
    cacheIndex = {};
  }
}

/**
 * Generate a hash for error analysis cache key
 * Hash includes: error type, severity, and first 100 chars of message
 */
function generateErrorKey(error) {
  const key = `${error.type}|${error.severity}|${error.message.substring(0, 100)}`;
  return crypto.createHash('md5').update(key).digest('hex');
}

/**
 * Generate hash for log content
 */
function hashLogContent(logContent) {
  return crypto
    .createHash('sha256')
    .update(logContent.substring(0, 500)) // Hash first 500 chars
    .digest('hex');
}

/**
 * Cache an error with its solution
 */
function cacheErrorSolution(error, solution) {
  try {
    const errorKey = generateErrorKey(error);
    const solutionFile = path.join(CACHE_DIR, `${errorKey}.json`);

    const cacheEntry = {
      error,
      solution,
      cached_at: new Date().toISOString(),
      hits: 0,
    };

    // Write solution to disk
    fs.writeFileSync(solutionFile, JSON.stringify(cacheEntry, null, 2));

    // Update index
    cacheIndex[errorKey] = {
      error_type: error.type,
      severity: error.severity,
      cached_at: cacheEntry.cached_at,
      hits: 0,
      file: solutionFile,
    };

    saveCacheIndex();
    console.log(`[Cache] Cached solution for error: ${error.type} (${errorKey})`);

    return errorKey;
  } catch (err) {
    console.error('[Cache] Error caching solution:', err.message);
    return null;
  }
}

/**
 * Get cached solution for an error
 */
function getCachedSolution(error) {
  try {
    const errorKey = generateErrorKey(error);

    if (!cacheIndex[errorKey]) {
      return null;
    }

    const solutionFile = cacheIndex[errorKey].file;
    if (!fs.existsSync(solutionFile)) {
      delete cacheIndex[errorKey];
      saveCacheIndex();
      return null;
    }

    const cacheEntry = JSON.parse(fs.readFileSync(solutionFile, 'utf-8'));

    // Increment hit count
    cacheEntry.hits = (cacheEntry.hits || 0) + 1;
    cacheIndex[errorKey].hits = cacheEntry.hits;
    fs.writeFileSync(solutionFile, JSON.stringify(cacheEntry, null, 2));
    saveCacheIndex();

    console.log(`[Cache] Cache hit for error: ${error.type} (hits: ${cacheEntry.hits})`);
    return cacheEntry.solution;
  } catch (err) {
    console.error('[Cache] Error retrieving cached solution:', err.message);
    return null;
  }
}

/**
 * Cache analysis result for a log
 */
function cacheLogAnalysis(logContent, analysis) {
  try {
    const logHash = hashLogContent(logContent);
    const analysisFile = path.join(CACHE_DIR, `analysis_${logHash}.json`);

    const cacheEntry = {
      log_hash: logHash,
      analysis,
      cached_at: new Date().toISOString(),
      hits: 0,
    };

    fs.writeFileSync(analysisFile, JSON.stringify(cacheEntry, null, 2));

    cacheIndex[`analysis_${logHash}`] = {
      type: 'analysis',
      cached_at: cacheEntry.cached_at,
      hits: 0,
      file: analysisFile,
    };

    saveCacheIndex();
    console.log(`[Cache] Cached analysis for log (${logHash})`);

    return logHash;
  } catch (err) {
    console.error('[Cache] Error caching analysis:', err.message);
    return null;
  }
}

/**
 * Get cached analysis for a log
 */
function getCachedAnalysis(logContent) {
  try {
    const logHash = hashLogContent(logContent);
    const cacheKey = `analysis_${logHash}`;

    if (!cacheIndex[cacheKey]) {
      return null;
    }

    const analysisFile = cacheIndex[cacheKey].file;
    if (!fs.existsSync(analysisFile)) {
      delete cacheIndex[cacheKey];
      saveCacheIndex();
      return null;
    }

    const cacheEntry = JSON.parse(fs.readFileSync(analysisFile, 'utf-8'));

    // Increment hit count
    cacheEntry.hits = (cacheEntry.hits || 0) + 1;
    cacheIndex[cacheKey].hits = cacheEntry.hits;
    fs.writeFileSync(analysisFile, JSON.stringify(cacheEntry, null, 2));
    saveCacheIndex();

    console.log(`[Cache] Cache hit for log analysis (hits: ${cacheEntry.hits})`);
    return cacheEntry.analysis;
  } catch (err) {
    console.error('[Cache] Error retrieving cached analysis:', err.message);
    return null;
  }
}

/**
 * Save cache index to disk
 */
function saveCacheIndex() {
  try {
    fs.writeFileSync(CACHE_INDEX_FILE, JSON.stringify(cacheIndex, null, 2));
  } catch (err) {
    console.error('[Cache] Error saving cache index:', err.message);
  }
}

/**
 * Get cache statistics
 */
function getCacheStats() {
  const stats = {
    total_entries: Object.keys(cacheIndex).length,
    by_type: {
      error_solutions: 0,
      analyses: 0,
    },
    total_hits: 0,
    entries: [],
  };

  for (const [key, entry] of Object.entries(cacheIndex)) {
    if (entry.type === 'analysis') {
      stats.by_type.analyses++;
    } else {
      stats.by_type.error_solutions++;
    }
    stats.total_hits += entry.hits || 0;
    stats.entries.push({
      key,
      ...entry,
      hits: entry.hits || 0,
    });
  }

  return stats;
}

/**
 * Clear cache
 */
function clearCache() {
  try {
    const files = fs.readdirSync(CACHE_DIR);
    for (const file of files) {
      fs.unlinkSync(path.join(CACHE_DIR, file));
    }
    cacheIndex = {};
    console.log('[Cache] Cache cleared');
    return true;
  } catch (err) {
    console.error('[Cache] Error clearing cache:', err.message);
    return false;
  }
}

module.exports = {
  initCache,
  cacheErrorSolution,
  getCachedSolution,
  cacheLogAnalysis,
  getCachedAnalysis,
  getCacheStats,
  clearCache,
  generateErrorKey,
  hashLogContent,
};
