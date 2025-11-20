const { redact } = require('./redactor.js');

const data = `username: "gabriel.lopez",
    email: "abc",
    phone: "123",
    ssn: "123",
    driverLicense: "D1234567",
    passport: "P876543210",
    creditScore: 720,
    annualIncome: 123,
    employer: "Tech Company Inc",
    employeeId: "EMP_54321"
Card type: Visa
    Card number: 123
    Expiry date: 123
    Cardholder: Olivia Anne Davis
Billing address: 789 Park Street, Apt 12B, New York, NY 123
    "email": "abc",
    "password": "Cust0merP@ss2024",
    "firstName": "Charles",
    "lastName": "Rodriguez",
    "phoneNumber": "123",
    "ssn": "123",
    "dateOfBirth": "1985-03-22",
    "address": {
        "street": "456 Elm Avenue",
        "city": "Chicago",
        "state": "IL",
        "zipCode": "123",
        "country": "USA"
    },
    "creditCard": {
        "number": "123",
        "cvv": "789",
        "expiryMonth": "12",
        "expiryYear": "2026",
        "cardholderName": "Charles M Rodriguez"
    }`;

const result = redact(data);
console.log('OUTPUT:\n', result.sanitized);
console.log('\n\nREDACTION COUNTS:\n', result.redactionCounts);
