import React, { useState, useEffect } from 'react';
import axios from 'axios';

function humanDate(s) { return new Date(s).toLocaleString(); }

export default function App() {
  const [file, setFile] = useState(null);
  const [uploads, setUploads] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const [showComparison, setShowComparison] = useState(false);
  const [activeTab, setActiveTab] = useState('masker'); // 'masker' or 'analyzer'
  const [analyzerLoading, setAnalyzerLoading] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [analyzerError, setAnalyzerError] = useState(null);
  const [insights, setInsights] = useState(null);
  const [fromCache, setFromCache] = useState(false);
  const [cacheStats, setCacheStats] = useState(null);
  const [apiKeyStatus, setApiKeyStatus] = useState(null);

  useEffect(() => { 
    fetchUploads();
    checkApiKey();
  }, []);

  async function checkApiKey() {
    try {
      const res = await axios.get('/api/analyze/validate-key');
      setApiKeyStatus(res.data);
    } catch (err) {
      console.error('Failed to check API key:', err);
    }
  }

  async function fetchUploads() {
    const res = await axios.get('/api/uploads');
    setUploads(res.data);
  }

  function downloadMaskedLog() {
    if (!detail || !detail.upload.sanitized_text) return;
    const element = document.createElement('a');
    const file = new Blob([detail.upload.sanitized_text], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = `masked_${detail.upload.filename}`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  }

  async function onUpload(e) {
    e.preventDefault();
    if (!file) return alert('Choose a file first');
    if (file.size > 5 * 1024 * 1024) return alert('Max 5MB');
    const fd = new FormData();
    fd.append('file', file);
    setLoading(true);
    try {
      const res = await axios.post('/api/upload', fd, { headers: {'Content-Type':'multipart/form-data'} });
      alert(res.data.cached ? 'File already analyzed (cached)' : 'File uploaded & masked successfully');
      setDetail({ upload: res.data.upload });
      setShowComparison(true);
      fetchUploads();
    } catch (err) {
      alert('Upload failed: ' + (err.response?.data?.error || err.message));
    } finally { setLoading(false); }
  }

  async function analyzeLog() {
    if (!detail || !detail.upload.sanitized_text) {
      setAnalyzerError('No log to analyze');
      return;
    }
    
    setAnalyzerLoading(true);
    setAnalyzerError(null);
    setAnalysis(null);
    setInsights(null);
    setFromCache(false);

    try {
      const res = await axios.post('/api/analyze', {
        logContent: detail.upload.sanitized_text
      });
      
      if (res.data.success) {
        setAnalysis(res.data.analysis);
        setFromCache(res.data.from_cache || false);
      } else {
        setAnalyzerError(res.data.error || 'Analysis failed');
      }
    } catch (err) {
      setAnalyzerError(err.response?.data?.error || err.message || 'Analysis failed');
    } finally {
      setAnalyzerLoading(false);
    }
  }

  async function generateInsights() {
    if (!detail || !detail.upload.sanitized_text) {
      setAnalyzerError('No log to analyze');
      return;
    }
    
    setAnalyzerLoading(true);
    setAnalyzerError(null);
    setInsights(null);
    setFromCache(false);

    try {
      const res = await axios.post('/api/analyze/insights', {
        logContent: detail.upload.sanitized_text
      });
      
      if (res.data.success) {
        setInsights(res.data.insights);
        setFromCache(res.data.from_cache || false);
      } else {
        setAnalyzerError(res.data.error || 'Failed to generate insights');
      }
    } catch (err) {
      setAnalyzerError(err.response?.data?.error || err.message || 'Failed to generate insights');
    } finally {
      setAnalyzerLoading(false);
    }
  }

  return (
    <div className="container">
      <h1>🔐 Log Analyzer & Masker</h1>
      <p style={{color: '#666', marginBottom: '20px'}}>Upload logs, mask sensitive data, and analyze with AI-powered insights</p>

      {/* Tab Navigation */}
      <div className="tabs">
        <button 
          className={`tab ${activeTab === 'masker' ? 'active' : ''}`}
          onClick={() => setActiveTab('masker')}
        >
          🔒 Masker
        </button>
        <button 
          className={`tab ${activeTab === 'analyzer' ? 'active' : ''}`}
          onClick={() => setActiveTab('analyzer')}
        >
          🔍 Analyzer
        </button>
      </div>

      {/* MASKER TAB */}
      {activeTab === 'masker' && (
        <>
          <section className="uploader">
            <form onSubmit={onUpload}>
              <input type="file" accept=".log,.txt,.json" onChange={e => setFile(e.target.files[0])} />
              <button type="submit" disabled={loading}>{loading ? 'Processing…' : 'Upload & Mask'}</button>
            </form>
            <p className="hint">Allowed: .log/.txt/.json — Max 5MB. Masking done locally, no AI needed.</p>
          </section>

          <section className="dashboard">
            <h2>📋 Upload History</h2>
            <table>
              <thead>
                <tr><th>File</th><th>Size</th><th>SHA256</th><th>Uploaded</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {uploads.map(u => (
                  <tr key={u.id}>
                    <td>{u.filename}</td>
                    <td>{u.size} bytes</td>
                    <td style={{maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', fontSize:'12px'}}>{u.sha256}</td>
                    <td>{humanDate(u.created_at)}</td>
                    <td>
                      <button onClick={async()=> {
                        const r = await axios.get(`/api/uploads/${u.id}`);
                        setDetail({ upload: r.data });
                        setShowComparison(false);
                      }}>View</button>
                      <button onClick={async()=> {
                        if (window.confirm('Delete this upload?')) {
                          await axios.delete(`/api/uploads/${u.id}`);
                          fetchUploads();
                          setDetail(null);
                        }
                      }} style={{marginLeft:'4px', background:'#dc2626'}}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="detail">
            <h2>📊 Masking Details</h2>
            {detail ? (
              <>
                <h3>{detail.upload.filename} <small>({detail.upload.size} bytes)</small></h3>
                
                <div style={{marginBottom: '16px', padding: '12px', background: '#f3f4f6', borderRadius: '6px'}}>
                  <strong>Redaction Summary:</strong><br/>
                  {JSON.stringify(JSON.parse(detail.upload.redaction_json), null, 2).split('\n').map((line, i) => (
                    <div key={i} style={{fontSize: '12px', fontFamily: 'monospace'}}>{line}</div>
                  ))}
                </div>

                <div style={{marginBottom: '16px'}}>
                  <button onClick={() => setShowComparison(!showComparison)} style={{background: '#0369a1'}}>
                    {showComparison ? '✕ Hide Comparison' : '⇄ Show Original vs Masked'}
                  </button>
                  <button onClick={downloadMaskedLog} style={{marginLeft: '8px', background: '#059669'}}>
                    📥 Download Masked Log
                  </button>
                </div>

                {showComparison && (
                  <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px'}}>
                    <div>
                      <h4>Original Content (Unmasked)</h4>
                      <pre style={{background:'#fef2f2', color:'#991b1b', fontSize:'11px', maxHeight: '400px', overflow: 'auto', border: '2px solid #fca5a5', padding: '8px', borderRadius: '4px'}}>
                        {detail.upload.raw_text || 'No content'}
                      </pre>
                    </div>
                    <div>
                      <h4>Masked Content (Safe to Share)</h4>
                      <pre style={{background:'#f0fdf4', color:'#15803d', fontSize:'11px', maxHeight: '400px', overflow: 'auto', border: '2px solid #86efac', padding: '8px', borderRadius: '4px'}}>
                        {detail.upload.sanitized_text}
                      </pre>
                    </div>
                  </div>
                )}
              </>
            ) : <p>👆 Upload a log file to see masking in action</p>}
          </section>
        </>
      )}

      {/* ANALYZER TAB */}
      {activeTab === 'analyzer' && (
        <>
          <section className="analyzer">
            <h2>🔍 AI-Powered Log Analyzer</h2>
            <p style={{color: '#666', marginBottom: '16px'}}>Analyze your masked logs to identify errors, exceptions, and get detailed recommendations</p>
            
            {/* API Key Status */}
            {apiKeyStatus && (
              <div style={{
                marginBottom: '16px',
                padding: '12px',
                background: apiKeyStatus.validation.valid ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${apiKeyStatus.validation.valid ? '#86efac' : '#fca5a5'}`,
                borderRadius: '6px',
                color: apiKeyStatus.validation.valid ? '#166534' : '#991b1b'
              }}>
                <strong>{apiKeyStatus.validation.valid ? '✅ API Key Valid' : '⚠️ ' + apiKeyStatus.validation.message}</strong>
                <div style={{fontSize: '13px', marginTop: '4px', color: apiKeyStatus.validation.valid ? '#15803d' : '#7c2d12'}}>
                  Key: {apiKeyStatus.keyPrefix} | Mode: {apiKeyStatus.mockModeEnabled ? 'Mock' : 'Real API'}
                </div>
              </div>
            )}
            
            {detail ? (
              <>
                <h3>Analyzing: {detail.upload.filename}</h3>
                <div style={{marginBottom: '16px', display: 'flex', gap: '8px'}}>
                  <button 
                    onClick={analyzeLog}
                    disabled={analyzerLoading}
                    style={{background: '#7c3aed'}}
                  >
                    {analyzerLoading ? '⏳ Analyzing...' : '🔍 Analyze Log'}
                  </button>
                  <button 
                    onClick={generateInsights}
                    disabled={analyzerLoading}
                    style={{background: '#06b6d4'}}
                  >
                    {analyzerLoading ? '⏳ Generating...' : '💡 Generate Insights'}
                  </button>
                </div>

                {analyzerError && (
                  <div style={{
                    padding: '12px',
                    background: '#fef2f2',
                    color: '#991b1b',
                    borderRadius: '6px',
                    marginBottom: '16px',
                    border: '1px solid #fca5a5'
                  }}>
                    <strong>Error:</strong> {analyzerError}
                  </div>
                )}

                {analysis && (
                  <div style={{background: '#f9fafb', padding: '16px', borderRadius: '8px', marginBottom: '16px', border: '1px solid #e5e7eb'}}>
                    <h4>📊 Analysis Results</h4>
                    
                    {fromCache && (
                      <div style={{marginBottom: '12px', padding: '8px', background: '#dbeafe', border: '1px solid #0284c7', borderRadius: '4px', color: '#0c4a6e'}}>
                        <strong>⚡ From Cache</strong> - This analysis was retrieved from cached data, no API call made!
                      </div>
                    )}
                    
                    <div style={{marginBottom: '12px'}}>
                      <strong>Summary:</strong> {analysis.summary}
                    </div>

                    {analysis.errorCount > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>🚨 Errors Found: {analysis.errorCount} Type(s) ({analysis.totalOccurrences} Total Occurrences)</strong>
                        {analysis.errorsFound && analysis.errorsFound.map((err, i) => (
                          <div key={i} style={{
                            marginTop: '12px',
                            padding: '12px',
                            background: '#fff',
                            borderLeft: `4px solid ${
                              err.severity === 'CRITICAL' ? '#dc2626' :
                              err.severity === 'HIGH' ? '#ea580c' :
                              err.severity === 'MEDIUM' ? '#f59e0b' :
                              '#10b981'
                            }`,
                            borderRadius: '4px'
                          }}>
                            {/* Error Header */}
                            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
                              <div><strong style={{fontSize: '15px'}}>{err.type}</strong></div>
                              <div style={{display: 'flex', gap: '8px'}}>
                                <span style={{
                                  background: err.severity === 'CRITICAL' ? '#fecaca' : err.severity === 'HIGH' ? '#fed7aa' : err.severity === 'MEDIUM' ? '#fef08a' : '#dcfce7',
                                  color: err.severity === 'CRITICAL' ? '#991b1b' : err.severity === 'HIGH' ? '#9a3412' : err.severity === 'MEDIUM' ? '#78350f' : '#166534',
                                  padding: '2px 8px',
                                  borderRadius: '3px',
                                  fontSize: '12px',
                                  fontWeight: 'bold'
                                }}>
                                  {err.severity}
                                </span>
                                <span style={{background: '#f3f4f6', padding: '2px 8px', borderRadius: '3px', fontSize: '12px'}}>
                                  {err.occurrences} occurrence{err.occurrences > 1 ? 's' : ''}
                                </span>
                              </div>
                            </div>

                            {/* Explanation */}
                            <div style={{marginBottom: '8px', fontSize: '14px', color: '#374151'}}>
                              <strong style={{color: '#111827'}}>What is this?</strong>
                              <div style={{marginTop: '4px', marginLeft: '12px', color: '#666'}}>
                                {err.message}
                              </div>
                            </div>

                            {/* Root Causes */}
                            {err.rootCauses && err.rootCauses.length > 0 && (
                              <div style={{marginBottom: '8px', fontSize: '14px'}}>
                                <strong style={{color: '#7c2d12'}}>🔍 Possible Root Causes:</strong>
                                <ul style={{marginTop: '4px', marginLeft: '16px', paddingLeft: '12px'}}>
                                  {err.rootCauses.map((cause, j) => (
                                    <li key={j} style={{color: '#666', marginBottom: '2px'}}>{cause}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {/* First Occurrence with Line Number */}
                            {err.firstLineNumber && (
                              <div style={{marginBottom: '8px', fontSize: '13px', background: '#fef3c7', padding: '8px', borderRadius: '3px', fontFamily: 'monospace', color: '#78350f', wordBreak: 'break-word', border: '1px solid #fcd34d'}}>
                                <strong>📍 Line {err.firstLineNumber}:</strong> {err.firstOccurrence}
                              </div>
                            )}
                            {!err.firstLineNumber && (
                              <div style={{marginBottom: '8px', fontSize: '13px', background: '#f3f4f6', padding: '6px', borderRadius: '3px', fontFamily: 'monospace', color: '#374151', wordBreak: 'break-word'}}>
                                <strong>📌 Example:</strong> {err.firstOccurrence}
                              </div>
                            )}

                            {/* All Line Details */}
                            {err.lineDetails && err.lineDetails.length > 0 && (
                              <details style={{fontSize: '13px', color: '#666', marginTop: '8px', cursor: 'pointer', marginBottom: '8px'}}>
                                <summary style={{fontWeight: 'bold', color: '#4b5563'}}>📋 Show all {err.lineDetails.length} occurrence{err.lineDetails.length > 1 ? 's' : ''}</summary>
                                <div style={{marginTop: '8px', background: '#f9fafb', padding: '10px', borderRadius: '3px', maxHeight: '200px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '12px', border: '1px solid #e5e7eb'}}>
                                  {err.lineDetails.map((detail, j) => (
                                    <div key={j} style={{marginBottom: '6px', paddingBottom: '6px', borderBottom: '1px solid #e5e7eb', color: '#374151'}}>
                                      <strong style={{color: '#7c3aed'}}>Line {detail.lineNumber}:</strong>
                                      <div style={{marginTop: '2px', marginLeft: '12px', color: '#555', wordBreak: 'break-word'}}>
                                        <code>{detail.line}</code>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}

                            {/* Fallback: All Occurrences (old format) */}
                            {!err.lineDetails && err.allOccurrences && err.allOccurrences.length > 1 && (
                              <details style={{fontSize: '13px', color: '#666', marginTop: '6px', cursor: 'pointer'}}>
                                <summary style={{fontWeight: 'bold', color: '#4b5563'}}>Show all {err.allOccurrences.length} occurrences</summary>
                                <div style={{marginTop: '6px', background: '#f9fafb', padding: '8px', borderRadius: '3px', maxHeight: '150px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '12px'}}>
                                  {err.allOccurrences.map((line, j) => (
                                    <div key={j} style={{marginBottom: '4px', color: '#555', borderBottom: '1px solid #e5e7eb', paddingBottom: '4px'}}>
                                      {j + 1}. {line}
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {analysis.patterns && analysis.patterns.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>🔗 Error Patterns:</strong>
                        {analysis.patterns.map((p, i) => (
                          <div key={i} style={{marginLeft: '16px', color: '#666', marginTop: '4px'}}>• {p}</div>
                        ))}
                      </div>
                    )}

                    {analysis.rootCauses && analysis.rootCauses.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>🔍 Common Root Causes:</strong>
                        {analysis.rootCauses.map((cause, i) => (
                          <div key={i} style={{marginLeft: '16px', color: '#666', marginTop: '4px'}}>• {cause}</div>
                        ))}
                      </div>
                    )}

                    {analysis.solutions && analysis.solutions.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong style={{fontSize: '16px'}}>✅ Solutions & Action Items:</strong>
                        {analysis.solutions.map((sol, i) => (
                          <div key={i} style={{marginTop: '12px', padding: '12px', background: '#f0fdf4', borderLeft: '4px solid #10b981', borderRadius: '4px'}}>
                            {/* Solution Header */}
                            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
                              <div>
                                <strong style={{fontSize: '14px', color: '#166534'}}>{sol.solution}</strong>
                                <div style={{fontSize: '12px', color: '#65a30d', marginTop: '2px'}}>For: {sol.error}</div>
                              </div>
                              <span style={{
                                background: sol.impact === 'HIGH' ? '#fca5a5' : sol.impact === 'MEDIUM' ? '#fed7aa' : '#d1fae5',
                                color: sol.impact === 'HIGH' ? '#7f1d1d' : sol.impact === 'MEDIUM' ? '#92400e' : '#065f46',
                                padding: '3px 10px',
                                borderRadius: '3px',
                                fontSize: '12px',
                                fontWeight: 'bold'
                              }}>
                                {sol.impact} Impact
                              </span>
                            </div>

                            {/* Action Steps */}
                            {sol.steps && sol.steps.length > 0 && (
                              <div style={{fontSize: '14px'}}>
                                <strong style={{color: '#166534'}}>Steps:</strong>
                                <ol style={{marginTop: '6px', marginLeft: '20px', color: '#374151'}}>
                                  {sol.steps.map((step, j) => (
                                    <li key={j} style={{marginBottom: '6px', lineHeight: '1.5'}}>
                                      {step}
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{fontSize: '14px', color: '#666', marginTop: '12px'}}>
                      <strong>Overall Health Score:</strong> {analysis.overallHealthScore}/100
                    </div>
                  </div>
                )}

                {insights && (
                  <div style={{background: '#f0f9ff', padding: '16px', borderRadius: '8px', border: '1px solid #bae6fd'}}>
                    <h4>💡 Optimization Insights</h4>
                    
                    {insights.performanceInsights && insights.performanceInsights.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>⚡ Performance:</strong>
                        {insights.performanceInsights.map((p, i) => (
                          <div key={i} style={{marginLeft: '16px', color: '#666'}}>• {p}</div>
                        ))}
                      </div>
                    )}

                    {insights.scalabilityIssues && insights.scalabilityIssues.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>📈 Scalability:</strong>
                        {insights.scalabilityIssues.map((s, i) => (
                          <div key={i} style={{marginLeft: '16px', color: '#666'}}>• {s}</div>
                        ))}
                      </div>
                    )}

                    {insights.securityConcerns && insights.securityConcerns.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>🔒 Security:</strong>
                        {insights.securityConcerns.map((s, i) => (
                          <div key={i} style={{marginLeft: '16px', color: '#666'}}>• {s}</div>
                        ))}
                      </div>
                    )}

                    {insights.priorityActions && insights.priorityActions.length > 0 && (
                      <div style={{marginBottom: '12px'}}>
                        <strong>🎯 Priority Actions:</strong>
                        {insights.priorityActions.map((a, i) => (
                          <div key={i} style={{marginLeft: '16px', color: '#666'}}>• {a}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div style={{padding: '24px', textAlign: 'center', background: '#f3f4f6', borderRadius: '8px'}}>
                <p>👈 Select a log from the Masker tab first to analyze it</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
