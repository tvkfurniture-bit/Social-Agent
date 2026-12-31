/** ValidationService.gs - cleans and checks every value before it is stored. */
function sanitizeText_(value) {
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function isValidDate_(text) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return false;
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Returns the stored (string) form of a value, or throws VALIDATION. */
function encodeValue_(table, col, value) {
  var label = table + '.' + col.n;
  var fail = function (why) { throw appError_('VALIDATION', label + ' ' + why, { field: col.n }); };

  if (value === null || value === undefined || value === '') {
    if (col.req) fail('is required');
    return '';
  }
  var s;
  if (col.t === 'JSON') {
    try {
      s = typeof value === 'string' ? JSON.stringify(JSON.parse(value)) : JSON.stringify(value);
    } catch (e) { fail('is not valid JSON'); }
  } else {
    if (typeof value === 'object') fail('must be a single value');
    s = sanitizeText_(value);
  }
  if (s === '') { if (col.req) fail('is required'); return ''; }
  if (s.length > CONFIG.CELL_LIMIT) fail('is too long');

  if (col.t === 'BOOL') {
    s = s.toUpperCase();
    if (s !== 'TRUE' && s !== 'FALSE') fail('must be true or false');
  } else if (col.t === 'INT' || col.t === 'NUM') {
    var n = Number(s);
    if (!isFinite(n)) fail('must be a number');
    if (col.t === 'INT' && Math.floor(n) !== n) fail('must be a whole number');
    if (col.min !== undefined && n < col.min) fail('must be at least ' + col.min);
    if (col.max !== undefined && n > col.max) fail('must be at most ' + col.max);
  } else if (col.t === 'ENUM') {
    if (col.vals.indexOf(s) < 0) fail('must be one of ' + col.vals.join(', '));
  } else if (col.t === 'EMAIL') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail('is not an email address');
    s = s.toLowerCase();
  } else if (col.t === 'URL') {
    if (!/^https?:\/\/[^\s]+$/i.test(s)) fail('must start with http:// or https://');
  } else if (col.t === 'DATE') {
    if (!isValidDate_(s)) fail('must be a real date, YYYY-MM-DD');
  } else if (col.t === 'DATETIME') {
    var m = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+\-]\d{2}:\d{2})$/.exec(s);
    if (!m || !isValidDate_(m[1])) fail('must look like 2027-02-02T18:00:00+05:30');
  }
  return s;
}

function decodeValue_(type, text) {
  if (text === '' || text === undefined) return null;
  if (type === 'BOOL') return String(text).toUpperCase() === 'TRUE';
  if (type === 'INT' || type === 'NUM') return Number(text);
  if (type === 'JSON') { try { return JSON.parse(text); } catch (e) { return null; } }
  return String(text);
}
