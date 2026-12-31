/** SecurityService.gs - identity, spreadsheet safety, lock, emergency pause. */
function currentActor_() {
  var email = '';
  try { email = Session.getEffectiveUser().getEmail(); } catch (e) {}
  return email || 'system';
}

/** Stops text such as =IMPORTXML(...) being run as a formula. */
function toCell_(value) {
  var s = String(value);
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}

var LOCK_DEPTH_ = 0;

/** Re-entrant script lock. Flushes sheet writes before releasing. */
function withLock_(fn) {
  var lock = null;
  if (LOCK_DEPTH_ === 0) {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(CONFIG.LOCK_WAIT_MS)) {
      throw appError_('LOCKED', 'The system is busy. Try again in a moment.');
    }
  }
  LOCK_DEPTH_++;
  try {
    return fn();
  } finally {
    LOCK_DEPTH_--;
    if (lock) {
      try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    }
  }
}

function isSystemPaused_() {
  var rows = readRows_(openTable_('System_Configuration').sheet);
  var row = rows.filter(function (r) { return r.data.key === 'GLOBAL_PAUSE' && !r.data.deleted_at; })[0];
  return !row || String(row.data.value).toUpperCase() !== 'FALSE'; // fail safe: unknown means paused
}

function setGlobalPause_(paused) {
  return withLock_(function () {
    var found = dbList('System_Configuration', { where: { key: 'GLOBAL_PAUSE' } }).items[0];
    if (!found) throw appError_('SCHEMA', 'GLOBAL_PAUSE is missing. Run setupDatabase.');
    return dbUpdate('System_Configuration', found.key, { value: paused ? 'TRUE' : 'FALSE' });
  });
}
