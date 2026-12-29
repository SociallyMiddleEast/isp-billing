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
    var bundled = CORE, bundledVersion = String(CORE.VERSION || '');
    var fresh = (0, eval)(src + '\n;CORE');
    // use GitHub's copy only when it is at least as new as the one pasted into this project
    if (fresh && typeof fresh.handle === 'function' && fresh.SCHEMA && String(fresh.VERSION || '') >= bundledVersion) CORE = fresh;
    else CORE = bundled;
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

/* ---------------- Reseller panel (PROradius) — read-only ----------------
   Your reseller login is kept in Script Properties, never in the sheet or the website:
   Project Settings (gear icon) → Script properties → add RADIUS_USER and RADIUS_PASS
   (and RADIUS_URL if it isn't https://pi.mobi.net.lb). */

/** Run from the editor to test the reseller login. It changes nothing on the reseller panel. */
function testRadius() {
  var lines = radiusUsers_();
  Logger.log('Reseller panel OK: ' + lines.length + ' lines. First: ' + (lines[0] ? lines[0].username + ' / ' + lines[0].servicename : '-'));
}

/** Copies lines, status, expiry and today's usage into the sheet (every 30 minutes after installRadiusTrigger). */
function radiusJob() {
  loadCore_();
  if (!CORE.radiusSync) return;
  var env = SheetEnv_();
  var res = env.withLock(function () { return CORE.radiusSync(env, { Username: 'system', FullName: 'Automatic' }); });
  Logger.log(res.lines + ' lines synced, ' + res.newLinks + ' newly linked.');
}

/** Run once: syncs every 30 minutes. */
function installRadiusTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'radiusJob') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('radiusJob').timeBased().everyMinutes(30).create();
  Logger.log('Reseller sync scheduled every 30 minutes.');
}

function radiusConf_() {
  var pr = PropertiesService.getScriptProperties();
  var c = { url: String(pr.getProperty('RADIUS_URL') || 'https://pi.mobi.net.lb').replace(/\/+$/, ''),
    user: pr.getProperty('RADIUS_USER'), pass: pr.getProperty('RADIUS_PASS') };
  if (!c.user || !c.pass) throw new Error('Reseller login not set. In Apps Script open Project Settings → Script properties and add RADIUS_USER and RADIUS_PASS.');
  return c;
}

function findJwt_(o, depth) {
  if (depth > 4 || o === null || o === undefined) return '';
  if (typeof o === 'string') return /^[\w-]+\.[\w-]+\.[\w-]+$/.test(o) && o.length > 40 ? o : '';
  if (typeof o !== 'object') return '';
  var prefer = ['access', 'access_token', 'token'], k, t;
  for (var i = 0; i < prefer.length; i++) if (o[prefer[i]] !== undefined && (t = findJwt_(o[prefer[i]], depth + 1))) return t;
  for (k in o) if ((t = findJwt_(o[k], depth + 1))) return t;
  return '';
}

function radiusToken_(c, fresh) {
  var cache = CacheService.getScriptCache();
  if (!fresh) { var t = cache.get('radius_token'); if (t) return t; }
  var res = UrlFetchApp.fetch(c.url + '/api/token/', { method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ username: c.user, password: c.pass }), muteHttpExceptions: true, followRedirects: true });
  var code = res.getResponseCode(), body = res.getContentText(), j = null;
  try { j = JSON.parse(body); } catch (e) {}
  var tok = j ? findJwt_(j, 0) : '';
  if (!tok) throw new Error('Reseller login failed (HTTP ' + code + '): ' + String(j && (j.detail || j.message) || body).slice(0, 160));
  cache.put('radius_token', tok, 2400);
  return tok;
}

function radiusGet_(c, path) {
  var tok = radiusToken_(c, false), schemes = ['Bearer ', 'JWT '], last;
  for (var attempt = 0; attempt < 3; attempt++) {
    var scheme = schemes[attempt === 2 ? 1 : 0];
    var res = UrlFetchApp.fetch(c.url + path, { headers: { Authorization: scheme + tok, Accept: 'application/json' }, muteHttpExceptions: true });
    last = res;
    if (res.getResponseCode() === 401) { tok = radiusToken_(c, true); continue; }
    break;
  }
  if (last.getResponseCode() !== 200) throw new Error('Reseller panel answered HTTP ' + last.getResponseCode() + ' for ' + path.split('?')[0]);
  return JSON.parse(last.getContentText());
}

/** All of your lines on the reseller panel (read-only). */
function radiusUsers_() {
  var c = radiusConf_(), out = [], page = 1, total = Infinity, size = 200;
  while (out.length < total && page <= 30) {
    var j = radiusGet_(c, '/api/users?pageIndex=' + page + '&pageSize=' + size + '&sortField=username&sortOrder=asc&usersFilter=my&status=0');
    var b = j.body || j, rows = b.data || [];
    total = Number(b.itemscount) || rows.length;
    out = out.concat(rows);
    if (!rows.length) break;
    page++;
  }
  return out;
}

/** One line's daily / monthly usage split (regular, free streaming, peak). Cached 10 minutes. */
function radiusQuota_(username) {
  var cache = CacheService.getScriptCache(), key = 'rq_' + String(username).toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  var hit = cache.get(key); if (hit) return JSON.parse(hit);
  var j = radiusGet_(radiusConf_(), '/api/user/quota/?username=' + encodeURIComponent(username));
  var b = j.body || j, pick = function (a) { return (a || []).map(function (x) { return { date: String(x.date || ''), quota: Number(x.quota) || 0, free: Number(x.freequota) || 0, peak: Number(x.peak_quota) || 0 }; }); };
  var out = { daily: pick(b.dailyquota), monthly: pick(b.monthlyquota), hourly: pick(b.hourlyquota) };
  var txt = JSON.stringify(out); if (txt.length < 90000) cache.put(key, txt, 600);
  return out;
}

/** Read-only pieces of one line's page on the reseller panel (staff only). Passwords are always removed. */
function radiusPart_(part, username) {
  var u = encodeURIComponent(username);
  var paths = {
    overview: '/api/user/overview/?username=' + u,
    info: '/api/user/?username=' + u,
    quota: '/api/user/quota/?username=' + u,
    invoices: '/api/user/invoices/?username=' + u + '&pageIndex=1&pageSize=50',
    refills: '/api/user/refills?username=' + u + '&pageIndex=1&pageSize=50',
    graph: '/api/user/graph/?username=' + u
  };
  if (!paths[part]) throw new Error('Unknown section.');
  var j = radiusGet_(radiusConf_(), paths[part]);
  var b = j.body !== undefined ? j.body : j;
  if (part === 'info' && b && b.info) {               // turn ids into names, keep only the subscriber's details
    var info = b.info, name = function (list, id) { var x = (list || []).filter(function (o) { return String(o.id) === String(id) || String(o.value) === String(id); })[0]; return x ? (x.name || x.label || x.servicename || x.text || id) : id; };
    info.service_name = name(b.services, info.service); info.switch_name = name(b.switches, info['switch']);
    b = info;
  }
  return stripSecrets_(b, 0);
}
function stripSecrets_(o, d) {
  if (d > 6 || o === null || typeof o !== 'object') return o;
  if (Array.isArray(o)) return o.map(function (x) { return stripSecrets_(x, d + 1); });
  var r = {}; Object.keys(o).forEach(function (k) { if (!/pass|secret|token|pin/i.test(k)) r[k] = stripSecrets_(o[k], d + 1); });
  return r;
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
    tz: tz,
    radiusUsers: function () { return radiusUsers_(); },
    radiusQuota: function (u) { return radiusQuota_(u); },
    radiusPart: function (part, u) { return radiusPart_(part, u); },
    replaceAll: function (table, objs) {
      var t = open(table), sh = t.sh, schema = CORE.SCHEMA[table];
      var last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, t.hdr.length).clearContent();
      if (objs.length) {
        var data = objs.map(function (o) {
          var row = t.hdr.map(function () { return ''; });
          schema.forEach(function (name) { if (o[name] !== undefined) row[t.map[name]] = out(o[name]); });
          return row;
        });
        var need = 1 + data.length - sh.getMaxRows();
        if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 50);
        sh.getRange(2, 1, data.length, t.hdr.length).setValues(data);
      }
      delete cache[table];
    },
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
