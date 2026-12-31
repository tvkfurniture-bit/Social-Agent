/** ErrorHandler.gs - one error type, one response shape, no secrets in logs. */
function appError_(code, message, details) {
  var e = new Error(message);
  e.appCode = code;
  e.details = details || null;
  return e;
}

function redact_(text) {
  return String(text)
    .replace(/(access_token|client_secret|api_key|key|token)=([^&\s]+)/gi, '$1=[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/g, 'Bearer [REDACTED]')
    .replace(/EAA[A-Za-z0-9]{20,}|ya29\.[A-Za-z0-9._\-]+|sk-[A-Za-z0-9_\-]{16,}|AIza[A-Za-z0-9_\-]{20,}/g, '[REDACTED]')
    .replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, '[EMAIL]');
}

/** Runs fn and returns {ok, data} or {ok, error:{code, message, details}}. */
function respond_(fn) {
  try {
    return { ok: true, data: fn() };
  } catch (e) {
    var code = e.appCode || 'INTERNAL';
    console.error(code + ': ' + redact_(e.message));
    if (code === 'INTERNAL') logError_(code, e.message);
    return {
      ok: false,
      error: {
        code: code,
        message: code === 'INTERNAL' ? 'Unexpected error. See the execution log.' : redact_(e.message),
        details: e.details || null
      }
    };
  }
}

/** Best effort: logging must never hide the original error. */
function logError_(code, message) {
  try {
    dbInsert('Error_Logs', {
      code: code, message: redact_(message).slice(0, 1000), severity: 'ERROR', resolved: false
    });
  } catch (ignored) {
    console.error('Could not write Error_Logs: ' + redact_(ignored.message));
  }
}
