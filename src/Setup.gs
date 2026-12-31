/** Setup.gs - creates structures. Safe to run again: it only adds what is missing. */
function childFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/** A stored ID that cannot be opened is an error: never silently make a second copy. */
function ensureRootFolder_() {
  var id = getProp_('ROOT_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  var found = DriveApp.getRootFolder().getFoldersByName(rootFolderName_());
  var folder = found.hasNext() ? found.next() : DriveApp.createFolder(rootFolderName_());
  setProp_('ROOT_FOLDER_ID', folder.getId());
  return folder;
}

function ensureSpreadsheet_(folder, name, knownId) {
  if (knownId) return SpreadsheetApp.openById(knownId);
  var files = folder.getFilesByName(name);
  if (files.hasNext()) return SpreadsheetApp.openById(files.next().getId());
  var ss = SpreadsheetApp.create(name);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}

function ensureSheet_(ss, table, def) {
  var sheet = ss.getSheetByName(table) || ss.insertSheet(table);
  var wanted = headersFor_(def);
  var last = sheet.getLastColumn();
  var head = last ? sheet.getRange(1, 1, 1, last).getValues()[0].map(String) : [];
  var missing = wanted.filter(function (h) { return head.indexOf(h) < 0; });
  if (!missing.length) return sheet; // already complete: change nothing

  var width = head.length + missing.length;
  if (width > sheet.getMaxColumns()) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
  }
  sheet.getRange(1, head.length + 1, sheet.getMaxRows(), missing.length).setNumberFormat('@');
  sheet.getRange(1, head.length + 1, 1, missing.length).setValues([missing]);
  sheet.getRange(1, 1, 1, width).setFontWeight('bold');
  sheet.setFrozenRows(1);

  def.cols.forEach(function (c) {
    if (missing.indexOf(c.n) < 0 || (c.t !== 'ENUM' && c.t !== 'BOOL')) return;
    var values = c.t === 'BOOL' ? ['TRUE', 'FALSE'] : c.vals;
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(values, true).setAllowInvalid(false).build();
    sheet.getRange(2, head.length + missing.indexOf(c.n) + 1, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
  });

  if (!sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).length) {
    sheet.getRange(1, 1, 1, sheet.getMaxColumns()).protect()
      .setDescription('Column headers').setWarningOnly(true);
  }
  return sheet;
}

function ensureTables_(ss, store) {
  var schema = getSchema_();
  Object.keys(schema).forEach(function (table) {
    if (schema[table].store === store) ensureSheet_(ss, table, schema[table]);
  });
  var blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
}

/** First run only: the person running setup becomes OWNER. */
function seedControl_(ss) {
  var users = ss.getSheetByName('Users');
  if (!readRows_(users).length) {
    var email = currentActor_().toLowerCase();
    if (email === 'system') throw appError_('CONFIG_MISSING', 'Cannot read your email. Run from the editor.');
    var now = new Date().toISOString();
    var head = users.getRange(1, 1, 1, users.getLastColumn()).getValues()[0].map(String);
    writeRow_(users, 2, head, {
      user_id: 'US_owner', email: email, role: 'OWNER', brand_scope: '*', active: 'TRUE',
      created_at: now, created_by: email, updated_at: now, updated_by: email, deleted_at: '', row_version: '1'
    });
  }
  var have = readRows_(ss.getSheetByName('System_Configuration')).map(function (r) { return r.data.key; });
  [['GLOBAL_PAUSE', 'TRUE'], ['SCHEMA_VERSION', CONFIG.SCHEMA_VERSION], ['TIMEZONE', 'Asia/Kolkata']]
    .forEach(function (pair) {
      if (have.indexOf(pair[0]) >= 0) return; // never overwrite a value you changed
      dbInsert('System_Configuration', { key: pair[0], value: pair[1] });
    });
}

function initialiseDatabase_() {
  return withLock_(function () {
    var root = ensureRootFolder_();
    var folder = childFolder_(root, '00_Control');
    childFolder_(root, 'Brands');
    childFolder_(root, 'Templates');
    var ss = ensureSpreadsheet_(folder, CONFIG.CONTROL_FILE_NAME, getProp_('CONTROL_SS_ID'));
    setProp_('CONTROL_SS_ID', ss.getId());
    ensureTables_(ss, 'control');
    seedControl_(ss);
    return { rootFolderId: root.getId(), controlSpreadsheetId: ss.getId() };
  });
}

/** Creates one brand's folders and spreadsheet. The Brands row must already exist. */
function provisionBrandStore_(brandId) {
  return withLock_(function () {
    var brand = dbGet('Brands', brandId);
    var brands = childFolder_(ensureRootFolder_(), 'Brands');
    var folder = brand.drive_folder_id
      ? DriveApp.getFolderById(brand.drive_folder_id)
      : childFolder_(brands, brandId);
    CONFIG.BRAND_FOLDERS.forEach(function (name) { childFolder_(folder, name); });
    var ss = ensureSpreadsheet_(folder, brandId + '_data', brand.spreadsheet_id);
    ensureTables_(ss, 'brand');
    if (brand.spreadsheet_id !== ss.getId() || brand.drive_folder_id !== folder.getId()) {
      brand = dbUpdate('Brands', brandId, { spreadsheet_id: ss.getId(), drive_folder_id: folder.getId() });
    }
    return brand;
  });
}
