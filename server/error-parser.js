// error-parser.js - Advanced error parsing and categorization
const crypto = require('crypto');

/**
 * Common error patterns with detailed explanations and solutions
 */
const ERROR_PATTERNS = [
  {
    id: 'TIMEOUT',
    pattern: /timeout|timed out|time-out/i,
    title: 'Connection Timeout',
    severity: 'HIGH',
    explanation: 'The operation exceeded the maximum time limit waiting for a response from a remote service, database, or API.',
    rootCauses: [
      'Remote service is slow or unresponsive',
      'Network latency or connectivity issues',
      'Insufficient timeout configuration',
      'Resource exhaustion on server side',
      'Database connection pool exhausted'
    ],
    solutions: [
      {
        title: 'Increase Timeout Duration',
        steps: [
          'Check current timeout settings in configuration',
          'Increase timeout value based on expected response time',
          'Set appropriate timeout for different operation types',
          'Monitor and adjust based on actual performance'
        ],
        impact: 'MEDIUM'
      },
      {
        title: 'Optimize Remote Service',
        steps: [
          'Profile remote service performance',
          'Identify slow database queries',
          'Implement caching for frequently accessed data',
          'Scale resources if handling high load'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Add Retry Logic',
        steps: [
          'Implement exponential backoff retries',
          'Set maximum retry attempts (3-5)',
          'Log retry attempts for debugging',
          'Consider circuit breaker pattern for failing services'
        ],
        impact: 'MEDIUM'
      }
    ]
  },
  {
    id: 'MEMORY',
    pattern: /memory|heap|out of memory|oom|buffer|allocation failed/i,
    title: 'Memory Error',
    severity: 'CRITICAL',
    explanation: 'The application ran out of available memory, preventing it from allocating additional resources for operation.',
    rootCauses: [
      'Memory leak in application code',
      'Large objects not being garbage collected',
      'Insufficient heap size allocation',
      'Processing very large files or datasets',
      'Unbounded caches or collections'
    ],
    solutions: [
      {
        title: 'Increase Heap Size',
        steps: [
          'For Node.js: Use --max-old-space-size=4096',
          'For Java: Set -Xmx flag in startup script',
          'Monitor memory usage to find appropriate limit',
          'Restart application with new memory allocation'
        ],
        impact: 'LOW'
      },
      {
        title: 'Fix Memory Leaks',
        steps: [
          'Use memory profiling tools (heap dumps)',
          'Identify objects not being garbage collected',
          'Ensure event listeners are properly removed',
          'Check for circular references',
          'Validate database connection cleanup'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Optimize Data Processing',
        steps: [
          'Stream large files instead of loading all to memory',
          'Process data in chunks/batches',
          'Clear temporary objects after use',
          'Implement pagination for large datasets'
        ],
        impact: 'HIGH'
      }
    ]
  },
  {
    id: 'DATABASE',
    pattern: /database|db|connection|sql|query|table not found|constraint|foreign key/i,
    title: 'Database Error',
    severity: 'HIGH',
    explanation: 'An error occurred during database operation, including connection failures, query errors, or schema issues.',
    rootCauses: [
      'Database connection not established',
      'Invalid SQL query syntax',
      'Table or column does not exist',
      'Foreign key constraint violation',
      'Insufficient database permissions',
      'Database server down or unreachable'
    ],
    solutions: [
      {
        title: 'Check Database Connectivity',
        steps: [
          'Verify database server is running',
          'Check connection string/credentials',
          'Test network connectivity to database host',
          'Review firewall rules and port access',
          'Check database user permissions'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Validate SQL Queries',
        steps: [
          'Review SQL syntax for errors',
          'Verify all referenced tables and columns exist',
          'Test queries in database client first',
          'Check parameter binding in queries',
          'Review database schema changes'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Handle Constraints',
        steps: [
          'Review foreign key relationships',
          'Ensure referential integrity',
          'Handle constraint violations in code',
          'Add appropriate error messages',
          'Implement transaction rollback on errors'
        ],
        impact: 'MEDIUM'
      }
    ]
  },
  {
    id: 'NETWORK',
    pattern: /network|connection refused|econnrefused|enotfound|getaddrinfo|unreachable/i,
    title: 'Network/Connection Error',
    severity: 'HIGH',
    explanation: 'Unable to establish or maintain network connection to a remote service or host.',
    rootCauses: [
      'Remote service is down',
      'Network connectivity issue',
      'Firewall blocking connection',
      'Invalid hostname or IP address',
      'Service not listening on specified port',
      'DNS resolution failure'
    ],
    solutions: [
      {
        title: 'Verify Service Availability',
        steps: [
          'Check if target service is running',
          'Verify service is listening on correct port',
          'Test connectivity with ping/telnet',
          'Check service logs for errors',
          'Ensure service started successfully'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Check Network Configuration',
        steps: [
          'Verify hostname/IP address is correct',
          'Check DNS resolution',
          'Review firewall and security group rules',
          'Verify network connectivity between hosts',
          'Check proxy settings if applicable'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Add Retry and Fallback',
        steps: [
          'Implement retry logic with backoff',
          'Add circuit breaker pattern',
          'Implement fallback/degraded mode',
          'Add comprehensive error logging',
          'Set up alerts for persistent failures'
        ],
        impact: 'MEDIUM'
      }
    ]
  },
  {
    id: 'PERMISSION',
    pattern: /permission|denied|unauthorized|forbidden|403|access denied|not permitted/i,
    title: 'Permission/Access Error',
    severity: 'MEDIUM',
    explanation: 'The operation was denied due to insufficient permissions or authentication issues.',
    rootCauses: [
      'User lacks required permissions',
      'Authentication token expired or invalid',
      'Wrong credentials provided',
      'File/resource permissions too restrictive',
      'API key invalid or revoked'
    ],
    solutions: [
      {
        title: 'Verify Credentials',
        steps: [
          'Check username/password are correct',
          'Verify authentication token is valid',
          'Check token expiration time',
          'Refresh authentication if needed',
          'Verify API key is active and not revoked'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Grant Permissions',
        steps: [
          'Verify user role has required permissions',
          'Add user to appropriate group/role',
          'Check resource-level permissions',
          'Review and update ACLs if needed',
          'Ensure service account has necessary permissions'
        ],
        impact: 'HIGH'
      }
    ]
  },
  {
    id: 'PARSING',
    pattern: /parse|invalid json|unexpected token|malformed|syntax error|cannot read/i,
    title: 'Parsing/Format Error',
    severity: 'MEDIUM',
    explanation: 'Failed to parse data because format is invalid or corrupted.',
    rootCauses: [
      'Invalid JSON structure',
      'Encoding issues',
      'Incomplete or truncated data',
      'Wrong data format expected',
      'Corrupted data received'
    ],
    solutions: [
      {
        title: 'Validate Data Format',
        steps: [
          'Check JSON structure and syntax',
          'Verify encoding (UTF-8)',
          'Check data is complete and not truncated',
          'Validate against expected schema',
          'Log raw data for debugging'
        ],
        impact: 'MEDIUM'
      },
      {
        title: 'Add Error Handling',
        steps: [
          'Wrap parsing in try-catch block',
          'Provide helpful error messages',
          'Log problematic data for analysis',
          'Implement fallback or default values',
          'Add data validation before parsing'
        ],
        impact: 'MEDIUM'
      }
    ]
  },
  {
    id: 'RESOURCE',
    pattern: /not found|404|file not found|enoent|missing|does not exist|resource unavailable/i,
    title: 'Resource Not Found',
    severity: 'MEDIUM',
    explanation: 'The requested resource, file, or endpoint does not exist.',
    rootCauses: [
      'File path incorrect',
      'API endpoint URL wrong',
      'Resource deleted or moved',
      'Case sensitivity issues',
      'Resource not initialized'
    ],
    solutions: [
      {
        title: 'Verify Resource Location',
        steps: [
          'Check file path is correct',
          'Verify API endpoint URL',
          'Check case sensitivity (Linux)',
          'List available resources',
          'Check recent deletions/moves'
        ],
        impact: 'HIGH'
      },
      {
        title: 'Add Defensive Checks',
        steps: [
          'Check resource exists before accessing',
          'Provide better error messages',
          'Implement fallback resources',
          'Log all resource access attempts',
          'Monitor for missing resource errors'
        ],
        impact: 'MEDIUM'
      }
    ]
  },
  {
    id: 'EXCEPTION',
    pattern: /exception|error|failed|failure|crash|fatal/i,
    title: 'General Exception',
    severity: 'HIGH',
    explanation: 'An unexpected error occurred during execution.',
    rootCauses: [
      'Code logic error',
      'Unexpected input or state',
      'Dependency failure',
      'Resource exhaustion',
      'Concurrency issue'
    ],
    solutions: [
      {
        title: 'Debug and Trace',
        steps: [
          'Review error message and stack trace',
          'Add detailed logging around error location',
          'Reproduce error with test case',
          'Check recent code changes',
          'Review application logs for context'
        ],
        impact: 'HIGH'
      }
    ]
  }
];

/**
 * Parse log content and extract detailed errors with line numbers
 */
function parseErrors(logContent) {
  const errors = [];
  const lines = logContent.split('\n');
  const errorsByType = {};
  
  for (let lineNum = 0; lineNum < lines.length; lineNum++) {
    const line = lines[lineNum];
    if (!line.trim()) continue;
    
    // Check against all patterns
    for (const pattern of ERROR_PATTERNS) {
      if (pattern.pattern.test(line)) {
        if (!errorsByType[pattern.id]) {
          errorsByType[pattern.id] = {
            id: pattern.id,
            type: pattern.title,
            severity: pattern.severity,
            explanation: pattern.explanation,
            rootCauses: pattern.rootCauses,
            solutions: pattern.solutions,
            occurrences: 0,
            lines: [],
            lineNumbers: []
          };
        }
        
        errorsByType[pattern.id].occurrences++;
        errorsByType[pattern.id].lines.push(line.trim());
        errorsByType[pattern.id].lineNumbers.push(lineNum + 1); // 1-indexed
        break; // Each line matches first pattern only
      }
    }
  }
  
  return Object.values(errorsByType);
}

/**
 * Extract only error lines from log content
 * Returns array of {lineNumber, content, errorType, severity}
 */
function extractErrorLines(logContent) {
  const errorLines = [];
  const lines = logContent.split('\n');
  
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (!line.trim()) continue;
    
    // Check against all patterns
    for (const pattern of ERROR_PATTERNS) {
      if (pattern.pattern.test(line)) {
        errorLines.push({
          lineNumber: idx + 1, // 1-indexed
          content: line.trim(),
          errorType: pattern.title,
          errorId: pattern.id,
          severity: pattern.severity
        });
        break; // Each line matches first pattern only
      }
    }
  }
  
  return errorLines;
}

/**
 * Format error lines as a condensed string for API analysis
 */
function formatErrorLinesForApi(errorLines) {
  return errorLines
    .map(e => `[Line ${e.lineNumber}] [${e.errorType}] ${e.content}`)
    .join('\n');
}

/**
 * Extract only error lines from log content for API analysis
 * This is the main function to use when you want to send only error lines to the API
 * @param {string} logContent - Full log content
 * @param {Object} options - Configuration options
 * @returns {Object} Contains errorLinesOnly, formattedForApi, and metadata
 */
function extractErrorsForApi(logContent, options = {}) {
  const {
    includeLineNumbers = true,
    includeErrorType = true,
    maxLines = null,
    severityFilter = null // 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW' or null for all
  } = options;

  // Extract error lines
  const errorLines = extractErrorLines(logContent);
  
  // Filter by severity if specified
  let filteredLines = errorLines;
  if (severityFilter) {
    filteredLines = errorLines.filter(line => line.severity === severityFilter);
  }
  
  // Limit number of lines if specified
  if (maxLines && maxLines > 0) {
    filteredLines = filteredLines.slice(0, maxLines);
  }
  
  // Format for API
  let formattedLines;
  if (includeLineNumbers && includeErrorType) {
    formattedLines = filteredLines
      .map(e => `[Line ${e.lineNumber}] [${e.errorType}] ${e.content}`)
      .join('\n');
  } else if (includeLineNumbers && !includeErrorType) {
    formattedLines = filteredLines
      .map(e => `[Line ${e.lineNumber}] ${e.content}`)
      .join('\n');
  } else if (!includeLineNumbers && includeErrorType) {
    formattedLines = filteredLines
      .map(e => `[${e.errorType}] ${e.content}`)
      .join('\n');
  } else {
    formattedLines = filteredLines
      .map(e => e.content)
      .join('\n');
  }
  
  // Calculate statistics
  const severityCounts = filteredLines.reduce((acc, line) => {
    acc[line.severity] = (acc[line.severity] || 0) + 1;
    return acc;
  }, {});
  
  return {
    // Raw error lines data
    errorLines: filteredLines,
    
    // Formatted string ready for API
    formattedForApi: formattedLines,
    
    // Just the error text lines (most basic format)
    errorLinesOnly: filteredLines.map(e => e.content),
    
    // Metadata
    metadata: {
      totalErrorLines: filteredLines.length,
      totalLogLines: logContent.split('\n').length,
      errorPercentage: ((filteredLines.length / logContent.split('\n').length) * 100).toFixed(2),
      severityCounts,
      dateExtracted: new Date().toISOString(),
      filterApplied: severityFilter
    }
  };
}

/**
 * Quick function to get just error lines as plain text for API
 * @param {string} logContent - Full log content
 * @param {string} [severityFilter] - Optional severity filter
 * @returns {string} Error lines formatted for API analysis
 */
function getErrorLinesForApi(logContent, severityFilter = null) {
  const result = extractErrorsForApi(logContent, { 
    severityFilter,
    includeLineNumbers: true,
    includeErrorType: true 
  });
  return result.formattedForApi;
}

/**
 * Get minimal error lines (just the error text, no metadata)
 * @param {string} logContent - Full log content
 * @returns {string[]} Array of error line texts
 */
function getMinimalErrorLines(logContent) {
  const result = extractErrorsForApi(logContent, {
    includeLineNumbers: false,
    includeErrorType: false
  });
  return result.errorLinesOnly;
}

/**
 * Validate Gemini API key format
 */
function validateGeminiApiKey(key) {
  if (!key) {
    return {
      valid: false,
      message: 'API key not provided',
      error: 'MISSING_KEY'
    };
  }
  
  // Gemini API keys start with "AIza" and are typically 39 characters
  if (!key.startsWith('AIza')) {
    return {
      valid: false,
      message: 'Invalid API key format. Should start with "AIza"',
      error: 'INVALID_FORMAT'
    };
  }
  
  if (key.length < 35 || key.length > 50) {
    return {
      valid: false,
      message: `Invalid API key length: ${key.length}. Expected 35-50 characters`,
      error: 'INVALID_LENGTH'
    };
  }
  
  return {
    valid: true,
    message: 'API key format is valid',
    error: null
  };
}

/**
 * Generate enhanced analysis with detailed error explanations
 */
function generateEnhancedAnalysis(logContent) {
  const errors = parseErrors(logContent);
  
  // Sort by severity (CRITICAL > HIGH > MEDIUM > LOW)
  const severityOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  errors.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  
  // Group solutions
  const allSolutions = [];
  const usedSolutionTitles = new Set();
  
  for (const error of errors) {
    for (const solution of error.solutions || []) {
      const key = `${error.type}|${solution.title}`;
      if (!usedSolutionTitles.has(key)) {
        allSolutions.push({
          error: error.type,
          solution: solution.title,
          steps: solution.steps,
          impact: solution.impact,
          priority: severityOrder[error.severity]
        });
        usedSolutionTitles.add(key);
      }
    }
  }
  
  // Sort solutions by error priority
  allSolutions.sort((a, b) => a.priority - b.priority);
  
  return {
    summary: `Found ${errors.length} distinct error type(s) with ${errors.reduce((sum, e) => sum + e.occurrences, 0)} total occurrences`,
    errorCount: errors.length,
    totalOccurrences: errors.reduce((sum, e) => sum + e.occurrences, 0),
    errorsFound: errors.map(e => ({
      type: e.type,
      id: e.id,
      severity: e.severity,
      message: e.explanation,
      occurrences: e.occurrences,
      rootCauses: e.rootCauses,
      firstOccurrence: e.lines[0],
      firstLineNumber: e.lineNumbers[0],
      allOccurrences: e.lines,
      allLineNumbers: e.lineNumbers,
      lineDetails: e.lines.map((line, idx) => ({
        line: line,
        lineNumber: e.lineNumbers[idx]
      }))
    })),
    patterns: Array.from(new Set(errors.map(e => e.type))),
    rootCauses: Array.from(new Set(
      errors.flatMap(e => e.rootCauses || [])
    )),
    solutions: allSolutions,
    overallHealthScore: Math.max(10, 100 - (errors.length * 5) - (
      errors.filter(e => e.severity === 'CRITICAL').length * 30 +
      errors.filter(e => e.severity === 'HIGH').length * 15 +
      errors.filter(e => e.severity === 'MEDIUM').length * 5
    ))
  };
}

module.exports = {
  parseErrors,
  extractErrorLines,
  formatErrorLinesForApi,
  extractErrorsForApi,
  getErrorLinesForApi,
  getMinimalErrorLines,
  validateGeminiApiKey,
  generateEnhancedAnalysis,
  ERROR_PATTERNS
};
