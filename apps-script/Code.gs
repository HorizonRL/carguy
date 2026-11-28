/**
 * CarGuy ⇄ Google Sheets connector  (v4)
 *
 * Paste this whole file into  Extensions → Apps Script  of your spreadsheet,
 * then  Deploy → New deployment → Web app
 *   Execute as:      Me
 *   Who has access:  Anyone
 * and paste the /exec URL into CarGuy → Google Sheets.
 *
 * Updating from an older version: paste the new code, save, then
 * Deploy → Manage deployments → ✏️ edit → Version: New version → Deploy  (the URL stays the same).
 *
 * Protection (automatic since v4): the first CarGuy that connects "pairs" with this script —
 * the script generates a random secret, stores it as the TOKEN script property and hands it to
 * that CarGuy once. From then on every request without that token is rejected, and further
 * pairing attempts are refused. To re-pair (e.g. after a reset), delete the TOKEN property in
 * Project Settings → Script properties. You can also set TOKEN yourself and enter it in CarGuy.
 *
 * Works with an empty tab (headers are created) or with an existing tab that
 * already holds data — columns are matched by header name (see aliases), missing
 * columns are appended, and rows without an ID get one.
 */

var VERSION = 4;

var SCHEMAS = {
  fills: {
    headers: ['ID', 'Date', 'Km Since Last', 'Liters', 'Total Price', 'Price / L', 'Full Tank', 'Missed Previous', 'Odometer', 'Station', 'Note', 'Updated At'],
    fields: ['id', 'date', 'km', 'liters', 'totalPrice', 'pricePerLiter', 'fullTank', 'missedPrevious', 'odometer', 'station', 'note', 'updatedAt'],
    numbers: ['km', 'liters', 'totalPrice', 'pricePerLiter', 'odometer'],
    checkboxes: ['fullTank', 'missedPrevious'],
    aliases: {
      id: ['id', 'uuid', 'key'],
      date: ['date', 'day', 'refuel date', 'fill date', 'תאריך'],
      km: ['km since last', 'km', 'kms', 'distance', 'trip', 'km since last refuel', 'kilometers', 'mileage', 'mileage (since last refueling)', 'ק"מ', 'קמ'],
      liters: ['liters', 'litres', 'liter', 'l', 'fuel', 'fuel (in liter)', 'total fueled', 'volume', 'ליטרים', 'ליטר'],
      totalPrice: ['total price', 'price', 'cost', 'total', 'amount', 'paid', 'מחיר', 'סכום'],
      pricePerLiter: ['price / l', 'price/l', 'price per liter', 'ppl', 'unit price'],
      fullTank: ['full tank', 'full', 'filled to full', 'מלא'],
      missedPrevious: ['missed previous', 'missed'],
      odometer: ['odometer', 'odo', 'קילומטראז'],
      station: ['station', 'gas station', 'location', 'תחנה'],
      note: ['note', 'notes', 'comment', 'comments', 'הערה', 'הערות'],
      updatedAt: ['updated at', 'updated', 'modified']
    },
    required: ['date', 'liters']
  },
  expenses: {
    headers: ['ID', 'Date', 'Category', 'Title', 'Amount', 'Recurrence', 'End Date', 'Odometer', 'Vendor', 'Note', 'Updated At'],
    fields: ['id', 'date', 'category', 'title', 'amount', 'recurrence', 'endDate', 'odometer', 'vendor', 'note', 'updatedAt'],
    numbers: ['amount', 'odometer'],
    checkboxes: [],
    aliases: {
      id: ['id'], date: ['date', 'תאריך'], category: ['category', 'type', 'קטגוריה'], title: ['title', 'description', 'name', 'תיאור'],
      amount: ['amount', 'price', 'cost', 'total', 'סכום', 'מחיר'], recurrence: ['recurrence', 'repeat', 'frequency'],
      endDate: ['end date', 'until'], odometer: ['odometer', 'odo'], vendor: ['vendor', 'garage', 'provider', 'company', 'מוסך'],
      note: ['note', 'notes', 'הערה'], updatedAt: ['updated at', 'updated']
    },
    required: ['date', 'amount']
  }
};

function doGet(e) { return handle_(e && e.parameter ? e.parameter : {}); }

function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: 'Bad JSON' }); }
  return handle_(body);
}

function handle_(p) {
  try {
    if (p.action === 'pair') return withLock_(function () { return pair_(p); });
    var expected = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (expected && String(p.token || '') !== expected) return json_({ ok: false, error: 'Invalid token' });
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var schema = SCHEMAS[p.kind || 'fills'];
    if (!schema) return json_({ ok: false, error: 'Unknown kind: ' + p.kind });
    switch (p.action) {
      case 'ping':
        return json_({ ok: true, version: VERSION, spreadsheet: ss.getName(),
          tabs: ss.getSheets().map(function (s) { return s.getName(); }) });
      case 'list':
        return json_({ ok: true, rows: list_(sheet_(ss, p.tab, schema), schema) });
      case 'upsert':
        return withLock_(function () { return json_({ ok: true, written: upsert_(sheet_(ss, p.tab, schema), schema, p.rows || []) }); });
      case 'delete':
        return withLock_(function () { return json_({ ok: true, deleted: remove_(sheet_(ss, p.tab, schema), schema, p.ids || []) }); });
      default:
        return json_({ ok: false, error: 'Unknown action: ' + p.action });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/** Trust-on-first-use pairing: hand out a fresh random token once, then lock. */
function pair_(p) {
  var props = PropertiesService.getScriptProperties();
  var expected = props.getProperty('TOKEN');
  if (!expected) {
    var seed = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + new Date().getTime();
    var token = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed)).replace(/=+$/, '');
    props.setProperty('TOKEN', token);
    return json_({ ok: true, paired: 'new', token: token });
  }
  if (String(p.token || '') === expected) return json_({ ok: true, paired: 'already' });
  return json_({ ok: false, error: 'This connector is already locked to another CarGuy. To re-pair, delete the TOKEN script property.' });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function norm_(s) { return String(s || '').toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim(); }

/** Returns the tab, creating + formatting it when needed. */
function sheet_(ss, name, schema) {
  if (!name) throw new Error('Missing tab name');
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0 || sh.getLastColumn() === 0) {
    var n = schema.headers.length;
    sh.getRange(1, 1, 1, n).setValues([schema.headers])
      .setFontWeight('bold').setBackground('#111318').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(2, 2, sh.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');
    schema.checkboxes.forEach(function (f) {
      var col = schema.fields.indexOf(f) + 1;
      sh.getRange(2, col, sh.getMaxRows() - 1, 1).insertCheckboxes();
    });
  }
  return sh;
}

/** field -> column index (0-based); appends missing columns. */
function columns_(sh, schema) {
  var lastCol = Math.max(1, sh.getLastColumn());
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(norm_);
  var map = {};
  var used = {};
  schema.fields.forEach(function (f) {
    var names = schema.aliases[f] || [f];
    for (var i = 0; i < header.length; i++) {
      if (!used[i] && names.indexOf(header[i]) !== -1) { map[f] = i; used[i] = true; break; }
    }
  });
  var add = [];
  schema.fields.forEach(function (f, idx) {
    if (map[f] === undefined) { map[f] = header.length + add.length; add.push(schema.headers[idx]); }
  });
  if (add.length) sh.getRange(1, header.length + 1, 1, add.length).setValues([add]).setFontWeight('bold');
  return map;
}

function toNum_(v) {
  if (typeof v === 'number') return v;
  var s = String(v || '').replace(/[^0-9.,\-]/g, '');
  if (s.indexOf(',') !== -1 && s.indexOf('.') === -1) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  var n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function toBool_(v, dflt) {
  if (v === '' || v === null || v === undefined) return dflt;
  if (typeof v === 'boolean') return v;
  var s = norm_(v);
  return ['true', 'yes', 'y', '1', 'full', 'v', '✓', 'כן'].indexOf(s) !== -1;
}

function toDate_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var m = s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/); // dd/mm/yyyy
  if (m) {
    var y = m[3].length === 2 ? '20' + m[3] : m[3];
    return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  var d = new Date(s);
  return isNaN(d.getTime()) ? '' : Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}

function list_(sh, schema) {
  var map = columns_(sh, schema);
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  var width = sh.getLastColumn();
  var values = sh.getRange(2, 1, lastRow - 1, width).getValues();
  var tz = sh.getParent().getSpreadsheetTimeZone();
  var rows = [];
  var idWrites = false;
  values.forEach(function (r) {
    var empty = schema.required.every(function (f) { return r[map[f]] === '' || r[map[f]] === null; });
    if (empty) return;
    if (!r[map.id]) { r[map.id] = Utilities.getUuid(); idWrites = true; }
    var o = {};
    schema.fields.forEach(function (f) {
      var v = r[map[f]];
      if (f === 'date' || f === 'endDate') o[f] = v === '' ? '' : toDate_(v, tz);
      else if (schema.numbers.indexOf(f) !== -1 || f === 'updatedAt') o[f] = toNum_(v);
      else if (schema.checkboxes.indexOf(f) !== -1) o[f] = toBool_(v, f === 'fullTank');
      else o[f] = String(v === null || v === undefined ? '' : v);
    });
    if (schema === SCHEMAS.fills && !o.totalPrice && o.pricePerLiter) o.totalPrice = o.pricePerLiter * o.liters;
    rows.push(o);
  });
  if (idWrites) {
    var ids = values.map(function (r) { return [r[map.id]]; });
    sh.getRange(2, map.id + 1, ids.length, 1).setValues(ids);
  }
  return rows;
}

function rowFor_(o, schema, map, width, existing) {
  var r = existing ? existing.slice() : new Array(width).fill('');
  if (schema === SCHEMAS.fills) {
    o.pricePerLiter = o.liters ? Math.round((o.totalPrice / o.liters) * 1000) / 1000 : 0;
  }
  schema.fields.forEach(function (f) {
    var v = o[f];
    if (f === 'updatedAt') v = v || Date.now();
    if (schema.checkboxes.indexOf(f) !== -1) v = !!v;
    else if (v === undefined || v === null) v = '';
    r[map[f]] = v;
  });
  return r;
}

function upsert_(sh, schema, rows) {
  var map = columns_(sh, schema);
  var width = sh.getLastColumn();
  var lastRow = sh.getLastRow();
  var data = lastRow > 1 ? sh.getRange(2, 1, lastRow - 1, width).getValues() : [];
  var index = {};
  data.forEach(function (r, i) { if (r[map.id]) index[String(r[map.id])] = i; });
  var appended = [];
  rows.forEach(function (o) {
    var i = index[o.id];
    if (i !== undefined) data[i] = rowFor_(o, schema, map, width, data[i]);
    else appended.push(rowFor_(o, schema, map, width));
  });
  if (data.length) sh.getRange(2, 1, data.length, width).setValues(data);
  if (appended.length) sh.getRange(lastRow + 1, 1, appended.length, width).setValues(appended);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, width).sort({ column: map.date + 1, ascending: true });
  return rows.length;
}

function remove_(sh, schema, ids) {
  var map = columns_(sh, schema);
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return 0;
  var col = sh.getRange(2, map.id + 1, lastRow - 1, 1).getValues();
  var n = 0;
  for (var i = col.length - 1; i >= 0; i--) {
    if (ids.indexOf(String(col[i][0])) !== -1) { sh.deleteRow(i + 2); n++; }
  }
  return n;
}
