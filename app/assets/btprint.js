/* Direct Bluetooth printing to 58 mm / 80 mm ESC/POS thermal printers (Web Bluetooth).
   Works in Chrome (Android, Windows, Mac) and Bluefy (iPhone/iPad). Not in Safari. */
var BTPrint = (function () {
  'use strict';
  // Service / characteristic pairs used by common BLE receipt printers.
  var SERVICES = [
    '000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ff00-0000-1000-8000-00805f9b34fb',
    '0000fff0-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb',
    '0000ae30-0000-1000-8000-00805f9b34fb', '0000ae00-0000-1000-8000-00805f9b34fb',
    '0000ff10-0000-1000-8000-00805f9b34fb', '0000ffb0-0000-1000-8000-00805f9b34fb',
    '0000fee7-0000-1000-8000-00805f9b34fb', '0000ffe5-0000-1000-8000-00805f9b34fb', '0000af30-0000-1000-8000-00805f9b34fb',
    '0000ab00-0000-1000-8000-00805f9b34fb', '0000eee0-0000-1000-8000-00805f9b34fb', '0000ff80-0000-1000-8000-00805f9b34fb'
  ];
  var device = null, chr = null;

  function supported() { return !!(navigator.bluetooth && navigator.bluetooth.requestDevice); }
  function name() { return device ? (device.name || 'Bluetooth printer') : (localStorage.getItem('bt-printer') || ''); }

  function stage(name) {
    return function (e) {
      var msg = e && (e.message || e.name) ? (e.message || e.name) : String(e);
      var err = new Error(name + ' (' + msg + ')'); err.stage = name; err.raw = msg; throw err;
    };
  }
  function writableIn(service) {
    return service.getCharacteristics().then(function (cs) {
      return cs.filter(function (c) { return c.properties.writeWithoutResponse || c.properties.write; })[0] || null;
    }, function () { return null; });
  }
  // Ask for each known printer service one by one (some browsers, like Bluefy, don't list services in bulk).
  function findWritable(server) {
    var i = 0;
    function tryKnown() {
      if (i >= SERVICES.length) return tryAll();
      var uuid = SERVICES[i++];
      return server.getPrimaryService(uuid).then(writableIn, function () { return null; })
        .then(function (c) { return c || tryKnown(); });
    }
    function tryAll() {
      return server.getPrimaryServices().then(function (list) {
        var j = 0;
        function next() {
          if (j >= list.length) throw new Error('no writable channel');
          return writableIn(list[j++]).then(function (c) { return c || next(); });
        }
        return next();
      });
    }
    return tryKnown();
  }

  function remembered() {
    if (device || !navigator.bluetooth.getDevices) return Promise.resolve(device);
    var saved = localStorage.getItem('bt-printer');
    return navigator.bluetooth.getDevices().then(function (list) {
      return list.filter(function (d) { return !saved || d.name === saved; })[0] || null;
    }, function () { return null; });
  }
  var showAll = false;
  function connect(pickNew) {
    if (!supported()) return Promise.reject(new Error('NO_BT'));
    if (chr && device && device.gatt && device.gatt.connected && !pickNew) return Promise.resolve(chr);
    // Open the printer list immediately, still inside the user's tap (Bluefy/Safari-engine browsers require this).
    var pick = (device && !pickNew) ? Promise.resolve(device)
      : navigator.bluetooth.requestDevice(showAll ? { acceptAllDevices: true, optionalServices: SERVICES } : {
          // Only list printers: devices offering a printer service, or with a typical printer name.
          filters: SERVICES.map(function (u) { return { services: [u] }; }).concat(
            ['P80', 'P58', 'Printer', 'PRINTER', 'MPT', 'BT', 'POS', 'RPP', 'MTP', 'XP-', 'Xprinter', 'PT-', 'HM-', 'GP-', 'Inner', 'MLP', 'QR', 'ZJ', 'JP', 'RONGTA', 'Bluetooth']
              .map(function (n) { return { namePrefix: n }; })),
          optionalServices: SERVICES
        }).catch(stage('Choosing the printer'));
    return pick.then(function (d) {
      device = d;
      try { localStorage.setItem('bt-printer', d.name || 'Bluetooth printer'); } catch (e) { }
      return (d.gatt.connected ? Promise.resolve(d.gatt) : d.gatt.connect()).catch(stage('Connecting to ' + (d.name || 'the printer')));
    }).then(function (server) {
      return findWritable(server).catch(stage('This printer doesn’t accept data from browsers'));
    }).then(function (c) { chr = c; return c; });
  }

  function writeChunk(part) {
    // Try the write styles printers accept, in order, and remember the one that works.
    var tries = [];
    if (chr.properties.writeWithoutResponse && chr.writeValueWithoutResponse) tries.push(function () { return chr.writeValueWithoutResponse(part); });
    if (chr.properties.write && chr.writeValueWithResponse) tries.push(function () { return chr.writeValueWithResponse(part); });
    if (chr.writeValue) tries.push(function () { return chr.writeValue(part); });
    if (chr.__how !== undefined) tries = [tries[chr.__how]].concat(tries.filter(function (_, k) { return k !== chr.__how; }));
    var k = 0;
    function attempt() {
      if (k >= tries.length) return Promise.reject(new Error('write failed'));
      var idx = k++;
      return tries[idx]().then(function () { if (chr.__how === undefined) chr.__how = idx; }, attempt);
    }
    return attempt();
  }
  function send(bytes) {
    var size = 20, off = 0;     // 20 bytes per packet works on every BLE printer
    function step() {
      if (off >= bytes.length) return Promise.resolve();
      var part = bytes.slice(off, off + size); off += size;
      return writeChunk(part).then(function () { return new Promise(function (r) { setTimeout(r, 20); }); }).then(step);
    }
    return step().catch(stage('Sending the receipt'));
  }

  /* ---------- ESC/POS receipt ---------- */
  function ascii(s) {
    return String(s === null || s === undefined ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\n]/g, '?');
  }
  function Builder(width) {
    var out = [], lines = [], st = { align: 'left', bold: false, big: false };
    var api = {
      raw: function () { for (var i = 0; i < arguments.length; i++) out.push(arguments[i]); return api; },
      text: function (s) { s = ascii(s); for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); return api; },
      line: function (s) { lines.push({ t: ascii(s || ''), align: st.align, bold: st.bold, big: st.big }); return api.text((s || '') + '\n'); },
      align: function (a) { st.align = a; return api.raw(0x1b, 0x61, a === 'center' ? 1 : a === 'right' ? 2 : 0); },
      bold: function (on) { st.bold = on; return api.raw(0x1b, 0x45, on ? 1 : 0); },
      big: function (on) { st.big = on; return api.raw(0x1d, 0x21, on ? 0x11 : 0); },
      tall: function (on) { st.big = on; return api.raw(0x1d, 0x21, on ? 0x01 : 0); },
      lines: function () { return lines; },
      rule: function () { return api.line(new Array(width + 1).join('-')); },
      wrap: function (s, w) {   // text wrapped at w characters (default: full width)
        w = w || width;
        ascii(s).split('\n').forEach(function (para) {
          var words = para.split(' '), cur = '';
          words.forEach(function (word) {
            if ((cur + ' ' + word).trim().length > w) { api.line(cur); cur = word; } else cur = (cur ? cur + ' ' : '') + word;
          });
          api.line(cur);
        });
        return api;
      },
      pair: function (l, r) {
        if (r === '' || r === undefined || r === null) return api;
        l = ascii(l); r = ascii(r);
        if (l.length + 1 + r.length <= width) return api.line(l + new Array(width - l.length - r.length + 1).join(' ') + r);
        api.line(l);
        return api.line(new Array(Math.max(0, width - r.length) + 1).join(' ') + r.slice(0, width));
      },
      bytes: function () { return new Uint8Array(out); }
    };
    return api;
  }

  function receiptBytes(r, s, fmt) {
    var width = parseInt(s.PrinterChars, 10) || (String(s.ReceiptSize) === 'thermal' ? 48 : 32);
    var b = Builder(width), paid = r.Status === 'Paid';
    b.raw(0x1b, 0x40);                                 // reset
    b.align('center').bold(true).big(true).wrap(s.CompanyName || '', Math.floor(width / 2)).big(false).bold(false);
    if (s.CompanyAddress) b.wrap(s.CompanyAddress);
    if (s.CompanyPhone) b.line('Tel: ' + s.CompanyPhone);
    b.align('left').rule().align('center').bold(true).line('RECEIPT').bold(false).align('left');
    b.pair('Receipt no.', r.ReceiptID).pair('Issued', fmt.date(r.CreatedAt)).line('');
    b.pair('Customer', r.CustomerName).pair('Customer ID', r.CustomerID).pair('Phone', r.Phone).pair('Area', r.Area).line('');
    b.pair('Package', r.PlanName).pair('Billing', r.Cycle).pair('Period', r.PeriodLabel);
    b.rule().bold(true).tall(true).pair('AMOUNT', fmt.money(r.Amount)).tall(false).bold(false);
    if (paid && Number(r.AmountPaid) !== Number(r.Amount)) b.pair('Paid', fmt.money(r.AmountPaid));
    b.rule();
    if (paid) b.pair('Paid on', fmt.dateTime(r.PaidAt)).pair('Method', r.Method).pair('Collected by', r.CollectedByName);
    b.align('center').bold(true).big(true).line(paid ? 'PAID' : r.Status === 'Void' ? 'VOID' : 'UNPAID').big(false).bold(false);
    if (s.ReceiptFooter) b.line('').wrap(s.ReceiptFooter);
    b.align('left').line('').line('').line('').line('');
    return fmt.asLines ? b.lines() : b.bytes();
  }

  /* ---------- iPhone/iPad Safari: hand the receipt to the free "Mobile Print Util" app ---------- */
  function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;'); }
  function receiptHTML(r, s, fmt) {
    var lines = receiptBytes(r, s, { money: fmt.money, date: fmt.date, dateTime: fmt.dateTime, asLines: true });
    var body = lines.map(function (l) {
      var t = esc(l.t) || '&nbsp;';
      if (l.bold) t = '<b>' + t + '</b>';
      if (l.big) t = '<span style="font-size:150%">' + t + '</span>';
      return l.align === 'center' ? '<div style="text-align:center">' + t + '</div>' : '<div>' + t + '</div>';
    }).join('');
    return '<span style="font-family:Courier,monospace;font-size:medium;">' + body + '<br><br></span>';
  }
  function isIOS() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  }
  function appLink(r, s, fmt) {
    var html = receiptHTML(r, s, fmt);
    var b64 = btoa(unescape(encodeURIComponent(html)));
    return 'com.samathosoft.webprint://#deb64#' + b64;
  }
  function printViaApp(r, s, fmt) { window.location.href = appLink(r, s, fmt); }

  function printReceipt(r, s, fmt, pickNew) {
    var conn = connect(pickNew), data = receiptBytes(r, s, fmt);
    return conn.then(function () { return send(data); }).catch(function (e) {
      // One retry with a fresh connection if the link dropped between prints.
      if (e && e.stage && /Sending|Connecting/.test(e.stage) && device) {
        chr = null;
        return connect(false).then(function () { return send(data); });
      }
      throw e;
    });
  }

  function connected() { return !!(chr && device && device.gatt && device.gatt.connected); }
  function testBytes() {
    var b = Builder(32);
    b.raw(0x1b, 0x40).align('center').bold(true).line('PRINTER CONNECTED').bold(false)
      .line(new Date().toLocaleString()).line('').line('').line('');
    return b.bytes();
  }
  /** Open the device list, connect to the chosen device and check that it accepts print data. */
  function find(all) {
    showAll = !!all;
    var prev = device, prevName = null; device = null; chr = null;
    try { prevName = localStorage.getItem('bt-printer'); } catch (e) { }
    return connect(true).then(function () { return send(testBytes()); }).then(function () { return name(); }, function (e) {
      if (device && device.gatt && device.gatt.connected) try { device.gatt.disconnect(); } catch (x) { }
      device = prev; chr = null;
      try { prevName ? localStorage.setItem('bt-printer', prevName) : localStorage.removeItem('bt-printer'); } catch (x) { }
      throw e;
    });
  }
  function test() { return connect(false).then(function () { return send(testBytes()); }); }
  function disconnect() {
    try { if (device && device.gatt.connected) device.gatt.disconnect(); } catch (e) { }
    device = null; chr = null;
    try { localStorage.removeItem('bt-printer'); } catch (e) { }
  }
  /** Reconnect without the device list to a printer allowed before (Chrome; Bluefy with "background connections" on). */
  function reconnect() {
    return remembered().then(function (d) {
      if (!d) return false;
      device = d;
      return d.gatt.connect().then(findWritable).then(function (c) { chr = c; return true; }, function () { return false; });
    }, function () { return false; });
  }

  return { find: find, test: test, disconnect: disconnect, reconnect: reconnect, connected: connected, showAll: function (v) { showAll = !!v; }, isIOS: isIOS, printViaApp: printViaApp, appLink: appLink, supported: supported, connect: function (n) { return connect(n); }, printReceipt: printReceipt, name: name, receiptBytes: receiptBytes,
    forget: function () { device = null; chr = null; try { localStorage.removeItem('bt-printer'); } catch (e) { } } };
})();
