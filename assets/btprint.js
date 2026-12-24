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
    '0000ff10-0000-1000-8000-00805f9b34fb', '0000ffb0-0000-1000-8000-00805f9b34fb'
  ];
  var device = null, chr = null;

  function supported() { return !!(navigator.bluetooth && navigator.bluetooth.requestDevice); }
  function name() { return device ? (device.name || 'Bluetooth printer') : (localStorage.getItem('bt-printer') || ''); }

  function findWritable(server) {
    return server.getPrimaryServices().then(function (services) {
      var i = 0;
      function next() {
        if (i >= services.length) throw new Error('This printer has no writable channel the app can use.');
        var s = services[i++];
        return s.getCharacteristics().then(function (cs) {
          var c = cs.filter(function (c) { return c.properties.writeWithoutResponse || c.properties.write; })[0];
          return c || next();
        }, next);
      }
      return next();
    });
  }

  function remembered() {
    if (device || !navigator.bluetooth.getDevices) return Promise.resolve(device);
    var saved = localStorage.getItem('bt-printer');
    return navigator.bluetooth.getDevices().then(function (list) {
      return list.filter(function (d) { return !saved || d.name === saved; })[0] || null;
    }, function () { return null; });
  }
  function connect(pickNew) {
    if (!supported()) return Promise.reject(new Error('NO_BT'));
    if (chr && device && device.gatt.connected && !pickNew) return Promise.resolve(chr);
    var pick = remembered().then(function (d) {
      return (!d || pickNew) ? navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES }) : d;
    });
    return pick.then(function (d) {
      device = d;
      try { localStorage.setItem('bt-printer', d.name || 'Bluetooth printer'); } catch (e) { }
      return d.gatt.connected ? d.gatt : d.gatt.connect();
    }).then(findWritable).then(function (c) { chr = c; return c; });
  }

  function send(bytes) {
    var size = chr.properties.write ? 180 : 20, off = 0;
    function step() {
      if (off >= bytes.length) return Promise.resolve();
      var part = bytes.slice(off, off + size); off += size;
      var p = chr.properties.write && chr.writeValueWithResponse ? chr.writeValueWithResponse(part)
        : chr.writeValueWithoutResponse ? chr.writeValueWithoutResponse(part) : chr.writeValue(part);
      return p.then(function () { return new Promise(function (r) { setTimeout(r, chr.properties.write ? 5 : 25); }); }).then(step);
    }
    return step();
  }

  /* ---------- ESC/POS receipt ---------- */
  function ascii(s) {
    return String(s === null || s === undefined ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\n]/g, '?');
  }
  function Builder(width) {
    var out = [];
    var api = {
      raw: function () { for (var i = 0; i < arguments.length; i++) out.push(arguments[i]); return api; },
      text: function (s) { s = ascii(s); for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); return api; },
      line: function (s) { return api.text((s || '') + '\n'); },
      align: function (a) { return api.raw(0x1b, 0x61, a === 'center' ? 1 : a === 'right' ? 2 : 0); },
      bold: function (on) { return api.raw(0x1b, 0x45, on ? 1 : 0); },
      big: function (on) { return api.raw(0x1d, 0x21, on ? 0x11 : 0); },
      tall: function (on) { return api.raw(0x1d, 0x21, on ? 0x01 : 0); },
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
    return b.bytes();
  }

  function printReceipt(r, s, fmt, pickNew) {
    return connect(pickNew).then(function () { return send(receiptBytes(r, s, fmt)); });
  }

  return { supported: supported, connect: function (n) { return connect(n); }, printReceipt: printReceipt, name: name, receiptBytes: receiptBytes,
    forget: function () { device = null; chr = null; try { localStorage.removeItem('bt-printer'); } catch (e) { } } };
})();
