/** Runs the same Tests.gs on a computer against a simulated Google environment. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

function makeEnv() {
  let seq = 0; const files = {}; const props = {}; const state = { busy: false, formulaRuns: 0 };
  const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
  class Sheet {
    constructor(name) { this.name = name; this.cells = []; this.rows = 1000; this.cols = 26; this.protections = []; }
    getMaxRows() { return this.rows; }
    getMaxColumns() { return this.cols; }
    insertRowsAfter(_, n) { this.rows += n; }
    insertColumnsAfter(_, n) { this.cols += n; }
    setFrozenRows() {}
    getLastRow() { for (let r = this.cells.length; r > 0; r--) if ((this.cells[r - 1] || []).some(v => v !== undefined && v !== '')) return r; return 0; }
    getLastColumn() { return this.cells.reduce((m, row) => { if (!row) return m; for (let c = row.length; c > m; c--) if (row[c - 1] !== undefined && row[c - 1] !== '') return c; return m; }, 0); }
    getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
    getProtections() { return this.protections; }
    getRange(r, c, nr = 1, nc = 1) {
      if (r < 1 || c < 1 || nr < 1 || nc < 1 || r + nr - 1 > this.rows || c + nc - 1 > this.cols) throw new Error('Range outside sheet ' + this.name);
      const sh = this;
      const grid = fn => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(r - 1 + i, c - 1 + j)));
      const range = {
        getValues: () => grid((y, x) => (sh.cells[y] || [])[x] ?? ''),
        getFormulas: () => grid(() => ''),
        setValues(v) {
          if (v.length !== nr || v.some(row => row.length !== nc)) throw new Error('Size mismatch');
          v.forEach((row, i) => row.forEach((val, j) => {
            let s = val;
            if (typeof s === 'string' && s.startsWith("'")) s = s.slice(1);
            else if (typeof s === 'string' && s.startsWith('=')) state.formulaRuns++;
            (sh.cells[r - 1 + i] = sh.cells[r - 1 + i] || [])[c - 1 + j] = s;
          }));
          return range;
        },
        setNumberFormat: () => range, setFontWeight: () => range, setDataValidation: () => range,
        protect() { const p = { setDescription: () => p, setWarningOnly: () => p }; sh.protections.push(p); return p; }
      };
      return range;
    }
  }
  class Folder {
    constructor(name) { this.id = 'fld' + (++seq); this.name = name; this.kids = []; this.trashed = false; files[this.id] = this; }
    getId() { return this.id; }
    createFolder(n) { const f = new Folder(n); this.kids.push(f); return f; }
    getFoldersByName(n) { return iter(this.kids.filter(k => k instanceof Folder && k.name === n && !k.trashed)); }
    getFilesByName(n) { return iter(this.kids.filter(k => k instanceof SS && k.name === n)); }
    setTrashed(t) { this.trashed = t; }
  }
  class SS {
    constructor(name) { this.id = 'ss' + (++seq); this.name = name; this.sheets = [new Sheet('Sheet1')]; this.parent = null; files[this.id] = this; }
    getId() { return this.id; }
    getSheets() { return this.sheets; }
    getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
    insertSheet(n) { if (this.getSheetByName(n)) throw new Error('Sheet exists'); const s = new Sheet(n); this.sheets.push(s); return s; }
    deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); }
    moveTo(folder) { folder.kids.push(this); this.parent = folder; }
  }
  const root = new Folder('My Drive');
  const env = {
    console: { log() {}, warn() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !state.busy, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => [...crypto.createHash(a).update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b) },
    UrlFetchApp: { fetch: (url, o) => { state.request = { url, o }; return { getResponseCode: () => state.status, getContentText: () => JSON.stringify(state.reply) }; } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    DriveApp: {
      getRootFolder: () => root, createFolder: n => root.createFolder(n),
      getFolderById: id => { if (!files[id]) throw new Error('No folder'); return files[id]; },
      getFileById: id => files[id]
    },
    SpreadsheetApp: {
      ProtectionType: { RANGE: 'RANGE' }, flush() {},
      create: n => new SS(n),
      openById: id => { if (!files[id]) throw new Error('No spreadsheet'); return files[id]; },
      newDataValidation: () => { const b = { requireValueInList: () => b, setAllowInvalid: () => b, build: () => ({}) }; return b; }
    }
  };
  return { env, state, props };
}

const { env, state, props } = makeEnv();
const ctx = vm.createContext(env);
const src = path.join(__dirname, '..', 'src');
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.gs')).sort()) {
  vm.runInContext(fs.readFileSync(path.join(src, f), 'utf8'), ctx, { filename: f });
}
const out = vm.runInContext('runTests()', ctx);
out.results.forEach(r => console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.pass ? '' : ' -> ' + r.error)));

const extra = [];
const t = (name, ok) => extra.push([name, ok]);
t('L1 no formula was ever executed', state.formulaRuns === 0);
t('L2 no test properties left behind', Object.keys(props).length === 0);
state.busy = true;
t('L3 busy lock returns LOCKED', vm.runInContext('setupDatabase()', ctx).error.code === 'LOCKED');
state.busy = false;
const first = vm.runInContext('setupDatabase()', ctx), second = vm.runInContext('setupDatabase()', ctx);
t('L4 live setup is repeatable', first.ok && second.ok && first.data.controlSpreadsheetId === second.data.controlSpreadsheetId);
const liveId = props.CONTROL_SS_ID;
vm.runInContext('runTests()', ctx);
t('L5 running tests leaves live database untouched', props.CONTROL_SS_ID === liveId);
t('L6 new system starts paused', vm.runInContext('isSystemPaused_()', ctx) === true);
extra.forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
for (const suite of ['runAgentTestsA', 'runAgentTestsB']) {
  const r = vm.runInContext(suite + '()', ctx);
  r.results.forEach(x => { console.log((x.pass ? 'PASS ' : 'FAIL ') + x.name + (x.pass ? '' : ' -> ' + x.error)); extra.push([x.name, x.pass, true]); });
}
const before = extra.length;
const call = () => vm.runInContext("anthropicCall_({role:'writer',system:'s',user:'u',toolName:'submit_x',schema:{type:'object'}}, 'claude-haiku-5-5')", ctx);
const code = () => { try { call(); return 'none'; } catch (e) { return e.appCode; } };
t('G1 missing API key is reported', code() === 'CONFIG_MISSING');
props.ANTHROPIC_API_KEY = 'dummy';
state.status = 200; state.reply = { content: [{ type: 'tool_use', name: 'submit_x', input: { a: 1 } }], usage: { input_tokens: 7, output_tokens: 3 } };
const res = call(), sent = JSON.parse(state.request.o.payload);
t('G2 request shape and reply parsing', res.input.a === 1 && res.tokensIn === 7 && sent.tool_choice.type === 'auto' && sent.tools[0].strict === true && state.request.o.headers['x-api-key'] === 'dummy');
state.reply = { content: [{ type: 'text', text: 'no tool' }], stop_reason: 'end_turn' };
t('G3 missing tool call gives no result', !call().input);
state.status = 529; t('G4 overload is retryable', code() === 'LLM_TRANSIENT');
state.status = 400; t('G5 bad request is permanent', code() === 'LLM_REJECTED');
extra.slice(before).forEach(([n, ok]) => console.log((ok ? 'PASS ' : 'FAIL ') + n));
const failed = out.failed + extra.filter(e => !e[1]).length;
console.log(`\n${out.passed + extra.filter(e => e[1]).length}/${out.results.length + extra.length} passed (simulated environment)`);
process.exit(failed ? 1 : 0);
