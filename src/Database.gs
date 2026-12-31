/**
 * Database.gs - the only file that reads or writes table rows.
 * opts: { brandId, includeDeleted, expectedVersion, where, page, pageSize }
 */
function tableDef_(table) {
  var def = getSchema_()[table];
  if (!def) throw appError_('VALIDATION', 'Unknown table: ' + table);
  return def;
}

function headersFor_(def) {
  return def.cols.map(function (c) { return c.n; }).concat(CONFIG.STANDARD_COLUMNS);
}

function controlSpreadsheet_() {
  var id = getProp_('CONTROL_SS_ID');
  if (!id) throw appError_('CONFIG_MISSING', 'Database not initialised. Run setupDatabase.');
  return SpreadsheetApp.openById(id);
}

function brandSpreadsheet_(brandId) {
  if (!brandId) throw appError_('VALIDATION', 'brandId is required for brand data.');
  var brand = dbGet('Brands', brandId);
  if (!brand.spreadsheet_id) throw appError_('CONFIG_MISSING', 'Brand database is not set up.');
  return SpreadsheetApp.openById(brand.spreadsheet_id);
}

function openTable_(table, opts) {
  var def = tableDef_(table);
  var ss = def.store === 'control' ? controlSpreadsheet_() : brandSpreadsheet_(opts && opts.brandId);
  var sheet = ss.getSheetByName(table);
  if (!sheet) throw appError_('SCHEMA', 'Missing worksheet ' + table + '. Run setupDatabase.');
  return { def: def, sheet: sheet };
}

/** Reads rows by header name, so column order in the sheet does not matter. */
function readRows_(sheet) {
  var values = sheet.getDataRange().getValues();
  var head = values[0].map(String);
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (values[i].every(function (v) { return v === ''; })) continue;
    var data = {};
    for (var j = 0; j < head.length; j++) if (head[j]) data[head[j]] = String(values[i][j]);
    rows.push({ rowNumber: i + 1, data: data, head: head });
  }
  return rows;
}

function decodeRecord_(def, data) {
  var out = {};
  def.cols.forEach(function (c) { out[c.n] = decodeValue_(c.t, data[c.n]); });
  CONFIG.STANDARD_COLUMNS.forEach(function (n) {
    out[n] = n === 'row_version' ? Number(data[n] || 0) : (data[n] || null);
  });
  return out;
}

/** Writes one row, keeping any extra columns a person added. */
function writeRow_(sheet, rowNumber, head, data) {
  if (rowNumber > sheet.getMaxRows()) {
    sheet.insertRowsAfter(sheet.getMaxRows(), 500);
    sheet.getRange(rowNumber, 1, 500, head.length).setNumberFormat('@');
  }
  var existing = sheet.getRange(rowNumber, 1, 1, head.length);
  var old = existing.getValues()[0];
  var formulas = existing.getFormulas()[0];
  var row = head.map(function (h, i) {
    if (Object.prototype.hasOwnProperty.call(data, h)) return toCell_(data[h]);
    return formulas[i] || (old[i] === '' ? '' : toCell_(old[i]));
  });
  existing.setValues([row]);
}

function findRow_(t, table, id) {
  var row = readRows_(t.sheet).filter(function (r) { return r.data[t.def.pk] === String(id); })[0];
  if (!row) throw appError_('NOT_FOUND', table + ' record not found: ' + id);
  return row;
}

/** Brand isolation: a brand_id can never disagree with the brand being worked on. */
function applyBrandScope_(table, def, data, opts) {
  var hasBrand = def.cols.some(function (c) { return c.n === 'brand_id'; });
  if (def.store !== 'brand' || !hasBrand) return;
  if (data.brand_id && data.brand_id !== opts.brandId) {
    throw appError_('FORBIDDEN', table + ': brand_id does not match the current brand.');
  }
  data.brand_id = opts.brandId;
}

function checkForeignKeys_(def, record, changed, opts) {
  def.cols.forEach(function (c) {
    if (!c.fk || !record[c.n] || changed.indexOf(c.n) < 0) return;
    var target;
    try {
      target = dbGet(c.fk, record[c.n], { brandId: opts.brandId });
    } catch (e) {
      if (e.appCode !== 'NOT_FOUND') throw e;
      throw appError_('FK_VIOLATION', c.n + ' points to a missing or deleted ' + c.fk + ' record.', { field: c.n });
    }
    var brand = record.brand_id || opts.brandId;
    if (c.fk !== 'Brands' && brand && target.brand_id && target.brand_id !== brand) {
      throw appError_('FORBIDDEN', c.n + ' belongs to another brand.', { field: c.n });
    }
  });
}

function checkUnique_(t, table, record, ownId) {
  var unique = t.def.cols.filter(function (c) { return c.uniq || c.n === t.def.pk; });
  var rows = readRows_(t.sheet); // includes deleted rows: keys are never reused
  unique.forEach(function (c) {
    var clash = rows.some(function (r) {
      return record[c.n] !== '' && r.data[c.n] === record[c.n] && r.data[t.def.pk] !== ownId;
    });
    if (clash) throw appError_('DUPLICATE', table + '.' + c.n + ' already exists.', { field: c.n });
  });
}

function rejectUnknownFields_(table, def, data) {
  var allowed = def.cols.map(function (c) { return c.n; });
  Object.keys(data).forEach(function (k) {
    if (allowed.indexOf(k) < 0) throw appError_('VALIDATION', table + ' has no field "' + k + '".', { field: k });
  });
}

function audit_(table, action, id, fields, opts) {
  if (table === 'Audit_Log' || table === 'Error_Logs' || table === 'Agent_Execution_Logs') return;
  dbInsert('Audit_Log', {
    user_id: currentUserId_(), action: action + ' ' + table,
    object_ref: (opts.brandId ? opts.brandId + '/' : '') + id,
    before_after_json: { fields: fields }, at: new Date().toISOString()
  });
}

function currentUserId_() {
  var email = currentActor_().toLowerCase();
  var sheet = controlSpreadsheet_().getSheetByName('Users');
  var row = readRows_(sheet).filter(function (r) { return r.data.email === email && !r.data.deleted_at; })[0];
  if (!row) throw appError_('FORBIDDEN', 'This account is not a registered user.');
  if (row.data.active !== 'TRUE') throw appError_('FORBIDDEN', 'This user is inactive.');
  return row.data.user_id;
}

function dbInsert(table, input, opts) {
  opts = opts || {};
  return withLock_(function () {
    var t = openTable_(table, opts);
    var data = Object.assign({}, input);
    rejectUnknownFields_(table, t.def, data);
    applyBrandScope_(table, t.def, data, opts);
    if (!data[t.def.pk]) {
      if (table === 'System_Configuration') throw appError_('VALIDATION', 'key is required');
      data[t.def.pk] = t.def.prefix + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    }
    var record = {};
    t.def.cols.forEach(function (c) { record[c.n] = encodeValue_(table, c, data[c.n]); });
    checkForeignKeys_(t.def, record, Object.keys(record), opts);
    checkUnique_(t, table, record, null);
    var now = new Date().toISOString();
    record.created_at = now;
    record.created_by = currentActor_();
    record.updated_at = now;
    record.updated_by = record.created_by;
    record.deleted_at = '';
    record.row_version = '1';
    var head = t.sheet.getRange(1, 1, 1, t.sheet.getLastColumn()).getValues()[0].map(String);
    writeRow_(t.sheet, t.sheet.getLastRow() + 1, head, record);
    audit_(table, 'CREATE', record[t.def.pk], Object.keys(input), opts);
    return decodeRecord_(t.def, record);
  });
}

function dbGet(table, id, opts) {
  opts = opts || {};
  var t = openTable_(table, opts);
  var row = findRow_(t, table, id);
  if (row.data.deleted_at && !opts.includeDeleted) {
    throw appError_('NOT_FOUND', table + ' record not found: ' + id);
  }
  return decodeRecord_(t.def, row.data);
}

/** where = exact matches. Returns {items, page, pageSize, total, hasMore}. */
function dbList(table, opts) {
  opts = opts || {};
  var t = openTable_(table, opts);
  var where = opts.where || {};
  Object.keys(where).forEach(function (k) {
    if (headersFor_(t.def).indexOf(k) < 0) throw appError_('VALIDATION', 'Unknown filter field: ' + k);
  });
  var items = readRows_(t.sheet)
    .filter(function (r) { return opts.includeDeleted || !r.data.deleted_at; })
    .map(function (r) { return decodeRecord_(t.def, r.data); })
    .filter(function (rec) {
      return Object.keys(where).every(function (k) { return rec[k] === where[k]; });
    });
  var page = Math.max(1, Math.floor(Number(opts.page) || 1));
  var size = Math.min(CONFIG.PAGE_SIZE_MAX, Math.max(1, Math.floor(Number(opts.pageSize) || CONFIG.PAGE_SIZE_DEFAULT)));
  return {
    items: items.slice((page - 1) * size, page * size),
    page: page, pageSize: size, total: items.length, hasMore: page * size < items.length
  };
}

/** Shared by update, soft delete and restore. */
function change_(table, id, opts, action, build) {
  return withLock_(function () {
    var t = openTable_(table, opts);
    if (t.def.appendOnly) throw appError_('FORBIDDEN', table + ' is append-only.');
    var row = findRow_(t, table, id);
    var version = Number(row.data.row_version || 0);
    if (opts.expectedVersion !== undefined && opts.expectedVersion !== version) {
      throw appError_('CONFLICT', 'The record changed. Reload it and try again.', { currentVersion: version });
    }
    var result = build(t, row);
    var changes = result.changes;
    changes.updated_at = new Date().toISOString();
    changes.updated_by = currentActor_();
    changes.row_version = String(version + 1);
    writeRow_(t.sheet, row.rowNumber, row.head, changes);
    audit_(table, action, String(id), result.fields, opts);
    return decodeRecord_(t.def, Object.assign({}, row.data, changes));
  });
}

function dbUpdate(table, id, patch, opts) {
  opts = opts || {};
  return change_(table, id, opts, 'UPDATE', function (t, row) {
    if (row.data.deleted_at) throw appError_('NOT_FOUND', table + ' record is deleted.');
    rejectUnknownFields_(table, t.def, patch);
    if (patch[t.def.pk] !== undefined && String(patch[t.def.pk]) !== String(id)) {
      throw appError_('FORBIDDEN', 'The primary key cannot change.');
    }
    if (patch.brand_id !== undefined && patch.brand_id !== row.data.brand_id) {
      throw appError_('FORBIDDEN', 'A record cannot move to another brand.');
    }
    var changes = {};
    t.def.cols.forEach(function (c) {
      if (Object.prototype.hasOwnProperty.call(patch, c.n)) changes[c.n] = encodeValue_(table, c, patch[c.n]);
    });
    var merged = Object.assign({}, row.data, changes);
    checkForeignKeys_(t.def, merged, Object.keys(changes), opts);
    checkUnique_(t, table, merged, String(id));
    return { changes: changes, fields: Object.keys(changes) };
  });
}

function dbSoftDelete(table, id, opts) {
  opts = opts || {};
  return change_(table, id, opts, 'DELETE', function (t, row) {
    if (table === 'System_Configuration') throw appError_('FORBIDDEN', 'Settings cannot be deleted.');
    if (row.data.deleted_at) throw appError_('NOT_FOUND', table + ' record is already deleted.');
    return { changes: { deleted_at: new Date().toISOString() }, fields: ['deleted_at'] };
  });
}

function dbRestore(table, id, opts) {
  opts = opts || {};
  return change_(table, id, opts, 'RESTORE', function () {
    return { changes: { deleted_at: '' }, fields: ['deleted_at'] };
  });
}
