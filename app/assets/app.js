/* ISP Billing — front end (admin + worker views). Vanilla JS, no build step. */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  var S = { token: null, user: null, settings: {}, plans: [], customers: [], receipts: [], users: [], f: {} };
  var PAGE = 60;

  /* ================= helpers ================= */
  var ICON = {
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1"/>',
    dash: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    receipt: '<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68 1.65 1.65 0 0 0 10 3.17V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.14.32.22.66.22 1h.38a2 2 0 1 1 0 4h-.09c-.34 0-.67.08-1 .22z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    wa: '<path d="M3 21l1.65-4.7A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
    bt: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>'
  };
  function icon(n) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[n] + '</svg>';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var num = CORE.num, str = CORE.str;
  function money(n) {
    n = num(n);
    var s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
    return (n < 0 ? '-' : '') + (S.settings.CurrencySymbol || '$') + s;
  }
  function d(iso) { var x = iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso) : null; return x && !isNaN(x) ? x : null; }
  function fmtDate(iso) { var x = d(iso); return x ? x.getDate() + ' ' + CORE.MONTHS[x.getMonth()].slice(0, 3) + ' ' + x.getFullYear() : ''; }
  function fmtDT(iso) {
    var x = d(iso); if (!x) return '';
    return fmtDate(iso) + ', ' + ('0' + x.getHours()).slice(-2) + ':' + ('0' + x.getMinutes()).slice(-2);
  }
  function localMonth(iso) { var x = d(iso); return x ? CORE.monthKey(x) : ''; }
  function localDay(iso) { var x = d(iso); return x ? CORE.dateKey(x) : ''; }
  function thisMonth() { return CORE.monthKey(new Date()); }
  function today() { return CORE.dateKey(new Date()); }
  function sum(arr, f) { return arr.reduce(function (a, x) { return a + num(f(x)); }, 0); }
  function isAdmin() { return S.user && S.user.Role === 'admin'; }
  function plan(id) { return S.plans.filter(function (p) { return p.PlanID === id; })[0]; }
  function badge(s) { return '<span class="badge ' + esc(String(s).toLowerCase()) + '">' + esc(s) + '</span>'; }
  function settled(r) { return CORE.isTrue(r.Settled); }
  function parseConfig(c) { try { return c ? (typeof c === 'object' ? c : JSON.parse(c)) : {}; } catch (e) { return {}; } }
  function opts(list, sel, blank) {
    return (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') + list.map(function (o) {
      var v = typeof o === 'object' ? o.v : o, t = typeof o === 'object' ? o.t : o;
      return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function on(el, ev, sel, fn) {
    el.addEventListener(ev, function (e) {
      var t = e.target.closest(sel);
      if (t && el.contains(t)) fn(e, t);
    });
  }
  function formData(form) {
    var o = {};
    $$('input,select,textarea', form).forEach(function (i) {
      if (!i.name) return;
      o[i.name] = i.type === 'checkbox' ? i.checked : i.value;
    });
    return o;
  }
  function replaceIn(list, key, obj) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === obj[key]) { list[i] = obj; return; }
    list.push(obj);
  }

  var toastTimer;
  function toast(msg, isErr) {
    var t = $('#toast');
    t.textContent = msg; t.className = 'show' + (isErr ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = ''; }, isErr ? 4200 : 2600);
  }
  var busyCount = 0;
  function busy(onOff) {
    busyCount += onOff ? 1 : -1;
    var b = $('.busy');
    if (busyCount > 0 && !b) { b = document.createElement('div'); b.className = 'busy'; document.body.appendChild(b); }
    if (busyCount <= 0 && b) b.remove();
  }

  /* ================= API ================= */
  function api(action, payload) {
    busy(true);
    var p = fetch(CFG.API_URL, {
        method: 'POST', redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // "simple" request: no CORS pre-flight
        body: JSON.stringify({ action: action, payload: payload || {}, token: S.token })
      }).then(function (r) { return r.json(); }, function () {
        return { ok: false, error: 'Cannot reach the server. Check your internet connection.' };
      });
    return p.then(function (r) {
      busy(false);
      if (!r || !r.ok) {
        var msg = (r && r.error) || 'Something went wrong.';
        if (/session expired/i.test(msg) && action !== 'login') { logout(true); }
        throw new Error(msg);
      }
      return r.data;
    }, function (e) { busy(false); throw e; });
  }
  function act(action, payload, okMsg) {
    return api(action, payload).then(function (d) { if (okMsg) toast(okMsg); return d; }, function (e) { toast(e.message, true); throw e; });
  }

  function loadAll() {
    return api('bootstrap').then(function (d) {
      S.user = d.user; S.settings = Object.assign({}, CORE.DEFAULT_SETTINGS, d.settings || {}); S.plans = d.plans || []; S.receipts = d.receipts || [];
      S.customers = d.customers || []; S.users = d.users || []; S.lines = d.lines || [];
      store.set('isp-user', JSON.stringify(S.user));
      document.title = (S.settings.CompanyName || 'ISP') + ' — Billing';
    });
  }

  /* ================= auth ================= */
  function logout(expired) {
    S.token = null; S.user = null; store.del('isp-token'); store.del('isp-user');
    closeModal(); renderLogin(expired ? 'Your session expired. Please sign in again.' : '');
  }

  function renderLogin(msg) {
    var company = S.settings.CompanyName || 'Internet Billing';
    $('#app').innerHTML =
      '<div class="login-wrap"><div class="login-card">' +
      '<div class="logo">' + icon('wifi') + '</div>' +
      '<h1>' + esc(company) + '</h1><div class="muted">Sign in to continue</div>' +
      '<form id="login-form" autocomplete="on">' +
      '<label class="field">Username<input name="username" autocomplete="username" autocapitalize="none" required></label>' +
      '<label class="field">Password<input name="password" type="password" autocomplete="current-password" required></label>' +
      '<div class="err" id="login-err">' + esc(msg || '') + '</div>' +
      '<button class="btn primary" type="submit">Sign in</button></form>' +
      '</div></div>';
    $('#login-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = formData(e.target), btn = $('button', e.target);
      btn.disabled = true; $('#login-err').textContent = '';
      api('login', { username: f.username.trim(), password: f.password }).then(function (d) {
        S.token = d.token; S.user = d.user;
        store.set('isp-token', d.token);
        return loadAll();
      }).then(function () {
        location.hash = isAdmin() ? '#dashboard' : '#receipts';
        render();
      }).catch(function (err) {
        btn.disabled = false; $('#login-err').textContent = err.message;
      });
    });
    $('input[name=username]').focus();
  }

  /* ================= shell & routing ================= */
  var NAV = {
    admin: [
      { id: 'dashboard', label: 'Dashboard', icon: 'dash', group: 'Overview' },
      { id: 'customers', label: 'Customers', icon: 'users', group: 'Subscribers' },
      { id: 'lines', label: 'Lines', icon: 'wifi', group: 'Subscribers' },
      { id: 'receipts', label: 'Receipts', icon: 'receipt', group: 'Sales & money' },
      { id: 'collections', label: 'Collections', icon: 'wallet', group: 'Sales & money' },
      { id: 'settings', label: 'Settings', icon: 'gear', group: 'System' }
    ],
    worker: [
      { id: 'receipts', label: 'Receipts', icon: 'receipt' },
      { id: 'mine', label: 'My collections', icon: 'wallet' },
      { id: 'account', label: 'Account', icon: 'user' }
    ]
  };
  var VIEWS = {};
  function route() {
    var items = NAV[S.user.Role], h = location.hash.replace('#', '');
    var ok = items.some(function (i) { return i.id === h; }) || h === 'account';
    return ok ? h : items[0].id;
  }
  var KPI_ICONS = [
    [/online|line/i, 'wifi', 'sky'], [/expir/i, 'clock', 'amber'], [/customer|status/i, 'users', 'indigo'],
    [/profit|recurring/i, 'trend', 'green'], [/discount/i, 'tag', 'amber'], [/free/i, 'gift', 'rose'],
    [/outstanding|held|owed/i, 'alert', 'rose'], [/rate/i, 'check', 'green'], [/cost/i, 'receipt', 'violet'],
    [/cash|collected|charged|paid/i, 'wallet', 'green'], [/billed|price|amount|receipt/i, 'receipt', 'indigo']
  ];
  function decorateKpis(root) {
    $$('.kpi', root).forEach(function (k) {
      if (k.querySelector('.kpi-ic')) return;
      var label = (k.querySelector('.label') || {}).textContent || '';
      var hit = KPI_ICONS.filter(function (x) { return x[0].test(label); })[0] || [null, 'dash', 'indigo'];
      var ic = document.createElement('div'); ic.className = 'kpi-ic ' + hit[2]; ic.innerHTML = icon(hit[1]);
      k.insertBefore(ic, k.firstChild); k.classList.add('has-ic');
    });
  }
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.addedNodes.length) decorateKpis(document); }); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
  function render() {
    if (!S.user) return renderLogin();
    var r = route(), items = NAV[S.user.Role];
    var navHtml = function (grouped) {
      var last = '';
      return items.map(function (i) {
        var head = grouped && i.group && i.group !== last ? '<div class="nav-group">' + esc(i.group) + '</div>' : '';
        if (i.group) last = i.group;
        return head + '<a class="nav-item' + (i.id === r ? ' active' : '') + '" href="#' + i.id + '">' + icon(i.icon) + '<span>' + esc(i.label) + '</span></a>';
      }).join('');
    };
    $('#app').innerHTML =
      '<div class="shell"><aside class="side"><div class="brand"><div class="logo">' + icon('wifi') + '</div><span>' + esc(S.settings.CompanyName) + '</span></div>' +
      '<nav>' + navHtml(true) + (isAdmin() ? '<a class="nav-item' + (r === 'account' ? ' active' : '') + '" href="#account">' + icon('user') + '<span>My account</span></a>' : '') + '</nav>' +
      '<div class="me"><b>' + esc(S.user.FullName) + '</b>' + (isAdmin() ? 'Administrator' : 'Worker') +
      '<div style="margin-top:8px"><button class="btn sm ghost" data-logout style="color:#dbe7f3;padding-left:0">' + icon('out') + 'Sign out</button></div></div></aside>' +
      '<div class="main">' + 
      '<div class="topbar"><h2 id="view-title"></h2><span class="spacer"></span><span id="view-actions" class="row-gap"></span>' +
      '<button class="btn sm ghost" data-refresh title="Reload data">' + icon('refresh') + '</button>' +
      (isAdmin() ? '<a class="btn sm ghost mobile-only" href="#account" title="My account">' + icon('user') + '</a>' : '') +
      '<button class="btn sm ghost mobile-only" data-logout title="Sign out">' + icon('out') + '</button></div>' +
      '<div class="content" id="content"></div></div></div>' +
      '<nav class="bottom-nav">' + navHtml() + '</nav>';
    $$('[data-logout]').forEach(function (b) { b.onclick = function () { logout(); }; });
    $('[data-refresh]').onclick = function () { loadAll().then(function () { toast('Data refreshed'); render(); }, function (e) { toast(e.message, true); }); };
    var v = VIEWS[r];
    $('#view-actions').innerHTML = '';
    v($('#content'));
    window.scrollTo(0, 0);
  }
  function setTitle(t, actionsHtml) {
    $('#view-title').textContent = t;
    $('#view-actions').innerHTML = actionsHtml || '';
  }
  window.addEventListener('hashchange', function () { if (S.user) { closeModal(); render(); } });

  /* ================= modal ================= */
  function openModal(o) {
    closeModal();
    var root = $('#modal-root');
    root.innerHTML = '<div class="overlay"><div class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' +
      '<header><h3>' + esc(o.title) + '</h3><button class="btn sm ghost" data-close aria-label="Close">' + icon('x') + '</button></header>' +
      '<div class="body">' + o.body + '</div>' + (o.footer ? '<footer>' + o.footer + '</footer>' : '') + '</div></div>';
    var ov = $('.overlay', root);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) closeModal(); });
    $('[data-close]', root).onclick = closeModal;
    document.addEventListener('keydown', escClose);
    if (o.mount) o.mount($('.modal', root));
    return $('.modal', root);
  }
  function escClose(e) { if (e.key === 'Escape') closeModal(); }
  function closeModal() { $('#modal-root').innerHTML = ''; document.removeEventListener('keydown', escClose); }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise(function (resolve) {
      openModal({
        title: title, body: '<div>' + text + '</div>',
        footer: '<button class="btn" data-close2>Cancel</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-ok>' + esc(okLabel || 'Confirm') + '</button>',
        mount: function (m) {
          $('[data-close2]', m).onclick = function () { closeModal(); resolve(false); };
          $('[data-ok]', m).onclick = function () { closeModal(); resolve(true); };
        }
      });
    });
  }

  function inputBox(title, label, value, okLabel, danger) {
    return new Promise(function (resolve) {
      openModal({
        title: title, body: '<form id="ib-form"><label class="field">' + esc(label) + '<input id="ib-v" value="' + esc(value) + '"></label></form>',
        footer: '<button class="btn" data-c>Cancel</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-ok>' + esc(okLabel) + '</button>',
        mount: function (m) {
          var done = function (v) { closeModal(); resolve(v); };
          $('[data-c]', m).onclick = function () { done(null); };
          $('[data-ok]', m).onclick = function () { done($('#ib-v', m).value); };
          $('#ib-form', m).onsubmit = function (e) { e.preventDefault(); done($('#ib-v', m).value); };
          $('#ib-v', m).focus();
        }
      });
    });
  }

  /* ================= receipts (shared) ================= */
  function receiptHTML(r) {
    var s = S.settings, paid = r.Status === 'Paid';
    var row = function (a, b) { return b === '' || b === undefined ? '' : '<div class="r-row"><span>' + esc(a) + '</span><span>' + esc(b) + '</span></div>'; };
    return '<div class="receipt">' +
      '<div class="r-head"><b>' + esc(s.CompanyName) + '</b>' + (s.CompanyAddress ? esc(s.CompanyAddress) + '<br>' : '') + (s.CompanyPhone ? 'Tel: ' + esc(s.CompanyPhone) : '') + '</div>' +
      '<div class="r-title">RECEIPT</div>' +
      row('Receipt no.', r.ReceiptID) + row('Issued', fmtDate(r.CreatedAt)) +
      '<div style="height:6px"></div>' +
      row('Customer', r.CustomerName) + row('Customer ID', r.CustomerID) + row('Phone', r.Phone) + row('Area', r.Area) +
      '<div style="height:6px"></div>' +
      row('Package', r.PlanName) + row('Billing', r.Cycle) + row('Period', r.PeriodLabel) +
      '<div class="r-total">' + row('AMOUNT', money(r.Amount)) + (paid && num(r.AmountPaid) !== num(r.Amount) ? row('Paid', money(r.AmountPaid)) : '') + '</div>' +
      (paid ? row('Paid on', fmtDT(r.PaidAt)) + row('Method', r.Method) + row('Collected by', r.CollectedByName) +
        '<span class="r-stamp">PAID</span>' :
        r.Status === 'Void' ? '<span class="r-stamp unpaid">VOID</span>' : '<span class="r-stamp unpaid">UNPAID</span>') +
      '<div class="r-foot">' + esc(s.ReceiptFooter || '') + '</div></div>';
  }

  function printReceipt(r) {
    var size = (S.settings.ReceiptSize || 'thermal').toLowerCase();
    var page = size === 'a4' ? 'A4' : size === 'a5' ? 'A5' : size === 'thermal58' ? '58mm auto' : '80mm auto';
    var margin = size === 'thermal58' ? '0 2mm' : size === 'thermal' ? '3mm' : '12mm';
    $('#page-size').textContent = '@page { size: ' + page + '; margin: ' + margin + '; }';
    document.body.setAttribute('data-print', size);
    $('#print-area').innerHTML = receiptHTML(r);
    setTimeout(function () { window.print(); }, 50);
  }

  var FMT = function () { return { money: money, date: fmtDate, dateTime: fmtDT }; };
  function printMethod() {
    var m = str(S.settings.PrintMethod || 'auto');
    if (m === 'auto') return BTPrint.supported() ? 'bluetooth' : BTPrint.isIOS() ? 'app' : 'page';
    return m;
  }
  function smartPrint(r, btn) {
    var m = printMethod();
    if (m === 'bluetooth') return btPrint(r, btn);
    if (m === 'app') { BTPrint.printViaApp(r, S.settings, FMT()); return; }
    printReceipt(r);
  }
  function btPrint(r, btn, pickNew) {
    if (!BTPrint.supported()) {
      openModal({ title: 'Bluetooth printing', body: '<div>This browser can’t connect to Bluetooth printers. Safari on iPhone and iPad doesn’t allow it.</div>' +
        '<div><b>iPhone / iPad:</b> install the free <b>Bluefy</b> browser from the App Store and open the app there:<br><code>' + esc(location.href.split('#')[0]) + '</code></div>' +
        '<div><b>Android or laptop:</b> open the app in <b>Google Chrome</b>.</div>' +
        '<div class="small muted">Turn the printer on first. You choose it once; after that every print goes straight to it.</div>',
        footer: '<button class="btn primary" data-close2>OK</button>', mount: function (m) { $('[data-close2]', m).onclick = closeModal; } });
      return;
    }
    var job = BTPrint.printReceipt(r, S.settings, { money: money, date: fmtDate, dateTime: fmtDT }, pickNew);
    if (btn) btn.disabled = true;
    toast(BTPrint.name() && !pickNew ? 'Printing on ' + BTPrint.name() + '…' : 'Choose your printer…');
    job.then(function () {
      toast('Printed on ' + BTPrint.name());
    }, function (e) {
      var msg = e && e.message || String(e);
      var choosing = /Choosing the printer/.test(msg);
      if (choosing) openModal({ title: 'No printer selected', body:
        '<div>The printer list closed without a printer chosen' + (BTPrint.isIOS() ? '. On iPhone, Bluefy often shows printers as codes instead of names.' : '.') + '</div>' +
        (BTPrint.isIOS() ? '<div><b>Easiest on iPhone:</b> open the app in <b>Safari</b> instead and install the free <b>Mobile Print Util</b> app. Then <b>Print</b> sends the receipt to it and it prints on your printer.</div>' : '') +
        '<div class="small muted">Or try again: make sure the printer is on and <b>not</b> connected in iPhone Settings → Bluetooth (tap ⓘ → Forget This Device).</div>',
        footer: '<button class="btn" data-close2>Close</button><a class="btn" href="' + (isAdmin() ? '#settings' : '#account') + '" data-setup>Printer setup</a><button class="btn primary" data-retry>Try again</button>',
        mount: function (m) {
          $('[data-close2]', m).onclick = closeModal;
          $('[data-retry]', m).onclick = function () { BTPrint.showAll(false); btPrint(r, null, true); closeModal(); };
          $('[data-setup]', m).onclick = function () { if (isAdmin()) S.f.sTab = 'printer'; closeModal(); };
        } });
      else openModal({ title: 'Printing failed', body: '<div><b>' + esc(msg) + '</b></div>' +
        '<div class="small">Check: printer switched on and charged · within 1–2 metres · <b>not</b> connected to the phone in iPhone Settings → Bluetooth (the app connects to it itself; if it shows "Connected" there, tap ⓘ → Forget This Device) · not connected to another phone or app.</div>' +
        '<div class="small muted">If it keeps failing, send this message and the printer model to support.</div>',
        footer: '<button class="btn" data-close2>Close</button><button class="btn primary" data-retry>Choose printer again</button>',
        mount: function (m) { $('[data-close2]', m).onclick = closeModal; $('[data-retry]', m).onclick = function () { btPrint(r, null, true); closeModal(); }; } });
      BTPrint.forget();
    }).then(function () { if (btn) btn.disabled = false; });
  }

  function showReceipt(id) {
    var r = S.receipts.filter(function (x) { return x.ReceiptID === id; })[0];
    if (!r) return;
    var a = isAdmin(), f = '';
    if (a && r.Status === 'Unpaid') f += '<button class="btn danger sm" data-void>Void</button><button class="btn sm" data-amt>Change amount</button>';
    if (a && (r.Status === 'Paid' || r.Status === 'Void')) f += '<button class="btn danger sm" data-reopen>' + (r.Status === 'Paid' ? 'Undo payment' : 'Restore') + '</button>';
    f += '<span class="spacer"></span>' + (printMethod() !== 'page'
      ? '<button class="btn sm ghost" data-print title="Print as page / PDF">PDF</button><button class="btn" data-btprint>' + icon('print') + 'Print</button>'
      : '<button class="btn" data-print>' + icon('print') + 'Print</button>');
    if (r.Status === 'Unpaid') f += '<button class="btn good" data-collect>' + icon('check') + 'Collect payment</button>';
    var claimed = r.Status === 'Unpaid' && str(r.ClaimMethod);
    var claimBox = claimed ? '<div style="border:1.5px solid #b6d4f0;background:#eef6fd;border-radius:12px;padding:12px 14px">' +
      '<b>Customer reported a payment</b><div class="small">' + money(r.ClaimAmount || r.Amount) + ' by <b>' + esc(r.ClaimMethod) + '</b> on ' + fmtDT(r.ClaimAt) +
      (r.ClaimRef ? ' · reference <b>' + esc(r.ClaimRef) + '</b>' : '') + (r.ClaimNote ? '<br>' + esc(r.ClaimNote) : '') + '</div>' +
      (a ? '<div class="small muted" style="margin:6px 0 10px">Check that the money arrived in your ' + esc(r.ClaimMethod) + ' account, then confirm.</div>' +
        '<div class="row-gap"><button class="btn good sm" data-okclaim>' + icon('check') + 'Confirm payment</button><button class="btn danger sm" data-noclaim>Not received</button></div>' : '') + '</div>' : '';
    var extra = r.Status === 'Paid' ? '<div class="small muted">' + (settled(r) ? 'Cash handed over to the office on ' + fmtDT(r.SettledAt) + '.' : 'Not yet handed over to the office.') +
      (r.PaymentNotes ? '<br>Note: ' + esc(r.PaymentNotes) : '') + '</div>' : (r.Status === 'Void' && r.PaymentNotes ? '<div class="small muted">Reason: ' + esc(r.PaymentNotes) + '</div>' : '');
    openModal({
      title: 'Receipt ' + r.ReceiptID, body: claimBox + receiptHTML(r) + extra, footer: f,
      mount: function (m) {
        var b = function (s, fn) { var el = $(s, m); if (el) el.onclick = fn; };
        b('[data-print]', function () { printReceipt(r); });
        b('[data-btprint]', function () { smartPrint(r, this); });
        b('[data-collect]', function () { collectDialog(r); });
        b('[data-okclaim]', function () {
          act('confirmClaim', { ReceiptID: r.ReceiptID }, 'Payment confirmed').then(function (u) { replaceIn(S.receipts, 'ReceiptID', u); render(); showReceipt(u.ReceiptID); });
        });
        b('[data-noclaim]', function () {
          inputBox('Payment not received', 'Reason (the customer sees the bill as unpaid again)', 'Not found in our account', 'Mark as not received', true).then(function (why) {
            if (why === null) return showReceipt(r.ReceiptID);
            act('rejectClaim', { ReceiptID: r.ReceiptID, reason: why }, 'Marked as not received').then(function (u) { replaceIn(S.receipts, 'ReceiptID', u); render(); showReceipt(u.ReceiptID); });
          });
        });
        b('[data-reopen]', function () {
          confirmBox(r.Status === 'Paid' ? 'Undo payment?' : 'Restore receipt?', 'Receipt <b>' + esc(r.ReceiptID) + '</b> will go back to <b>Unpaid</b>' +
            (r.Status === 'Paid' ? ' and ' + money(r.AmountPaid) + ' will be removed from ' + esc(r.CollectedByName) + '’s collections.' : '.'), 'Yes, continue', true)
            .then(function (ok) { if (ok) act('reopen', { ReceiptID: r.ReceiptID }, 'Receipt reopened').then(function (u) { replaceIn(S.receipts, 'ReceiptID', u); render(); showReceipt(u.ReceiptID); }); });
        });
        b('[data-void]', function () {
          inputBox('Void receipt ' + r.ReceiptID, 'Reason (optional)', '', 'Void receipt', true).then(function (reason) {
          if (reason === null) return showReceipt(r.ReceiptID);
          act('voidReceipt', { ReceiptID: r.ReceiptID, reason: reason }, 'Receipt voided').then(function (u) { replaceIn(S.receipts, 'ReceiptID', u); closeModal(); render(); });
          });
        });
        b('[data-amt]', function () {
          inputBox('Change amount — ' + r.ReceiptID, 'New amount', r.Amount, 'Save').then(function (v) {
            if (v === null) return showReceipt(r.ReceiptID);
            act('editReceiptAmount', { ReceiptID: r.ReceiptID, Amount: v }, 'Amount updated').then(function (u) { replaceIn(S.receipts, 'ReceiptID', u); render(); showReceipt(u.ReceiptID); });
          });
        });
      }
    });
  }

  function collectDialog(r) {
    var methods = CORE.list(S.settings.PaymentMethods);
    if (!methods.length) methods = ['Cash'];
    openModal({
      title: 'Collect payment',
      body: '<div class="kv"><dt>Customer</dt><dd>' + esc(r.CustomerName) + '</dd><dt>Period</dt><dd>' + esc(r.PeriodLabel) + '</dd>' +
        '<dt>Package</dt><dd>' + esc(r.PlanName) + '</dd><dt>Amount due</dt><dd>' + money(r.Amount) + '</dd></div>' +
        '<form id="collect-form" class="grid2">' +
        '<label class="field">Amount received<input name="AmountPaid" inputmode="decimal" value="' + esc(r.Amount) + '" required></label>' +
        '<label class="field">Method<select name="Method">' + opts(methods, methods[0]) + '</select></label>' +
        '<label class="field span2">Note (optional)<input name="PaymentNotes" placeholder="e.g. paid by neighbour"></label></form>' +
        '<div class="small muted">This will be recorded as collected by <b>' + esc(S.user.FullName) + '</b> now.</div>',
      footer: '<button class="btn" data-cancel>Cancel</button><button class="btn good" data-ok>' + icon('check') + (printMethod() !== 'page' && !CORE.isFalse(S.settings.AutoPrint) ? 'Confirm & print' : 'Confirm payment received') + '</button>',
      mount: function (m) {
        $('[data-cancel]', m).onclick = function () { showReceipt(r.ReceiptID); };
        var go = function () {
          var f = formData($('#collect-form', m));
          var btn = $('[data-ok]', m); btn.disabled = true;
          // Bluetooth needs the tap itself to open the printer, so connect now, while the payment is saved.
          var method = printMethod(), auto = method !== 'page' && !CORE.isFalse(S.settings.AutoPrint);
          var viaApp = auto && method === 'app';
          if (viaApp) auto = false;
          var printer = auto ? BTPrint.connect().then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
          act('collect', { ReceiptID: r.ReceiptID, AmountPaid: f.AmountPaid, Method: f.Method, PaymentNotes: f.PaymentNotes }, 'Payment recorded')
            .then(function (u) {
              replaceIn(S.receipts, 'ReceiptID', u); render(); showReceipt(u.ReceiptID);
              if (viaApp) { BTPrint.printViaApp(u, S.settings, FMT()); return; }
              printer.then(function (ok) {
                if (!ok) { if (auto) toast('Payment recorded. Printer not connected: tap Print to try again.', true); return; }
                btPrint(u, null);
              });
            }, function () { btn.disabled = false; loadAll().then(render); });
        };
        $('[data-ok]', m).onclick = go;
        $('#collect-form', m).onsubmit = function (e) { e.preventDefault(); go(); };
      }
    });
  }

  VIEWS.receipts = function (el) {
    var a = isAdmin(), f = S.f;
    if (f.rStatus === undefined) f.rStatus = 'Unpaid';
    setTitle('Receipts', (CORE.isTrue(S.settings.NotifyEnabled) ? '<button class="btn sm" data-notify>' + icon('wa') + '<span>Bill messages</span></button>' : '') +
      (a ? '<button class="btn sm" data-gen>' + icon('plus') + '<span>Generate</span></button>' : ''));
    var periods = {};
    S.receipts.forEach(function (r) { periods[str(r.PeriodStart).slice(0, 7)] = true; });
    var plist = Object.keys(periods).filter(Boolean).sort().reverse().map(function (k) { return { v: k, t: CORE.monthLabel(k) }; });
    var areas = {}; S.receipts.forEach(function (r) { if (r.Area) areas[r.Area] = true; });
    var collectors = {}; S.receipts.forEach(function (r) { if (r.CollectedBy) collectors[r.CollectedBy] = r.CollectedByName || r.CollectedBy; });
    el.innerHTML =
      '<div class="toolbar"><input type="search" id="r-q" placeholder="Search name, phone, receipt no." value="' + esc(f.rQ || '') + '">' +
      '<select id="r-period">' + opts(plist, f.rPeriod || '', 'All periods') + '</select>' +
      '<select id="r-area">' + opts(Object.keys(areas).sort(), f.rArea || '', 'All areas') + '</select>' +
      (a ? '<select id="r-who">' + opts(Object.keys(collectors).map(function (k) { return { v: k, t: collectors[k] }; }), f.rWho || '', 'Any collector') + '</select>' : '') +
      '</div><div class="toolbar"><div class="chips" id="r-status">' +
      ['Unpaid', 'Claimed', 'Paid', 'Void', 'All'].filter(function (s) { return a || (s !== 'Void' && s !== 'Claimed'); }).map(function (s) {
        var claimedN = S.receipts.filter(function (r) { return r.Status === 'Unpaid' && str(r.ClaimMethod); }).length;
        return '<button class="chip' + (f.rStatus === s ? ' on' : '') + '" data-s="' + s + '">' + (s === 'Claimed' ? 'Paid online' + (claimedN ? ' (' + claimedN + ')' : '') : s) + '</button>';
      }).join('') + '</div><span class="spacer"></span><span class="small muted" id="r-sum"></span></div>' +
      '<div class="list-card"><div class="list-head"><span>Customer</span><span>Package</span><span>Period</span><span class="right">Amount</span><span>Status</span><span></span></div><div class="list" id="r-list"></div></div>';
    var shown = PAGE, currentRows = [];
    var draw = function () {
      var q = str(f.rQ).toLowerCase();
      var rows = S.receipts.filter(function (r) {
        if (f.rStatus === 'Claimed') { if (!(r.Status === 'Unpaid' && str(r.ClaimMethod))) return false; }
        else if (f.rStatus !== 'All' && r.Status !== f.rStatus) return false;
        if (f.rPeriod && str(r.PeriodStart).slice(0, 7) !== f.rPeriod) return false;
        if (f.rArea && r.Area !== f.rArea) return false;
        if (f.rWho && r.CollectedBy !== f.rWho) return false;
        if (q && (r.CustomerName + ' ' + r.Phone + ' ' + r.ReceiptID + ' ' + r.CustomerID).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      rows.sort(function (x, y) {
        if (f.rStatus === 'Unpaid') return (x.Area + x.CustomerName + x.PeriodStart).localeCompare(y.Area + y.CustomerName + y.PeriodStart);
        return (str(y.PaidAt) || y.PeriodStart).localeCompare(str(x.PaidAt) || x.PeriodStart);
      });
      currentRows = rows;
      $('#r-sum').textContent = rows.length + ' receipt' + (rows.length === 1 ? '' : 's') + ' · ' + money(sum(rows, function (r) { return r.Amount; }));
      var list = $('#r-list');
      if (!rows.length) { list.innerHTML = '<div class="empty">No receipts match these filters.</div>'; return; }
      list.innerHTML = rows.slice(0, shown).map(function (r) {
        return '<div class="item">' +
          '<div class="c-who"><div class="name">' + esc(r.CustomerName) + '</div><div class="meta">' + esc([r.Phone, r.Area].filter(Boolean).join(' · ')) + '</div></div>' +
          '<div class="c-plan"><div>' + esc(r.PlanName) + '</div><div class="meta">' + esc(r.Cycle) + '</div></div>' +
          '<div class="c-per"><div>' + esc(r.PeriodLabel) + '</div><div class="meta">' + esc(r.ReceiptID) + '</div></div>' +
          '<div class="amount">' + money(r.Amount) + '</div>' +
          '<div class="c-st">' + (r.Status === 'Unpaid' && str(r.ClaimMethod) ? '<span class="badge claimed">Paid online?</span><div class="meta">' + esc(r.ClaimMethod) + '</div>' : badge(r.Status)) + (r.Status === 'Paid' ? '<div class="meta">' + esc(r.CollectedByName) + '</div>' : '') + '</div>' +
          '<div class="acts"><button class="btn sm" data-view="' + esc(r.ReceiptID) + '">' + icon('print') + 'View</button>' +
          (r.Status === 'Unpaid' ? '<button class="btn sm good" data-collect="' + esc(r.ReceiptID) + '">' + icon('check') + 'Collect</button>' : '') + '</div></div>';
      }).join('') + (rows.length > shown ? '<div class="more"><button class="btn sm" data-more>Show more (' + (rows.length - shown) + ' left)</button></div>' : '');
    };
    draw();
    $('#r-q').oninput = function (e) { f.rQ = e.target.value; shown = PAGE; draw(); };
    $('#r-period').onchange = function (e) { f.rPeriod = e.target.value; draw(); };
    $('#r-area').onchange = function (e) { f.rArea = e.target.value; draw(); };
    if (a) $('#r-who').onchange = function (e) { f.rWho = e.target.value; draw(); };
    on($('#r-status'), 'click', '[data-s]', function (e, b) {
      f.rStatus = b.getAttribute('data-s');
      $$('#r-status .chip').forEach(function (c) { c.classList.toggle('on', c === b); });
      draw();
    });
    on($('#r-list'), 'click', '[data-view]', function (e, b) { showReceipt(b.getAttribute('data-view')); });
    on($('#r-list'), 'click', '[data-collect]', function (e, b) {
      collectDialog(S.receipts.filter(function (x) { return x.ReceiptID === b.getAttribute('data-collect'); })[0]);
    });
    on($('#r-list'), 'click', '[data-more]', function () { shown += PAGE; draw(); });
    var g = $('[data-gen]'); if (g) g.onclick = generateDialog;
    var nb = $('[data-notify]'); if (nb) nb.onclick = function () {
      var unpaid = currentRows.filter(function (r) { return r.Status === 'Unpaid'; });
      if (!unpaid.length) { toast('No unpaid receipts in this list. Choose the Unpaid filter and a period.', true); return; }
      notifyDialog(unpaid);
    };
  };

  function generateDialog(month) {
    openModal({
      title: 'Generate receipts',
      body: '<div>Creates one receipt for every <b>active</b> customer that is due in the chosen month: monthly customers every month, yearly customers in their start month. Customers who already have a receipt for that period are skipped, so it is safe to run more than once.</div>' +
        '<label class="field">Month<input type="month" id="gen-month" value="' + esc(typeof month === 'string' ? month : thisMonth()) + '"></label>',
      footer: '<button class="btn" data-close2>Cancel</button><button class="btn primary" data-ok>Generate</button>',
      mount: function (m) {
        $('[data-close2]', m).onclick = closeModal;
        $('[data-ok]', m).onclick = function () {
          var mk = $('#gen-month', m).value;
          act('generateReceipts', { period: mk }).then(function (res) {
            return loadAll().then(function () { render(); showGenResult(res); });
          });
        };
      }
    });
  }

  function showGenResult(res) {
    var R = res.reasons || {};
    var groups = [
      ['already', 'Already had a receipt for this period', 'Nothing to do.'],
      ['yearlyOtherMonth', 'Yearly customers — not their billing month', 'Yearly customers are billed once a year, in the month they started.'],
      ['notStarted', 'Start date is after this month', 'They will be billed from their start month.'],
      ['inactive', 'Not active', 'Only customers with status Active are billed. Change the status on the customer if they should pay.'],
      ['noPrice', 'No price', 'Fix the package on the customer, add a price to the package, or set a custom price.'],
      ['free', 'Free customers', 'Marked Free on their customer page, so no bill is made.'],
      ['badDate', 'Start date could not be read', 'Use the format YYYY-MM-DD (e.g. 2026-12-01) in the Customers sheet, or edit the customer in the app.']
    ];
    var body = '<div style="font-size:18px;font-weight:700">' + res.created.length + ' receipt' + (res.created.length === 1 ? '' : 's') + ' created for ' + esc(CORE.monthLabel(res.period)) + '</div>' +
      (res.skipped ? '<div class="muted small">' + res.skipped + ' customer' + (res.skipped === 1 ? ' was' : 's were') + ' skipped:</div>' : '<div class="muted small">No customers were skipped.</div>') +
      groups.filter(function (g) { return R[g[0]] && R[g[0]].length; }).map(function (g) {
        var list = R[g[0]];
        return '<details' + (g[0] === 'already' ? '' : ' open') + ' style="border:1px solid var(--line);border-radius:10px;padding:10px 12px">' +
          '<summary style="cursor:pointer;font-weight:650">' + esc(g[1]) + ' — ' + list.length + '</summary>' +
          '<div class="small muted" style="margin:6px 0">' + esc(g[2]) + '</div>' +
          '<div class="small">' + list.slice(0, 200).map(esc).join('<br>') + (list.length > 200 ? '<br>…' : '') + '</div></details>';
      }).join('');
    var canNotify = CORE.isTrue(S.settings.NotifyEnabled) && res.created.length;
    openModal({ title: 'Receipts generated', body: body,
      footer: (canNotify ? '<button class="btn good" data-notify>Send bill messages on WhatsApp (' + res.created.length + ')</button>' : '') + '<button class="btn primary" data-close2>OK</button>',
      mount: function (m) {
        $('[data-close2]', m).onclick = closeModal;
        var n = $('[data-notify]', m);
        if (n) n.onclick = function () {
          var ids = res.created.map(function (r) { return r.ReceiptID; });
          notifyDialog(S.receipts.filter(function (r) { return ids.indexOf(r.ReceiptID) >= 0; }));
        };
      } });
  }

  /* ================= WhatsApp bill messages (free, one tap each) ================= */
  var NOTIFIED_KEY = 'isp-notified';
  function localNotified() { try { return JSON.parse(store.get(NOTIFIED_KEY) || '{}'); } catch (e) { return {}; } }
  function isNotified(r) { return !!r.NotifiedAt || !!localNotified()[r.ReceiptID]; }
  /** Phone -> international digits for wa.me, e.g. "03 123 456" -> "9613123456". */
  function waPhone(phone) {
    var d = String(phone || '').replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.charAt(0) === '+') d = d.slice(1);
    else if (d.indexOf('00') === 0) d = d.slice(2);
    else {
      var cc = String(S.settings.CountryCode || '961').replace(/\D/g, '');
      if (!(cc && d.indexOf(cc) === 0 && d.length > cc.length + 6)) d = cc + d.replace(/^0+/, '');
    }
    d = d.replace(/\D/g, '');
    return d.length >= 8 ? d : '';
  }
  function pickupDate(r) {
    var mk = str(r.PeriodStart).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(mk)) return '';
    var day = Math.min(Math.max(parseInt(S.settings.PickupDay, 10) || 10, 1), new Date(+mk.slice(0, 4), +mk.slice(5), 0).getDate());
    return day + ' ' + CORE.MONTHS[+mk.slice(5) - 1] + ' ' + mk.slice(0, 4);
  }
  function billMessage(r) {
    var t = S.settings.NotifyTemplate || CORE.DEFAULT_SETTINGS.NotifyTemplate;
    var vals = { name: r.CustomerName, amount: money(r.Amount), package: r.PlanName, period: r.PeriodLabel,
      pickup_date: pickupDate(r), company: S.settings.CompanyName, receipt: r.ReceiptID, phone: S.settings.CompanyPhone };
    return t.replace(/\{(\w+)\}/g, function (m, k) { return vals[k] !== undefined ? String(vals[k]) : m; });
  }
  function waLink(r) { var ph = waPhone(r.Phone); return ph ? 'https://wa.me/' + ph + '?text=' + encodeURIComponent(billMessage(r)) : ''; }

  function notifyDialog(list) {
    list = list.filter(function (r) { return r.Status === 'Unpaid'; })
      .sort(function (a, b) { return (a.Area + a.CustomerName).localeCompare(b.Area + b.CustomerName); });
    if (!list.length) { toast('No unpaid receipts to message.', true); return; }
    var draw = function (m) {
      var sent = list.filter(isNotified).length;
      $('#nt-prog', m).textContent = sent + ' of ' + list.length + ' sent';
      $('#nt-list', m).innerHTML = list.map(function (r) {
        var link = waLink(r), done = isNotified(r);
        return '<div class="item" style="grid-template-columns:1fr auto;padding:10px 0">' +
          '<div><div class="name">' + esc(r.CustomerName) + (done ? ' <span class="badge paid">Sent</span>' : '') + '</div>' +
          '<div class="meta">' + esc([r.Phone || 'No phone', r.Area, r.PeriodLabel, money(r.Amount)].filter(Boolean).join(' · ')) + '</div></div>' +
          '<div class="acts">' + (link ? '<button class="btn sm ' + (done ? '' : 'good') + '" data-wa="' + esc(r.ReceiptID) + '">' + (done ? 'Send again' : 'WhatsApp') + '</button>'
            : '<span class="badge held">No valid phone</span>') + '</div></div>';
      }).join('');
    };
    openModal({
      title: 'Send bill messages', wide: true,
      body: '<div class="small muted">Tap <b>WhatsApp</b> for each customer: WhatsApp opens with the message written, then press Send. Works best from your phone. Free — no fees.</div>' +
        '<div class="section-title">Message preview</div><div class="small" style="background:var(--muted-bg);border-radius:10px;padding:10px 12px;white-space:pre-wrap">' + esc(billMessage(list[0])) + '</div>' +
        '<div class="row-gap"><b id="nt-prog"></b><span class="spacer"></span><span class="small muted">Change the text in Settings → Notifications</span></div><div id="nt-list"></div>',
      footer: '<button class="btn primary" data-close2>Done</button>',
      mount: function (m) {
        $('[data-close2]', m).onclick = closeModal;
        draw(m);
        on(m, 'click', '[data-wa]', function (e, b) {
          var r = list.filter(function (x) { return x.ReceiptID === b.getAttribute('data-wa'); })[0];
          window.open(waLink(r), '_blank');
          var loc = localNotified(); loc[r.ReceiptID] = new Date().toISOString(); store.set(NOTIFIED_KEY, JSON.stringify(loc));
          draw(m);
          api('markNotified', { ReceiptIDs: [r.ReceiptID] }).then(function (res) {
            (res.notified || []).forEach(function (u) { replaceIn(S.receipts, 'ReceiptID', u); });
          }, function () { /* older backend: remembered on this device only */ });
        });
      }
    });
  }

  /** Monthly figures for one customer: package list price, what they pay, what it costs you. Yearly plans count ÷ 12. */
  function econ(c) {
    var p = plan(c.PlanID), yearly = c.Cycle === 'Yearly';
    var list = p ? num(yearly ? p.YearlyPrice : p.MonthlyPrice) : 0;
    var free = CORE.isTrue(c.Free), custom = num(c.CustomPrice);
    var pays = free ? 0 : (custom > 0 ? custom : list);
    if (yearly) { list /= 12; pays /= 12; }
    var cost = p ? num(p.MonthlyCost) : 0;
    return { plan: p, list: list, pays: pays, cost: cost, free: free, custom: !free && custom > 0, diff: list - pays };
  }

  function pricingCard(active) {
    var rows = active.map(function (c) { var e = econ(c); e.c = c; return e; });
    var list = sum(rows, function (e) { return e.list; }), pays = sum(rows, function (e) { return e.pays; });
    var disc = rows.filter(function (e) { return !e.free && e.diff > 0.004; }), prem = rows.filter(function (e) { return !e.free && e.diff < -0.004; });
    var free = rows.filter(function (e) { return e.free; });
    var discAmt = sum(disc, function (e) { return e.diff; }), premAmt = -sum(prem, function (e) { return e.diff; });
    var freeVal = sum(free, function (e) { return e.list; }), freeCost = sum(free, function (e) { return e.cost; });
    var hasCost = S.plans.some(function (p) { return num(p.MonthlyCost) > 0; });
    var cost = sum(rows, function (e) { return e.cost; }), profit = pays - cost;
    var missingCost = rows.filter(function (e) { return e.plan && !(num(e.plan.MonthlyCost) > 0); }).length;
    var m0 = function (n) { return money(Math.round(n)); };
    var k = function (label, value, sub, tone) { return '<div class="kpi"' + (tone ? ' style="border-color:' + tone + '"' : '') + '><div class="label">' + esc(label) + '</div><div class="value">' + value + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>'; };
    // per package
    var by = {};
    rows.forEach(function (e) {
      var key = e.plan ? e.plan.PlanID : '?';
      var b = by[key] || (by[key] = { name: e.plan ? e.plan.Name : 'Unknown package', n: 0, list: 0, pays: 0, disc: 0, free: 0, cost: 0 });
      b.n++; b.list += e.list; b.pays += e.pays; b.cost += e.cost; if (e.free) b.free++; else if (e.diff > 0) b.disc += e.diff;
    });
    var pk = Object.keys(by).map(function (x) { return by[x]; }).sort(function (a, b) { return b.pays - a.pays; });
    var who = function (arr, fn) {
      return arr.length ? '<div class="table-wrap"><table class="table"><tbody>' + arr.map(fn).join('') + '</tbody></table></div>' : '<div class="small muted">None.</div>';
    };
    disc.sort(function (a, b) { return b.diff - a.diff; });
    return '<div class="card" style="margin-bottom:16px"><div class="row-gap" style="margin-bottom:12px"><h3 style="margin:0">Pricing &amp; costs <span class="small muted" style="font-weight:400">· per month, active customers</span></h3>' +
      '<span class="spacer"></span>' + (hasCost ? (missingCost ? '<span class="small muted">' + missingCost + ' customers are on packages with no cost set</span>' : '') :
        '<a class="btn sm" href="#settings" data-gopkg>Add your package costs</a>') + '</div>' +
      '<div class="kpis" style="margin-bottom:12px">' +
      k('At full package price', m0(list), 'if everyone paid the package price') +
      k('Actually charged', m0(pays), m0(list - pays) + ' less than full price') +
      k('Discounts given', m0(discAmt), disc.length + ' customers pay less' + (prem.length ? ' · ' + prem.length + ' pay ' + m0(premAmt) + ' more' : ''), '#f0c98a') +
      k('Free customers', free.length, free.length ? 'worth ' + m0(freeVal) + (hasCost ? ' · cost you ' + m0(freeCost) : '') : 'mark a customer Free on their page', '#f2b8b2') +
      (hasCost ? k('Your package costs', m0(cost), 'what you pay for all active lines') + k('Profit', '<span style="color:' + (profit >= 0 ? 'var(--good)' : 'var(--bad)') + '">' + m0(profit) + '</span>', 'charged minus your costs') : '') +
      '</div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Package</th><th class="right">Customers</th><th class="right">Full price</th><th class="right">Charged</th><th class="right">Discounts</th><th class="right">Free</th>' +
      (hasCost ? '<th class="right">Cost</th><th class="right">Profit</th>' : '') + '</tr></thead><tbody>' +
      pk.map(function (b) {
        return '<tr><td><b>' + esc(b.name) + '</b></td><td class="right num">' + b.n + '</td><td class="right num">' + m0(b.list) + '</td><td class="right num"><b>' + m0(b.pays) + '</b></td><td class="right num">' + (b.disc ? m0(b.disc) : '—') + '</td><td class="right num">' + (b.free || '—') + '</td>' +
          (hasCost ? '<td class="right num">' + (b.cost ? m0(b.cost) : '—') + '</td><td class="right num" style="color:' + (b.pays - b.cost >= 0 ? 'var(--good)' : 'var(--bad)') + '">' + (b.cost ? m0(b.pays - b.cost) : '—') + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="grid2" style="margin-top:12px">' +
      '<details><summary style="cursor:pointer;font-weight:650">Customers with a discount (' + disc.length + ')</summary>' + who(disc, function (e) {
        return '<tr class="click" data-cust="' + esc(e.c.CustomerID) + '"><td>' + esc(e.c.FullName) + '<div class="small muted">' + esc(e.plan ? e.plan.Name : '') + ' · full ' + money(e.list) + '</div></td><td class="right num">pays ' + money(e.pays) + '<div class="small" style="color:var(--warn)">−' + money(e.diff) + '</div></td></tr>';
      }) + '</details>' +
      '<details><summary style="cursor:pointer;font-weight:650">Free customers (' + free.length + ')</summary>' + who(free, function (e) {
        return '<tr class="click" data-cust="' + esc(e.c.CustomerID) + '"><td>' + esc(e.c.FullName) + '<div class="small muted">' + esc(e.plan ? e.plan.Name : '') + ' · worth ' + money(e.list) + '</div></td><td class="right num">' + (e.cost ? 'costs you ' + money(e.cost) : '<span class="muted">no cost set</span>') + '</td></tr>';
      }) + '</details></div></div>';
  }

  /* ================= dashboard ================= */
  VIEWS.dashboard = function (el) {
    var f = S.f, mk = f.dMonth || thisMonth();
    setTitle('Dashboard');
    var R = S.receipts.filter(function (r) { return r.Status !== 'Void'; });
    var inPeriod = R.filter(function (r) { return str(r.PeriodStart).slice(0, 7) === mk; });
    var billed = sum(inPeriod, function (r) { return r.Amount; });
    var paidOf = inPeriod.filter(function (r) { return r.Status === 'Paid'; });
    var rate = billed ? Math.round(sum(paidOf, function (r) { return r.Amount; }) / billed * 100) : 0;
    var cashIn = R.filter(function (r) { return r.Status === 'Paid' && localMonth(r.PaidAt) === mk; });
    var unpaidAll = R.filter(function (r) { return r.Status === 'Unpaid'; });
    var held = R.filter(function (r) { return r.Status === 'Paid' && !settled(r); });
    var active = S.customers.filter(function (c) { return c.Status === 'Active'; });
    var newC = S.customers.filter(function (c) { return str(c.StartDate).slice(0, 7) === mk; });
    var mrr = sum(active, function (c) { return econ(c).pays; });
    var kpi = function (label, value, sub) { return '<div class="kpi"><div class="label">' + esc(label) + '</div><div class="value">' + value + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>'; };
    var notGenerated = mk === thisMonth() && !inPeriod.some(function (r) { return r.Cycle === 'Monthly'; }) && active.some(function (c) { return c.Cycle === 'Monthly'; });

    // per-worker for the month (by payment date)
    var W = {};
    S.users.filter(function (u) { return u.Role === 'worker' || cashIn.some(function (r) { return r.CollectedBy === u.Username; }); })
      .forEach(function (u) { W[u.Username] = { name: u.FullName, n: 0, amt: 0, todayAmt: 0, held: 0 }; });
    cashIn.forEach(function (r) {
      var w = W[r.CollectedBy] || (W[r.CollectedBy] = { name: r.CollectedByName || r.CollectedBy, n: 0, amt: 0, todayAmt: 0, held: 0 });
      w.n++; w.amt += num(r.AmountPaid);
    });
    R.forEach(function (r) {
      if (r.Status !== 'Paid' || !W[r.CollectedBy]) return;
      if (localDay(r.PaidAt) === today()) W[r.CollectedBy].todayAmt += num(r.AmountPaid);
      if (!settled(r)) W[r.CollectedBy].held += num(r.AmountPaid);
    });
    var wRows = Object.keys(W).map(function (k) { W[k].id = k; return W[k]; }).sort(function (x, y) { return y.amt - x.amt; });

    // per-package
    var byPlan = {};
    active.forEach(function (c) { var p = plan(c.PlanID); var n = p ? p.Name : 'Unknown'; byPlan[n] = (byPlan[n] || 0) + 1; });
    var planRows = Object.keys(byPlan).map(function (k) { return { k: k, v: byPlan[k] }; }).sort(function (x, y) { return y.v - x.v; });
    var maxPlan = planRows.length ? planRows[0].v : 1;

    el.innerHTML =
      '<div class="toolbar"><label class="small muted" for="d-month">Month</label><input type="month" id="d-month" value="' + mk + '">' +
      (function () { var n = S.receipts.filter(function (r) { return r.Status === 'Unpaid' && str(r.ClaimMethod); }).length;
        return n ? '<a class="badge claimed" href="#receipts" data-claimed style="text-decoration:none;font-size:13px;padding:6px 12px">' + n + ' online payment' + (n > 1 ? 's' : '') + ' to confirm →</a>' : ''; })() +
      (notGenerated ? '<span class="spacer"></span><span class="badge unpaid">' + esc(CORE.monthLabel(mk)) + ' receipts not generated yet</span><button class="btn sm primary" data-gen>Generate now</button>' : '') + '</div>' +
      '<div class="kpis">' +
      kpi('Active customers', active.length, '+' + newC.length + ' new in ' + CORE.shortMonth(mk)) +
      kpi('Monthly recurring revenue', money(Math.round(mrr)), 'yearly plans counted ÷ 12') +
      kpi('Billed for ' + CORE.shortMonth(mk), money(billed), inPeriod.length + ' receipts') +
      kpi('Collection rate', rate + '%', paidOf.length + ' of ' + inPeriod.length + ' paid') +
      kpi('Cash collected in ' + CORE.shortMonth(mk), money(sum(cashIn, function (r) { return r.AmountPaid; })), cashIn.length + ' payments (any period)') +
      kpi('Outstanding (all periods)', money(sum(unpaidAll, function (r) { return r.Amount; })), unpaidAll.length + ' unpaid receipts') +
      kpi('Cash held by workers', money(sum(held, function (r) { return r.AmountPaid; })), 'not yet handed over') +
      kpi('Customers by status', S.customers.filter(function (c) { return c.Status === 'Suspended'; }).length + ' / ' + S.customers.filter(function (c) { return c.Status === 'Cancelled'; }).length, 'suspended / cancelled') +
      '</div>' +
      pricingCard(active) +
      '<div class="dash-grid"><div class="card"><h3>Billed vs collected — last 6 months</h3>' +
      '<div class="legend"><span><i style="background:var(--series-1)"></i>Billed</span><span><i style="background:var(--series-2)"></i>Collected</span></div>' +
      '<div class="chart" id="chart"></div></div>' +
      '<div class="card"><h3>Collections by worker — ' + esc(CORE.monthLabel(mk)) + '</h3><div class="table-wrap"><table class="table"><thead><tr><th>Worker</th><th class="right">Payments</th><th class="right">Amount</th><th class="right">Today</th><th class="right">Holding</th></tr></thead><tbody>' +
      (wRows.length ? wRows.map(function (w) {
        return '<tr class="click" data-w="' + esc(w.id) + '"><td>' + esc(w.name) + '</td><td class="right num">' + w.n + '</td><td class="right num"><b>' + money(w.amt) + '</b></td><td class="right num">' + money(w.todayAmt) + '</td><td class="right num">' + (w.held ? '<span class="badge held">' + money(w.held) + '</span>' : money(0)) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">No workers yet.</td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="card"><h3>Active customers by package</h3>' + (planRows.length ? planRows.map(function (p) {
        return '<div class="hbar"><span>' + esc(p.k) + '</span><div class="track"><div class="fill" style="width:' + Math.max(2, p.v / maxPlan * 100) + '%"></div></div><span class="num right">' + p.v + '</span></div>';
      }).join('') : '<div class="empty">No customers yet.</div>') + '</div>' +
      '<div class="card"><h3>Latest payments</h3>' + recentPayments(R, 8) + '</div></div>';

    $('#d-month').onchange = function (e) { f.dMonth = e.target.value || thisMonth(); render(); };
    on(el, 'click', '[data-cust]', function (e, t) { customerDetail(t.getAttribute('data-cust')); });
    var gp = $('[data-gopkg]'); if (gp) gp.onclick = function () { S.f.sTab = 'packages'; };
    var cl = $('[data-claimed]'); if (cl) cl.onclick = function () { S.f.rStatus = 'Claimed'; };
    var g = $('[data-gen]'); if (g) g.onclick = function () { generateDialog(mk); };
    on(el, 'click', '[data-w]', function (e, t) { S.f.cWho = t.getAttribute('data-w'); location.hash = '#collections'; });
    on(el, 'click', '[data-view]', function (e, b) { showReceipt(b.getAttribute('data-view')); });

    var months = [];
    for (var i = 5; i >= 0; i--) months.push(CORE.addMonths(mk, -i));
    drawBars($('#chart'), months.map(function (m) {
      return {
        label: CORE.shortMonth(m).replace(' 20', " '"),
        full: CORE.monthLabel(m),
        a: sum(R.filter(function (r) { return str(r.PeriodStart).slice(0, 7) === m; }), function (r) { return r.Amount; }),
        b: sum(R.filter(function (r) { return r.Status === 'Paid' && localMonth(r.PaidAt) === m; }), function (r) { return r.AmountPaid; })
      };
    }));
  };

  function recentPayments(R, n) {
    var rows = R.filter(function (r) { return r.Status === 'Paid'; }).sort(function (x, y) { return str(y.PaidAt).localeCompare(str(x.PaidAt)); }).slice(0, n);
    if (!rows.length) return '<div class="empty">No payments yet.</div>';
    return '<div class="table-wrap"><table class="table"><tbody>' + rows.map(function (r) {
      return '<tr class="click" data-view="' + esc(r.ReceiptID) + '"><td><b>' + esc(r.CustomerName) + '</b><div class="small muted">' + esc(r.PeriodLabel) + ' · ' + esc(r.CollectedByName) + '</div></td><td class="right"><b class="num">' + money(r.AmountPaid) + '</b><div class="small muted">' + fmtDT(r.PaidAt) + '</div></td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  /** Grouped bar chart (two series), thin bars with rounded data-ends, hover tooltip per month. */
  function drawBars(el, data) {
    var W = 560, H = 230, L = 52, B = 26, T = 10, plotW = W - L - 8, plotH = H - B - T;
    var max = Math.max(1, Math.max.apply(null, data.map(function (x) { return Math.max(x.a, x.b); })));
    var step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
    if (nice / step <= 2) step /= 2;
    var ticks = []; for (var t = 0; t <= nice + 1e-9; t += step) ticks.push(t);
    var y = function (v) { return T + plotH - v / nice * plotH; };
    var gw = plotW / data.length, bw = Math.min(22, gw * 0.28);
    var bar = function (x, v, color) {
      var top = y(v), h = T + plotH - top; if (h <= 0) return '';
      var r = Math.min(4, h, bw / 2);
      return '<path fill="' + color + '" d="M' + x + ',' + (T + plotH) + 'V' + (top + r) + 'Q' + x + ',' + top + ' ' + (x + r) + ',' + top +
        'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + top + ' ' + (x + bw) + ',' + (top + r) + 'V' + (T + plotH) + 'Z"/>';
    };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Billed versus collected per month">';
    ticks.forEach(function (tv) {
      svg += '<line x1="' + L + '" x2="' + (W - 8) + '" y1="' + y(tv) + '" y2="' + y(tv) + '" stroke="' + (tv === 0 ? 'var(--axis)' : 'var(--grid)') + '" stroke-width="1"/>' +
        '<text x="' + (L - 8) + '" y="' + (y(tv) + 4) + '" text-anchor="end" font-size="11" fill="var(--ink-3)">' + esc(money(tv)) + '</text>';
    });
    data.forEach(function (dd, i) {
      var cx = L + gw * i + gw / 2;
      svg += bar(cx - bw - 1, dd.a, 'var(--series-1)') + bar(cx + 1, dd.b, 'var(--series-2)');
      svg += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="var(--ink-3)">' + esc(dd.label) + '</text>';
      svg += '<rect data-i="' + i + '" x="' + (L + gw * i) + '" y="' + T + '" width="' + gw + '" height="' + plotH + '" fill="transparent"/>';
    });
    svg += '</svg><div class="tip"></div>';
    el.innerHTML = svg;
    var tip = $('.tip', el);
    $$('rect[data-i]', el).forEach(function (rc) {
      var show = function () {
        var dd = data[+rc.getAttribute('data-i')], box = rc.getBoundingClientRect(), host = el.getBoundingClientRect();
        tip.innerHTML = '<b>' + esc(dd.full) + '</b><br>Billed: ' + money(dd.a) + '<br>Collected: ' + money(dd.b);
        tip.style.left = (box.left - host.left + box.width / 2) + 'px'; tip.style.top = '8px'; tip.style.display = 'block';
        $$('rect[data-i]', el).forEach(function (o) { o.setAttribute('fill', o === rc ? 'rgba(15,61,99,.05)' : 'transparent'); });
      };
      rc.addEventListener('mouseenter', show); rc.addEventListener('click', show);
      rc.addEventListener('mouseleave', function () { tip.style.display = 'none'; rc.setAttribute('fill', 'transparent'); });
    });
  }

  /* ================= customers ================= */
  /* ================= internet lines (reseller panel) ================= */
  function usageBars(hist) {
    var max = Math.max.apply(null, hist.map(function (h) { return num(h.GB); }).concat([0.01]));
    return '<div class="small muted" style="margin:6px 0 4px">Daily usage, last ' + hist.length + ' day' + (hist.length > 1 ? 's' : '') + '</div><div class="ubars">' + hist.map(function (h) {
      return '<div class="ub" data-tip="' + esc('<b>' + fmtDate(h.Date) + '</b><br>' + gbText(h.GB)) + '"><i style="height:' + Math.max(3, num(h.GB) / max * 100) + '%"></i></div>';
    }).join('') + '</div><div class="ubars-ax"><span>' + esc(fmtDate(hist[0].Date)) + '</span><span>' + esc(fmtDate(hist[hist.length - 1].Date)) + '</span></div>';
  }
  var MOBI = 'https://pi.mobi.net.lb';
  function copyText(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).catch(function () {}); return true; } } catch (e) { }
    try { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); var ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; }
  }
  /** Renew happens on the Mobi site: copy the username, open the subscriber list there (it has the Renew buttons). */
  function renewOnMobi(username) {
    if (username) copyText(username);
    window.open(MOBI + '/users', '_blank', 'noopener');
    toast(username ? 'Copied “' + username + '”. Paste it in Mobi’s search, then press Renew.' : 'Opened Mobi. Find the customer and press Renew.');
  }
  function openOnMobi(username) { window.open(MOBI + '/users/edit/' + encodeURIComponent(username), '_blank', 'noopener'); }
  document.addEventListener('click', function (e) {
    var r = e.target.closest && e.target.closest('[data-mobi-renew]'); if (r) { e.preventDefault(); e.stopPropagation(); return renewOnMobi(r.getAttribute('data-mobi-renew')); }
    var se = e.target.closest && e.target.closest('[data-mobi-sessions]'); if (se) { e.preventDefault(); e.stopPropagation(); return window.open(MOBI + '/users/' + encodeURIComponent(se.getAttribute('data-mobi-sessions')) + '/sessions', '_blank', 'noopener'); }
    var o = e.target.closest && e.target.closest('[data-mobi-open]'); if (o) { e.preventDefault(); e.stopPropagation(); return openOnMobi(o.getAttribute('data-mobi-open')); }
  }, true);
  (function () {                                   // hover / tap tooltips for chart bars
    var tip = null, cur = null;
    function ensure() { if (!tip) { tip = document.createElement('div'); tip.className = 'bar-tip'; document.body.appendChild(tip); } return tip; }
    function show(el) {
      cur = el; var t = ensure(); t.innerHTML = el.getAttribute('data-tip'); t.style.display = 'block';
      var r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
      var x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = r.top - h - 8;
      if (y < 8) y = r.bottom + 8;
      t.style.left = x + 'px'; t.style.top = y + 'px';
      $$('.tip-on').forEach(function (e) { e.classList.remove('tip-on'); }); el.classList.add('tip-on');
    }
    function hide() { if (tip) tip.style.display = 'none'; if (cur) cur.classList.remove('tip-on'); cur = null; }
    document.addEventListener('mouseover', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el); else if (cur && !(e.target.closest && e.target.closest('.bar-tip'))) hide(); });
    document.addEventListener('click', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el) { show(el); } else hide(); });
    document.addEventListener('scroll', hide, true);
  })();
  function renewBtns(username, compact) {
    return '<button class="btn sm primary" data-mobi-renew="' + esc(username || '') + '" title="Opens pi.mobi.net.lb; the username is copied for the search box">' + icon('refresh') + '<span>' + (compact ? 'Renew' : 'Renew on Mobi') + '</span></button>' +
      '';
  }
  function splitBars(sp) {
    var d = sp.daily.slice(-30), mon = (sp.monthly || [])[(sp.monthly || []).length - 1];
    var max = Math.max.apply(null, d.map(function (x) { return Math.max(num(x.GB), num(x.FreeGB)); }).concat([0.01]));
    return (mon ? '<div class="small" style="margin:8px 0 4px">This month: <b>' + gbText(num(mon.GB) + num(mon.FreeGB)) + '</b>, of which <b style="color:#5b54f0">' + gbText(mon.GB) + '</b> internet &amp; apps and <b style="color:#1a8a62">' + gbText(mon.FreeGB) + '</b> streaming (free)</div>' : '') +
      '<div class="ubars split">' + d.map(function (x) {
        return '<div class="ub" data-tip="' + esc('<b>' + fmtDate(x.Date) + '</b><br><i class=tq></i>Internet &amp; apps: ' + gbText(x.GB) + '<br><i class=tf></i>Streaming: ' + gbText(x.FreeGB) + '<br>Total: ' + gbText(num(x.GB) + num(x.FreeGB))) + '"><i class="r" style="height:' + Math.max(2, num(x.GB) / max * 100) + '%"></i><i class="f" style="height:' + Math.max(2, num(x.FreeGB) / max * 100) + '%"></i></div>';
      }).join('') + '</div><div class="ubars-ax"><span>' + esc(fmtDate(d[0].Date)) + '</span><span>' + esc(fmtDate(d[d.length - 1].Date)) + '</span></div>' +
      '<div class="legend" style="margin-top:6px"><span><i style="background:#5b54f0"></i>Internet &amp; apps</span><span><i style="background:#1fa774"></i>Streaming (Netflix, Shahid, Cablevision)</span></div>';
  }
  /* ---- full line view (same sections as the Mobi page) ---- */
  var LIVE_NAMES = { GGC: 'Google / YouTube', FNA: 'Facebook, Instagram, WhatsApp', AKAMAI: 'Akamai (apps, updates, streaming)', LANCACHE: 'Game downloads', 'DNS/ICMP': 'DNS / ping', OTHER: 'Other', REAL: 'Real' };
  var LIVE_COLORS = ['#5b54f0', '#1fa774', '#f59e0b', '#e11d48', '#0284c7', '#7c3aed', '#64748b', '#0f766e'];
  var liveTimer = null;
  function stopLive() { if (liveTimer) { clearTimeout(liveTimer); liveTimer = null; } }
  function fmtDur(sec) { sec = num(sec); var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60); return (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + m + 'm'; }
  function kvRows(pairs) { return '<dl class="kv">' + pairs.filter(function (x) { return x[1] !== '' && x[1] !== null && x[1] !== undefined && x[1] !== 'None'; }).map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>'; }
  function genericTable(rows) {
    if (!rows || !rows.length) return '<div class="empty">Nothing here yet.</div>';
    var cols = Object.keys(rows[0]).filter(function (k) { return rows.some(function (r) { return r[k] !== '' && r[k] !== null && typeof r[k] !== 'object'; }); }).slice(0, 9);
    return '<div class="table-wrap"><table class="table"><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c.replace(/_/g, ' ')) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td>' + esc(r[c] === null ? '' : r[c]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function pairBars(rows, labelKey) {          // rows: [{label, r, f}]
    var max = Math.max.apply(null, rows.map(function (x) { return Math.max(x.r, x.f); }).concat([0.01]));
    return '<div class="ubars split" style="height:150px">' + rows.map(function (x) {
      return '<div class="ub" data-tip="' + esc('<b>' + x.label + '</b><br><i class=tq></i>Quota: ' + gbText(x.r) + '<br><i class=tf></i>Free quota: ' + gbText(x.f) + '<br>Total: ' + gbText(x.r + x.f)) + '"><i class="r" style="height:' + Math.max(1, x.r / max * 100) + '%"></i><i class="f" style="height:' + Math.max(1, x.f / max * 100) + '%"></i></div>';
    }).join('') + '</div><div class="ubars-ax"><span>' + esc(rows[0].label) + '</span><span>' + esc(rows[rows.length - 1].label) + '</span></div>' +
      '<div class="legend" style="margin-top:6px"><span><i style="background:#5b54f0"></i>Quota (internet &amp; apps)</span><span><i style="background:#1fa774"></i>Free quota (streaming)</span></div>';
  }
  var LD_TABS = [['overview', 'Overview'], ['info', 'Info'], ['location', 'Location'], ['quota', 'Quota'], ['graph', 'Live graph'], ['invoices', 'Invoices']];
  var LI_FIELDS = [
    ['Customer details', [['FullName', 'Full name'], ['Mobile', 'Mobile'], ['Email', 'Email'], ['Nationality', 'Nationality'], ['Note', 'Note', 'textarea']]],
    ['Line', [['LineType', 'Line type'], ['LineID', 'Line ID'], ['Landline', 'Landline'], ['CableTag', 'Cable tag'], ['Switch', 'Switch'], ['Collector', 'Collector'], ['TenantName', 'Tenant name'], ['TenantPhone', 'Tenant phone']]]
  ];
  var LOC_FIELDS = [['Address', 'Address'], ['Region', 'Region'], ['Building', 'Building'], ['Latitude', 'Latitude'], ['Longitude', 'Longitude']];
  function lineDetail(username, backTo) {
    var l = (S.lines || []).filter(function (x) { return x.Username === username; })[0] || { Username: username };
    var c = custOfLine(l), tab = 'overview', cache = {};
    openModal({
      title: (l.Name || username), wide: true,
      body: '<div class="row-gap"><span class="badge claimed" style="font-family:ui-monospace,monospace">' + esc(username) + '</span>' + lineBadge(l.Status) +
        (c ? '<a href="javascript:void 0" data-ld-cust class="small">Customer ' + esc(c.CustomerID) + ' · ' + esc(c.FullName) + '</a>' : '<span class="small muted">Not linked to a customer</span>') +
        '<span class="spacer"></span>' + renewBtns(username) + '</div>' +
        '<div class="ld-tabs" role="tablist">' + LD_TABS.map(function (t) { return '<button class="ld-tab' + (t[0] === tab ? ' on' : '') + '" data-ld="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>' +
        '<div id="ld-body" class="ld-body"><div class="empty">Loading…</div></div>',
      footer: (backTo ? '<button class="btn" data-ld-back>Back</button>' : '') + '<span class="spacer"></span><button class="btn" data-close2>Close</button>',
      mount: function (m) {
        var body = $('#ld-body', m);
        var load = function (part) {
          if (cache[part]) return Promise.resolve(cache[part]);
          var call = part === 'info' ? api('lineInfoGet', { Username: username }) : api('lineDetail', { Username: username, part: part });
          return call.then(function (d) { cache[part] = d; return d; });
        };
        var editForm = function (title, fields, info, after) {
          return '<form class="card li-form" data-li-form><h3>' + esc(title) + '</h3>' + fields.map(function (grp) {
            return '<div class="section-title">' + esc(grp[0]) + '</div><div class="grid2">' + grp[1].map(function (f) {
              var v = esc(info[f[0]] || '');
              return '<label class="field' + (f[2] === 'textarea' ? ' span2' : '') + '">' + esc(f[1]) + (f[2] === 'textarea' ? '<textarea name="' + f[0] + '">' + v + '</textarea>' : '<input name="' + f[0] + '" value="' + v + '"' + (/Latitude|Longitude/.test(f[0]) ? ' inputmode="decimal"' : '') + '>') + '</label>';
            }).join('') + '</div>';
          }).join('') + (after || '') +
            '<div class="row-gap" style="margin-top:12px"><span class="small muted">' + (info.UpdatedAt ? 'Last edited ' + esc(fmtDT(info.UpdatedAt)) + (info.UpdatedBy ? ' by ' + esc(info.UpdatedBy) : '') : 'Imported ' + esc(fmtDT(info.ImportedAt))) + '</span><span class="spacer"></span><button class="btn primary" type="submit">Save</button></div></form>';
        };
        var bindForm = function () {
          var f = $('[data-li-form]', m); if (!f) return;
          f.onsubmit = function (e) {
            e.preventDefault(); var b = $('button[type=submit]', f); b.disabled = true;
            act('lineInfoSave', { Username: username, info: formData(f) }, 'Saved').then(function (res) { cache.info = res; show(tab); }, function () { b.disabled = false; });
          };
        };
        var fail = function (e) { body.innerHTML = '<div class="empty">' + esc(e.message || 'Could not load the data.') + '</div>'; };
        var show = function (t) {
          stopLive(); tab = t;
          $$('.ld-tab', m).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ld') === t); });
          body.innerHTML = '<div class="empty">Loading data…</div>';
          if (t === 'overview') load('info').then(function (i) {
            var ln = (S.lines || []).filter(function (x) { return x.Username === username; })[0] || {};
            var dl = daysLeft(ln.Expires);
            var tile = function (ic, color, label, value) { return '<div class="kpi has-ic"><div class="kpi-ic ' + color + '">' + icon(ic) + '</div><div class="label">' + esc(label) + '</div><div class="value">' + value + '</div></div>'; };
            body.innerHTML = '<div class="card"><div class="row-gap">' + lineBadge(ln.Status) + (ln.Status === 'Online' && ln.Uptime ? '<span class="small muted">connected ' + esc(ln.Uptime) + '</span>' : '') +
                (ln.Service ? '<span class="badge claimed">' + esc(ln.Service) + '</span>' : '') + (dl !== null ? '<span class="badge void">' + (dl < 0 ? 'Expired ' + (-dl) + 'd ago' : 'Expires in ' + dl + 'd') + '</span>' : '') + '</div>' +
                '<div class="grid3" style="margin-top:12px">' + [['IP address', ln.IP], ['MAC address', ln.MAC], ['Last seen', ln.LastActivity]].map(function (x) { return '<div><div class="small muted">' + x[0] + '</div><div style="font-weight:700;font-family:ui-monospace,monospace">' + esc(x[1] || '—') + '</div></div>'; }).join('') + '</div></div>' +
              '<div class="kpis" style="margin:12px 0;grid-template-columns:repeat(3,minmax(0,1fr))">' + tile('dash', 'violet', 'Used today', gbText(ln.TodayGB) + (num(ln.LimitGB) ? ' <span class="small muted">of ' + num(ln.LimitGB) + ' GB</span>' : '')) +
                tile('clock', 'amber', 'Expires', esc(str(ln.Expires).slice(0, 10) || '—')) + tile('user', 'sky', 'Line created', esc(str(ln.Created || i.Created).slice(0, 10) || '—')) + '</div>' +
              '<div class="card"><h3>Usage · last 14 days</h3><div id="ld-u14"><div class="small muted">Loading data…</div></div></div>' +
              '<div class="card"><h3>Customer &amp; line</h3>' + kvRows([['Full name', i.FullName], ['Mobile', i.Mobile], ['Address', [i.Address, i.Region, i.Building].filter(Boolean).join(', ')], ['Line type', i.LineType], ['Cable tag', i.CableTag], ['Switch', i.Switch], ['Note', i.Note]]) +
                '<div class="small muted" style="margin-top:6px">Edit these in the Info and Location tabs.</div></div>';
            load('quota').then(function (q) {
              var box = $('#ld-u14', m); if (!box) return;
              var rows = (q.dailyquota || []).slice(-14).map(function (x) { return { label: fmtDate(str(x.date).slice(0, 10)), r: num(x.quota), f: num(x.freequota) }; });
              box.innerHTML = rows.length ? pairBars(rows) : '<div class="small muted">No usage yet.</div>';
            }, function () { var box = $('#ld-u14', m); if (box) box.innerHTML = '<div class="small muted">Could not load the data.</div>'; });
          }, fail);
          else if (t === 'info' || t === 'location') load('info').then(function (i) {
            if (t === 'info') {
              body.innerHTML = '<div class="card"><h3>Login &amp; service</h3>' + kvRows([['Username', i.Username], ['Service', i.Service], ['Expires on', i.ExpiresOn], ['Created', i.Created]]) +
                '<div class="small muted" style="margin-top:6px">Imported once from the reseller panel. The details below are kept and edited here.</div></div>' + editForm('Info', LI_FIELDS, i);
            } else {
              body.innerHTML = editForm('Location', [['Address', [['Address', 'Address'], ['Region', 'Region'], ['Building', 'Building']]]], i,
                '<div class="section-title">Pin on the map</div>' +
                '<div class="loc-tools"><input id="loc-paste" placeholder="Paste a Google Maps link or coordinates (33.95, 35.67)"><button type="button" class="btn sm" data-loc-paste>Use</button>' +
                '<button type="button" class="btn sm" data-loc-gps>' + icon('wifi') + '<span>My location</span></button></div>' +
                '<div id="loc-map" class="loc-map"><div class="empty">Loading map…</div></div>' +
                '<div class="row-gap small" style="margin-top:6px"><span class="muted">Tap the map or drag the pin to set the exact spot.</span><span class="spacer"></span><span id="loc-xy" class="num"></span>' +
                '<a id="loc-g" class="btn sm" target="_blank" rel="noopener" style="display:none">Open in Google Maps</a><button type="button" class="btn sm ghost" data-loc-clear>Clear pin</button></div>' +
                '<input type="hidden" name="Latitude" value="' + esc(i.Latitude || '') + '"><input type="hidden" name="Longitude" value="' + esc(i.Longitude || '') + '">');
              initLocMap(m, i);
            }
            bindForm();
          }, fail);
          else if (t === 'quota') load('quota').then(function (q) {
            var mode = 'daily';
            var mon = (q.monthlyquota || []).slice(-1)[0] || {};
            var draw = function () {
              var src = mode === 'hourly' ? (q.hourlyquota || []).map(function (x) { return { label: str(x.date).slice(11, 16), r: num(x.quota), f: num(x.freequota) }; })
                : mode === 'monthly' ? (q.monthlyquota || []).map(function (x) { return { label: str(x.date).slice(0, 7), r: num(x.quota), f: num(x.freequota) }; })
                : (q.dailyquota || []).map(function (x) { return { label: fmtDate(str(x.date).slice(0, 10)), r: num(x.quota), f: num(x.freequota) }; });
              $('#ld-q', m).innerHTML = src.length ? pairBars(src) : '<div class="empty">No usage yet.</div>';
              $$('[data-qm]', m).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-qm') === mode); });
            };
            body.innerHTML = '<div class="kpis" style="grid-template-columns:repeat(3,1fr)">' +
              '<div class="kpi has-ic"><div class="kpi-ic indigo">' + icon('dash') + '</div><div class="label">Quota</div><div class="value">' + gbText(mon.quota) + '</div></div>' +
              '<div class="kpi has-ic"><div class="kpi-ic green">' + icon('gift') + '</div><div class="label">Free quota</div><div class="value">' + gbText(mon.freequota) + '</div></div>' +
              '<div class="kpi has-ic"><div class="kpi-ic amber">' + icon('trend') + '</div><div class="label">Peak quota</div><div class="value">' + gbText(mon.peak_quota) + '</div></div></div>' +
              '<div class="card"><div class="row-gap"><h3 style="margin:0">Usage</h3><span class="spacer"></span><div class="chips">' + ['hourly', 'daily', 'monthly'].map(function (k) { return '<button class="chip" data-qm="' + k + '">' + k.charAt(0).toUpperCase() + k.slice(1) + '</button>'; }).join('') + '</div></div><div id="ld-q" style="margin-top:10px"></div></div>';
            on(body, 'click', '[data-qm]', function (e, b) { mode = b.getAttribute('data-qm'); draw(); });
            draw();
          }, fail);
          else if (t === 'graph') {
            var hist = [], started = Date.now();
            body.innerHTML = '<div class="card"><div class="row-gap"><h3 style="margin:0">Live traffic</h3><span class="badge line-online" id="ld-live">Live</span><span class="spacer"></span><span class="small muted" id="ld-ping"></span></div>' +
              '<div class="small muted" style="margin:4px 0 10px">Refreshes every 5 seconds while this tab is open (stops after 3 minutes).</div><div id="ld-g"></div><div id="ld-gc" style="margin-top:12px"></div></div>';
            var tick = function () {
              if (tab !== 'graph' || !document.body.contains(body)) return stopLive();
              api('lineDetail', { Username: username, part: 'graph' }).then(function (g) {
                if (tab !== 'graph') return;
                var keys = Object.keys(g).filter(function (k) { return k !== 'Ping'; });
                hist.push(keys.map(function (k) { return num(g[k] && g[k].value); })); if (hist.length > 36) hist.shift();
                var total = keys.reduce(function (a, k) { return a + num(g[k] && g[k].value); }, 0), max = Math.max.apply(null, keys.map(function (k) { return num(g[k] && g[k].value); }).concat([0.01]));
                $('#ld-ping', m).textContent = g.Ping ? 'Ping ' + num(g.Ping.value) + ' ' + (g.Ping.unit || 'ms') : '';
                $('#ld-g', m).innerHTML = '<div class="small" style="margin-bottom:8px">Total now: <b>' + total.toFixed(2) + ' Mbps</b></div>' + keys.map(function (k, i) {
                  var v = num(g[k] && g[k].value);
                  return '<div class="hbar" style="grid-template-columns:200px 1fr 90px"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:' + LIVE_COLORS[i % 8] + ';margin-right:6px"></i>' + esc(LIVE_NAMES[k] || k) + '</span><div class="track"><div class="fill" style="width:' + (v / max * 100) + '%;background:' + LIVE_COLORS[i % 8] + '"></div></div><span class="num right">' + v.toFixed(2) + ' ' + esc((g[k] && g[k].unit) || 'Mbps') + '</span></div>';
                }).join('');
                // small stacked history
                var hmax = Math.max.apply(null, hist.map(function (r) { return r.reduce(function (a, b) { return a + b; }, 0); }).concat([0.01]));
                $('#ld-gc', m).innerHTML = '<div class="small muted" style="margin-bottom:4px">Last ' + Math.round(hist.length * 5 / 60 * 10) / 10 + ' min</div><div class="ubars" style="height:80px">' + hist.map(function (r) {
                  return '<div class="ub" style="flex-direction:column-reverse;justify-content:flex-start">' + r.map(function (v, i) { return '<i style="height:' + (v / hmax * 100) + '%;background:' + LIVE_COLORS[i % 8] + ';border-radius:0"></i>'; }).join('') + '</div>';
                }).join('') + '</div>';
                if (Date.now() - started > 180000) { $('#ld-live', m).className = 'badge void'; $('#ld-live', m).textContent = 'Paused'; return stopLive(); }
                liveTimer = setTimeout(tick, 5000);
              }, fail);
            };
            tick();
          }
          else if (t === 'invoices') {
            var cust = custOfLine(l);
            if (!cust) { body.innerHTML = '<div class="card"><div class="empty">This line isn’t linked to a customer, so there are no bills.</div></div>'; return; }
            var rs = S.receipts.filter(function (r) { return r.CustomerID === cust.CustomerID; }).sort(function (a2, b2) { return str(b2.PeriodStart).localeCompare(str(a2.PeriodStart)); });
            var unpaid = rs.filter(function (r) { return r.Status === 'Unpaid'; });
            body.innerHTML = '<div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi"><div class="label">Bills</div><div class="value">' + rs.length + '</div></div>' +
              '<div class="kpi"><div class="label">Paid</div><div class="value">' + money(sum(rs.filter(function (r) { return r.Status === 'Paid'; }), function (r) { return r.AmountPaid; })) + '</div></div>' +
              '<div class="kpi"><div class="label">Outstanding</div><div class="value">' + money(sum(unpaid, function (r) { return r.Amount; })) + '</div></div></div>' +
              '<div class="card" style="padding:0">' + (rs.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Period</th><th>No.</th><th class="right">Amount</th><th>Status</th><th>Paid</th></tr></thead><tbody>' + rs.map(function (r) {
                return '<tr class="click" data-rcpt="' + esc(r.ReceiptID) + '"><td>' + esc(r.PeriodLabel) + '</td><td class="small muted">' + esc(r.ReceiptID) + '</td><td class="right num">' + money(r.Amount) + '</td><td>' + badge(r.Status) + '</td><td class="small muted">' + (r.Status === 'Paid' ? fmtDate(r.PaidAt) + ' · ' + esc(r.CollectedByName) : '') + '</td></tr>';
              }).join('') + '</tbody></table></div>' : '<div class="empty">No bills yet.</div>') + '</div>';
            on(body, 'click', '[data-rcpt]', function (e, tr) { stopLive(); showReceipt(tr.getAttribute('data-rcpt')); });
          }
        };
        on(m, 'click', '[data-ld]', function (e, b) { show(b.getAttribute('data-ld')); });
        var back = $('[data-ld-back]', m); if (back) back.onclick = function () { stopLive(); backTo(); };
        $('[data-close2]', m).onclick = function () { stopLive(); closeModal(); };
        var lc = $('[data-ld-cust]', m); if (lc) lc.onclick = function () { stopLive(); customerDetail(c.CustomerID); };
        show('overview');
      }
    });
  }
  /* ---- map picker (Leaflet + OpenStreetMap / satellite) ---- */
  var leafletP = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletP) return leafletP;
    leafletP = new Promise(function (res, rej) {
      var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
      var js = document.createElement('script'); js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      js.onload = function () { res(window.L); }; js.onerror = function () { leafletP = null; rej(new Error('The map could not load. Check the internet connection.')); };
      document.head.appendChild(js);
    });
    return leafletP;
  }
  function parseCoords(t) {
    t = str(t); if (!t) return null;
    var m = t.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i) || t.match(/(-?\d{1,2}\.\d{3,})\s*[, ]\s*(-?\d{1,3}\.\d{3,})/);
    if (!m) return null;
    var la = parseFloat(m[1]), lo = parseFloat(m[2]);
    return isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [la, lo] : null;
  }
  function initLocMap(m, info) {
    var box = $('#loc-map', m), latIn = $('input[name=Latitude]', m), lngIn = $('input[name=Longitude]', m);
    var la0 = parseFloat(info.Latitude), lo0 = parseFloat(info.Longitude), has = isFinite(la0) && isFinite(lo0) && (la0 || lo0);
    var setText = function () {
      var la = parseFloat(latIn.value), lo = parseFloat(lngIn.value), ok = isFinite(la) && isFinite(lo);
      $('#loc-xy', m).textContent = ok ? la.toFixed(6) + ', ' + lo.toFixed(6) : 'No pin yet';
      var g = $('#loc-g', m); g.style.display = ok ? '' : 'none'; if (ok) g.href = 'https://www.google.com/maps?q=' + la + ',' + lo;
    };
    setText();
    loadLeaflet().then(function (L) {
      if (!document.body.contains(box)) return;
      box.innerHTML = '';
      var center = has ? [la0, lo0] : [33.9040, 35.6630];            // default: Metn area
      L.Icon.Default.imagePath = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/';
      var map = L.map(box, { zoomControl: true }).setView(center, has ? 18 : 13);
      var street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
      var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery © Esri' });
      (has ? sat : street).addTo(map);
      var Sw = L.Control.extend({ options: { position: 'topright' }, onAdd: function () {
        var d = L.DomUtil.create('div', 'loc-sw'); d.innerHTML = '<button type="button" data-ly="m">Map</button><button type="button" data-ly="s">Satellite</button>';
        L.DomEvent.disableClickPropagation(d);
        var mark = function () { $$('[data-ly]', d).forEach(function (b) { b.classList.toggle('on', (b.getAttribute('data-ly') === 's') === map.hasLayer(sat)); }); };
        d.onclick = function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-ly'); if (!k) return; if (k === 's') { map.removeLayer(street); sat.addTo(map); } else { map.removeLayer(sat); street.addTo(map); } mark(); };
        setTimeout(mark, 0); return d; } });
      new Sw().addTo(map);
      var pin = null;
      var place = function (la, lo, zoom) {
        latIn.value = la.toFixed(6); lngIn.value = lo.toFixed(6); setText();
        if (!pin) { pin = L.marker([la, lo], { draggable: true, icon: L.divIcon({ className: 'loc-pin', html: '<span></span>', iconSize: [28, 38], iconAnchor: [14, 37] }) }).addTo(map); pin.on('dragend', function () { var p = pin.getLatLng(); place(p.lat, p.lng); }); }
        else pin.setLatLng([la, lo]);
        if (zoom) map.setView([la, lo], Math.max(map.getZoom(), 17));
      };
      if (has) place(la0, lo0);
      map.on('click', function (e) { place(e.latlng.lat, e.latlng.lng); });
      setTimeout(function () { map.invalidateSize(); }, 150);
      $('[data-loc-paste]', m).onclick = function () {
        var c = parseCoords($('#loc-paste', m).value);
        if (!c) return toast('Couldn’t find coordinates. In Google Maps, long-press the spot and copy the numbers, or share the place and paste the full link.', true);
        place(c[0], c[1], true);
      };
      $('#loc-paste', m).onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); $('[data-loc-paste]', m).click(); } };
      $('[data-loc-gps]', m).onclick = function () {
        if (!navigator.geolocation) return toast('This device can’t share its location.', true);
        navigator.geolocation.getCurrentPosition(function (p) { place(p.coords.latitude, p.coords.longitude, true); },
          function () { toast('Location permission was refused.', true); }, { enableHighAccuracy: true, timeout: 12000 });
      };
      $('[data-loc-clear]', m).onclick = function () { latIn.value = ''; lngIn.value = ''; if (pin) { map.removeLayer(pin); pin = null; } setText(); };
    }, function (e) { box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function lineOf(c) { var u = str(c && c.RadiusUser).toLowerCase(); return u ? (S.lines || []).filter(function (l) { return str(l.Username).toLowerCase() === u; })[0] || null : null; }
  function custOfLine(l) { var u = str(l.Username).toLowerCase(); return S.customers.filter(function (c) { return str(c.RadiusUser).toLowerCase() === u; })[0] || null; }
  function daysLeft(exp) {
    var m = str(exp).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
    return Math.ceil((d - new Date()) / 86400000);
  }
  function expiryText(exp) {
    var n = daysLeft(exp); if (n === null) return '—';
    return n < 0 ? '<span style="color:var(--bad)">Expired ' + (-n) + 'd ago</span>' : n === 0 ? '<span style="color:var(--warn)">Today</span>' : n + 'd left';
  }
  function lineBadge(st) { return '<span class="badge line-' + esc(str(st).toLowerCase()) + '">' + esc(st || '—') + '</span>'; }
  function gbText(v) { var n = num(v); return n >= 1 ? n.toFixed(2) + ' GB' : Math.round(n * 1024) + ' MB'; }

  function linkDialog(opt) {     // opt: {line} to pick a customer, or {customer} to pick a line
    var forLine = !!opt.line;
    var pool = forLine ? S.customers.filter(function (c) { return !str(c.RadiusUser); })
      : (S.lines || []).filter(function (l) { return !custOfLine(l); });
    openModal({
      title: forLine ? 'Link line ' + opt.line.Username : 'Link a line to ' + opt.customer.FullName,
      body: '<div class="small muted" style="margin-bottom:8px">' + (forLine ? 'On the reseller panel: <b>' + esc(opt.line.Name) + '</b>' + (opt.line.Phone ? ' · ' + esc(opt.line.Phone) : '') + (opt.line.Address ? ' · ' + esc(opt.line.Address) : '') + '. Pick the customer it belongs to.' : 'Pick the reseller line for this customer.') + '</div>' +
        '<input type="search" id="lk-q" placeholder="Search name or phone" style="width:100%">' +
        '<div class="table-wrap" style="max-height:50vh;margin-top:8px"><table class="table"><tbody id="lk-body"></tbody></table></div>',
      footer: '<button class="btn" data-close2>Cancel</button>',
      mount: function (m) {
        var q0 = forLine ? opt.line.Name : opt.customer.FullName;
        var draw = function () {
          var q = str($('#lk-q', m).value).toLowerCase();
          var rows = pool.filter(function (x) {
            var t = (forLine ? x.FullName + ' ' + x.Phone + ' ' + x.Area + ' ' + x.CustomerID : x.Name + ' ' + x.Username + ' ' + x.Phone + ' ' + x.Address).toLowerCase();
            return !q || q.split(/\s+/).every(function (w) { return t.indexOf(w) >= 0; });
          }).slice(0, 60);
          $('#lk-body', m).innerHTML = rows.length ? rows.map(function (x) {
            return forLine ? '<tr class="click" data-pick="' + esc(x.CustomerID) + '"><td><b>' + esc(x.FullName) + '</b><div class="small muted">' + esc([x.CustomerID, x.Phone, x.Area].filter(Boolean).join(' · ')) + '</div></td></tr>'
              : '<tr class="click" data-pick="' + esc(x.Username) + '"><td><b>' + esc(x.Name || x.Username) + '</b><div class="small muted">' + esc([x.Username, x.Service, x.Phone, x.Address].filter(Boolean).join(' · ')) + '</div></td><td>' + lineBadge(x.Status) + '</td></tr>';
          }).join('') : '<tr><td class="empty">No match. Try fewer letters.</td></tr>';
        };
        $('#lk-q', m).value = q0.split(/\s+/)[0] || ''; draw();
        $('#lk-q', m).oninput = draw;
        $('[data-close2]', m).onclick = closeModal;
        on(m, 'click', '[data-pick]', function (e, t) {
          var v = t.getAttribute('data-pick');
          var cid = forLine ? v : opt.customer.CustomerID, user = forLine ? opt.line.Username : v;
          act('radiusLink', { CustomerID: cid, Username: user }, 'Line linked').then(function (res) { replaceIn(S.customers, 'CustomerID', res); closeModal(); render(); if (!forLine) customerDetail(cid); });
        });
      }
    });
  }

  VIEWS.lines = function (el) {
    var f = S.f; if (!f.lFilter) f.lFilter = 'All';
    var lines = S.lines || [];
    var synced = str(S.settings.RadiusSyncedAt);
    setTitle('Internet lines', '<button class="btn sm primary" data-sync>' + icon('refresh') + '<span>Sync now</span></button>');
    var linked = lines.filter(custOfLine).length;
    var noLine = S.customers.filter(function (c) { return c.Status === 'Active' && !lineOf(c); });
    var soon = lines.filter(function (l) { var n = daysLeft(l.Expires); return n !== null && n >= 0 && n <= 3; });
    var k = function (label, value, sub) { return '<div class="kpi"><div class="label">' + esc(label) + '</div><div class="value">' + value + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>'; };
    if (!lines.length) {
      el.innerHTML = '<div class="card"><h3>Connect your reseller panel</h3><p class="small">This page shows every line from the reseller panel (pi.mobi.net.lb): online status, expiry and today’s usage, linked to your customers. ' +
        'It only reads from the panel. It never renews, cuts or changes a line.</p><ol class="small"><li>In Apps Script, open <b>Project Settings → Script properties</b> and add <b>RADIUS_USER</b> and <b>RADIUS_PASS</b> (your reseller login).</li>' +
        '<li>Run <b>testRadius</b> once and allow access.</li><li>Run <b>installRadiusTrigger</b> to sync every 30 minutes.</li><li>Press <b>Sync now</b> above.</li></ol></div>';
    } else {
      el.innerHTML = '<div class="kpis">' + k('Lines', lines.length, synced ? 'synced ' + fmtDT(synced) : '') +
        k('Online now', lines.filter(function (l) { return l.Status === 'Online'; }).length, '') +
        k('Expiring in 3 days', soon.length, lines.filter(function (l) { return l.Status === 'Expired'; }).length + ' already expired') +
        k('Linked to customers', linked + ' / ' + lines.length, noLine.length + ' active customers have no line') + '</div>' +
        '<div class="toolbar"><input type="search" id="l-q" placeholder="Search line, name, phone, village, IP, MAC…" value="' + esc(f.lQ || '') + '">' +
        '<div class="chips" id="l-f">' + ['All', 'Online', 'Expiring', 'Expired', 'Not linked', 'Package differs', 'Customers without line'].map(function (s) {
          return '<button class="chip' + (f.lFilter === s ? ' on' : '') + '" data-f="' + s + '">' + s + '</button>'; }).join('') + '</div></div>' +
        '<div class="card" style="padding:0"><div class="table-wrap"><table class="table"><thead id="l-head"></thead><tbody id="l-body"></tbody></table></div></div>';
      var draw = function () {
        var q = str(f.lQ).toLowerCase(), words = q ? q.split(/\s+/) : [];
        var match = function (t) { t = t.toLowerCase(); return words.every(function (w) { return t.indexOf(w) >= 0; }); };
        if (f.lFilter === 'Customers without line') {
          $('#l-head').innerHTML = '<tr><th>Customer</th><th>Area</th><th>Package</th><th></th></tr>';
          var cs = noLine.filter(function (c) { return match(c.FullName + ' ' + c.Phone + ' ' + c.Area + ' ' + c.CustomerID); });
          $('#l-body').innerHTML = cs.length ? cs.slice(0, 400).map(function (c) { var p = plan(c.PlanID);
            return '<tr><td class="click" data-cust="' + esc(c.CustomerID) + '"><b>' + esc(c.FullName) + '</b><div class="small muted">' + esc(c.CustomerID + (c.Phone ? ' · ' + c.Phone : '')) + '</div></td><td>' + esc(c.Area) + '</td><td>' + esc(p ? p.Name : '') + '</td><td class="right"><button class="btn sm" data-linkc="' + esc(c.CustomerID) + '">Link a line</button></td></tr>';
          }).join('') : '<tr><td class="empty" colspan="4">Every active customer has a line.</td></tr>';
          return;
        }
        $('#l-head').innerHTML = '<tr><th>Line</th><th>Customer in the app</th><th>Service</th><th>Status</th><th class="right">Today</th><th>Expires</th><th></th></tr>';
        var rows = lines.filter(function (l) {
          var n = daysLeft(l.Expires), c = custOfLine(l);
          if (f.lFilter === 'Online' && l.Status !== 'Online') return false;
          if (f.lFilter === 'Expired' && l.Status !== 'Expired') return false;
          if (f.lFilter === 'Expiring' && !(n !== null && n >= 0 && n <= 3)) return false;
          if (f.lFilter === 'Not linked' && c) return false;
          if (f.lFilter === 'Package differs') { var pp = c && plan(c.PlanID); if (!pp || str(pp.Name).toLowerCase() === str(l.Service).toLowerCase()) return false; }
          return match(l.Username + ' ' + l.Name + ' ' + l.Phone + ' ' + l.Address + ' ' + str(l.IP) + ' ' + str(l.MAC) + ' ' + (c ? c.FullName : ''));
        });
        if (f.lFilter === 'Expiring') rows.sort(function (a, b) { return str(a.Expires).localeCompare(str(b.Expires)); });
        $('#l-body').innerHTML = rows.length ? rows.slice(0, 400).map(function (l) {
          var c = custOfLine(l);
          return '<tr><td class="click" data-ld-open="' + esc(l.Username) + '"><a href="javascript:void 0"><b>' + esc(l.Name || l.Username) + '</b></a><div class="small muted">' + esc(l.Username + (l.Address ? ' · ' + l.Address : '')) + '</div></td>' +
            '<td>' + (c ? '<a href="javascript:void 0" data-cust="' + esc(c.CustomerID) + '">' + esc(c.FullName) + '</a><div class="small muted">' + esc(c.CustomerID) + '</div>'
              : '<button class="btn sm" data-linkl="' + esc(l.Username) + '">Link</button> <button class="btn sm ghost" data-addl="' + esc(l.Username) + '">' + icon('plus') + 'Add as customer</button>') + '</td>' +
            '<td>' + esc(l.Service) + (function () { var pp = c && plan(c.PlanID); return pp && str(pp.Name).toLowerCase() !== str(l.Service).toLowerCase() ? '<div class="small" style="color:var(--warn)">app: ' + esc(pp.Name) + '</div>' : ''; })() + '</td><td>' + lineBadge(l.Status) + '</td><td class="right num">' + gbText(l.TodayGB) + (num(l.LimitGB) ? '<div class="small muted">of ' + num(l.LimitGB) + ' GB</div>' : '') + '</td><td class="small">' + expiryText(l.Expires) + '<div class="muted">' + esc(str(l.Expires).slice(0, 10)) + '</div></td><td class="right" style="white-space:nowrap">' + renewBtns(l.Username, true) + '</td></tr>';
        }).join('') + (rows.length > 400 ? '<tr><td colspan="7" class="empty">Showing 400 of ' + rows.length + '. Search to narrow down.</td></tr>' : '') : '<tr><td class="empty" colspan="7">No lines match.</td></tr>';
      };
      draw();
      $('#l-q').oninput = function (e) { f.lQ = e.target.value; draw(); };
      on($('#l-f'), 'click', '[data-f]', function (e, t) { f.lFilter = t.getAttribute('data-f'); render(); });
      on(el, 'click', '[data-cust]', function (e, t) { customerDetail(t.getAttribute('data-cust')); });
      on(el, 'click', '[data-ld-open]', function (e, t) { lineDetail(t.getAttribute('data-ld-open')); });
      on(el, 'click', '[data-linkl]', function (e, t) { var u = t.getAttribute('data-linkl'); linkDialog({ line: lines.filter(function (l) { return l.Username === u; })[0] }); });
      on(el, 'click', '[data-linkc]', function (e, t) { var id = t.getAttribute('data-linkc'); linkDialog({ customer: S.customers.filter(function (c) { return c.CustomerID === id; })[0] }); });
      on(el, 'click', '[data-addl]', function (e, t) {
        var u = t.getAttribute('data-addl'), l = lines.filter(function (x) { return x.Username === u; })[0];
        confirmBox('Add ' + esc(l.Name || u) + ' as a customer?', 'Creates a customer on <b>' + esc(l.Service) + '</b>, billed monthly at the package price, linked to line <b>' + esc(u) + '</b>. You can edit the price afterwards.', 'Add customer')
          .then(function (ok) { if (!ok) return; act('radiusAdd', { Username: u }, 'Customer added').then(function (res) { S.customers.push(res.customer); render(); customerDetail(res.customer.CustomerID); }); });
      });
    }
    var sb = $('[data-sync]'); if (sb) sb.onclick = function () {
      sb.disabled = true; sb.innerHTML = icon('refresh') + '<span>Syncing…</span>';
      act('radiusSync', {}, null).then(function (r) {
        toast(r.lines + ' lines synced' + (r.newLinks ? ', ' + r.newLinks + ' linked automatically' : ''));
        return loadAll().then(render);
      }).catch(function () { sb.disabled = false; sb.innerHTML = icon('refresh') + '<span>Sync now</span>'; });
    };
  };

  VIEWS.customers = function (el) {
    var f = S.f;
    if (!f.cStatus) f.cStatus = 'Active';
    setTitle('Customers', '<button class="btn sm primary" data-new>' + icon('plus') + '<span>New customer</span></button>');
    var areas = {}; S.customers.forEach(function (c) { if (c.Area) areas[c.Area] = true; });
    el.innerHTML = '<div class="toolbar"><input type="search" id="c-q" placeholder="Search name, phone, ID, config…" value="' + esc(f.cQ || '') + '">' +
      '<select id="c-area">' + opts(Object.keys(areas).sort(), f.cArea || '', 'All areas') + '</select>' +
      '<select id="c-plan">' + opts(S.plans.map(function (p) { return { v: p.PlanID, t: p.Name }; }), f.cPlan || '', 'All packages') + '</select></div>' +
      '<div class="toolbar"><div class="chips" id="c-status">' + ['Active', 'Suspended', 'Cancelled', 'All'].map(function (s) {
        return '<button class="chip' + (f.cStatus === s ? ' on' : '') + '" data-s="' + s + '">' + s + '</button>';
      }).join('') + '</div><span class="spacer"></span><span class="small muted" id="c-sum"></span>' +
      '<button class="btn sm" data-csv>' + icon('download') + 'CSV</button></div>' +
      '<div class="card" style="padding:0"><div class="table-wrap"><table class="table"><thead><tr><th>Customer</th><th>Area</th><th>Package</th><th class="right">Price</th><th class="right">Balance</th><th>Status</th></tr></thead><tbody id="c-body"></tbody></table></div></div>';
    var current = [];
    var draw = function () {
      var q = str(f.cQ).toLowerCase();
      current = S.customers.filter(function (c) {
        if (f.cStatus !== 'All' && c.Status !== f.cStatus) return false;
        if (f.cArea && c.Area !== f.cArea) return false;
        if (f.cPlan && c.PlanID !== f.cPlan) return false;
        if (q && (c.FullName + ' ' + c.Phone + ' ' + c.CustomerID + ' ' + c.Address + ' ' + c.Config + ' ' + c.Notes).toLowerCase().indexOf(q) < 0) return false;
        return true;
      }).sort(function (a, b) { return a.FullName.localeCompare(b.FullName); });
      var bal = balances();
      $('#c-sum').textContent = current.length + ' customer' + (current.length === 1 ? '' : 's');
      $('#c-body').innerHTML = current.length ? current.map(function (c) {
        var p = plan(c.PlanID), price = num(c.CustomPrice) || (p ? num(c.Cycle === 'Yearly' ? p.YearlyPrice : p.MonthlyPrice) : 0);
        return '<tr class="click" data-c="' + esc(c.CustomerID) + '"><td><b>' + esc(c.FullName) + '</b><div class="small muted">' + esc(c.CustomerID + (c.Phone ? ' · ' + c.Phone : '')) + '</div></td>' +
          '<td>' + esc(c.Area) + '</td><td>' + esc(p ? p.Name : '—') + '<div class="small muted">' + esc(c.Cycle) + (num(c.CustomPrice) ? ' · custom price' : '') + '</div></td>' +
          '<td class="right num">' + (function () { var e = econ(c); return e.free ? '<span class="badge void">Free</span>' : money(price) + (e.custom && e.diff > 0.004 ? '<div class="small" style="color:var(--warn)">−' + money(e.diff) + ' off</div>' : ''); })() + '</td><td class="right num">' + (bal[c.CustomerID] ? '<b style="color:var(--bad)">' + money(bal[c.CustomerID]) + '</b>' : '—') + '</td><td>' + badge(c.Status) + '</td></tr>';
      }).join('') : '<tr><td colspan="6" class="empty">No customers match. Use “New customer” to add one.</td></tr>';
    };
    draw();
    $('#c-q').oninput = function (e) { f.cQ = e.target.value; draw(); };
    $('#c-area').onchange = function (e) { f.cArea = e.target.value; draw(); };
    $('#c-plan').onchange = function (e) { f.cPlan = e.target.value; draw(); };
    on($('#c-status'), 'click', '[data-s]', function (e, b) {
      f.cStatus = b.getAttribute('data-s'); $$('#c-status .chip').forEach(function (c) { c.classList.toggle('on', c === b); }); draw();
    });
    on($('#c-body'), 'click', '[data-c]', function (e, t) { customerDetail(t.getAttribute('data-c')); });
    $('[data-new]').onclick = function () { customerForm(null); };
    $('[data-csv]').onclick = function () {
      var fields = CORE.list(S.settings.CustomerFields);
      downloadCSV('customers.csv', ['CustomerID', 'FullName', 'Phone', 'Area', 'Address', 'Package', 'Cycle', 'CustomPrice', 'StartDate', 'Status'].concat(fields).concat(['Notes']),
        current.map(function (c) {
          var p = plan(c.PlanID), cfg = parseConfig(c.Config);
          return [c.CustomerID, c.FullName, c.Phone, c.Area, c.Address, p ? p.Name : '', c.Cycle, c.CustomPrice, c.StartDate, c.Status]
            .concat(fields.map(function (k) { return cfg[k] || ''; })).concat([c.Notes]);
        }));
    };
  };
  function balances() {
    var b = {};
    S.receipts.forEach(function (r) { if (r.Status === 'Unpaid') b[r.CustomerID] = (b[r.CustomerID] || 0) + num(r.Amount); });
    return b;
  }

  function portalURL() { return location.href.split('#')[0].replace(/\/app\/?(index\.html)?$/, '/account/'); }
  function randomPw() { var a = 'abcdefghjkmnpqrstuvwxyz23456789', o = ''; for (var i = 0; i < 8; i++) o += a.charAt(Math.floor(Math.random() * a.length)); return o; }
  function portalDialog(c) {
    var on = CORE.isTrue(c.PortalEnabled);
    openModal({
      title: 'Online account — ' + c.FullName,
      body: '<div class="small">The customer logs in at <b>' + esc(portalURL()) + '</b> with their customer number <b>' + esc(c.CustomerID) + '</b>' + (c.Phone ? ' or phone <b>' + esc(c.Phone) + '</b>' : '') + ' and this password.</div>' +
        '<form id="pt-form" style="display:grid;gap:12px"><label class="check"><input type="checkbox" name="Enabled"' + (on || !c.HasPortalPassword ? ' checked' : '') + '> Account turned on (customer can log in)</label>' +
        '<label class="field">' + (c.HasPortalPassword ? 'New password (leave empty to keep the current one)' : 'Password') +
        '<div class="row-gap" style="flex-wrap:nowrap"><input name="Password" value="' + (c.HasPortalPassword ? '' : randomPw()) + '" autocomplete="off"><button type="button" class="btn sm" data-gen>New</button></div></label></form>',
      footer: '<button class="btn" data-close2>Cancel</button><button class="btn primary" data-ok>Save</button>',
      mount: function (m) {
        $('[data-close2]', m).onclick = function () { customerDetail(c.CustomerID); };
        $('[data-gen]', m).onclick = function () { $('[name=Password]', m).value = randomPw(); };
        $('[data-ok]', m).onclick = function () {
          var x = formData($('#pt-form', m)), pw = str(x.Password);
          act('setPortal', { CustomerID: c.CustomerID, Enabled: !!x.Enabled, Password: pw }, 'Online account saved').then(function (u) {
            replaceIn(S.customers, 'CustomerID', u); render();
            if (!x.Enabled || !pw) return customerDetail(c.CustomerID);
            var msg = 'Hello ' + String(c.FullName).split(' ')[0] + ', you can now see your internet bills and pay online.\n' + portalURL() +
              '\nCustomer number: ' + c.CustomerID + '\nPassword: ' + pw + '\nYou can change the password after you log in.';
            var ph = waPhone(c.Phone);
            openModal({ title: 'Send the login to ' + c.FullName, body: '<div class="small" style="white-space:pre-wrap;background:var(--muted-bg);border-radius:10px;padding:10px 12px">' + esc(msg) + '</div>',
              footer: '<button class="btn" data-close2>Done</button>' + (ph ? '<a class="btn good" target="_blank" rel="noopener" href="https://wa.me/' + ph + '?text=' + encodeURIComponent(msg) + '">' + icon('wa') + 'Send on WhatsApp</a>' : '<span class="small muted">No phone number on file</span>'),
              mount: function (m2) { $('[data-close2]', m2).onclick = function () { customerDetail(c.CustomerID); }; } });
          });
        };
      }
    });
  }

  function customerDetail(id) {
    var c = S.customers.filter(function (x) { return x.CustomerID === id; })[0];
    if (!c) return;
    var p = plan(c.PlanID), cfg = parseConfig(c.Config);
    var price = num(c.CustomPrice) || (p ? num(c.Cycle === 'Yearly' ? p.YearlyPrice : p.MonthlyPrice) : 0);
    var rs = S.receipts.filter(function (r) { return r.CustomerID === id; }).sort(function (a, b) { return b.PeriodStart.localeCompare(a.PeriodStart); });
    var kv = function (k, v) { return v === '' || v === undefined ? '' : '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>'; };
    var cfgKeys = Object.keys(cfg).filter(function (k) { return str(cfg[k]); });
    openModal({
      title: c.FullName, wide: true,
      body: '<div class="row-gap">' + badge(c.Status) + '<span class="muted small">' + esc(c.CustomerID) + ' · since ' + fmtDate(c.StartDate) + '</span></div>' +
        '<div class="grid2"><dl class="kv">' + kv('Phone', c.Phone) + kv('Area', c.Area) + kv('Address', c.Address) + kv('Package', p ? p.Name + (p.Speed ? ' (' + p.Speed + ')' : '') : '—') +
        kv('Billing', c.Cycle) + kv('Price', CORE.isTrue(c.Free) ? 'Free (no bills)' + (p ? ' · package ' + money(c.Cycle === 'Yearly' ? p.YearlyPrice : p.MonthlyPrice) : '') : money(price) + (num(c.CustomPrice) ? ' (custom' + (p && econ(c).diff > 0.004 ? ', ' + money(econ(c).diff) + ' off' : '') + ')' : '')) + kv('Notes', c.Notes) + '</dl>' +
        '<div><div class="section-title">Configuration</div>' + (cfgKeys.length ? '<dl class="kv">' + cfgKeys.map(function (k) { return kv(k, cfg[k]); }).join('') + '</dl>' : '<div class="muted small">No configuration saved.</div>') + '</div></div>' +
        '<div class="section-title">Internet line</div><div id="cd-line">' + (function () {
          var l = lineOf(c);
          if (!c.RadiusUser) return '<div class="row-gap"><span class="small muted">Not linked to a reseller line yet.</span><span class="spacer"></span>' + renewBtns('') + '<button class="btn sm" data-linkline>Link a line</button></div>';
          if (!l) return '<div class="row-gap"><span class="small">Line <b>' + esc(c.RadiusUser) + '</b>, not in the last sync.</span><span class="spacer"></span>' + renewBtns(c.RadiusUser) + '<button class="btn sm" data-linkline>Change</button><button class="btn sm ghost" data-unlink>Unlink</button></div>';
          return '<div class="row-gap">' + lineBadge(l.Status) + '<b>' + esc(l.Username) + '</b><span class="small muted">' + esc(l.Service) + '</span>' + (p && str(l.Service) && str(l.Service).toLowerCase() !== str(p.Name).toLowerCase() ? '<span class="badge unpaid" title="The reseller line and the package in the app are different">Package in app: ' + esc(p.Name) + '</span>' : '') + '<span class="spacer"></span>' + renewBtns(l.Username) + '<button class="btn sm ghost" data-linkline>Change</button><button class="btn sm ghost" data-unlink>Unlink</button></div>' +
            '<dl class="kv" style="margin-top:8px"><dt>Today</dt><dd>' + gbText(l.TodayGB) + (num(l.LimitGB) ? ' of ' + num(l.LimitGB) + ' GB' : '') + '</dd><dt>Expires</dt><dd>' + esc(str(l.Expires)) + ' · ' + expiryText(l.Expires) + '</dd>' +
            (l.LastActivity ? '<dt>Last activity</dt><dd>' + esc(l.LastActivity) + (l.Uptime ? ' · up ' + esc(l.Uptime) : '') + '</dd>' : '') +
            (l.Created ? '<dt>Line created</dt><dd>' + esc(l.Created) + '</dd>' : '') +
            (l.IP ? '<dt>IP address</dt><dd class="num">' + esc(l.IP) + '</dd>' : '') +
            (l.MAC ? '<dt>MAC address</dt><dd class="num">' + esc(l.MAC) + '</dd>' : '') + '</dl>' +
            '<div class="row-gap" style="margin-top:6px"><button class="btn sm primary" data-ld-full="' + esc(l.Username) + '">Full line details</button></div><div id="cd-hist" class="small muted">Loading usage…</div>';
        })() + '</div>' +
        '<div class="section-title">Online account</div><div class="row-gap">' +
        (CORE.isTrue(c.PortalEnabled) ? '<span class="badge paid">On</span><span class="small">Logs in with <b>' + esc(c.CustomerID) + '</b>' + (c.Phone ? ' or <b>' + esc(c.Phone) + '</b>' : '') + '</span>' : '<span class="badge void">Off</span><span class="small muted">The customer can’t log in yet.</span>') +
        '<span class="spacer"></span><button class="btn sm" data-portal>' + (CORE.isTrue(c.PortalEnabled) ? 'Reset password / turn off' : 'Set up online account') + '</button></div>' +
        '<div class="section-title">Receipts</div>' +
        (rs.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Period</th><th>No.</th><th class="right">Amount</th><th>Status</th><th></th></tr></thead><tbody>' + rs.map(function (r) {
          return '<tr class="click" data-view="' + esc(r.ReceiptID) + '"><td>' + esc(r.PeriodLabel) + '</td><td class="small muted">' + esc(r.ReceiptID) + '</td><td class="right num">' + money(r.Amount) + '</td><td>' + badge(r.Status) + '</td><td class="small muted">' + (r.Status === 'Paid' ? fmtDate(r.PaidAt) + ' · ' + esc(r.CollectedByName) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="muted small">No receipts yet.</div>'),
      footer: '<button class="btn danger sm" data-del>Delete</button><span class="spacer"></span><button class="btn" data-rec>' + icon('plus') + 'New receipt</button><button class="btn primary" data-edit>Edit</button>',
      mount: function (m) {
        on(m, 'click', '[data-view]', function (e, t) { showReceipt(t.getAttribute('data-view')); });
        $('[data-edit]', m).onclick = function () { customerForm(c); };
        $('[data-portal]', m).onclick = function () { portalDialog(c); };
        var lf = $('[data-ld-full]', m); if (lf) lf.onclick = function () { lineDetail(lf.getAttribute('data-ld-full'), function () { customerDetail(c.CustomerID); }); };
        var ll = $('[data-linkline]', m); if (ll) ll.onclick = function () { linkDialog({ customer: c }); };
        var ul = $('[data-unlink]', m); if (ul) ul.onclick = function () {
          act('radiusLink', { CustomerID: c.CustomerID, Username: '' }, 'Line unlinked').then(function (res) { replaceIn(S.customers, 'CustomerID', res); render(); customerDetail(c.CustomerID); });
        };
        if ($('#cd-hist', m)) api('lineInfo', { CustomerID: c.CustomerID }).then(function (info) {
          var box = $('#cd-hist', m); if (!box) return;
          box.innerHTML = info && info.split && info.split.daily && info.split.daily.length ? splitBars(info.split)
            : info && info.history && info.history.length ? usageBars(info.history) : 'Usage history starts with the next sync.';
        }).catch(function () { var box = $('#cd-hist', m); if (box) box.textContent = ''; });
        $('[data-rec]', m).onclick = function () {
          openModal({
            title: 'New receipt — ' + c.FullName,
            body: '<label class="field">' + (c.Cycle === 'Yearly' ? 'Year starting in' : 'Month') + '<input type="month" id="nr-m" value="' + thisMonth() + '"></label>' +
              '<label class="field">Amount<input id="nr-a" inputmode="decimal" value="' + esc(price) + '"></label>',
            footer: '<button class="btn" data-back>Back</button><button class="btn primary" data-ok>Create receipt</button>',
            mount: function (m2) {
              $('[data-back]', m2).onclick = function () { customerDetail(id); };
              $('[data-ok]', m2).onclick = function () {
                act('createReceipt', { CustomerID: id, period: $('#nr-m', m2).value, Amount: $('#nr-a', m2).value }, 'Receipt created')
                  .then(function (r) { S.receipts.push(r); render(); showReceipt(r.ReceiptID); });
              };
            }
          });
        };
        $('[data-del]', m).onclick = function () {
          confirmBox('Delete ' + c.FullName + '?', 'This removes the customer and their <b>unpaid</b> receipts. Customers with paid receipts can’t be deleted — set them to <b>Cancelled</b> instead.', 'Delete', true)
            .then(function (ok) {
              if (!ok) return;
              act('deleteCustomer', { CustomerID: id }, 'Customer deleted').then(function () {
                S.customers = S.customers.filter(function (x) { return x.CustomerID !== id; });
                S.receipts = S.receipts.filter(function (x) { return x.CustomerID !== id || x.Status === 'Paid'; });
                render();
              });
            });
        };
      }
    });
  }

  function customerForm(c) {
    var isNew = !c; c = c || { Cycle: 'Monthly', Status: 'Active', StartDate: today() };
    var cfg = parseConfig(c.Config), fields = CORE.list(S.settings.CustomerFields);
    Object.keys(cfg).forEach(function (k) { if (fields.indexOf(k) < 0) fields.push(k); });
    var activePlans = S.plans.filter(function (p) { return CORE.isTrue(p.Active) || str(p.Active) === '' || p.PlanID === c.PlanID; });
    if (!activePlans.length) { toast('Add a package first (Settings → Packages).', true); return; }
    var areas = CORE.list(S.settings.Areas);
    openModal({
      title: isNew ? 'New customer' : 'Edit ' + c.FullName, wide: true,
      body: '<form id="cust-form" class="grid2">' +
        '<label class="field">Full name<input name="FullName" value="' + esc(c.FullName || '') + '" required></label>' +
        '<label class="field">Phone<input name="Phone" type="tel" value="' + esc(c.Phone || '') + '"></label>' +
        '<label class="field">Area<input name="Area" list="area-list" value="' + esc(c.Area || '') + '"><datalist id="area-list">' + opts(areas) + '</datalist></label>' +
        '<label class="field">Address<input name="Address" value="' + esc(c.Address || '') + '"></label>' +
        '<label class="field">Package<select name="PlanID" required>' + opts(activePlans.map(function (p) {
          return { v: p.PlanID, t: p.Name + (p.Speed ? ' · ' + p.Speed : '') + ' — ' + money(p.MonthlyPrice) + '/mo, ' + money(p.YearlyPrice) + '/yr' };
        }), c.PlanID || activePlans[0].PlanID) + '</select></label>' +
        '<label class="field">Billing cycle<select name="Cycle">' + opts(['Monthly', 'Yearly'], c.Cycle) + '</select></label>' +
        '<label class="field">Custom price (optional)<input name="CustomPrice" inputmode="decimal" placeholder="Leave empty to use the package price" value="' + esc(c.CustomPrice || '') + '"></label>' +
        '<label class="check span2"><input type="checkbox" name="Free"' + (CORE.isTrue(c.Free) ? ' checked' : '') + '> Free customer: keep the internet on but never create bills</label>' +
        '<label class="field">Start date<input name="StartDate" type="date" value="' + esc(c.StartDate || '') + '"></label>' +
        '<label class="field">Status<select name="Status">' + opts(['Active', 'Suspended', 'Cancelled'], c.Status) + '</select></label>' +
        '<div class="field" id="price-hint" style="justify-content:flex-end"></div>' +
        (fields.length ? '<div class="section-title span2">Configuration</div>' + fields.map(function (k) {
          return '<label class="field">' + esc(k) + '<input data-cfg="' + esc(k) + '" value="' + esc(cfg[k] || '') + '"></label>';
        }).join('') : '') +
        '<label class="field span2">Notes<textarea name="Notes">' + esc(c.Notes || '') + '</textarea></label>' +
        (isNew ? '<label class="check span2"><input type="checkbox" name="createReceipt" checked> Create the first receipt now</label>' : '') +
        '</form>',
      footer: '<button class="btn" data-close2>Cancel</button><button class="btn primary" data-ok>' + (isNew ? 'Add customer' : 'Save changes') + '</button>',
      mount: function (m) {
        var form = $('#cust-form', m);
        var hint = function () {
          var x = formData(form), p = plan(x.PlanID);
          var full = p ? num(x.Cycle === 'Yearly' ? p.YearlyPrice : p.MonthlyPrice) : 0, per = x.Cycle === 'Yearly' ? 'year' : 'month';
          var pr = x.Free ? 0 : (num(x.CustomPrice) || full), off = full - pr;
          $('#price-hint', m).innerHTML = '<div class="small muted">Customer pays</div><div style="font-size:18px;font-weight:700">' + (x.Free ? 'Free' : money(pr) + ' / ' + per) + '</div>' +
            (off > 0.004 && full ? '<div class="small" style="color:var(--warn)">' + money(off) + ' below the package price (' + money(full) + ')</div>' : '');
        };
        form.addEventListener('input', hint); form.addEventListener('change', hint); hint();
        $('[data-close2]', m).onclick = function () { if (isNew) closeModal(); else customerDetail(c.CustomerID); };
        $('[data-ok]', m).onclick = function () {
          var x = formData(form), conf = {};
          $$('[data-cfg]', form).forEach(function (i) { if (str(i.value)) conf[i.getAttribute('data-cfg')] = i.value.trim(); });
          x.Config = conf; x.CustomerID = c.CustomerID || '';
          var btn = this; btn.disabled = true;
          act('saveCustomer', { customer: x, createReceipt: !!x.createReceipt }, isNew ? 'Customer added' : 'Customer saved').then(function (res) {
            replaceIn(S.customers, 'CustomerID', res.customer);
            if (res.receipt) S.receipts.push(res.receipt);
            render(); customerDetail(res.customer.CustomerID);
          }, function () { btn.disabled = false; });
        };
      }
    });
  }

  /* ================= collections (admin) ================= */
  VIEWS.collections = function (el) {
    var f = S.f;
    if (!f.cFrom) { f.cFrom = thisMonth() + '-01'; f.cTo = today(); }
    setTitle('Collections');
    var workers = {};
    S.users.forEach(function (u) { workers[u.Username] = u.FullName; });
    S.receipts.forEach(function (r) { if (r.CollectedBy && !workers[r.CollectedBy]) workers[r.CollectedBy] = r.CollectedByName || r.CollectedBy; });
    el.innerHTML = '<div class="toolbar"><label class="small muted">From</label><input type="date" id="cl-from" value="' + f.cFrom + '"><label class="small muted">To</label><input type="date" id="cl-to" value="' + f.cTo + '">' +
      '<div class="chips"><button class="chip" data-range="today">Today</button><button class="chip" data-range="month">This month</button><button class="chip" data-range="last">Last month</button></div></div>' +
      '<div class="card"><h3>Per worker</h3><div class="small muted" style="margin:-6px 0 10px">“Holding” is cash collected but not yet handed over to the office (all dates). Press “Received cash” when the worker hands it in.</div><div class="table-wrap"><table class="table"><thead><tr><th>Worker</th><th class="right">Payments</th><th class="right">Collected</th><th class="right">Holding now</th><th></th></tr></thead><tbody id="cl-sum"></tbody></table></div></div>' +
      '<div class="card"><div class="row-gap" style="margin-bottom:10px"><h3 style="margin:0">Payments</h3><span class="spacer"></span><select id="cl-who" style="width:auto">' +
      opts(Object.keys(workers).map(function (k) { return { v: k, t: workers[k] }; }), f.cWho || '', 'All workers') + '</select><button class="btn sm" data-csv>' + icon('download') + 'CSV</button></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Customer</th><th>Period</th><th>Worker</th><th>Method</th><th class="right">Amount</th><th>Handed over</th></tr></thead><tbody id="cl-list"></tbody></table></div></div>';
    var rows = [];
    var draw = function () {
      var paid = S.receipts.filter(function (r) { return r.Status === 'Paid'; });
      var inRange = paid.filter(function (r) { var dk = localDay(r.PaidAt); return dk >= f.cFrom && dk <= f.cTo; });
      var per = {};
      Object.keys(workers).forEach(function (k) { per[k] = { n: 0, amt: 0, held: 0 }; });
      inRange.forEach(function (r) { per[r.CollectedBy].n++; per[r.CollectedBy].amt += num(r.AmountPaid); });
      paid.forEach(function (r) { if (!settled(r)) per[r.CollectedBy].held += num(r.AmountPaid); });
      var keys = Object.keys(per).filter(function (k) {
        var u = S.users.filter(function (x) { return x.Username === k; })[0];
        return per[k].n || per[k].held || (u && u.Role === 'worker' && u.Active);
      }).sort(function (a, b) { return per[b].amt - per[a].amt; });
      $('#cl-sum').innerHTML = keys.length ? keys.map(function (k) {
        return '<tr><td><b>' + esc(workers[k]) + '</b></td><td class="right num">' + per[k].n + '</td><td class="right num"><b>' + money(per[k].amt) + '</b></td><td class="right num">' +
          (per[k].held ? '<span class="badge held">' + money(per[k].held) + '</span>' : money(0)) + '</td><td class="right">' +
          (per[k].held ? '<button class="btn sm" data-settle="' + esc(k) + '">' + icon('check') + 'Received cash</button>' : '') + '</td></tr>';
      }).join('') + '<tr><td><b>Total</b></td><td class="right num"><b>' + inRange.length + '</b></td><td class="right num"><b>' + money(sum(inRange, function (r) { return r.AmountPaid; })) + '</b></td><td class="right num"><b>' +
        money(sum(paid.filter(function (r) { return !settled(r); }), function (r) { return r.AmountPaid; })) + '</b></td><td></td></tr>' : '<tr><td colspan="5" class="empty">No collections yet.</td></tr>';
      rows = inRange.filter(function (r) { return !f.cWho || r.CollectedBy === f.cWho; }).sort(function (a, b) { return str(b.PaidAt).localeCompare(str(a.PaidAt)); });
      $('#cl-list').innerHTML = rows.length ? rows.map(function (r) {
        return '<tr class="click" data-view="' + esc(r.ReceiptID) + '"><td class="small">' + fmtDT(r.PaidAt) + '</td><td><b>' + esc(r.CustomerName) + '</b><div class="small muted">' + esc(r.ReceiptID) + '</div></td><td>' + esc(r.PeriodLabel) + '</td><td>' + esc(r.CollectedByName) + '</td><td>' + esc(r.Method) + '</td><td class="right num"><b>' + money(r.AmountPaid) + '</b></td><td>' +
          (settled(r) ? '<span class="badge paid">Yes</span>' : '<span class="badge held">Holding</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="7" class="empty">No payments in this range.</td></tr>';
    };
    draw();
    $('#cl-from').onchange = function (e) { f.cFrom = e.target.value; draw(); };
    $('#cl-to').onchange = function (e) { f.cTo = e.target.value; draw(); };
    $('#cl-who').onchange = function (e) { f.cWho = e.target.value; draw(); };
    on(el, 'click', '[data-range]', function (e, b) {
      var k = b.getAttribute('data-range');
      if (k === 'today') { f.cFrom = f.cTo = today(); }
      if (k === 'month') { f.cFrom = thisMonth() + '-01'; f.cTo = today(); }
      if (k === 'last') { var lm = CORE.addMonths(thisMonth(), -1); f.cFrom = lm + '-01'; f.cTo = CORE.periodFor('Monthly', lm).PeriodEnd; }
      $('#cl-from').value = f.cFrom; $('#cl-to').value = f.cTo; draw();
    });
    on(el, 'click', '[data-view]', function (e, t) { showReceipt(t.getAttribute('data-view')); });
    on(el, 'click', '[data-settle]', function (e, b) {
      var who = b.getAttribute('data-settle');
      var held = S.receipts.filter(function (r) { return r.Status === 'Paid' && !settled(r) && r.CollectedBy === who; });
      confirmBox('Received cash from ' + workers[who] + '?', 'Confirm you received <b>' + money(sum(held, function (r) { return r.AmountPaid; })) + '</b> for <b>' + held.length + '</b> payment(s). Their holding balance will go to zero.', 'Yes, received')
        .then(function (ok) {
          if (!ok) return;
          act('settle', { Username: who, ReceiptIDs: held.map(function (r) { return r.ReceiptID; }) }, 'Hand-over recorded').then(function (res) {
            res.settled.forEach(function (u) { replaceIn(S.receipts, 'ReceiptID', u); }); draw();
          });
        });
    });
    $('[data-csv]').onclick = function () {
      downloadCSV('collections_' + f.cFrom + '_' + f.cTo + '.csv', ['PaidAt', 'ReceiptID', 'CustomerID', 'Customer', 'Area', 'Period', 'Worker', 'Method', 'Amount', 'HandedOver'],
        rows.map(function (r) { return [fmtDT(r.PaidAt), r.ReceiptID, r.CustomerID, r.CustomerName, r.Area, r.PeriodLabel, r.CollectedByName, r.Method, r.AmountPaid, settled(r) ? 'Yes' : 'No']; }));
    };
  };

  /* ================= worker: my collections ================= */
  VIEWS.mine = function (el) {
    setTitle('My collections');
    var mine = S.receipts.filter(function (r) { return r.Status === 'Paid' && r.CollectedBy === S.user.Username; });
    var t = mine.filter(function (r) { return localDay(r.PaidAt) === today(); });
    var m = mine.filter(function (r) { return localMonth(r.PaidAt) === thisMonth(); });
    var held = mine.filter(function (r) { return !settled(r); });
    var due = S.receipts.filter(function (r) { return r.Status === 'Unpaid'; });
    var kpi = function (l, v, s) { return '<div class="kpi"><div class="label">' + l + '</div><div class="value">' + v + '</div><div class="sub">' + s + '</div></div>'; };
    el.innerHTML = '<div class="kpis">' +
      kpi('Collected today', money(sum(t, function (r) { return r.AmountPaid; })), t.length + ' payments') +
      kpi('Collected this month', money(sum(m, function (r) { return r.AmountPaid; })), m.length + ' payments') +
      kpi('Cash I am holding', money(sum(held, function (r) { return r.AmountPaid; })), 'to hand over to the office') +
      kpi('Still to collect', money(sum(due, function (r) { return r.Amount; })), due.length + ' unpaid receipts') + '</div>' +
      '<div class="card"><h3>My recent payments</h3>' + (mine.length ? '<div class="table-wrap"><table class="table"><tbody>' +
        mine.sort(function (a, b) { return str(b.PaidAt).localeCompare(str(a.PaidAt)); }).slice(0, 50).map(function (r) {
          return '<tr class="click" data-view="' + esc(r.ReceiptID) + '"><td><b>' + esc(r.CustomerName) + '</b><div class="small muted">' + esc(r.PeriodLabel) + ' · ' + fmtDT(r.PaidAt) + '</div></td><td class="right"><b class="num">' + money(r.AmountPaid) + '</b><div>' +
            (settled(r) ? '<span class="badge paid">Handed over</span>' : '<span class="badge held">Holding</span>') + '</div></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">You have not collected any payments yet.</div>') + '</div>';
    on(el, 'click', '[data-view]', function (e, x) { showReceipt(x.getAttribute('data-view')); });
  };

  /* ================= printer setup ================= */
  function printerPanel(el) {
    var card = document.createElement('div');
    card.className = 'card'; card.style.maxWidth = '620px';
    el.appendChild(card);
    var draw = function (msg, bad) {
      if (!BTPrint.supported()) {
        card.innerHTML = '<h3>Bluetooth printer</h3><div class="small">This browser can’t connect to Bluetooth devices' + (BTPrint.isIOS() ? ' (Safari on iPhone and iPad doesn’t allow websites to use Bluetooth).' : '.') + '</div>' +
          (BTPrint.isIOS() ? '<div class="small" style="margin-top:8px"><b>Option 1:</b> open this app in the free <b>Bluefy</b> browser, then come back to this screen to find and connect your printer.<br><b>Option 2:</b> keep using Safari and install the free <b>Mobile Print Util</b> app; connect the printer inside that app, and <b>Print</b> here sends receipts to it.</div>'
            : '<div class="small" style="margin-top:8px">Open the app in <b>Google Chrome</b> to connect a Bluetooth printer.</div>');
        return;
      }
      var on = BTPrint.connected(), nm = BTPrint.name();
      card.innerHTML = '<h3>Bluetooth printer</h3>' +
        '<div class="row-gap" style="margin-bottom:12px">' + (on ? '<span class="badge paid">Connected</span><b>' + esc(nm) + '</b>' :
          nm ? '<span class="badge unpaid">Not connected</span><span>Last used: <b>' + esc(nm) + '</b></span>' : '<span class="badge void">No printer</span>') + '</div>' +
        (msg ? '<div class="small" style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:' + (bad ? 'var(--bad-bg);color:var(--bad)' : 'var(--good-bg);color:var(--good)') + '">' + msg + '</div>' : '') +
        '<div class="row-gap">' +
        '<button class="btn primary" data-find>' + icon('bt') + 'Find printer</button>' +
        (nm && !on ? '<button class="btn" data-reconnect>Reconnect</button>' : '') +
        (on ? '<button class="btn" data-test>' + icon('print') + 'Test print</button><button class="btn danger" data-off>Disconnect</button>' : '') +
        '</div>' +
        '<div class="small muted" style="margin-top:12px">Turn the printer on first. <b>Find printer</b> lists nearby printers. If the list shows codes instead of names, pick one: the app tests it and tells you if it’s the printer. ' +
        'If your printer doesn’t appear, use <a href="#" data-all>show all Bluetooth devices</a>.' +
        (BTPrint.isIOS() ? ' On iPhone, the printer must <b>not</b> be connected in Settings → Bluetooth (tap ⓘ → Forget This Device).' : '') + '</div>';
      var bind = function (sel, fn) { var x = $(sel, card); if (x) x.onclick = fn; };
      var find = function (all) {
        BTPrint.find(all).then(function (n) { draw('Connected to <b>' + esc(n) + '</b>. A test slip was printed. Receipts will now print on it.'); },
          function (e) {
            var m = e && e.message || String(e);
            if (/Choosing/.test(m)) draw('No device selected.', true);
            else if (/accept/.test(m)) draw('That device isn’t a printer (it doesn’t accept print data). Tap <b>Find printer</b> and pick another one.', true);
            else draw('Could not connect: ' + esc(m) + '. Make sure the printer is on, close by and not connected to another phone or app.', true);
          });
      };
      bind('[data-find]', function () { find(false); });
      bind('[data-all]', function (e) { e.preventDefault(); find(true); });
      bind('[data-test]', function () { BTPrint.test().then(function () { draw('Test slip printed.'); }, function (e) { draw('Test failed: ' + esc(e.message || e), true); }); });
      bind('[data-off]', function () { BTPrint.disconnect(); draw('Printer disconnected.'); });
      bind('[data-reconnect]', function () {
        BTPrint.reconnect().then(function (ok) { ok ? draw('Reconnected to <b>' + esc(BTPrint.name()) + '</b>.') : find(false); });
      });
    };
    draw();
  }

  /* ================= account ================= */
  VIEWS.account = function (el) {
    setTitle('My account');
    el.innerHTML = '<div class="card" style="max-width:520px"><h3>' + esc(S.user.FullName) + '</h3><div class="muted small" style="margin-top:-8px">@' + esc(S.user.Username) + ' · ' + (isAdmin() ? 'Administrator' : 'Worker') +
      (S.user.Areas ? ' · Areas: ' + esc(S.user.Areas) : '') + '</div>' +
      '<form id="pw-form" style="display:grid;gap:12px;margin-top:16px"><div class="section-title">Change password</div>' +
      '<label class="field">Current password<input type="password" name="oldPassword" autocomplete="current-password" required></label>' +
      '<label class="field">New password (min. 6)<input type="password" name="newPassword" autocomplete="new-password" required></label>' +
      '<div><button class="btn primary">Update password</button></div></form></div>' +
      '<div style="margin-top:16px"><button class="btn" data-out>' + icon('out') + 'Sign out</button></div>';
    printerPanel(el);
    $('#pw-form').onsubmit = function (e) {
      e.preventDefault();
      act('changePassword', formData(e.target), 'Password updated').then(function () { e.target.reset(); });
    };
    $('[data-out]').onclick = function () { logout(); };
  };

  /* ================= settings (admin) ================= */
  VIEWS.settings = function (el) {
    var tab = S.f.sTab || 'general';
    setTitle('Settings');
    var tabs = [['general', 'Company & receipts'], ['packages', 'Packages'], ['setup', 'Subscription setup'], ['users', 'Users'], ['billing', 'Billing'], ['notify', 'Notifications'], ['payments', 'Online payments'], ['printer', 'Printer']];
    el.innerHTML = '<div class="tabs">' + tabs.map(function (t) { return '<button class="tab' + (t[0] === tab ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="s-body"></div>';
    on(el, 'click', '[data-tab]', function (e, b) { S.f.sTab = b.getAttribute('data-tab'); render(); });
    SETTINGS[tab]($('#s-body'));
  };

  function settingsForm(el, fields, intro) {
    var s = S.settings;
    el.innerHTML = '<div class="card" style="max-width:760px">' + (intro ? '<div class="small muted" style="margin-bottom:12px">' + intro + '</div>' : '') + '<form id="set-form" class="grid2">' +
      fields.map(function (f) {
        var v = s[f.k] !== undefined ? s[f.k] : '';
        var input = f.type === 'select' ? '<select name="' + f.k + '">' + opts(f.options, v) + '</select>' :
          f.type === 'textarea' ? '<textarea name="' + f.k + '">' + esc(v) + '</textarea>' :
            f.type === 'check' ? '' : '<input name="' + f.k + '" value="' + esc(v) + '">';
        if (f.type === 'check') return '<label class="check span2"><input type="checkbox" name="' + f.k + '"' + (CORE.isTrue(v) ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
        return '<label class="field' + (f.wide ? ' span2' : '') + '">' + esc(f.label) + input + (f.help ? '<span class="small muted" style="font-weight:400">' + esc(f.help) + '</span>' : '') + '</label>';
      }).join('') + '<div class="span2"><button class="btn primary">Save</button></div></form></div>';
    $('#set-form').onsubmit = function (e) {
      e.preventDefault();
      var x = formData(e.target);
      Object.keys(x).forEach(function (k) { if (typeof x[k] === 'boolean') x[k] = x[k] ? 'TRUE' : 'FALSE'; });
      act('saveSettings', { settings: x }, 'Settings saved').then(function (s) { S.settings = s; render(); });
    };
  }

  var SETTINGS = {
    payments: function (el) {
      settingsForm(el, [
        { k: 'PayWhish', label: 'Whish account (number or name customers send to)', wide: true, help: 'Leave empty to hide Whish' },
        { k: 'PayNEO', label: 'NEO account', wide: true, help: 'Leave empty to hide NEO' },
        { k: 'PayMyMonty', label: 'MyMonty account', wide: true, help: 'Leave empty to hide MyMonty' },
        { k: 'PayOther', label: 'Other way to pay (instructions)', type: 'textarea', wide: true, help: 'e.g. bank transfer details. Leave empty to hide.' }
      ], 'Customers see these in their online account when they pay a bill. They send the money, tap “I’ve sent the payment”, and the bill appears under Receipts → Paid online for you to confirm.');
    },
    printer: function (el) { printerPanel(el); },
    notify: function (el) {
      settingsForm(el, [
        { k: 'NotifyEnabled', label: 'Offer to send bill messages on WhatsApp after generating receipts', type: 'check' },
        { k: 'PickupDay', label: 'Pickup day of the month', help: 'The collector passes on this day, e.g. 10' },
        { k: 'CountryCode', label: 'Country code for phone numbers', help: '961 for Lebanon. Numbers like 03 123 456 become +961 3 123 456' },
        { k: 'NotifyTemplate', label: 'Message', type: 'textarea', wide: true,
          help: 'Placeholders: {name} {amount} {package} {period} {pickup_date} {company} {phone} {receipt}' }
      ], 'Free: the app opens WhatsApp with the message already written for each customer, and you press Send. Nothing is sent without you.');
      var sample = S.receipts.filter(function (r) { return r.Status === 'Unpaid'; })[0] ||
        { CustomerName: 'Ali Saab', Amount: 25, PlanName: 'Home 50', PeriodLabel: CORE.monthLabel(thisMonth()), PeriodStart: thisMonth() + '-01', ReceiptID: 'R000001', Phone: '' };
      var card = document.createElement('div');
      card.className = 'card'; card.style.maxWidth = '760px';
      card.innerHTML = '<h3>Preview</h3><div id="np-text" class="small" style="background:var(--muted-bg);border-radius:10px;padding:10px 12px;white-space:pre-wrap"></div>' +
        '<div class="row-gap" style="margin-top:12px"><input id="np-phone" type="tel" placeholder="Your phone, e.g. 70 123 456" style="max-width:260px"><button class="btn" data-test>' + icon('wa') + 'Send me a test</button></div>';
      el.appendChild(card);
      var f = $('#set-form');
      var upd = function () {
        var x = formData(f), keep = S.settings;
        S.settings = Object.assign({}, keep, { PickupDay: x.PickupDay, CountryCode: x.CountryCode, NotifyTemplate: x.NotifyTemplate });
        $('#np-text').textContent = billMessage(sample);
        S.settings = keep;
      };
      f.addEventListener('input', upd); upd();
      $('[data-test]', card).onclick = function () {
        var x = formData(f), keep = S.settings;
        S.settings = Object.assign({}, keep, { PickupDay: x.PickupDay, CountryCode: x.CountryCode, NotifyTemplate: x.NotifyTemplate });
        var link = waLink(Object.assign({}, sample, { Phone: $('#np-phone').value }));
        S.settings = keep;
        if (!link) { toast('Enter a valid phone number.', true); return; }
        window.open(link, '_blank');
      };
    },
    general: function (el) {
      settingsForm(el, [
        { k: 'CompanyName', label: 'Company name' }, { k: 'CompanyPhone', label: 'Phone' },
        { k: 'CompanyAddress', label: 'Address', wide: true },
        { k: 'CurrencySymbol', label: 'Currency symbol', help: 'e.g. $, LBP, €' },
        { k: 'PrintMethod', label: 'How receipts print', type: 'select', options: [
          { v: 'auto', t: 'Automatic (best for this device)' },
          { v: 'app', t: 'iPhone / iPad: Mobile Print Util app (works from Safari)' },
          { v: 'bluetooth', t: 'Direct Bluetooth (Chrome on Android/laptop, Bluefy)' },
          { v: 'page', t: 'Normal print / PDF' }] },
        { k: 'AutoPrint', label: 'Print the receipt automatically when a payment is confirmed', type: 'check' },
        { k: 'ReceiptSize', label: 'Receipt print size', type: 'select', options: [{ v: 'thermal58', t: 'Thermal printer (58 mm)' }, { v: 'thermal', t: 'Thermal printer (80 mm)' }, { v: 'a5', t: 'A5 paper' }, { v: 'a4', t: 'A4 paper' }] },
        { k: 'ReceiptFooter', label: 'Receipt footer text', type: 'textarea', wide: true }
      ]);
    },
    setup: function (el) {
      settingsForm(el, [
        { k: 'SubscriptionTypes', label: 'Subscription types', wide: true, help: 'Comma separated — used to group packages, e.g. Fiber, Wireless, DSL' },
        { k: 'CustomerFields', label: 'Customer configuration fields', wide: true, help: 'Comma separated — these appear on every customer form, e.g. PPPoE Username, IP Address, MAC Address, Router Model, VLAN' },
        { k: 'Areas', label: 'Areas / zones', wide: true, help: 'Comma separated — suggested on the customer form and used to assign workers' },
        { k: 'PaymentMethods', label: 'Payment methods', wide: true, help: 'Comma separated — shown when a worker collects a payment' }
      ], 'Define how your subscriptions are organised. Packages themselves are on the Packages tab.');
    },
    billing: function (el) {
      el.innerHTML = '<div class="card" style="max-width:760px"><h3>Generate receipts</h3><div class="small muted" style="margin-bottom:12px">Creates the receipts due in a month for all active customers. Safe to run more than once — existing receipts are skipped.</div>' +
        '<div class="row-gap"><input type="month" id="b-month" value="' + thisMonth() + '" style="width:auto"><button class="btn primary" data-go>Generate</button></div></div>' +
        '<div class="card" style="max-width:760px"><h3>Automatic monthly billing</h3><form id="set-form"><label class="check"><input type="checkbox" name="AutoGenerate"' + (CORE.isTrue(S.settings.AutoGenerate) ? ' checked' : '') + '> Create receipts automatically on the 1st of every month</label>' +
        '<div class="small muted" style="margin:8px 0 12px">Needs the monthly trigger installed once in Apps Script (run <code>installMonthlyTrigger</code>, see README).</div><button class="btn">Save</button></form></div>';
      $('[data-go]').onclick = function () {
        var mk = $('#b-month').value;
        act('generateReceipts', { period: mk }).then(function (res) {
          return loadAll().then(function () { render(); showGenResult(res); });
        });
      };
      $('#set-form').onsubmit = function (e) {
        e.preventDefault();
        act('saveSettings', { settings: { AutoGenerate: $('[name=AutoGenerate]').checked ? 'TRUE' : 'FALSE' } }, 'Saved').then(function (s) { S.settings = s; });
      };
    },
    packages: function (el) {
      var counts = {}; S.customers.forEach(function (c) { if (c.Status === 'Active') counts[c.PlanID] = (counts[c.PlanID] || 0) + 1; });
      var types = {}; S.plans.forEach(function (p) { (types[p.Type || 'Other'] = types[p.Type || 'Other'] || []).push(p); });
      el.innerHTML = '<div class="toolbar"><span class="small muted">Packages are what customers subscribe to. Each can have a monthly and a yearly price.</span><span class="spacer"></span><button class="btn primary sm" data-new>' + icon('plus') + 'New package</button></div>' +
        (S.plans.length ? Object.keys(types).sort().map(function (t) {
          return '<div class="card"><h3>' + esc(t) + '</h3><div class="table-wrap"><table class="table"><thead><tr><th>Package</th><th>Speed</th><th class="right">Monthly</th><th class="right">Yearly</th><th class="right">Your cost</th><th class="right">Customers</th><th>Status</th></tr></thead><tbody>' +
            types[t].map(function (p) {
              var act2 = CORE.isTrue(p.Active) || str(p.Active) === '';
              return '<tr class="click" data-p="' + esc(p.PlanID) + '"><td><b>' + esc(p.Name) + '</b><div class="small muted">' + esc(p.PlanID + (p.Description ? ' · ' + p.Description : '')) + '</div></td><td>' + esc(p.Speed) + '</td><td class="right num">' + (num(p.MonthlyPrice) ? money(p.MonthlyPrice) : '—') + '</td><td class="right num">' + (num(p.YearlyPrice) ? money(p.YearlyPrice) : '—') + '</td><td class="right num">' + (num(p.MonthlyCost) ? money(p.MonthlyCost) : '<span class="muted">—</span>') + '</td><td class="right num">' + (counts[p.PlanID] || 0) + '</td><td>' + badge(act2 ? 'Active' : 'Inactive') + '</td></tr>';
            }).join('') + '</tbody></table></div></div>';
        }).join('') : '<div class="card empty">No packages yet. Add your first one.</div>');
      $('[data-new]').onclick = function () { planForm(null); };
      on(el, 'click', '[data-p]', function (e, t) { planForm(plan(t.getAttribute('data-p'))); });
    },
    users: function (el) {
      el.innerHTML = '<div class="toolbar"><span class="small muted">Admins see everything. Workers only see receipts (limited to their areas if you set any) and can mark them as paid.</span><span class="spacer"></span><button class="btn primary sm" data-new>' + icon('plus') + 'New user</button></div>' +
        '<div class="card" style="padding:0"><div class="table-wrap"><table class="table"><thead><tr><th>User</th><th>Role</th><th>Areas</th><th>Phone</th><th>Status</th></tr></thead><tbody>' +
        S.users.map(function (u) {
          return '<tr class="click" data-u="' + esc(u.Username) + '"><td><b>' + esc(u.FullName) + '</b><div class="small muted">@' + esc(u.Username) + '</div></td><td>' + (u.Role === 'admin' ? 'Admin' : 'Worker') + '</td><td>' + esc(u.Areas || (u.Role === 'admin' ? '—' : 'All areas')) + '</td><td>' + esc(u.Phone) + '</td><td>' + badge(u.Active ? 'Active' : 'Inactive') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
      $('[data-new]').onclick = function () { userForm(null); };
      on(el, 'click', '[data-u]', function (e, t) { userForm(S.users.filter(function (u) { return u.Username === t.getAttribute('data-u'); })[0]); });
    }
  };

  function planForm(p) {
    var isNew = !p; p = p || { Active: 'TRUE' };
    var types = CORE.list(S.settings.SubscriptionTypes);
    if (p.Type && types.indexOf(p.Type) < 0) types.push(p.Type);
    openModal({
      title: isNew ? 'New package' : 'Edit ' + p.Name,
      body: '<form id="plan-form" class="grid2">' +
        '<label class="field">Package name<input name="Name" value="' + esc(p.Name || '') + '" required placeholder="e.g. Home 100"></label>' +
        '<label class="field">Subscription type<select name="Type">' + opts(types, p.Type || types[0]) + '</select></label>' +
        '<label class="field">Speed<input name="Speed" value="' + esc(p.Speed || '') + '" placeholder="e.g. 100 Mbps"></label>' +
        '<label class="field">Description<input name="Description" value="' + esc(p.Description || '') + '" placeholder="e.g. Unlimited, static IP"></label>' +
        '<label class="field">Monthly price<input name="MonthlyPrice" inputmode="decimal" value="' + esc(p.MonthlyPrice || '') + '"></label>' +
        '<label class="field">Yearly price<input name="YearlyPrice" inputmode="decimal" value="' + esc(p.YearlyPrice || '') + '"></label>' +
        '<label class="field span2">Your cost per month (what you pay for this line)<input name="MonthlyCost" inputmode="decimal" placeholder="e.g. 12" value="' + esc(p.MonthlyCost || '') + '"><span class="small muted">Only admins see this. Used for profit and for what free customers cost you.</span></label>' +
        '<label class="check span2"><input type="checkbox" name="Active"' + (CORE.isTrue(p.Active) || str(p.Active) === '' ? ' checked' : '') + '> Available for new customers</label></form>',
      footer: (isNew ? '' : '<button class="btn danger sm" data-del>Delete</button><span class="spacer"></span>') + '<button class="btn" data-close2>Cancel</button><button class="btn primary" data-ok>Save</button>',
      mount: function (m) {
        $('[data-close2]', m).onclick = closeModal;
        $('[data-ok]', m).onclick = function () {
          var x = formData($('#plan-form', m)); x.PlanID = p.PlanID || ''; x.Active = x.Active ? 'TRUE' : 'FALSE';
          act('savePlan', { plan: x }, 'Package saved').then(function (res) { replaceIn(S.plans, 'PlanID', res); closeModal(); render(); });
        };
        var del = $('[data-del]', m);
        if (del) del.onclick = function () {
          act('deletePlan', { PlanID: p.PlanID }, 'Package deleted').then(function () { S.plans = S.plans.filter(function (x) { return x.PlanID !== p.PlanID; }); closeModal(); render(); });
        };
      }
    });
  }

  function userForm(u) {
    var isNew = !u; u = u || { Role: 'worker', Active: true };
    var areas = CORE.list(S.settings.Areas), mine = CORE.list(u.Areas);
    openModal({
      title: isNew ? 'New user' : 'Edit ' + u.FullName,
      body: '<form id="user-form" class="grid2">' +
        '<label class="field">Username<input name="Username" value="' + esc(u.Username || '') + '"' + (isNew ? '' : ' readonly') + ' autocapitalize="none" required></label>' +
        '<label class="field">Full name<input name="FullName" value="' + esc(u.FullName || '') + '" required></label>' +
        '<label class="field">Role<select name="Role">' + opts([{ v: 'worker', t: 'Worker — view, print & collect receipts' }, { v: 'admin', t: 'Admin — full access' }], u.Role) + '</select></label>' +
        '<label class="field">Phone<input name="Phone" value="' + esc(u.Phone || '') + '"></label>' +
        '<label class="field span2">Areas (workers only)<input name="Areas" value="' + esc(u.Areas || '') + '" placeholder="Empty = all areas. Comma separated.">' +
        (areas.length ? '<span class="chips" style="margin-top:6px">' + areas.map(function (a) { return '<button type="button" class="chip' + (mine.indexOf(a) >= 0 ? ' on' : '') + '" data-area="' + esc(a) + '">' + esc(a) + '</button>'; }).join('') + '</span>' : '') + '</label>' +
        '<label class="field span2">' + (isNew ? 'Password (min. 6)' : 'New password (leave empty to keep the current one)') + '<input name="NewPassword" type="password" autocomplete="new-password"' + (isNew ? ' required' : '') + '></label>' +
        '<label class="check span2"><input type="checkbox" name="Active"' + (u.Active ? ' checked' : '') + '> Active (can sign in)</label></form>',
      footer: '<button class="btn" data-close2>Cancel</button><button class="btn primary" data-ok>Save</button>',
      mount: function (m) {
        on(m, 'click', '[data-area]', function (e, b) {
          b.classList.toggle('on');
          $('[name=Areas]', m).value = $$('[data-area].on', m).map(function (x) { return x.getAttribute('data-area'); }).join(', ');
        });
        $('[data-close2]', m).onclick = closeModal;
        $('[data-ok]', m).onclick = function () {
          var x = formData($('#user-form', m));
          act('saveUser', { user: x, isNew: isNew }, 'User saved').then(function (res) { replaceIn(S.users, 'Username', res); closeModal(); render(); });
        };
      }
    });
  }

  /* ================= CSV ================= */
  function downloadCSV(name, head, rows) {
    var cell = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var csv = '﻿' + [head].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ================= start ================= */
  // errors from actions are already shown as a toast
  window.addEventListener('unhandledrejection', function (e) { e.preventDefault(); });

  function start() {
    if (!CFG.API_URL) {
      $('#app').innerHTML = '<div class="login-wrap"><div class="login-card"><h1>Not configured</h1><p class="muted">Set API_URL in config.js to your Google Apps Script web-app URL.</p></div></div>';
      return;
    }
    S.token = store.get('isp-token');
    try { S.user = JSON.parse(store.get('isp-user') || 'null'); } catch (e) { S.user = null; }
    if (!S.token) { S.user = null; return renderLogin(); }
    loadAll().then(render, function (e) { if (S.token) { S.user = null; renderLogin(e.message); } });
  }
  start();
})();
