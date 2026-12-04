/*
 * Demo backend: runs CORE against tables kept in this browser (localStorage).
 * Used automatically when config.js has no API_URL. Nothing leaves the browser.
 */
var DemoEnv = (function () {
  'use strict';
  var KEY = 'isp-billing-demo-v1';
  var db = null;

  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage blocked */ } }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function tbl(t) { if (!db[t]) db[t] = []; return db[t]; }
  function idx(t, id) {
    var key = CORE.KEYS[t], rows = tbl(t), s = String(id).trim().toLowerCase();
    for (var i = 0; i < rows.length; i++) if (String(rows[i][key]).trim().toLowerCase() === s) return i;
    throw new Error(t + ' "' + id + '" not found.');
  }
  function hash(text) {                       // demo-only hash; the real backend uses SHA-256
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }

  var env = {
    all: function (t) { return copy(tbl(t)); },
    insertMany: function (t, rows) { rows.forEach(function (r) { tbl(t).push(copy(r)); }); save(); },
    update: function (t, id, patch) {
      var i = idx(t, id), row = tbl(t)[i];
      Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
      save(); return copy(row);
    },
    remove: function (t, id) { tbl(t).splice(idx(t, id), 1); save(); },
    hmac: function (text) { return hash('demo-secret|' + text); },
    sha256: function (text) { return hash(text); },
    now: function () { return new Date(); },
    withLock: function (fn) { return fn(); },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) { } db = null; init(); }
  };

  function seed() {
    db = { Users: [], Plans: [], Customers: [], Receipts: [], Settings: [], Log: [] };
    var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })(42);
    var pick = function (a) { return a[Math.floor(rnd() * a.length)]; };
    var areas = ['Achrafieh', 'Hamra', 'Badaro', 'Mar Mikhael', 'Verdun'];
    var s = CORE.DEFAULT_SETTINGS, k;
    for (k in s) db.Settings.push({ Key: k, Value: s[k] });
    db.Settings.forEach(function (r) {
      if (r.Key === 'CompanyName') r.Value = 'CityNet Internet';
      if (r.Key === 'CompanyPhone') r.Value = '01 234 567';
      if (r.Key === 'CompanyAddress') r.Value = 'Main Street, Beirut';
      if (r.Key === 'Areas') r.Value = areas.join(', ');
    });
    db.Users = [
      { Username: 'admin', Password: 'admin123', Role: 'admin', FullName: 'Office Admin', Phone: '', Areas: '', Active: 'TRUE' },
      { Username: 'karim', Password: 'worker123', Role: 'worker', FullName: 'Karim Haddad', Phone: '03 111 222', Areas: 'Achrafieh, Badaro, Mar Mikhael', Active: 'TRUE' },
      { Username: 'rami', Password: 'worker123', Role: 'worker', FullName: 'Rami Khoury', Phone: '03 333 444', Areas: 'Hamra, Verdun', Active: 'TRUE' }
    ];
    db.Plans = [
      { PlanID: 'P001', Name: 'Home 50', Type: 'Fiber', Speed: '50 Mbps', MonthlyPrice: 25, YearlyPrice: 270, Description: 'Unlimited', Active: 'TRUE' },
      { PlanID: 'P002', Name: 'Home 100', Type: 'Fiber', Speed: '100 Mbps', MonthlyPrice: 35, YearlyPrice: 380, Description: 'Unlimited', Active: 'TRUE' },
      { PlanID: 'P003', Name: 'Home 300', Type: 'Fiber', Speed: '300 Mbps', MonthlyPrice: 55, YearlyPrice: 600, Description: 'Unlimited + static IP', Active: 'TRUE' },
      { PlanID: 'P004', Name: 'Air 10', Type: 'Wireless', Speed: '10 Mbps', MonthlyPrice: 15, YearlyPrice: 160, Description: '', Active: 'TRUE' },
      { PlanID: 'P005', Name: 'Air 20', Type: 'Wireless', Speed: '20 Mbps', MonthlyPrice: 20, YearlyPrice: 215, Description: '', Active: 'TRUE' },
      { PlanID: 'P006', Name: 'Business 500', Type: 'Fiber', Speed: '500 Mbps', MonthlyPrice: 120, YearlyPrice: 1300, Description: 'SLA, 4 static IPs', Active: 'TRUE' }
    ];
    var first = ['Ali', 'Maya', 'Georges', 'Rana', 'Hassan', 'Nour', 'Elie', 'Lara', 'Omar', 'Rita', 'Fadi', 'Sara',
      'Joe', 'Hiba', 'Tony', 'Dana', 'Samir', 'Layal', 'Wael', 'Carla', 'Ziad', 'Mira', 'Bilal', 'Yara', 'Charbel', 'Nadine'];
    var last = ['Khalil', 'Nassar', 'Haddad', 'Saab', 'Aoun', 'Fares', 'Saleh', 'Daher', 'Mansour', 'Hayek', 'Abboud', 'Zein'];
    var now = new Date(), thisMonth = CORE.monthKey(now);
    for (var i = 0; i < 34; i++) {
      var plan = db.Plans[i % 6 === 5 && i > 20 ? 5 : Math.floor(rnd() * 5)];
      var startMonth = CORE.addMonths(thisMonth, -Math.floor(rnd() * 26) - 1);
      if (i > 30) startMonth = thisMonth;                          // a few new ones this month
      var yearly = rnd() < 0.15;
      db.Customers.push({
        CustomerID: 'C' + ('000' + (i + 1)).slice(-4), FullName: first[i % first.length] + ' ' + pick(last),
        Phone: '0' + pick(['3', '70', '71', '76', '81']) + ' ' + (100000 + Math.floor(rnd() * 899999)),
        Area: areas[i % areas.length], Address: 'Bldg ' + (1 + Math.floor(rnd() * 40)) + ', Floor ' + (1 + Math.floor(rnd() * 9)),
        PlanID: plan.PlanID, Cycle: yearly ? 'Yearly' : 'Monthly', CustomPrice: '',
        StartDate: startMonth + '-' + ('0' + (1 + Math.floor(rnd() * 27))).slice(-2),
        Status: i === 7 ? 'Suspended' : 'Active',
        Config: JSON.stringify({ 'PPPoE Username': 'cn' + (1000 + i), 'IP Address': '10.20.' + (i % 5) + '.' + (10 + i),
          'MAC Address': 'AC:84:C6:' + (10 + i) + ':4F:' + (20 + i), 'Router Model': pick(['TP-Link EC220', 'Huawei HG8145', 'Mikrotik hAP']), 'VLAN': String(100 + (i % 5)) }),
        Notes: '', CreatedAt: new Date(startMonth + '-01T09:00:00').toISOString()
      });
    }
    var sys = { Username: 'system', FullName: 'Automatic' };
    var workerFor = function (area) { return /Hamra|Verdun/.test(area) ? db.Users[2] : db.Users[1]; };
    for (var m = -6; m <= 0; m++) {
      var mk = CORE.addMonths(thisMonth, m);
      CORE.generateReceipts(env, mk, sys);
      db.Receipts.forEach(function (r) {
        if (r.PeriodStart.slice(0, 7) !== mk || r.Status !== 'Unpaid') return;
        var chance = m === 0 ? 0.45 : (m === -1 ? 0.8 : 0.94);
        if (rnd() > chance) return;
        var w = workerFor(r.Area);
        var day = m === 0 ? 1 + Math.floor(rnd() * Math.max(1, now.getDate() - 1)) : 1 + Math.floor(rnd() * 25);
        var paidAt = new Date(mk + '-' + ('0' + day).slice(-2) + 'T' + ('0' + (9 + Math.floor(rnd() * 8))).slice(-2) + ':15:00');
        if (paidAt > now) paidAt = new Date(now.getTime() - 3600 * 1000);
        r.Status = 'Paid'; r.PaidAt = paidAt.toISOString(); r.CollectedBy = w.Username; r.CollectedByName = w.FullName;
        r.AmountPaid = r.Amount; r.Method = rnd() < 0.8 ? 'Cash' : 'Wallet';
        if (m < -1 || (m === -1 && rnd() < 0.5)) { r.Settled = 'TRUE'; r.SettledAt = paidAt.toISOString(); r.SettledBy = 'admin'; }
      });
    }
    save();
  }

  function init() { db = load(); if (!db || !db.Users) seed(); }
  var live = typeof window !== 'undefined' && window.APP_CONFIG && window.APP_CONFIG.API_URL;
  if (!live) init();
  return env;
})();
