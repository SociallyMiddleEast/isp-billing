/*
 * ISP Billing — core business logic.
 * Copy this file into Apps Script as Core.gs (keep apps-script/Core.gs identical).
 * It never touches Google Sheets directly; it talks to an "env" adapter:
 *   env.all(table)                -> array of row objects
 *   env.insertMany(table, rows)   -> append rows
 *   env.update(table, id, patch)  -> update one row by its key column, returns merged row
 *   env.remove(table, id)         -> delete one row
 *   env.hmac(text) / env.sha256(text) -> hex strings
 *   env.now() -> Date,  env.withLock(fn) -> runs fn exclusively
 */
var CORE = (function () {
  'use strict';

  var SCHEMA = {
    Users: ['Username', 'Password', 'Role', 'FullName', 'Phone', 'Areas', 'Active'],
    Plans: ['PlanID', 'Name', 'Type', 'Speed', 'MonthlyPrice', 'YearlyPrice', 'Description', 'Active', 'MonthlyCost'],
    Customers: ['CustomerID', 'FullName', 'Phone', 'Area', 'Address', 'PlanID', 'Cycle', 'CustomPrice',
      'StartDate', 'Status', 'Config', 'Notes', 'CreatedAt', 'PortalEnabled', 'PortalPassword', 'Free', 'RadiusUser'],
    Receipts: ['ReceiptID', 'CustomerID', 'CustomerName', 'Phone', 'Area', 'PlanName', 'Cycle', 'PeriodKey',
      'PeriodLabel', 'PeriodStart', 'PeriodEnd', 'Amount', 'Status', 'CreatedAt', 'PaidAt', 'CollectedBy',
      'CollectedByName', 'AmountPaid', 'Method', 'PaymentNotes', 'Settled', 'SettledAt', 'SettledBy',
      'NotifiedAt', 'NotifiedBy', 'ClaimMethod', 'ClaimRef', 'ClaimAmount', 'ClaimAt', 'ClaimNote'],
    Settings: ['Key', 'Value'],
    Lines: ['Username', 'Name', 'Phone', 'Address', 'Service', 'Status', 'Expired', 'Expires', 'TodayGB', 'Used', 'LimitGB',
      'LastActivity', 'Uptime', 'Reseller', 'UpdatedAt', 'Created', 'IP', 'MAC'],
    Usage: ['Key', 'Date', 'Username', 'GB'],
    LineInfo: ['Username', 'FullName', 'Mobile', 'Email', 'Nationality', 'Address', 'Region', 'Building', 'Latitude', 'Longitude',
      'CableTag', 'Landline', 'LineType', 'LineID', 'TenantName', 'TenantPhone', 'Service', 'ExpiresOn', 'Created', 'Switch', 'Collector',
      'Note', 'ImportedAt', 'UpdatedAt', 'UpdatedBy'],
    Log: ['Timestamp', 'User', 'Action', 'Details']
  };
  var KEYS = { Users: 'Username', Plans: 'PlanID', Customers: 'CustomerID', Receipts: 'ReceiptID', Settings: 'Key', Lines: 'Username', Usage: 'Key', LineInfo: 'Username' };
  var NUMERIC = ['MonthlyPrice', 'YearlyPrice', 'CustomPrice', 'Amount', 'AmountPaid', 'MonthlyCost'];

  var DEFAULT_SETTINGS = {
    CompanyName: 'My Internet Provider',
    CompanyPhone: '',
    CompanyAddress: '',
    CurrencySymbol: '$',
    SubscriptionTypes: 'Fiber, Wireless, DSL',
    CustomerFields: 'PPPoE Username, IP Address, MAC Address, Router Model, VLAN',
    Areas: '',
    PaymentMethods: 'Cash, Card, Bank transfer, Wallet',
    ReceiptSize: 'thermal',
    ReceiptFooter: 'Thank you for your payment.',
    AutoGenerate: 'TRUE',
    AutoPrint: 'TRUE',
    NotifyEnabled: 'TRUE',
    PayWhish: '',
    PayNEO: '',
    PayMyMonty: '',
    PayOther: '',
    PickupDay: '10',
    CountryCode: '961',
    NotifyTemplate: 'Dear {name}, your internet bill for {period} is {amount} ({package}). Our collector will pass by on {pickup_date}. Thank you, {company}'
  };
  var TOKEN_HOURS = 12;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December'];

  /* ---------- small helpers ---------- */
  function fail(msg) { var e = new Error(msg); e.app = true; return e; }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var n = parseFloat(str(v).replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function round2(n) { return Math.round(n * 100) / 100; }
  function isTrue(v) {
    if (v === true) return true;
    if (v === false) return false;
    return /^(true|yes|y|1|active)$/i.test(str(v));
  }
  function activeFlag(v) { return str(v) === '' ? true : isTrue(v); }
  function list(v) { return str(v).split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function monthKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function monthLabel(key) { var p = key.split('-'); return MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function shortMonth(key) { var p = key.split('-'); return MONTHS[+p[1] - 1].slice(0, 3) + ' ' + p[0]; }
  function addMonths(key, n) {
    var p = key.split('-'), y = +p[0], m = +p[1] - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + pad(m + 1);
  }
  function lastDay(key) { var p = key.split('-'); return new Date(+p[0], +p[1], 0).getDate(); }
  function validMonth(k) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(str(k)); }
  function lc(s) { return str(s).toLowerCase(); }

  /* Customers typed straight into the sheet are often loosely formatted: accept them. */
  function normStatus(v) {
    var s = lc(v);
    if (!s || /^(active|on|yes|true|1)$/.test(s)) return 'Active';
    if (/^susp/.test(s)) return 'Suspended';
    if (/^(cancel|inactive|stop|off|no|false|0)/.test(s)) return 'Cancelled';
    return str(v);
  }
  function normCycle(v) { return /^(y|annual|12)/i.test(str(v)) ? 'Yearly' : 'Monthly'; }
  /** Returns YYYY-MM-DD, '' when empty, or null when it cannot be read. Accepts YYYY-MM-DD, D/M/YYYY, M/D/YYYY, YYYY/M/D. */
  function normDate(v) {
    var s = str(v), m;
    if (!s) return '';
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/))) {
      var a = +m[1], b = +m[2];                       // day/month first (Lebanon), month/day if it can only be that
      var day = a, mon = b;
      if (b > 12 && a <= 12) { day = b; mon = a; }
      if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
      return m[3] + '-' + pad(mon) + '-' + pad(day);
    }
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : dateKey(d);
  }
  function normCustomer(c) {
    var o = {}, k; for (k in c) o[k] = c[k];
    o.Status = normStatus(c.Status); o.Cycle = normCycle(c.Cycle); o.Free = isTrue(c.Free) ? 'TRUE' : '';
    var dk = normDate(c.StartDate); if (dk) o.StartDate = dk;
    return o;
  }
  function findPlan(plans, ref) {
    var r = lc(ref);
    if (!r) return null;
    return plans.filter(function (p) { return lc(p.PlanID) === r; })[0] ||
      plans.filter(function (p) { return lc(p.Name) === r; })[0] || null;
  }

  /** Billing period for a receipt. Monthly = calendar month. Yearly = 12 months from start month. */
  function periodFor(cycle, startMonth) {
    if (cycle === 'Yearly') {
      var endKey = addMonths(startMonth, 11);
      return { PeriodKey: 'Y' + startMonth, PeriodLabel: shortMonth(startMonth) + ' – ' + shortMonth(endKey),
        PeriodStart: startMonth + '-01', PeriodEnd: endKey + '-' + pad(lastDay(endKey)) };
    }
    return { PeriodKey: startMonth, PeriodLabel: monthLabel(startMonth),
      PeriodStart: startMonth + '-01', PeriodEnd: startMonth + '-' + pad(lastDay(startMonth)) };
  }

  function nextId(rows, field, prefix, width) {
    var max = 0;
    rows.forEach(function (r) {
      var m = str(r[field]).match(/(\d+)$/);
      if (m && +m[1] > max) max = +m[1];
    });
    return function () { max++; var s = String(max); while (s.length < width) s = '0' + s; return prefix + s; };
  }

  function getSettings(env) {
    var out = {}, k;
    for (k in DEFAULT_SETTINGS) out[k] = DEFAULT_SETTINGS[k];
    env.all('Settings').forEach(function (r) { if (str(r.Key)) out[str(r.Key)] = str(r.Value); });
    return out;
  }

  function publicUser(u) {
    return { Username: str(u.Username), FullName: str(u.FullName) || str(u.Username),
      Role: normRole(u.Role), Phone: str(u.Phone), Areas: str(u.Areas), Active: activeFlag(u.Active) };
  }
  function normRole(r) { return /admin/i.test(str(r)) ? 'admin' : 'worker'; }
  function findUser(env, username) {
    var u = lc(username);
    return env.all('Users').filter(function (r) { return lc(r.Username) === u; })[0] || null;
  }
  function checkPassword(env, stored, given) {
    stored = str(stored);
    if (!stored) return false;
    if (stored.indexOf('sha256:') === 0) return env.sha256(given) === stored.slice(7);
    return stored === String(given);
  }
  function hashPassword(env, pw) { return 'sha256:' + env.sha256(pw); }

  function canSee(user, receiptOrCustomer) {
    if (user.Role === 'admin') return true;
    var areas = list(user.Areas).map(lc);
    if (!areas.length) return true;
    return areas.indexOf(lc(receiptOrCustomer.Area)) >= 0;
  }

  function log(env, user, action, details) {
    try {
      env.insertMany('Log', [{ Timestamp: env.now().toISOString(), User: user ? user.Username : '',
        Action: action, Details: typeof details === 'string' ? details : JSON.stringify(details) }]);
    } catch (e) { /* logging never blocks the action */ }
  }

  function priceFor(customer, plan) {
    var custom = num(customer.CustomPrice);
    if (custom > 0) return custom;
    if (!plan) return 0;
    return num(customer.Cycle === 'Yearly' ? plan.YearlyPrice : plan.MonthlyPrice);
  }

  function buildReceipt(customer, plan, period, id, env, user) {
    var r = {
      ReceiptID: id, CustomerID: customer.CustomerID, CustomerName: customer.FullName, Phone: customer.Phone,
      Area: customer.Area, PlanName: plan ? plan.Name : '', Cycle: customer.Cycle,
      Amount: round2(priceFor(customer, plan)), Status: 'Unpaid', CreatedAt: env.now().toISOString(),
      PaidAt: '', CollectedBy: '', CollectedByName: '', AmountPaid: '', Method: '', PaymentNotes: '',
      Settled: '', SettledAt: '', SettledBy: ''
    };
    var k; for (k in period) r[k] = period[k];
    return r;
  }

  /* ---------- auth ---------- */
  function login(env, p) {
    var u = findUser(env, p.username);
    if (!u || !activeFlag(u.Active) || !checkPassword(env, u.Password, p.password)) {
      throw fail('Wrong username or password.');
    }
    var exp = env.now().getTime() + TOKEN_HOURS * 3600 * 1000;
    var name = encodeURIComponent(str(u.Username));
    var token = name + '.' + exp + '.' + env.hmac(name + '.' + exp);
    log(env, u, 'login', '');
    return { token: token, user: publicUser(u) };
  }

  function auth(env, token) {
    var parts = str(token).split('.');
    if (parts.length !== 3) throw fail('Session expired. Please sign in again.');
    if (env.hmac(parts[0] + '.' + parts[1]) !== parts[2] || +parts[1] < env.now().getTime()) {
      throw fail('Session expired. Please sign in again.');
    }
    var uname = decodeURIComponent(parts[0]);
    if (uname.indexOf('cust~') === 0) throw fail('Session expired. Please sign in again.');
    var u = findUser(env, uname);
    if (!u || !activeFlag(u.Active)) throw fail('Session expired. Please sign in again.');
    return publicUser(u);
  }

  /* ---------- customer accounts ---------- */
  var CUST = 'cust~';
  function digits(v) { return str(v).replace(/\D/g, '').replace(/^(00)?961/, '').replace(/^0+/, ''); }
  function findCustomer(env, ident) {
    var id = lc(ident), d = digits(ident);
    var all = env.all('Customers');
    return all.filter(function (c) { return lc(c.CustomerID) === id; })[0] ||
      (d.length >= 6 ? all.filter(function (c) { return digits(c.Phone) === d; })[0] : null) || null;
  }
  function customerLogin(env, p) {
    var c = findCustomer(env, p.username);
    if (!c || !isTrue(c.PortalEnabled) || !checkPassword(env, c.PortalPassword, p.password)) {
      throw fail('Wrong customer ID / phone or password.');
    }
    var exp = env.now().getTime() + TOKEN_HOURS * 2 * 3600 * 1000;
    var name = encodeURIComponent(CUST + str(c.CustomerID));
    log(env, { Username: CUST + c.CustomerID }, 'customerLogin', '');
    return { token: name + '.' + exp + '.' + env.hmac(name + '.' + exp), customer: { CustomerID: c.CustomerID, FullName: c.FullName } };
  }
  function verifyToken(env, token) {
    var parts = str(token).split('.');
    if (parts.length !== 3 || env.hmac(parts[0] + '.' + parts[1]) !== parts[2] || +parts[1] < env.now().getTime()) {
      throw fail('Session expired. Please sign in again.');
    }
    return decodeURIComponent(parts[0]);
  }
  function authCustomer(env, token) {
    var name = verifyToken(env, token);
    if (name.indexOf(CUST) !== 0) throw fail('Session expired. Please sign in again.');
    var c = findCustomer(env, name.slice(CUST.length));
    if (!c || !isTrue(c.PortalEnabled)) throw fail('Session expired. Please sign in again.');
    return normCustomer(c);
  }
  function publicReceipt(r) {
    var o = {}; ['ReceiptID', 'PlanName', 'Cycle', 'PeriodLabel', 'PeriodStart', 'PeriodEnd', 'Amount', 'Status', 'CreatedAt', 'PaidAt',
      'AmountPaid', 'Method', 'CollectedByName', 'ClaimMethod', 'ClaimRef', 'ClaimAmount', 'ClaimAt'].forEach(function (k) { o[k] = r[k] === undefined ? '' : r[k]; });
    return o;
  }
  function customerBootstrap(env, p, c) {
    var s = getSettings(env), plan = findPlan(env.all('Plans'), c.PlanID);
    var receipts = env.all('Receipts').filter(function (r) { return lc(r.CustomerID) === lc(c.CustomerID) && r.Status !== 'Void'; })
      .sort(function (a, b) { return str(b.PeriodStart).localeCompare(str(a.PeriodStart)); }).map(publicReceipt);
    var keys = ['CompanyName', 'CompanyPhone', 'CompanyAddress', 'CurrencySymbol', 'ReceiptFooter', 'PayWhish', 'PayNEO', 'PayMyMonty', 'PayOther'];
    var settings = {}; keys.forEach(function (k) { settings[k] = s[k]; });
    return {
      customer: { CustomerID: c.CustomerID, FullName: c.FullName, Phone: c.Phone, Area: c.Area, Address: c.Address, Status: c.Status,
        Cycle: c.Cycle, StartDate: c.StartDate, PlanName: plan ? plan.Name : '', Speed: plan ? plan.Speed : '', Price: round2(priceFor(c, plan)) },
      receipts: receipts, settings: settings, usage: customerUsage(env, findCustomer(env, c.CustomerID) || c)
    };
  }
  function customerClaim(env, p, c) {
    var r = env.all('Receipts').filter(function (x) { return str(x.ReceiptID) === str(p.ReceiptID) && lc(x.CustomerID) === lc(c.CustomerID); })[0];
    if (!r) throw fail('Bill not found.');
    if (r.Status !== 'Unpaid') throw fail('This bill is already ' + str(r.Status).toLowerCase() + '.');
    var method = str(p.Method);
    if (['Whish', 'NEO', 'MyMonty', 'Other'].indexOf(method) < 0) throw fail('Choose how you paid.');
    var u = env.update('Receipts', r.ReceiptID, { ClaimMethod: method, ClaimRef: str(p.Ref).slice(0, 80), ClaimAmount: round2(num(p.Amount) || num(r.Amount)),
      ClaimAt: env.now().toISOString(), ClaimNote: str(p.Note).slice(0, 200) });
    log(env, { Username: CUST + c.CustomerID }, 'claimPayment', r.ReceiptID + ' ' + method + ' ' + str(p.Ref));
    return publicReceipt(u);
  }
  function customerPassword(env, p, c) {
    var raw = findCustomer(env, c.CustomerID);
    if (!checkPassword(env, raw.PortalPassword, p.oldPassword)) throw fail('Current password is wrong.');
    if (str(p.newPassword).length < 6) throw fail('New password must be at least 6 characters.');
    env.update('Customers', raw.CustomerID, { PortalPassword: hashPassword(env, str(p.newPassword)) });
    return { ok: true };
  }
  var CUSTOMER_ACTIONS = {
    me: { fn: customerBootstrap },
    claim: { fn: customerClaim, write: true },
    myPassword: { fn: customerPassword, write: true }
  };

  /* Staff: confirm or reject a payment the customer reported from the portal. */
  function confirmClaim(env, p, user) {
    var r = getReceipt(env, p.ReceiptID);
    if (!str(r.ClaimMethod)) throw fail('No payment was reported on this bill.');
    if (r.Status !== 'Unpaid') throw fail('Already ' + str(r.Status).toLowerCase() + '.');
    var u = env.update('Receipts', r.ReceiptID, {
      Status: 'Paid', PaidAt: env.now().toISOString(), CollectedBy: user.Username, CollectedByName: user.FullName,
      AmountPaid: round2(num(r.ClaimAmount) || num(r.Amount)), Method: r.ClaimMethod + ' (online)',
      PaymentNotes: ('Ref ' + str(r.ClaimRef) + ' ' + str(r.ClaimNote)).trim(), Settled: 'TRUE', SettledAt: env.now().toISOString(), SettledBy: user.Username
    });
    log(env, user, 'confirmClaim', r.ReceiptID);
    return u;
  }
  function rejectClaim(env, p, user) {
    var r = getReceipt(env, p.ReceiptID);
    var u = env.update('Receipts', r.ReceiptID, { ClaimMethod: '', ClaimRef: '', ClaimAmount: '', ClaimAt: '', ClaimNote: str(p.reason) ? 'Rejected: ' + str(p.reason) : '' });
    log(env, user, 'rejectClaim', r.ReceiptID + ' ' + str(p.reason));
    return u;
  }
  function setPortal(env, p, user) {
    var c = findCustomer(env, p.CustomerID);
    if (!c) throw fail('Customer not found.');
    var patch = { PortalEnabled: p.Enabled ? 'TRUE' : 'FALSE' };
    if (str(p.Password)) {
      if (str(p.Password).length < 6) throw fail('Portal password must be at least 6 characters.');
      patch.PortalPassword = hashPassword(env, str(p.Password));
    } else if (p.Enabled && !str(c.PortalPassword)) throw fail('Set a password to turn on the customer’s account.');
    var u = env.update('Customers', c.CustomerID, patch);
    log(env, user, 'setPortal', c.CustomerID + (p.Enabled ? ' on' : ' off'));
    return stripCustomer(normCustomer(u));
  }
  function stripCustomer(c) { var o = {}, k; for (k in c) if (k !== 'PortalPassword') o[k] = c[k]; o.HasPortalPassword = !!str(c.PortalPassword); return o; }

  /* ---------- actions ---------- */
  function bootstrap(env, p, user) {
    var isAdmin = user.Role === 'admin';
    var cutoff = addMonths(monthKey(env.now()), -14) + '-01';
    var receipts = env.all('Receipts').filter(function (r) {
      if (!canSee(user, r)) return false;
      if (r.Status === 'Unpaid') return true;
      return str(r.PeriodStart) >= cutoff || str(r.PaidAt) >= cutoff;
    });
    var out = { user: user, settings: getSettings(env), plans: env.all('Plans'), receipts: receipts };
    if (isAdmin) {
      out.customers = env.all('Customers').map(function (c) { return stripCustomer(normCustomer(c)); });
      out.users = env.all('Users').map(publicUser);
      out.lines = env.all('Lines');
    } else {
      out.users = env.all('Users').filter(function (u) { return normRole(u.Role) === 'admin'; })
        .map(function (u) { return { Username: str(u.Username), FullName: str(u.FullName) }; });
    }
    return out;
  }

  function saveSettings(env, p, user) {
    var current = {}, inserts = [];
    env.all('Settings').forEach(function (r) { current[str(r.Key)] = true; });
    Object.keys(p.settings || {}).forEach(function (k) {
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(k)) return;
      var v = str(p.settings[k]);
      if (current[k]) env.update('Settings', k, { Value: v });
      else inserts.push({ Key: k, Value: v });
    });
    if (inserts.length) env.insertMany('Settings', inserts);
    log(env, user, 'saveSettings', Object.keys(p.settings || {}).join(', '));
    return getSettings(env);
  }

  function savePlan(env, p, user) {
    var x = p.plan || {};
    if (!str(x.Name)) throw fail('Package name is required.');
    var plan = { Name: str(x.Name), Type: str(x.Type), Speed: str(x.Speed),
      MonthlyPrice: round2(num(x.MonthlyPrice)), YearlyPrice: round2(num(x.YearlyPrice)),
      Description: str(x.Description), Active: activeFlag(x.Active) ? 'TRUE' : 'FALSE' };
    if (x.MonthlyCost !== undefined) plan.MonthlyCost = str(x.MonthlyCost) === '' ? '' : round2(num(x.MonthlyCost));
    if (plan.MonthlyPrice <= 0 && plan.YearlyPrice <= 0) throw fail('Set a monthly or a yearly price.');
    var rows = env.all('Plans');
    if (str(x.PlanID) && rows.some(function (r) { return str(r.PlanID) === str(x.PlanID); })) {
      plan = env.update('Plans', str(x.PlanID), plan);
    } else {
      plan.PlanID = nextId(rows, 'PlanID', 'P', 3)();
      env.insertMany('Plans', [plan]);
    }
    log(env, user, 'savePlan', plan.PlanID + ' ' + plan.Name);
    return plan;
  }

  function deletePlan(env, p, user) {
    var id = str(p.PlanID);
    var used = env.all('Customers').filter(function (c) { return str(c.PlanID) === id; }).length;
    if (used) throw fail('This package is used by ' + used + ' customer(s). Mark it inactive instead.');
    env.remove('Plans', id);
    log(env, user, 'deletePlan', id);
    return { PlanID: id };
  }

  function saveCustomer(env, p, user) {
    var x = p.customer || {};
    if (!str(x.FullName)) throw fail('Customer name is required.');
    var plans = env.all('Plans');
    var plan = plans.filter(function (pl) { return str(pl.PlanID) === str(x.PlanID); })[0];
    if (!plan) throw fail('Choose a package.');
    var cycle = x.Cycle === 'Yearly' ? 'Yearly' : 'Monthly';
    var free = isTrue(x.Free);
    if (!free && num(x.CustomPrice) <= 0 && num(cycle === 'Yearly' ? plan.YearlyPrice : plan.MonthlyPrice) <= 0) {
      throw fail('Package "' + plan.Name + '" has no ' + cycle.toLowerCase() + ' price. Set a custom price.');
    }
    var start = str(x.StartDate) || dateKey(env.now());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw fail('Start date must be YYYY-MM-DD.');
    var c = {
      FullName: str(x.FullName), Phone: str(x.Phone), Area: str(x.Area), Address: str(x.Address),
      PlanID: str(plan.PlanID), Cycle: cycle, CustomPrice: num(x.CustomPrice) > 0 ? round2(num(x.CustomPrice)) : '',
      StartDate: start, Status: ['Active', 'Suspended', 'Cancelled'].indexOf(x.Status) >= 0 ? x.Status : 'Active',
      Config: typeof x.Config === 'object' ? JSON.stringify(x.Config || {}) : str(x.Config),
      Notes: str(x.Notes), Free: free ? 'TRUE' : ''
    };
    if (x.RadiusUser !== undefined) c.RadiusUser = str(x.RadiusUser);
    var rows = env.all('Customers'), receipt = null, isNew = true;
    if (str(x.CustomerID) && rows.some(function (r) { return str(r.CustomerID) === str(x.CustomerID); })) {
      c = env.update('Customers', str(x.CustomerID), c);
      isNew = false;
    } else {
      c.CustomerID = nextId(rows, 'CustomerID', 'C', 4)();
      c.CreatedAt = env.now().toISOString();
      env.insertMany('Customers', [c]);
    }
    if (isNew && p.createReceipt && c.Status === 'Active' && !free) {
      var startMonth = start.slice(0, 7), nowMonth = monthKey(env.now());
      var first = cycle === 'Yearly' ? startMonth : (startMonth > nowMonth ? startMonth : nowMonth);
      receipt = buildReceipt(c, plan, periodFor(cycle, first),
        nextId(env.all('Receipts'), 'ReceiptID', 'R', 6)(), env, user);
      env.insertMany('Receipts', [receipt]);
    }
    log(env, user, isNew ? 'addCustomer' : 'editCustomer', c.CustomerID + ' ' + c.FullName);
    return { customer: stripCustomer(c), receipt: receipt };
  }

  function deleteCustomer(env, p, user) {
    var id = str(p.CustomerID);
    var mine = env.all('Receipts').filter(function (r) { return str(r.CustomerID) === id; });
    if (mine.some(function (r) { return r.Status === 'Paid'; })) {
      throw fail('This customer has paid receipts. Set the status to Cancelled instead, to keep the history.');
    }
    mine.forEach(function (r) { env.remove('Receipts', r.ReceiptID); });
    env.remove('Customers', id);
    log(env, user, 'deleteCustomer', id);
    return { CustomerID: id, removedReceipts: mine.map(function (r) { return r.ReceiptID; }) };
  }

  /** Creates the receipts that are due in month `period` (YYYY-MM) and explains every customer it skipped. */
  function generateReceipts(env, period, user) {
    if (!validMonth(period)) throw fail('Choose a month.');
    var plans = env.all('Plans');
    var existing = {}, receipts = env.all('Receipts');
    receipts.forEach(function (r) { existing[lc(r.CustomerID) + '|' + str(r.PeriodKey)] = true; });
    var newId = nextId(receipts, 'ReceiptID', 'R', 6), created = [];
    var why = { already: [], inactive: [], notStarted: [], yearlyOtherMonth: [], noPrice: [], badDate: [], free: [] };
    env.all('Customers').forEach(function (raw) {
      var c = normCustomer(raw), name = str(c.FullName) || str(c.CustomerID);
      if (c.Status !== 'Active') { why.inactive.push(name + ' (' + (str(raw.Status) || 'no status') + ')'); return; }
      if (c.Free === 'TRUE') { why.free.push(name); return; }
      var start = normDate(raw.StartDate);
      if (start === null) { why.badDate.push(name + ' (“' + str(raw.StartDate) + '”)'); return; }
      var startMonth = start ? start.slice(0, 7) : '';
      if (startMonth && startMonth > period) { why.notStarted.push(name + ' (starts ' + start + ')'); return; }
      var per;
      if (c.Cycle === 'Yearly') {
        if (!startMonth || startMonth.slice(5) !== period.slice(5)) {
          why.yearlyOtherMonth.push(name + (startMonth ? ' (billed every ' + MONTHS[+startMonth.slice(5) - 1] + ')' : ' (no start date)'));
          return;
        }
        per = periodFor('Yearly', period);
      } else {
        per = periodFor('Monthly', period);
      }
      if (existing[lc(c.CustomerID) + '|' + per.PeriodKey]) { why.already.push(name); return; }
      var plan = findPlan(plans, c.PlanID);
      if (round2(priceFor(c, plan)) <= 0) {
        why.noPrice.push(name + (plan ? ' (package ' + plan.Name + ' has no ' + c.Cycle.toLowerCase() + ' price)' : ' (package “' + str(raw.PlanID) + '” not found)'));
        return;
      }
      existing[lc(c.CustomerID) + '|' + per.PeriodKey] = true;
      created.push(buildReceipt(c, plan, per, newId(), env, user));
    });
    if (created.length) env.insertMany('Receipts', created);
    var skipped = 0; Object.keys(why).forEach(function (k) { skipped += why[k].length; });
    log(env, user, 'generateReceipts', period + ': ' + created.length + ' created, ' + skipped + ' skipped');
    return { period: period, created: created, skipped: skipped, reasons: why };
  }

  function createReceipt(env, p, user) {
    var c = env.all('Customers').filter(function (x) { return str(x.CustomerID) === str(p.CustomerID); })[0];
    if (!c) throw fail('Customer not found.');
    c = normCustomer(c);
    if (!validMonth(p.period)) throw fail('Choose a month.');
    var plan = findPlan(env.all('Plans'), c.PlanID);
    var per = periodFor(c.Cycle === 'Yearly' ? 'Yearly' : 'Monthly', p.period);
    var receipts = env.all('Receipts');
    var dup = receipts.filter(function (r) {
      return str(r.CustomerID) === str(c.CustomerID) && r.PeriodKey === per.PeriodKey && r.Status !== 'Void';
    })[0];
    if (dup) throw fail('Receipt ' + dup.ReceiptID + ' already exists for ' + per.PeriodLabel + '.');
    var r = buildReceipt(c, plan, per, nextId(receipts, 'ReceiptID', 'R', 6)(), env, user);
    if (num(p.Amount) > 0) r.Amount = round2(num(p.Amount));
    env.insertMany('Receipts', [r]);
    log(env, user, 'createReceipt', r.ReceiptID);
    return r;
  }

  function getReceipt(env, id) {
    var r = env.all('Receipts').filter(function (x) { return str(x.ReceiptID) === str(id); })[0];
    if (!r) throw fail('Receipt not found.');
    return r;
  }

  function collect(env, p, user) {
    var r = getReceipt(env, p.ReceiptID);
    if (!canSee(user, r)) throw fail('This receipt is outside your areas.');
    if (r.Status !== 'Unpaid') {
      throw fail('Already ' + str(r.Status).toLowerCase() + (r.CollectedByName ? ' by ' + r.CollectedByName : '') + '.');
    }
    var paid = str(p.AmountPaid) === '' ? num(r.Amount) : num(p.AmountPaid);
    if (paid <= 0) throw fail('Enter the amount received.');
    var updated = env.update('Receipts', r.ReceiptID, {
      Status: 'Paid', PaidAt: env.now().toISOString(), CollectedBy: user.Username, CollectedByName: user.FullName,
      AmountPaid: round2(paid), Method: str(p.Method) || 'Cash', PaymentNotes: str(p.PaymentNotes),
      Settled: '', SettledAt: '', SettledBy: ''
    });
    log(env, user, 'collect', r.ReceiptID + ' ' + paid);
    return updated;
  }

  function reopen(env, p, user) {
    var r = getReceipt(env, p.ReceiptID);
    var updated = env.update('Receipts', r.ReceiptID, { Status: 'Unpaid', PaidAt: '', CollectedBy: '',
      CollectedByName: '', AmountPaid: '', Method: '', PaymentNotes: '', Settled: '', SettledAt: '', SettledBy: '' });
    log(env, user, 'reopen', r.ReceiptID + ' (was ' + r.Status + ')');
    return updated;
  }

  function voidReceipt(env, p, user) {
    var r = getReceipt(env, p.ReceiptID);
    if (r.Status === 'Paid') throw fail('Undo the payment first, then void.');
    var updated = env.update('Receipts', r.ReceiptID, { Status: 'Void', PaymentNotes: str(p.reason) });
    log(env, user, 'void', r.ReceiptID);
    return updated;
  }

  function editReceiptAmount(env, p, user) {
    var r = getReceipt(env, p.ReceiptID);
    if (r.Status !== 'Unpaid') throw fail('Only unpaid receipts can be changed.');
    var amt = num(p.Amount);
    if (amt <= 0) throw fail('Enter a valid amount.');
    var updated = env.update('Receipts', r.ReceiptID, { Amount: round2(amt) });
    log(env, user, 'editAmount', r.ReceiptID + ' ' + amt);
    return updated;
  }

  /** Admin confirms the cash a worker collected was handed over. */
  function settle(env, p, user) {
    var who = lc(p.Username), ids = p.ReceiptIDs ? p.ReceiptIDs.map(str) : null, now = env.now().toISOString();
    var done = [];
    env.all('Receipts').forEach(function (r) {
      if (r.Status !== 'Paid' || isTrue(r.Settled) || lc(r.CollectedBy) !== who) return;
      if (ids && ids.indexOf(str(r.ReceiptID)) < 0) return;
      done.push(env.update('Receipts', r.ReceiptID, { Settled: 'TRUE', SettledAt: now, SettledBy: user.Username }));
    });
    log(env, user, 'settle', p.Username + ': ' + done.length + ' receipts');
    return { settled: done };
  }

  /** Records that the bill message (WhatsApp) was sent for these receipts. */
  function markNotified(env, p, user) {
    var ids = (p.ReceiptIDs || []).map(str), now = env.now().toISOString(), done = [];
    env.all('Receipts').forEach(function (r) {
      if (ids.indexOf(str(r.ReceiptID)) < 0 || !canSee(user, r)) return;
      done.push(env.update('Receipts', r.ReceiptID, { NotifiedAt: now, NotifiedBy: user.Username }));
    });
    return { notified: done };
  }

  function saveUser(env, p, user) {
    var x = p.user || {};
    var username = str(x.Username);
    if (!/^[A-Za-z0-9_.@-]{3,40}$/.test(username)) {
      throw fail('Username: 3–40 characters, letters, numbers and _ . @ - only.');
    }
    var existing = findUser(env, username);
    var rec = { FullName: str(x.FullName) || username, Role: normRole(x.Role), Phone: str(x.Phone),
      Areas: str(x.Areas), Active: activeFlag(x.Active) ? 'TRUE' : 'FALSE' };
    if (existing && lc(existing.Username) === lc(user.Username) && (rec.Role !== 'admin' || rec.Active !== 'TRUE')) {
      throw fail('You cannot remove your own admin access.');
    }
    if (str(x.NewPassword)) {
      if (str(x.NewPassword).length < 6) throw fail('Password must be at least 6 characters.');
      rec.Password = hashPassword(env, str(x.NewPassword));
    }
    var out;
    if (existing && p.isNew) throw fail('That username already exists.');
    if (existing) out = env.update('Users', existing.Username, rec);
    else {
      if (!rec.Password) throw fail('Set a password for the new user.');
      rec.Username = username;
      env.insertMany('Users', [rec]);
      out = rec;
    }
    log(env, user, existing ? 'editUser' : 'addUser', username);
    return publicUser(out);
  }

  function changePassword(env, p, user) {
    var u = findUser(env, user.Username);
    if (!checkPassword(env, u.Password, p.oldPassword)) throw fail('Current password is wrong.');
    if (str(p.newPassword).length < 6) throw fail('New password must be at least 6 characters.');
    env.update('Users', u.Username, { Password: hashPassword(env, str(p.newPassword)) });
    log(env, user, 'changePassword', '');
    return { ok: true };
  }

  /* ---------- reseller panel (PROradius): lines, status, usage — read-only ---------- */
  function gb(v) {                                   // "0.73 GB" / "512 MB" / "1.2GB" -> GB number
    var m = str(v).match(/([\d.]+)\s*(tb|gb|mb|kb)?/i); if (!m) return 0;
    var n = parseFloat(m[1]) || 0, u = lc(m[2] || 'gb');
    return round2(u === 'tb' ? n * 1024 : u === 'mb' ? n / 1024 : u === 'kb' ? n / 1048576 : n);
  }
  function lineStatus(r) {
    if (num(r.line_cancelled)) return 'Cancelled';
    if (num(r.expired) || r.status === 'orange') return 'Expired';
    if (num(r.punished) || r.status === 'blue') return 'Limited';
    if (num(r.system_blocked) || r.status === 'gray' || r.status === 'grey') return 'Inactive';
    if (r.status === 'green') return 'Online';
    return 'Offline';
  }
  function cleanPhone(v) { var d = str(v); return /^(none|null|n\/a|-)$/i.test(d) ? '' : d; }
  function nameKey(v) { return lc(v).normalize ? lc(v).normalize('NFKD').replace(/[^a-z0-9\u0600-\u06ff]/g, '') : lc(v).replace(/[^a-z0-9]/g, ''); }
  function todayKey(env) {
    var d = env.now();
    if (env.tz && typeof Utilities !== 'undefined') return Utilities.formatDate(d, env.tz, 'yyyy-MM-dd');
    var b = new Date(d.getTime() + 2 * 3600000); return b.toISOString().slice(0, 10);  // Beirut, for tests
  }
  /** Pairs lines with customers: keeps existing links, adds new ones only when exactly one match by phone, else by name. */
  function autoLink(env, lines, customers) {
    var taken = {}, made = [];
    customers.forEach(function (c) { if (str(c.RadiusUser)) taken[lc(c.RadiusUser)] = true; });
    var byPhone = {}, byName = {};
    lines.forEach(function (l) {
      if (taken[lc(l.Username)]) return;
      var d = digits(l.Phone); if (d.length >= 7) (byPhone[d] = byPhone[d] || []).push(l);
      var n = nameKey(l.Name); if (n.length >= 4) (byName[n] = byName[n] || []).push(l);
    });
    var custByPhone = {}, custByName = {};
    customers.forEach(function (c) {
      if (str(c.RadiusUser)) return;
      var d = digits(c.Phone); if (d.length >= 7) custByPhone[d] = (custByPhone[d] || 0) + 1;
      var n = nameKey(c.FullName); if (n.length >= 4) custByName[n] = (custByName[n] || 0) + 1;
    });
    customers.forEach(function (c) {
      if (str(c.RadiusUser)) return;
      var d = digits(c.Phone), n = nameKey(c.FullName), hit = null;
      if (d.length >= 7 && custByPhone[d] === 1 && byPhone[d] && byPhone[d].length === 1) hit = byPhone[d][0];
      else if (n.length >= 4 && custByName[n] === 1 && byName[n] && byName[n].length === 1) hit = byName[n][0];
      if (hit && !taken[lc(hit.Username)]) {
        taken[lc(hit.Username)] = true;
        env.update('Customers', c.CustomerID, { RadiusUser: hit.Username });
        made.push({ CustomerID: c.CustomerID, Username: hit.Username });
      }
    });
    return made;
  }
  function radiusSync(env, user) {
    if (typeof env.radiusUsers !== 'function') throw fail('This needs the latest Code.gs in Apps Script (reseller panel support).');
    var raw = env.radiusUsers(), stamp = env.now().toISOString(), day = todayKey(env);
    var lines = raw.filter(function (r) { return str(r.username); }).map(function (r) {
      var used = str(r.used_traff), lim = used.indexOf('/') >= 0 ? gb(used.split('/')[1]) : '';
      return { Username: str(r.username), Name: str(r.shortname), Phone: cleanPhone(r.phone), Address: str(r.address),
        Service: str(r.servicename), Status: lineStatus(r), Expired: num(r.expired) ? 'TRUE' : '', Expires: str(r.expire_datetime),
        TodayGB: gb(r.dailyquota), Used: used, LimitGB: lim, LastActivity: str(r.last_act), Uptime: str(r.uptime),
        Reseller: str(r.resellername), UpdatedAt: stamp, Created: str(r.created_datetime), IP: str(r.ip), MAC: str(r.macaddr) };
    });
    env.replaceAll('Lines', lines);
    // daily usage history: one row per line per day (latest reading wins); only the current month is kept
    var cutoff = day.slice(0, 7) + '-01', keep = {}, order = [];
    env.all('Usage').forEach(function (u) { if (str(u.Date) >= cutoff) { keep[str(u.Key)] = u; order.push(str(u.Key)); } });
    lines.forEach(function (l) {
      var k = day + '|' + l.Username;
      if (!keep[k]) order.push(k);
      keep[k] = { Key: k, Date: day, Username: l.Username, GB: l.TodayGB };
    });
    env.replaceAll('Usage', order.map(function (k) { return keep[k]; }));
    var made = autoLink(env, lines, env.all('Customers'));
    var settingsRow = env.all('Settings').some(function (r) { return str(r.Key) === 'RadiusSyncedAt'; });
    if (settingsRow) env.update('Settings', 'RadiusSyncedAt', { Value: stamp }); else env.insertMany('Settings', [{ Key: 'RadiusSyncedAt', Value: stamp }]);
    log(env, user, 'radiusSync', lines.length + ' lines, ' + made.length + ' newly linked');
    return { lines: lines.length, newLinks: made.length, linked: made, syncedAt: stamp };
  }
  function addDays(dayKey, n) { var d = new Date(dayKey + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function radiusLines(env) {
    var s = getSettings(env);
    return { lines: env.all('Lines'), syncedAt: str(s.RadiusSyncedAt) };
  }
  function radiusLink(env, p, user) {
    var c = findCustomer(env, p.CustomerID); if (!c) throw fail('Customer not found.');
    var u = str(p.Username);
    if (u) {
      var other = env.all('Customers').filter(function (x) { return lc(x.RadiusUser) === lc(u) && x.CustomerID !== c.CustomerID; })[0];
      if (other) throw fail('Line ' + u + ' is already linked to ' + other.FullName + ' (' + other.CustomerID + ').');
    }
    var res = env.update('Customers', c.CustomerID, { RadiusUser: u });
    log(env, user, 'radiusLink', c.CustomerID + ' -> ' + (u || 'none'));
    return stripCustomer(normCustomer(res));
  }
  function radiusAdd(env, p, user) {
    var l = env.all('Lines').filter(function (x) { return lc(x.Username) === lc(p.Username); })[0];
    if (!l) throw fail('Line not found. Sync again.');
    if (env.all('Customers').some(function (x) { return lc(x.RadiusUser) === lc(l.Username); })) throw fail('This line is already linked to a customer.');
    var plan = findPlan(env.all('Plans'), l.Service);
    if (!plan) throw fail('No package named "' + l.Service + '" in the app. Add it in Settings → Packages first.');
    return saveCustomer(env, { customer: { FullName: l.Name || l.Username, Phone: l.Phone, Area: l.Address, Address: '', PlanID: plan.PlanID,
      Cycle: 'Monthly', Status: 'Active', StartDate: todayKey(env), RadiusUser: l.Username } }, user);
  }
  /** What the customer sees: this month only, and nothing about renewal or expiry. */
  function customerUsage(env, c) {
    var l = lineFor(env, c); if (!l) return null;
    var month = todayKey(env).slice(0, 7), sp = l.split;
    return { Status: l.Status, TodayGB: l.TodayGB, LimitGB: l.LimitGB, UpdatedAt: l.UpdatedAt, Month: month, Today: todayKey(env),
      history: (l.history || []).filter(function (h) { return str(h.Date).slice(0, 7) === month; }),
      split: sp ? { daily: (sp.daily || []).filter(function (d) { return d.Date.slice(0, 7) === month; }),
        month: (sp.monthly || []).filter(function (m) { return m.Month === month; })[0] || null, hourly: sp.hourly || [] } : null };
  }
  function lineFor(env, c) {
    var u = lc(c.RadiusUser); if (!u) return null;
    var l = env.all('Lines').filter(function (x) { return lc(x.Username) === u; })[0];
    if (!l) return null;
    var hist = env.all('Usage').filter(function (x) { return lc(x.Username) === u; })
      .map(function (x) { return { Date: str(x.Date), GB: num(x.GB) }; })
      .sort(function (a, b) { return a.Date.localeCompare(b.Date); }).slice(-30);
    var split = null;
    if (typeof env.radiusQuota === 'function') {
      try {
        var q = env.radiusQuota(l.Username), r2 = function (n) { return Math.round(num(n) * 100) / 100; };
        split = {
          daily: (q.daily || []).slice(-31).map(function (d) { return { Date: str(d.date).slice(0, 10), GB: r2(d.quota), FreeGB: r2(d.free), PeakGB: r2(d.peak) }; }),
          monthly: (q.monthly || []).slice(-12).map(function (d) { return { Month: str(d.date).slice(0, 7), GB: r2(d.quota), FreeGB: r2(d.free), PeakGB: r2(d.peak) }; }),
          hourly: (q.hourly || []).map(function (d) { return { Hour: str(d.date).slice(11, 13), GB: r2(d.quota), FreeGB: r2(d.free) }; })
        };
      } catch (e) { split = null; }
    }
    return { Service: l.Service, Status: l.Status, Expires: l.Expires, TodayGB: num(l.TodayGB), Used: l.Used, LimitGB: num(l.LimitGB),
      LastActivity: l.LastActivity, Uptime: l.Uptime, UpdatedAt: l.UpdatedAt, Created: l.Created, history: hist, split: split };
  }

  /* Line details: imported from the reseller panel once, then kept and edited in the app only. */
  var LINEINFO_EDIT = ['FullName', 'Mobile', 'Email', 'Nationality', 'Address', 'Region', 'Building', 'Latitude', 'Longitude',
    'CableTag', 'Landline', 'LineType', 'LineID', 'TenantName', 'TenantPhone', 'Switch', 'Collector', 'Note'];
  function lineInfoGet(env, p, user) {
    var u = str(p.Username); if (!u) throw fail('No line.');
    var have = env.all('LineInfo').filter(function (x) { return lc(x.Username) === lc(u); })[0];
    if (have) return have;
    if (typeof env.radiusPart !== 'function') throw fail('This needs the latest Code.gs in Apps Script.');
    if (!env.all('Lines').some(function (l) { return lc(l.Username) === lc(u); })) throw fail('Line not found. Sync first.');
    var i = env.radiusPart('info', u) || {}, nz = function (v) { v = str(v); return /^(none|null)$/i.test(v) ? '' : v; };
    var row = { Username: u, FullName: nz(i.shortname), Mobile: nz(i.phone), Email: nz(i.email), Nationality: nz(i.nationality), Address: nz(i.address),
      Region: nz(i.region), Building: nz(i.building), Latitude: nz(i.latitude), Longitude: nz(i.longitude), CableTag: nz(i.cable_tag), Landline: nz(i.landline),
      LineType: nz(i.line_type), LineID: nz(i.line_id), TenantName: nz(i.tenant_name), TenantPhone: nz(i.tenant_phone), Service: nz(i.service_name),
      ExpiresOn: nz(i.service_expiry), Created: nz(i.date_created), Switch: nz(i.switch_name), Collector: nz(i.collector), Note: nz(i.note),
      ImportedAt: env.now().toISOString(), UpdatedAt: '', UpdatedBy: '' };
    env.insertMany('LineInfo', [row]);
    log(env, user, 'lineInfoImport', u);
    return row;
  }
  function lineInfoSave(env, p, user) {
    var u = str(p.Username), x = p.info || {};
    var have = env.all('LineInfo').filter(function (r) { return lc(r.Username) === lc(u); })[0];
    if (!have) throw fail('Open the line once so its details are imported first.');
    var lat = str(x.Latitude), lng = str(x.Longitude);
    if ((lat && !isFinite(+lat)) || (lng && !isFinite(+lng))) throw fail('Latitude and longitude must be numbers, e.g. 33.9512 and 35.6731.');
    var patch = { UpdatedAt: env.now().toISOString(), UpdatedBy: user.Username };
    LINEINFO_EDIT.forEach(function (k) { if (x[k] !== undefined) patch[k] = str(x[k]).slice(0, 300); });
    var res = env.update('LineInfo', have.Username, patch);
    log(env, user, 'lineInfoSave', u);
    return res;
  }

  var ACTIONS = {
    bootstrap: { fn: bootstrap },
    collect: { fn: collect, write: true },
    markNotified: { fn: markNotified, write: true },
    changePassword: { fn: changePassword, write: true },
    saveSettings: { fn: saveSettings, write: true, admin: true },
    savePlan: { fn: savePlan, write: true, admin: true },
    deletePlan: { fn: deletePlan, write: true, admin: true },
    saveCustomer: { fn: saveCustomer, write: true, admin: true },
    deleteCustomer: { fn: deleteCustomer, write: true, admin: true },
    generateReceipts: { fn: function (env, p, u) { return generateReceipts(env, p.period, u); }, write: true, admin: true },
    createReceipt: { fn: createReceipt, write: true, admin: true },
    reopen: { fn: reopen, write: true, admin: true },
    voidReceipt: { fn: voidReceipt, write: true, admin: true },
    editReceiptAmount: { fn: editReceiptAmount, write: true, admin: true },
    settle: { fn: settle, write: true, admin: true },
    saveUser: { fn: saveUser, write: true, admin: true },
    confirmClaim: { fn: confirmClaim, write: true, admin: true },
    rejectClaim: { fn: rejectClaim, write: true, admin: true },
    setPortal: { fn: setPortal, write: true, admin: true },
    radiusSync: { fn: function (env, p, u) { return radiusSync(env, u); }, write: true, admin: true },
    radiusLines: { fn: radiusLines, admin: true },
    radiusLink: { fn: radiusLink, write: true, admin: true },
    radiusAdd: { fn: radiusAdd, write: true, admin: true },
    lineDetail: { fn: function (env, p) {          // live parts only: quota and live graph
      if (typeof env.radiusPart !== 'function') throw fail('This needs the latest Code.gs in Apps Script.');
      var u = str(p.Username), part = str(p.part); if (!u) throw fail('No line.');
      if (['quota', 'graph'].indexOf(part) < 0) throw fail('Unknown section.');
      if (!env.all('Lines').some(function (l) { return lc(l.Username) === lc(u); })) throw fail('Line not found. Sync first.');
      return env.radiusPart(part, u);
    }, admin: true },
    lineInfoGet: { fn: lineInfoGet, write: true, admin: true },
    lineInfoSave: { fn: lineInfoSave, write: true, admin: true },
    lineInfo: { fn: function (env, p) { var c = findCustomer(env, p.CustomerID); if (!c) throw fail('Customer not found.'); return lineFor(env, c); }, admin: true }
  };

  /** Single entry point: {action, payload, token} -> {ok, data} | {ok:false, error} */
  function handle(env, req) {
    try {
      req = req || {};
      var p = req.payload || {};
      if (req.action === 'ping') return { ok: true, data: { pong: true } };
      if (req.action === 'login') return { ok: true, data: env.withLock(function () { return login(env, p); }) };
      if (req.action === 'customerLogin') return { ok: true, data: env.withLock(function () { return customerLogin(env, p); }) };
      if (CUSTOMER_ACTIONS[req.action]) {
        var cust = authCustomer(env, req.token), ch = CUSTOMER_ACTIONS[req.action];
        return { ok: true, data: ch.write ? env.withLock(function () { return ch.fn(env, p, cust); }) : ch.fn(env, p, cust) };
      }
      var user = auth(env, req.token);
      var h = ACTIONS[req.action];
      if (!h) throw fail('Unknown action: ' + req.action);
      if (h.admin && user.Role !== 'admin') throw fail('Only admins can do this.');
      var data = h.write ? env.withLock(function () { return h.fn(env, p, user); }) : h.fn(env, p, user);
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: e && e.app ? e.message : 'Server error: ' + (e && e.message ? e.message : e) };
    }
  }

  /** First-run: default settings + an admin if the Users sheet has none. */
  function ensureDefaults(env) {
    var have = {}; env.all('Settings').forEach(function (r) { have[str(r.Key)] = true; });
    var add = Object.keys(DEFAULT_SETTINGS).filter(function (k) { return !have[k]; })
      .map(function (k) { return { Key: k, Value: DEFAULT_SETTINGS[k] }; });
    if (add.length) env.insertMany('Settings', add);
    var admins = env.all('Users').filter(function (u) { return normRole(u.Role) === 'admin'; });
    if (!admins.length) {
      env.insertMany('Users', [{ Username: 'admin', Password: 'admin123', Role: 'admin', FullName: 'Administrator',
        Phone: '', Areas: '', Active: 'TRUE' }]);
      return 'Created default admin (admin / admin123). Change this password after you sign in.';
    }
    return 'Ready.';
  }

  return {
    VERSION: '2026-12-29f',
    SCHEMA: SCHEMA, KEYS: KEYS, NUMERIC: NUMERIC, DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    handle: handle, ensureDefaults: ensureDefaults, radiusSync: radiusSync, generateReceipts: generateReceipts, getSettings: getSettings,
    periodFor: periodFor, monthKey: monthKey, dateKey: dateKey, monthLabel: monthLabel, shortMonth: shortMonth,
    addMonths: addMonths, normCustomer: normCustomer, num: num, str: str, isTrue: isTrue, isFalse: function (v) { return /^(false|no|n|0|off)$/i.test(str(v)); }, list: list, round2: round2, MONTHS: MONTHS
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
