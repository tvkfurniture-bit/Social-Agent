/**
 * Tests.gs - runs against a temporary sandbox folder and TEST_ properties.
 * Live data is never opened. Run: runTests
 */
function runTests() {
  ENV_PREFIX = 'TEST_';
  var results = [];
  var check = function (name, fn) {
    try { fn(); results.push({ name: name, pass: true }); }
    catch (e) { results.push({ name: name, pass: false, error: redact_(e.message) }); }
  };
  var assert = function (cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); };
  var throwsCode = function (code, fn) {
    try { fn(); } catch (e) { assert(e.appCode === code, 'expected ' + code + ', got ' + (e.appCode || e.message)); return; }
    throw new Error('expected ' + code + ' but nothing failed');
  };
  var brandInput = function (name) {
    return { name: name, status: 'SETUP', timezone: 'Asia/Kolkata', auto_publish: false };
  };
  var ctx = {};

  try {
    cleanupTest_();
    check('01 missing configuration is reported', function () {
      throwsCode('CONFIG_MISSING', function () { dbList('Brands'); });
    });
    check('02 initialisation creates every control sheet and header', function () {
      ctx.init = initialiseDatabase_();
      var ss = controlSpreadsheet_(), schema = getSchema_();
      Object.keys(schema).filter(function (t) { return schema[t].store === 'control'; }).forEach(function (t) {
        var s = ss.getSheetByName(t);
        assert(s, 'missing ' + t);
        var head = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
        assert(head.join() === headersFor_(schema[t]).join(), 'headers ' + t);
        assert(head.every(function (h, i) { return head.indexOf(h) === i; }), 'duplicate header in ' + t);
      });
    });
    check('03 running setup again changes nothing', function () {
      var cfg = controlSpreadsheet_().getSheetByName('System_Configuration');
      var sheets = controlSpreadsheet_().getSheets().length, rows = cfg.getLastRow();
      setGlobalPause_(false);
      var again = initialiseDatabase_();
      assert(again.controlSpreadsheetId === ctx.init.controlSpreadsheetId, 'new file created');
      assert(controlSpreadsheet_().getSheets().length === sheets, 'sheet count changed');
      assert(cfg.getLastRow() === rows, 'rows duplicated');
      assert(isSystemPaused_() === false, 'setting overwritten');
      assert(dbList('Users').total === 1, 'owner duplicated');
    });
    check('04 create and read a brand', function () {
      ctx.a = dbInsert('Brands', brandInput('Sample Crafts'));
      var got = dbGet('Brands', ctx.a.brand_id);
      assert(got.name === 'Sample Crafts' && got.auto_publish === false && got.row_version === 1);
      assert(got.created_by && got.created_at, 'audit columns');
    });
    check('05 invalid input is rejected', function () {
      throwsCode('VALIDATION', function () { dbInsert('Brands', { name: 'x' }); });
      var bad = brandInput('x'); bad.status = 'WRONG';
      throwsCode('VALIDATION', function () { dbInsert('Brands', bad); });
      var extra = brandInput('x'); extra.colour = 'red';
      throwsCode('VALIDATION', function () { dbInsert('Brands', extra); });
      throwsCode('VALIDATION', function () {
        dbInsert('Users', { email: 'not-an-email', role: 'VIEWER', brand_scope: '*', active: true });
      });
    });
    check('06 duplicate unique value is rejected', function () {
      var u = { email: 'viewer@example.com', role: 'VIEWER', brand_scope: '*', active: true };
      dbInsert('Users', u);
      throwsCode('DUPLICATE', function () { dbInsert('Users', u); });
    });
    check('07 update raises version and stale update is refused', function () {
      var up = dbUpdate('Brands', ctx.a.brand_id, { name: 'Sample Crafts Two' }, { expectedVersion: 1 });
      assert(up.row_version === 2 && up.name === 'Sample Crafts Two');
      throwsCode('CONFLICT', function () {
        dbUpdate('Brands', ctx.a.brand_id, { name: 'Old' }, { expectedVersion: 1 });
      });
    });
    check('08 two brands get separate databases and folders', function () {
      ctx.b = dbInsert('Brands', brandInput('Sample Studio'));
      ctx.a = provisionBrandStore_(ctx.a.brand_id);
      ctx.b = provisionBrandStore_(ctx.b.brand_id);
      assert(ctx.a.spreadsheet_id && ctx.a.spreadsheet_id !== ctx.b.spreadsheet_id);
      assert(ctx.a.drive_folder_id !== ctx.b.drive_folder_id);
      var folder = DriveApp.getFolderById(ctx.a.drive_folder_id);
      CONFIG.BRAND_FOLDERS.forEach(function (n) { assert(folder.getFoldersByName(n).hasNext(), 'folder ' + n); });
      var again = provisionBrandStore_(ctx.a.brand_id);
      assert(again.spreadsheet_id === ctx.a.spreadsheet_id && again.row_version === ctx.a.row_version, 'not repeatable');
    });
    check('09 one brand cannot see or link another brand\'s data', function () {
      var A = { brandId: ctx.a.brand_id }, B = { brandId: ctx.b.brand_id };
      ctx.idea = dbInsert('Content_Ideas', { title: 'Idea A', pillar: 'EDUCATE', status: 'NEW' }, A);
      assert(ctx.idea.brand_id === ctx.a.brand_id);
      assert(dbList('Content_Ideas', B).total === 0, 'leak');
      throwsCode('NOT_FOUND', function () { dbGet('Content_Ideas', ctx.idea.idea_id, B); });
      throwsCode('FORBIDDEN', function () {
        dbInsert('Content_Ideas', { brand_id: ctx.a.brand_id, title: 'x', pillar: 'FUN', status: 'NEW' }, B);
      });
      throwsCode('FK_VIOLATION', function () {
        dbInsert('Content_Calendar', { idea_id: ctx.idea.idea_id, planned_at: '2027-02-02T18:00:00+05:30',
          platforms: 'IG', status: 'PLANNED' }, B);
      });
      var account = dbInsert('Social_Accounts', { brand_id: ctx.b.brand_id, platform: 'IG', external_id: '1',
        display_name: 'sample', mode: 'MANUAL', health: 'OK' });
      throwsCode('FORBIDDEN', function () {
        checkForeignKeys_(tableDef_('Publishing_Queue'), { account_id: account.account_id }, ['account_id'], A);
      });
    });
    check('10 soft delete, restore and append-only', function () {
      var A = { brandId: ctx.a.brand_id };
      dbSoftDelete('Content_Ideas', ctx.idea.idea_id, A);
      assert(dbList('Content_Ideas', A).total === 0);
      assert(dbList('Content_Ideas', { brandId: A.brandId, includeDeleted: true }).total === 1, 'row lost');
      dbRestore('Content_Ideas', ctx.idea.idea_id, A);
      assert(dbList('Content_Ideas', A).total === 1);
      var audit = dbList('Audit_Log').items[0];
      throwsCode('FORBIDDEN', function () { dbUpdate('Audit_Log', audit.audit_id, { action: 'x' }); });
      throwsCode('FORBIDDEN', function () { dbSoftDelete('Audit_Log', audit.audit_id); });
    });
    check('11 pagination and filters', function () {
      var A = { brandId: ctx.a.brand_id };
      ['two', 'three'].forEach(function (n) {
        dbInsert('Content_Ideas', { title: n, pillar: 'FUN', status: 'NEW' }, A);
      });
      var p = dbList('Content_Ideas', { brandId: A.brandId, pageSize: 2 });
      assert(p.total === 3 && p.items.length === 2 && p.hasMore);
      assert(dbList('Content_Ideas', { brandId: A.brandId, where: { pillar: 'FUN' } }).total === 2);
      throwsCode('VALIDATION', function () { dbList('Content_Ideas', { brandId: A.brandId, where: { nope: 1 } }); });
    });
    check('12 formula text is stored as text', function () {
      var A = { brandId: ctx.a.brand_id };
      ['=1+1', '+91 90000 00000', "'quoted", '@name', '-5 off'].forEach(function (text) {
        var r = dbInsert('Content_Ideas', { title: text, pillar: 'FUN', status: 'NEW' }, A);
        assert(dbGet('Content_Ideas', r.idea_id, A).title === text, 'changed: ' + text);
        dbUpdate('Content_Ideas', r.idea_id, { status: 'USED' }, A);
        assert(dbGet('Content_Ideas', r.idea_id, A).title === text, 'changed on update: ' + text);
      });
    });
    check('13 extra columns and added rows survive setup', function () {
      var s = controlSpreadsheet_().getSheetByName('Brands');
      var col = s.getLastColumn() + 1;
      if (col > s.getMaxColumns()) s.insertColumnsAfter(s.getMaxColumns(), 1);
      s.getRange(1, col, 2, 1).setValues([['my_note'], ['keep me']]);
      initialiseDatabase_();
      dbUpdate('Brands', ctx.a.brand_id, { name: 'Sample Crafts Three' });
      assert(s.getRange(1, col, 2, 1).getValues().join() === 'my_note,keep me');
      assert(dbList('Brands').total === 2);
    });
    check('14 locks are released after success and failure', function () {
      assert(LOCK_DEPTH_ === 0, 'lock not released by earlier tests');
      throwsCode('VALIDATION', function () { dbInsert('Brands', {}); });
      assert(LOCK_DEPTH_ === 0, 'lock not released after an error');
    });
    check('15 emergency pause fails safe', function () {
      setGlobalPause_(true);
      assert(isSystemPaused_() === true);
      setGlobalPause_(false);
      assert(isSystemPaused_() === false);
    });
    check('16 errors are redacted and standardised', function () {
      var res = respond_(function () { throw appError_('VALIDATION', 'bad token=abc123 for a@b.com'); });
      assert(res.ok === false && res.error.code === 'VALIDATION');
      assert(res.error.message.indexOf('abc123') < 0 && res.error.message.indexOf('a@b.com') < 0);
      var internal = respond_(function () { throw new Error('secret detail'); });
      assert(internal.error.code === 'INTERNAL' && internal.error.message.indexOf('secret') < 0);
      assert(dbList('Error_Logs').total === 1);
    });
  } finally {
    cleanupTest_();
    ENV_PREFIX = '';
  }

  var failed = results.filter(function (r) { return !r.pass; });
  results.forEach(function (r) { console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.pass ? '' : ' -> ' + r.error)); });
  console.log((results.length - failed.length) + '/' + results.length + ' passed');
  return { passed: results.length - failed.length, failed: failed.length, results: results };
}

/** Moves the sandbox to the Drive bin and removes TEST_ properties. */
function cleanupTest_() {
  if (ENV_PREFIX !== 'TEST_') throw new Error('cleanupTest_ only runs in test mode');
  var id = getProp_('ROOT_FOLDER_ID');
  if (id) DriveApp.getFolderById(id).setTrashed(true);
  deleteProp_('ROOT_FOLDER_ID');
  deleteProp_('CONTROL_SS_ID');
}
