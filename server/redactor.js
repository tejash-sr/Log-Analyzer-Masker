// redactor.js - Universal comprehensive log redactor
// Replaces all PII/sensitive data with simple characters:
// - TEXT: 'abc' (names, emails, usernames, domains, text)
// - SECRET: 'xxx' (API keys, tokens, passwords, DB URLs, UUIDs, encryption keys)
// - NUM: '123' (IPs, phones, SSN, credit cards, zip codes, timestamps)

// ============================================================
// ANSI REGEX - from chalk/ansi-regex (GitHub sponsor)
// Used to remove ANSI escape codes before PII redaction
// ============================================================
function ansiRegex(options = {}) {
  const { onlyFirst = false } = options;
  const ST = '(?:\\u0007|\\u001B\\u005C|\\u009C)';
  const osc = `(?:\\u001B\\][\\s\\S]*?${ST})`;
  const csi = '[\\u001B\\u009B][[\\]()#;?]*(?:\\d{1,4}(?:[;:]\\d{0,4})*)?[\\dA-PR-TZcf-nq-uy=><~]';
  const pattern = `${osc}|${csi}`;
  return new RegExp(pattern, onlyFirst ? undefined : 'g');
}

function removeAnsiCodes(text) {
  return text.replace(ansiRegex(), '');
}

// ============================================================
// SIMPLE CHARACTER PLACEHOLDERS
// ============================================================
const PLACEHOLDERS = {
  TEXT: 'abc',      // textual PII: names, emails, usernames, domains
  SECRET: 'xxx',    // secrets: API keys, tokens, passwords, private keys, UUIDs
  NUM: '123',       // numeric PII: IPs, phones, SSN, credit cards, zips
};

// ============================================================
// REGEX PATTERNS - ORDERED BY SPECIFICITY (MOST SPECIFIC FIRST)
// ============================================================

// 1. LARGE STRUCTURES (must come FIRST to avoid partial matches)
const PRIVATE_KEY = /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY(?:\s+ENCRYPTED)?-----[\s\S]+?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY(?:\s+ENCRYPTED)?-----/gi;
const PUBLIC_KEY = /-----BEGIN (?:PUBLIC KEY|CERTIFICATE|PKCS|RSA PUBLIC KEY)-----[\s\S]+?-----END (?:PUBLIC KEY|CERTIFICATE|PKCS|RSA PUBLIC KEY)-----/gi;

// 2. CLOUD PROVIDER TOKENS
const JWT_TOKEN = /\b[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\b/g;
const GITHUB_TOKEN = /ghp_[A-Za-z0-9_]{36,}/g;
const GITLAB_TOKEN = /glpat-[A-Za-z0-9_\-]{20,}/g;
const SLACK_TOKEN = /xox[bp]-[0-9]{10,13}-[A-Za-z0-9_]{24}/g;
const AWS_KEY_ID = /AKIA[0-9A-Z]{16}/g;
const K8S_TOKEN = /eyJhbGciOiJSUzI1NiIsImtpZCI6[A-Za-z0-9_\-]*/g;

// 3. URLs WITH CREDENTIALS (must come BEFORE generic URLs)
const URL_WITH_CREDS = /https?:\/\/[^:\/]+:[^@\/]+@[^\s'"<>]+/gi;

// 4. CONNECTION STRINGS & DATABASES
const DB_CONNECTION = /(?:(?:jdbc:|postgres(?:ql)?:\/\/|mongodb(?:\+srv)?:\/\/|mysql:\/\/|mariadb:\/\/|sqlite:|redis:\/\/|oracle:)[^\s,;'"]+)/gi;

// 5. REPOSITORY URLS
const GIT_REPO = /(?:git@|https?:\/\/)(?:github\.com|gitlab\.com|bitbucket\.org)[\/:][\w\-\.]+\/[\w\-\.]+\.git\b/gi;

// 6. CLOUD SERVICE URLS
const AWS_URL = /(?:s3|cloudfront|elasticache|rds|lambda|dynamodb|sqs|sns)[\.\-][a-z0-9.-]*(?:amazonaws|aws)\.com[^\s'"<>]*/gi;
const DOCKER_REGISTRY = /(?:docker\.io|gcr\.io|ecr\.amazonaws\.com|quay\.io|registry\.hub\.docker\.com)[^\s'"<>]*/gi;

// 7. GENERIC URLs (http/https)
const URL = /https?:\/\/[^\s'"<>]+/gi;

// 8. CREDIT CARDS (specific patterns FIRST, then generic)
const CREDIT_CARD_VISA = /\b4[0-9]{12}(?:[0-9]{3})?\b/g;
const CREDIT_CARD_MC = /\b5[1-5][0-9]{14}\b/g;
const CREDIT_CARD_AMEX = /\b3[47][0-9]{13}\b/g;
const CREDIT_CARD_DISCOVER = /\b6(?:011|5[0-9]{2})[0-9]{12}\b/g;
const CREDIT_CARD_GENERIC = /\b(?:\d{4}[-\s]?){3}\d{4}\b/g;

// 9. NATIONAL IDENTIFIERS (before generic numeric)
const SSN = /\b\d{3}-\d{2}-\d{4}\b/g;
const SSN_ALT = /\b\d{3}\d{2}\d{4}\b/g;

// 10. EMAIL ADDRESSES
const EMAIL = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

// 11. PHONE NUMBERS (many international formats)
const PHONE = /(?:\+\d{1,3}[-.\s]?)?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}\b/g;

// 12. CREDENTIALS WITH LABELS (password=..., username=..., etc)
const PASSWORD_FIELD = /(?:password|passwd|pwd|pass)[\s:=]{1,5}[^\s;,\n'"<>]{6,}/gi;
const PASSWORD_VALUE = /(?:\s(?:is|=)[\s]?)(?:['"]?)([A-Za-z0-9!@#$%^&*_\-=+.]{8,}?)(?:[\s]|['"]|$)/gi;  // Catch password-like values after 'is' or after =
const USERNAME_FIELD = /(?:username|user|login|uid|user_id|userid)[\s:=]{1,5}[^\s;,\n'"<>]{3,}/gi;
const API_KEY_FIELD = /(?:api[_-]?key|apikey|api_secret|secret_key)[\s:=]{1,5}[A-Za-z0-9_\-\.\/=+]{8,}/gi;
const BEARER_TOKEN = /bearer\s+[A-Za-z0-9._\-]{20,}/gi;
const AUTH_TOKEN = /(?:auth_token|authorization_token|access_token|id_token|token)[\s:=]{1,5}[^\s;,\n'"<>]{8,}/gi;
const SESSION_ID = /(?:session|sessionid|jsessionid|phpsessid|sid)[\s:=]{1,5}[A-Za-z0-9._\-]{10,}/gi;
const CSRF_TOKEN = /(?:csrf|xsrf|_token)[\s:=]{1,5}[A-Za-z0-9._\-]+/gi;

// 13. FILE PATHS & SENSITIVE LOCATIONS
const SECURE_PATHS = /(?:\/etc|\/home|\/root|\/opt|\/var|\/tmp|\/proc|\/sys)\/[A-Za-z0-9._\-\/]*/gi;
const WINDOWS_PATH = /[A-Za-z]:\\(?:[^\\\/:*?"<>|\r\n]+\\)*[^\\\/:*?"<>|\r\n]+/g;
const UNIX_PATH = /(?:\/(?:bin|sbin|lib|usr|opt|sys|etc|home|root|dev|proc|tmp|var)[A-Za-z0-9._\-/]*)+/gi;

// 14. NETWORK ADDRESSES
const IPV6 = /\b(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}\b/g;
const IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d{1,2})\.){3}(?:25[0-5]|2[0-4]\d|1?\d{1,2})\b/g;
const MAC_ADDRESS = /(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g;
const HOSTNAME_INTERNAL = /\b[a-zA-Z0-9.-]+\.(?:internal|local|svc|corp|dev|staging|cloud|example)\b/gi;

// 15. FINANCIAL
const CVV_CVC = /\b(?:cvv|cvc|cvc2|cvv2)[\s:=]{1,5}(\d{3,4})\b/gi;
const CARD_EXPIRY = /\b(?:0?[1-9]|1[0-2])\/\d{2,4}\b/g;
const IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{1,30}\b/g;

// 16. TIMESTAMPS
const ISO_TIMESTAMP = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g;
const EPOCH_TIMESTAMP = /\b(?:\d{10}|\d{13})\b/g;

// 17. IDENTIFIERS & HASHES
const UUID = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}\b/gi;
const HEX_HASH = /\b[a-fA-F0-9]{32,}\b/g;

// 18. BASE64 & BINARIES
const BASE64_IMAGE = /data:image\/[a-zA-Z0-9\/+]+;base64,[A-Za-z0-9+/=]{100,}/g;
const BASE64_PDF = /data:application\/pdf;base64,[A-Za-z0-9+/=]{100,}/g;
const BASE64_GENERIC = /\b(?:[A-Za-z0-9+/]{40,}={0,2})\b/g;

// 19. ADDRESSES & LOCATIONS
const STREET_ADDRESS = /\b\d+\s+[A-Z][a-z]*\s+(?:North|South|East|West|N|S|E|W|Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Circle|Parkway|Way|Plaza|Trail|Loop|Commons|Box|Apt|Apartment|Suite|Ste|Floor|Fl)\b/gi;
const STREET_ADDRESS_SIMPLE = /\b\d+\s+(?:North|South|East|West|N|S|E|W|Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Circle|Parkway|Way|Plaza|Trail|Loop|Commons|Box)\b/gi;
const CITY_NAME = /\b(?:New|Los|San|Fort|Saint)[\s]+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g;  // Multi-word cities
const STATE_ABBREV = /(?:^|\s)(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)(?:\s|,|$)/g;
const ZIP_CODE = /\b\d{5}(?:-\d{4})?\b/g;

// 20. IDENTIFIERS & CREDENTIALS
const DRIVER_LICENSE = /(?:driver.?license|drivers.?license|dl|dlc|license)[\s:=]{1,5}[A-Z0-9]{5,8}/gi;
const PASSPORT_ID = /(?:passport|passport.?number|passport#)[\s:=]{1,5}[A-Z0-9]{6,10}/gi;
const PASSPORT_ID_SIMPLE = /\bpassport[\s]*[A-Z0-9]{6,10}\b/gi;  // Fallback: passport followed by spaces then alphanumeric
const EMPLOYEE_ID = /(?:employee.?id|emp.?id|emp[\s:=]|employee.?number)[\s:=]{1,5}[A-Z0-9_]{4,10}/gi;

// 21. PERSONAL NAMES (near labels like firstName, lastName, name:, cardholder:, etc)
const FIRST_NAME = /(?:firstname|first_name|first|fname|given.?name)[\s:=]{1,5}[A-Z][a-z]+/gi;
const LAST_NAME = /(?:lastname|last_name|last|lname|surname|family.?name)[\s:=]{1,5}[A-Z][a-z]+/gi;
const CARDHOLDER_NAME = /(?:cardholder|cardholder.?name|card.?holder|holder.?name)[\s:=]{1,5}[A-Z][a-zA-Z\s]+/gi;
const GENERIC_NAME_PATTERN = /\b(?!(?:North|South|East|West|Street|Avenue|Road|Boulevard|Main|New|Los|San|Saint|And|Inc|Corp|LLC|Co|Ltd)\b)[A-Z][a-z]+\s+[A-Z][a-z]+\b/g;  // FirstName LastName pattern (exclude street/company names)

// 22. COMPANY & JOB INFO
const COMPANY_NAME = /(?:at|for|company|employer|organization|org|corp|works at|employed by)[\s]*[A-Z][a-zA-Z\s&\.,']{2,}(?:Inc|Corp|Co|Ltd|LLC|Company|Corporation|Corporation)\b/gi;
const EMPLOYER_KEYWORD = /(?:employer|company|organization)[\s:=]{1,5}[^\s;,\n'"<>]{3,}/gi;

// 23. FINANCIAL INFO
const ANNUAL_INCOME = /(?:annual.?income|salary|income|annual.?salary|makes?|earns?)[\s:=]{1,5}\$?[\d,]+/gi;
const CREDIT_SCORE = /(?:credit.?score|score|credit)[\s:=]{1,5}\d{3}/gi;

// 24. DATES (DOB, dates in general)
const DOB_DATE = /(?:date.?of.?birth|dob|birthdate|birth.?date)[\s:=]{1,5}\d{4}-\d{2}-\d{2}/gi;
const GENERIC_DATE = /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g;

// 25. GENERIC HIGH-VALUE TEXT FIELDS (catch remaining unmasked text)
const GENERIC_TEXT_VALUE = /[\s:=]+"([A-Za-z\s\.\&\-']{6,})"/g;  // quoted text values

// 26. LONG GENERIC HEX TOKENS
const LONG_HEX_TOKEN = /\b[A-Za-z0-9\-_]{30,}\b/g;

// 27. GENERIC KEY=VALUE SECRETS
const GENERIC_SECRET = /(?:secret|password|api_key|key|token|credential|auth)[\s:=]{1,5}[^\s;,\n'"<>]{6,}/gi;

// ============================================================
// MAIN REDACTION FUNCTION
// ============================================================

function redact(text) {
  if (!text || typeof text !== 'string') {
    return { sanitized: text || '', redactionCounts: {}, sanitizedFingerprint: '' };
  }

  // Remove ANSI escape codes first (colors, formatting, etc.)
  let sanitized = removeAnsiCodes(text);
  const counts = {};

  /**
   * Patterns array: [TYPE, REGEX, key_for_counts]
   * TYPE determines what placeholder is used: TEXT, SECRET, or NUM
   * Applied in strict order: most specific patterns first
   */
  const patterns = [
    // 1. LARGE STRUCTURES
    ['SECRET', PRIVATE_KEY, 'private_key'],
    ['SECRET', PUBLIC_KEY, 'public_key'],

    // 2. CLOUD TOKENS
    ['SECRET', JWT_TOKEN, 'jwt_token'],
    ['SECRET', GITHUB_TOKEN, 'github_token'],
    ['SECRET', GITLAB_TOKEN, 'gitlab_token'],
    ['SECRET', SLACK_TOKEN, 'slack_token'],
    ['SECRET', AWS_KEY_ID, 'aws_key'],
    ['SECRET', K8S_TOKEN, 'k8s_token'],

    // 3. URLs & CONNECTIONS
    ['SECRET', URL_WITH_CREDS, 'url_with_creds'],
    ['SECRET', DB_CONNECTION, 'db_connection'],
    ['SECRET', GIT_REPO, 'git_repo'],
    ['SECRET', AWS_URL, 'aws_url'],
    ['SECRET', DOCKER_REGISTRY, 'docker_registry'],
    ['SECRET', URL, 'url'],

    // 4. CREDIT CARDS
    ['NUM', CREDIT_CARD_VISA, 'visa'],
    ['NUM', CREDIT_CARD_MC, 'mastercard'],
    ['NUM', CREDIT_CARD_AMEX, 'amex'],
    ['NUM', CREDIT_CARD_DISCOVER, 'discover'],
    ['NUM', CREDIT_CARD_GENERIC, 'credit_card_generic'],

    // 5. PII SPECIFIC
    ['NUM', SSN, 'ssn'],
    ['NUM', SSN_ALT, 'ssn_alt'],
    ['TEXT', EMAIL, 'email'],
    ['NUM', PHONE, 'phone'],

    // 5.5. IDENTIFIERS & CREDENTIALS (before IBAN to avoid false matches)
    ['TEXT', DRIVER_LICENSE, 'driver_license'],
    ['TEXT', PASSPORT_ID, 'passport_id'],
    ['TEXT', PASSPORT_ID_SIMPLE, 'passport_id_simple'],
    ['TEXT', EMPLOYEE_ID, 'employee_id'],

    // 6. CREDENTIALS
    ['SECRET', PASSWORD_FIELD, 'password'],
    ['SECRET', PASSWORD_VALUE, 'password_value'],
    ['TEXT', USERNAME_FIELD, 'username'],
    ['SECRET', API_KEY_FIELD, 'api_key'],
    ['SECRET', BEARER_TOKEN, 'bearer_token'],
    ['SECRET', AUTH_TOKEN, 'auth_token'],
    ['SECRET', SESSION_ID, 'session_id'],
    ['SECRET', CSRF_TOKEN, 'csrf_token'],

    // 7. PATHS
    ['SECRET', SECURE_PATHS, 'secure_path'],
    ['SECRET', WINDOWS_PATH, 'windows_path'],
    ['SECRET', UNIX_PATH, 'unix_path'],

    // 8. NETWORK
    ['NUM', IPV6, 'ipv6'],
    ['NUM', IPV4, 'ipv4'],
    ['SECRET', MAC_ADDRESS, 'mac'],
    ['TEXT', HOSTNAME_INTERNAL, 'hostname'],

    // 9. FINANCIAL
    ['NUM', CVV_CVC, 'cvv'],
    ['NUM', CARD_EXPIRY, 'card_expiry'],
    ['SECRET', IBAN, 'iban'],

    // 10. TIME & IDENTIFIERS
    ['NUM', ISO_TIMESTAMP, 'iso_timestamp'],
    ['NUM', EPOCH_TIMESTAMP, 'epoch_timestamp'],
    ['SECRET', UUID, 'uuid'],
    ['SECRET', HEX_HASH, 'hex_hash'],

    // 11. BINARIES
    ['SECRET', BASE64_IMAGE, 'base64_image'],
    ['SECRET', BASE64_PDF, 'base64_pdf'],
    ['SECRET', BASE64_GENERIC, 'base64_generic'],

    // 12. ADDRESSES & LOCATIONS
    ['SECRET', STREET_ADDRESS, 'street_address'],
    ['SECRET', STREET_ADDRESS_SIMPLE, 'street_address_simple'],
    ['TEXT', CITY_NAME, 'city_name'],
    ['TEXT', STATE_ABBREV, 'state_abbrev'],
    ['NUM', ZIP_CODE, 'zip_code'],

    // 13. COMPANY & JOB INFO (before personal names to avoid false matches)
    ['TEXT', COMPANY_NAME, 'company_name'],
    ['TEXT', EMPLOYER_KEYWORD, 'employer'],

    // 15. PERSONAL NAMES (after company names)
    ['TEXT', FIRST_NAME, 'first_name'],
    ['TEXT', LAST_NAME, 'last_name'],
    ['TEXT', CARDHOLDER_NAME, 'cardholder_name'],
    ['TEXT', GENERIC_NAME_PATTERN, 'person_name'],

    // 16. FINANCIAL INFO
    ['NUM', ANNUAL_INCOME, 'annual_income'],
    ['NUM', CREDIT_SCORE, 'credit_score'],

    // 17. DATES
    ['NUM', DOB_DATE, 'dob'],
    ['NUM', GENERIC_DATE, 'date'],

    // 18. GENERIC HIGH-VALUE TEXT FIELDS (catch remaining unmasked text)
    ['TEXT', GENERIC_TEXT_VALUE, 'text_value'],

    // 19. GENERIC FALLBACKS (catch remaining high-entropy tokens)
    ['SECRET', LONG_HEX_TOKEN, 'long_token'],
    ['SECRET', GENERIC_SECRET, 'generic_secret'],
  ];

  // Apply each pattern in strict order
  patterns.forEach(([type, regex, key]) => {
    const matches = sanitized.match(regex) || [];
    if (matches.length > 0) {
      const placeholder = PLACEHOLDERS[type];
      counts[key] = matches.length;
      sanitized = sanitized.replace(regex, placeholder);
    }
  });

  // Collapse adjacent duplicate placeholders to reduce noise
  sanitized = sanitized.replace(/abc{2,}/g, 'abc');
  sanitized = sanitized.replace(/xxx{2,}/g, 'xxx');
  sanitized = sanitized.replace(/123{2,}/g, '123');

  // Create fingerprint for deduplication
  const fingerprint = sanitized
    .replace(/abc/g, '<T>')        // TEXT
    .replace(/xxx/g, '<S>')        // SECRET
    .replace(/123/g, '<N>')        // NUM
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2000);

  return { sanitized, redactionCounts: counts, sanitizedFingerprint: fingerprint };
}

module.exports = { redact };
