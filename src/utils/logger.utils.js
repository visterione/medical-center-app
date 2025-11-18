export const SecurityLogger = {
  log: (event, details) => {
    const logEntry = {
      timestamp: new Date().toISOString(),
      event,
      details,
      userAgent: navigator.userAgent
    };
    console.log('[SECURITY]', logEntry);
    const logs = JSON.parse(localStorage.getItem('securityLogs') || '[]');
    logs.push(logEntry);
    if (logs.length > 100) logs.shift();
    localStorage.setItem('securityLogs', JSON.stringify(logs));
  }
};