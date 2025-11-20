const { redact } = require('./redactor.js');

// Test 1: ANSI colored text
const ansiText = '\u001B[31mError: Password is cust0merpass2024\u001B[0m and email is john.smith@company.com';
console.log('Test 1 - ANSI Codes:');
console.log('Input:', JSON.stringify(ansiText));
console.log('Output:', redact(ansiText).sanitized);
console.log('Counts:', redact(ansiText).redactionCounts);

// Test 2: Multiple ANSI formats
const multiAnsi = '\u001B[1;32mSUCCESS\u001B[0m: User \u001B[4mAlice Johnson\u001B[0m logged in with token \u001B[33meyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c\u001B[0m';
console.log('\nTest 2 - Multiple ANSI:');
console.log('Input:', JSON.stringify(multiAnsi));
console.log('Output:', redact(multiAnsi).sanitized);
console.log('Counts:', redact(multiAnsi).redactionCounts);
