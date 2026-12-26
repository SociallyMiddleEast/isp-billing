/**
 * ISP Billing — Google Apps Script backend (Google Sheets adapter + web API).
 *
 * Setup (full steps in README.md):
 *  1. Open your Google Sheet → Extensions → Apps Script.
 *  2. Paste this file as Code.gs and assets/core.js as Core.gs.
 *  3. Run setup() once and authorize.
 *  4. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 *  5. Put the web-app URL in config.js of the website.
 */

var CONFIG = {
  // Leave empty to use the spreadsheet this script is attached to.
  SPREADSHEET_ID: '',
  // If your users already live in a different spreadsheet, put its ID here.
  // That file needs a tab named "Users" (see README for the columns).
  USERS_SPREADSHEET_ID: ''
};

/* Self-updating (approved by the owner): the business rules are loaded from Core.gs in the GitHub repo,
   so changes pushed there go live within ~10 minutes without pasting code here again.
   If GitHub can't be reached, or the file looks wrong, the copy of Core.gs inside this project is used.
   To turn this off, set CORE_URL to ''. Anyone who can push to the repo can change what runs here. */
var CORE_URL = 'https://raw.githubusercontent.com/SociallyMiddleEast/isp-billing/main/apps-script/Core.gs';
var coreLoaded_ = false;
function loadCore_() {
  if (coreLoaded_ || !CORE_URL) return;
  coreLoaded_ = true;
  try {
    var cache = CacheService.getScriptCache();
    var src = cache.get('core_src');
    if (!src) {
      var res = UrlFetchApp.fetch(CORE_URL, { muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) return;
      src = res.getContentText();
      if (src.length < 95000) cache.put('core_src', src, 600);
    }
    if (src.indexOf('var CORE = (function') < 0) return;
    var fresh = (0, eval)(src + '\n;CORE');
    if (fresh && typeof fresh.handle === 'function' && fresh.SCHEMA) CORE = fresh;
  } catch (err) { /* keep the bundled Core.gs */ }
}

/** Run from the editor to see which version is active (bundled or from GitHub). */
function checkVersion() { loadCore_(); Logger.log('Core version: ' + (CORE.VERSION || 'old')); }

function doPost(e) {
  loadCore_();
  var req;
  try { req = JSON.parse(e.postData.contents); }
  catch (x) { return json_({ ok: false, error: 'Bad request.' }); }
  return json_(CORE.handle(SheetEnv_(), req));
}

function doGet() {
  loadCore_();
  return json_({ ok: true, message: 'ISP Billing API is running.', version: CORE.VERSION || 'old' });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor: creates missing tabs/columns, default settings and (if needed) an admin. */
function setup() {
  loadCore_();
  var env = SheetEnv_();
  Object.keys(CORE.SCHEMA).forEach(function (t) { env.all(t); });
  var msg = CORE.ensureDefaults(env);
  Logger.log(msg);
}

/** Runs on the 1st of each month (after installMonthlyTrigger) and creates that month's receipts. */
function monthlyJob() {
  loadCore_();
  var env = SheetEnv_();
  if (!CORE.isTrue(CORE.getSettings(env).AutoGenerate)) return;
  env.withLock(function () {
    var res = CORE.generateReceipts(env, CORE.monthKey(new Date()), { Username: 'system', FullName: 'Automatic' });
    Logger.log('Created ' + res.created.length + ' receipts for ' + res.period);
  });
}

/** Run once from the editor to schedule monthlyJob on day 1 of every month at ~06:00. */
function installMonthlyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'monthlyJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('monthlyJob').timeBased().onMonthDay(1).atHour(6).create();
  Logger.log('Monthly trigger installed.');
}

/* ------------------------------------------------------------------ */

function SheetEnv_() {
  var cache = {};
  var tz = Session.getScriptTimeZone();

  function book(table) {
    if (table === 'Users' && CONFIG.USERS_SPREADSHEET_ID) return SpreadsheetApp.openById(CONFIG.USERS_SPREADSHEET_ID);
    if (CONFIG.SPREADSHEET_ID) return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    return SpreadsheetApp.getActiveSpreadsheet();
  }

  function cell(v) {
    if (v instanceof Date) {
      if (v.getHours() === 0 && v.getMinutes() === 0 && v.getSeconds() === 0) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
      return v.toISOString();
    }
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    return v === null || v === undefined ? '' : String(v);
  }

  function out(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return v;
  }

  function open(table) {
    if (cache[table]) return cache[table];
    var schema = CORE.SCHEMA[table];
    var ss = book(table);
    var sh = ss.getSheetByName(table);
    var created = false;
    if (!sh) { sh = ss.insertSheet(table); created = true; }

    var lastCol = sh.getLastColumn();
    var hdr = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
    var lower = hdr.map(function (h) { return h.toLowerCase(); });
    var map = {};
    schema.forEach(function (name) {
      var i = lower.indexOf(name.toLowerCase());
      if (i < 0) {                                  // add any missing column at the end
        hdr.push(name); lower.push(name.toLowerCase()); i = hdr.length - 1;
        sh.getRange(1, i + 1).setValue(name).setFontWeight('bold');
      }
      map[name] = i;
    });
    if (created) {
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, hdr.length).setFontWeight('bold').setBackground('#eef2f7');
      // Store text columns as plain text so phone numbers keep their leading zeros, dates stay as typed.
      schema.forEach(function (name) {
        if (CORE.NUMERIC.indexOf(name) < 0) sh.getRange(2, map[name] + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
      });
    }

    var lastRow = sh.getLastRow();
    var values = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, hdr.length).getValues() : [];
    var key = CORE.KEYS[table];
    var rows = [], index = {}, missingId = [];
    var auto = { Customers: ['C', 4], Plans: ['P', 3] }[table];
    values.forEach(function (row, i) {
      var o = {};
      schema.forEach(function (name) { o[name] = cell(row[map[name]]); });
      if (row.join('').trim() === '') return;                 // empty row
      if (key && String(o[key]).trim() === '') {
        if (auto) missingId.push({ obj: o, rowNum: i + 2 }); // typed into the sheet without an ID
        return;
      }
      rows.push({ obj: o, rowNum: i + 2 });
      if (key) index[String(o[key]).trim().toLowerCase()] = rows.length - 1;
    });
    if (missingId.length) {                                    // give those rows an ID so the app can see them
      var max = 0;
      rows.forEach(function (r) { var m = String(r.obj[key]).match(/(\d+)$/); if (m && +m[1] > max) max = +m[1]; });
      missingId.forEach(function (r) {
        max++; var id = String(max); while (id.length < auto[1]) id = '0' + id; id = auto[0] + id;
        sh.getRange(r.rowNum, map[key] + 1).setValue(id);
        r.obj[key] = id;
        rows.push(r); index[id.toLowerCase()] = rows.length - 1;
      });
    }
    cache[table] = { sh: sh, hdr: hdr, map: map, rows: rows, index: index };
    return cache[table];
  }

  function find(t, table, id) {
    var pos = t.index[String(id).trim().toLowerCase()];
    if (pos === undefined) throw new Error(table + ' "' + id + '" not found.');
    return t.rows[pos];
  }

  return {
    all: function (table) {
      return open(table).rows.map(function (r) { return JSON.parse(JSON.stringify(r.obj)); });
    },
    insertMany: function (table, objs) {
      if (!objs.length) return;
      var t = open(table), sh = t.sh, schema = CORE.SCHEMA[table];
      var data = objs.map(function (o) {
        var row = t.hdr.map(function () { return ''; });
        schema.forEach(function (name) { if (o[name] !== undefined) row[t.map[name]] = out(o[name]); });
        return row;
      });
      var start = sh.getLastRow() + 1;
      var need = start + data.length - 1 - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 50);
      sh.getRange(start, 1, data.length, t.hdr.length).setValues(data);
      delete cache[table];
    },
    update: function (table, id, patch) {
      var t = open(table), r = find(t, table, id);
      var range = t.sh.getRange(r.rowNum, 1, 1, t.hdr.length);
      var row = range.getValues()[0];
      Object.keys(patch).forEach(function (k) {
        if (t.map[k] !== undefined) { row[t.map[k]] = out(patch[k]); r.obj[k] = cell(patch[k]); }
      });
      range.setValues([row]);
      return JSON.parse(JSON.stringify(r.obj));
    },
    remove: function (table, id) {
      var t = open(table), r = find(t, table, id);
      t.sh.deleteRow(r.rowNum);
      delete cache[table];
    },
    hmac: function (text) {
      var props = PropertiesService.getScriptProperties();
      var secret = props.getProperty('TOKEN_SECRET');
      if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('TOKEN_SECRET', secret); }
      return hex_(Utilities.computeHmacSha256Signature(text, secret));
    },
    sha256: function (text) {
      return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
    },
    now: function () { return new Date(); },
    withLock: function (fn) {
      var lock = LockService.getScriptLock();
      lock.waitLock(25000);
      try { return fn(); } finally { lock.releaseLock(); }
    }
  };
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
