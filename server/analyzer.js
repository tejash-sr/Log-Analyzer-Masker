// analyzer.js - AI-powered log analysis using Google Gemini
const { GoogleGenerativeAI } = require('@google/generative-ai');
const cache = require('./cache');
const { parseErrors, validateGeminiApiKey, generateEnhancedAnalysis, getErrorLinesForApi, extractErrorsForApi } = require('./error-parser');

// Lazy-loaded Gemini client
let genAI = null;

function getGeminiClient() {
  if (!genAI) {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY environment variable is not set');
    }
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  }
  return genAI;
}

/**
 * Analyzes masked logs to identify errors, exceptions, patterns, and provide solutions
 * @param {string} logContent - The masked log content to analyze
 * @returns {Promise<Object>} - Analysis results with errors, exceptions, patterns, and solutions
 */
async function analyzeLog(logContent) {
  if (!logContent || typeof logContent !== 'string') {
    throw new Error('Log content must be a non-empty string');
  }

  try {
    // Check if analysis is cached
    const cachedAnalysis = cache.getCachedAnalysis(logContent);
    if (cachedAnalysis) {
      console.log('[Analyzer] Returning cached analysis');
      return {
        success: true,
        analysis: cachedAnalysis,
        model: 'gemini-pro',
        from_cache: true,
      };
    }

    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY environment variable is not set. Please add it to .env file. See GEMINI_API_KEY_SETUP.md for instructions.');
    }

    // If mock mode is enabled, return mock analysis directly
    if (process.env.MOCK_MODE === 'true' || process.env.MOCK_MODE === '1') {
      console.log('[Analyzer] Mock mode enabled - returning mock analysis');
      return generateMockAnalysis(logContent);
    }

    const genAIClient = getGeminiClient();
    const model = genAIClient.getGenerativeModel({ model: 'gemini-pro' });

    const systemPrompt = `You are an expert log analyzer and debugging assistant. Your task is to analyze masked logs (where PII is replaced with 'abc', 'xxx', or '123') and provide comprehensive insights.

Analyze the logs and identify all errors, exceptions, patterns, and provide solutions. Format your response ONLY as valid JSON with these exact keys:
{
  "summary": "Brief overall summary",
  "errorCount": number,
  "errorsFound": [
    {
      "type": "error type",
      "severity": "CRITICAL|HIGH|MEDIUM|LOW",
      "message": "error message",
      "location": "where it occurred"
    }
  ],
  "patterns": ["pattern1"],
  "rootCauses": ["cause1"],
  "solutions": [
    {
      "error": "which error",
      "solution": "detailed solution",
      "steps": ["step1"],
      "priority": "HIGH"
    }
  ],
  "overallHealthScore": 75
}`;

    // Extract only error lines for API analysis (more efficient)
    const errorAnalysis = extractErrorsForApi(logContent);
    const errorLinesForApi = errorAnalysis.formattedForApi;
    
    // Use error lines if available, otherwise use truncated full log
    const contentForAnalysis = errorLinesForApi.trim() 
      ? errorLinesForApi 
      : logContent.substring(0, 2000);
    
    const userPrompt = `Analyze this masked log (error lines extracted):
${contentForAnalysis}

Total log lines: ${errorAnalysis.metadata.totalLogLines}
Error lines found: ${errorAnalysis.metadata.totalErrorLines}
Error density: ${errorAnalysis.metadata.errorPercentage}%`;

    console.log(`[Analyzer] Analyzing ${errorAnalysis.metadata.totalErrorLines} error lines out of ${errorAnalysis.metadata.totalLogLines} total lines...`);
    
    const result = await model.generateContent(userPrompt);
    const response = result.response;
    const analysisText = response.text();
    
    // Extract JSON from the response
    const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.warn('[Analyzer] Could not extract JSON, creating default response');
      return generateMockAnalysis(logContent);
    }
    
    const analysis = JSON.parse(jsonMatch[0]);

    // Cache errors found with their solutions
    if (analysis.errorsFound && Array.isArray(analysis.errorsFound)) {
      for (const error of analysis.errorsFound) {
        const solution = analysis.solutions?.find(s => s.error === error.type || s.error.includes(error.type));
        if (solution) {
          cache.cacheErrorSolution(error, solution);
        }
      }
    }

    // Cache the full analysis
    cache.cacheLogAnalysis(logContent, analysis);

    return {
      success: true,
      analysis,
      model: 'gemini-pro',
      from_cache: false,
    };
  } catch (error) {
    console.error('[Analyzer] Error analyzing log:', error.message);
    // Return mock response on error
    return generateMockAnalysis(logContent);
  }
}

/**
 * Generates mock analysis for demonstration
 */
function generateMockAnalysis(logContent) {
  // Use enhanced error parser for detailed analysis
  const analysis = generateEnhancedAnalysis(logContent);
  
  // Validate API key
  const apiKeyValidation = validateGeminiApiKey(process.env.GEMINI_API_KEY);
  
  return {
    success: true,
    analysis: {
      ...analysis,
      apiKeyStatus: apiKeyValidation,
      generatedBy: 'Local Error Parser'
    },
    model: 'enhanced-parser',
    note: apiKeyValidation.valid ? 'Full analysis available with real API' : `⚠️ ${apiKeyValidation.message}`
  };
}

/**
 * Analyzes only critical and high severity errors from logs
 * @param {string} logContent - The masked log content to analyze
 * @returns {Promise<Object>} - Analysis results focusing on critical issues
 */
async function analyzeCriticalErrors(logContent) {
  if (!logContent || typeof logContent !== 'string') {
    throw new Error('Log content must be a non-empty string');
  }

  try {
    // Extract only critical and high severity errors
    const criticalErrors = extractErrorsForApi(logContent, { 
      severityFilter: 'CRITICAL',
      includeLineNumbers: true,
      includeErrorType: true 
    });
    
    const highErrors = extractErrorsForApi(logContent, { 
      severityFilter: 'HIGH',
      includeLineNumbers: true,
      includeErrorType: true 
    });

    // Combine critical and high severity errors
    const combinedErrorLines = [
      ...criticalErrors.errorLines,
      ...highErrors.errorLines
    ].sort((a, b) => a.lineNumber - b.lineNumber);

    if (combinedErrorLines.length === 0) {
      return {
        success: true,
        analysis: {
          summary: 'No critical or high severity errors found in the logs',
          errorCount: 0,
          errorsFound: [],
          patterns: [],
          rootCauses: [],
          solutions: [],
          overallHealthScore: 95
        },
        model: 'error-filter',
        criticalErrorsOnly: true
      };
    }

    const errorLinesText = combinedErrorLines
      .map(e => `[Line ${e.lineNumber}] [${e.errorType}] ${e.content}`)
      .join('\n');

    // If mock mode or no API key, return enhanced analysis
    if (process.env.MOCK_MODE === 'true' || !process.env.GEMINI_API_KEY) {
      return generateMockAnalysis(errorLinesText);
    }

    const genAIClient = getGeminiClient();
    const model = genAIClient.getGenerativeModel({ model: 'gemini-pro' });

    const userPrompt = `Analyze these CRITICAL and HIGH severity error lines from masked logs:

${errorLinesText}

Focus on the most severe issues that need immediate attention. Provide detailed solutions for these critical errors only.`;

    console.log(`[Analyzer] Analyzing ${combinedErrorLines.length} critical/high severity errors...`);
    
    const result = await model.generateContent(userPrompt);
    const response = result.response;
    const analysisText = response.text();
    
    const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return generateMockAnalysis(errorLinesText);
    }
    
    const analysis = JSON.parse(jsonMatch[0]);

    return {
      success: true,
      analysis: {
        ...analysis,
        criticalErrorsAnalyzed: criticalErrors.metadata.totalErrorLines,
        highErrorsAnalyzed: highErrors.metadata.totalErrorLines,
        totalLogLines: criticalErrors.metadata.totalLogLines
      },
      model: 'gemini-pro',
      criticalErrorsOnly: true,
      from_cache: false,
    };

  } catch (error) {
    console.error('[Analyzer] Error analyzing critical errors:', error.message);
    return generateMockAnalysis(logContent);
  }
}

/**
 * Analyzes multiple logs and provides comparative analysis
 * @param {Array<string>} logContents - Array of masked log contents
 * @returns {Promise<Object>} - Comparative analysis results
 */
async function compareAnalysis(logContents) {
  if (!Array.isArray(logContents) || logContents.length === 0) {
    throw new Error('Log contents must be a non-empty array');
  }

  try {
    const genAIClient = getGeminiClient();
    const model = genAIClient.getGenerativeModel({ model: 'gemini-pro' });

    const systemPrompt = `You are an expert log analyzer specializing in comparative analysis. Compare the provided logs and identify:
1. Common issues across logs
2. Unique issues in each log
3. Evolution of errors over time
4. Improvements or regressions
5. Overall system health trends

Format as JSON with these keys:
{
  "commonIssues": ["issue1", "issue2"],
  "uniqueIssues": { "log1": ["issue"], "log2": ["issue"] },
  "trends": "description of trends",
  "improvements": ["improvement1"],
  "regressions": ["regression1"],
  "overallTrend": "improving|degrading|stable",
  "recommendations": ["recommendation1"]
}`;

    const logsFormatted = logContents
      .map((log, idx) => `--- LOG ${idx + 1} ---\n${log}`)
      .join('\n\n');

    const userPrompt = `Please perform a comparative analysis of these ${logContents.length} logs:

${logsFormatted}

Identify patterns, improvements, regressions, and trends.`;

    console.log('[Analyzer] Comparing multiple logs with Gemini...');

    const result = await model.generateContent({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: systemPrompt + '\n\n' + userPrompt,
            },
          ],
        },
      ],
    });

    const response = result.response;
    const comparativeText = response.text();
    
    // Extract JSON from the response
    const jsonMatch = comparativeText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Could not extract JSON from Gemini response');
    }
    
    const comparison = JSON.parse(jsonMatch[0]);

    return {
      success: true,
      comparison,
      logsAnalyzed: logContents.length,
    };
  } catch (error) {
    console.error('[Analyzer] Error comparing logs:', error.message);
    throw new Error(`Comparative analysis failed: ${error.message}`);
  }
}

/**
 * Generates actionable insights and optimization recommendations
 * @param {string} logContent - The masked log content
 * @returns {Promise<Object>} - Insights and recommendations
 */
async function generateInsights(logContent) {
  if (!logContent || typeof logContent !== 'string') {
    throw new Error('Log content must be a non-empty string');
  }

  try {
    // Check if insights are cached
    const cachedAnalysis = cache.getCachedAnalysis(logContent);
    if (cachedAnalysis && cachedAnalysis.insights) {
      console.log('[Analyzer] Returning cached insights');
      return {
        success: true,
        insights: cachedAnalysis.insights,
        model: 'gemini-pro',
        from_cache: true,
      };
    }

    if (!process.env.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY environment variable is not set. Please add it to .env file. See GEMINI_API_KEY_SETUP.md for instructions.');
    }

    // If mock mode is enabled, return mock insights directly
    if (process.env.MOCK_MODE === 'true' || process.env.MOCK_MODE === '1') {
      console.log('[Analyzer] Mock mode enabled - returning mock insights');
      return generateMockInsights(logContent);
    }

    const genAIClient = getGeminiClient();
    const model = genAIClient.getGenerativeModel({ model: 'gemini-pro' });

    const prompt = `Analyze this masked log and provide optimization insights:

${logContent.substring(0, 2000)}

Focus on:
1. Performance: Identify bottlenecks and optimization opportunities
2. Scalability: What could break under load?
3. Security: Any security-related patterns or concerns?
4. Reliability: What makes the system unstable?
5. Architecture: Suggestions for better design

Format your response ONLY as JSON:
{
  "performanceInsights": ["insight1"],
  "scalabilityIssues": ["issue1"],
  "securityConcerns": ["concern1"],
  "reliabilityRisks": ["risk1"],
  "recommendations": [
    {
      "area": "performance|scalability|security|reliability",
      "issue": "what's wrong",
      "solution": "how to fix",
      "estimatedImpact": "HIGH|MEDIUM|LOW",
      "estimatedEffort": "HIGH|MEDIUM|LOW"
    }
  ]
}`;

    console.log('[Analyzer] Generating insights with Gemini...');
    
    const result = await model.generateContent(prompt);
    const response = result.response;
    const insightsText = response.text();
    
    const jsonMatch = insightsText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.warn('[Analyzer] Could not extract JSON from Gemini response');
      return generateMockInsights(logContent);
    }
    
    const insights = JSON.parse(jsonMatch[0]);

    // Cache the insights along with analysis
    cache.cacheLogAnalysis(logContent, { insights });

    return {
      success: true,
      insights,
      model: 'gemini-pro',
      from_cache: false,
    };
  } catch (error) {
    console.error('[Analyzer] Error generating insights:', error.message);
    // Return mock insights on error
    return generateMockInsights(logContent);
  }
}

/**
 * Generates mock insights for demonstration
 */
function generateMockInsights(logContent) {
  const hasSlowQueries = /slow|SLOW|duration|timeout/i.test(logContent);
  const hasErrors = /error|Error|ERROR/i.test(logContent);
  const hasMemory = /memory|Memory|RAM|heap/i.test(logContent);

  return {
    success: true,
    insights: {
      performanceInsights: [
        'High number of repeated operations detected in logs',
        hasSlowQueries ? 'Potential slow database queries causing delays' : 'Check query optimization opportunities',
        'Consider implementing caching layer for frequently accessed data'
      ],
      scalabilityIssues: [
        'Current error rate may increase under load',
        hasMemory ? 'Memory usage patterns suggest potential memory leak' : 'Monitor memory consumption during peak hours',
        'Database connection pooling should be reviewed'
      ],
      securityConcerns: [
        'Log aggregation should be secured with encryption',
        'Ensure sensitive data is properly masked (already done)',
        'Consider implementing request rate limiting'
      ],
      reliabilityRisks: [
        hasErrors ? 'Multiple error types suggest system instability' : 'Monitor for cascading failures',
        'Implement circuit breakers for external service calls',
        'Add comprehensive error recovery mechanisms'
      ],
      recommendations: [
        {
          area: 'performance',
          issue: 'Slow operations detected',
          solution: 'Implement query optimization and caching',
          estimatedImpact: 'HIGH',
          estimatedEffort: 'MEDIUM'
        },
        {
          area: 'scalability',
          issue: 'System may not handle traffic spikes',
          solution: 'Add load balancing and auto-scaling',
          estimatedImpact: 'HIGH',
          estimatedEffort: 'HIGH'
        },
        {
          area: 'security',
          issue: 'Need comprehensive security audit',
          solution: 'Configure GEMINI_API_KEY for full security analysis',
          estimatedImpact: 'HIGH',
          estimatedEffort: 'MEDIUM'
        }
      ]
    },
    model: 'gemini-pro',
    note: 'Mock insights - Please configure GEMINI_API_KEY for full analysis'
  };
}

module.exports = {
  analyzeLog,
  analyzeCriticalErrors,
  compareAnalysis,
  generateInsights,
};
