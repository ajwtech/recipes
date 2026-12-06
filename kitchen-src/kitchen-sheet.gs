/**
 * Kitchen Live bridge for a household plan sheet.
 * Paste into the sheet's Extensions > Apps Script, run setKey once, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * The page sends the key with every call. Anyone with the web app address AND the key
 * can read the plan tabs and tick the checkbox columns below. Nothing else.
 * Spec: https://ajwtech.github.io/recipes/agents/#kitchen
 */
var TABS = ['Dinners', 'Prep day', 'Groceries', 'Orders', 'Inventory', 'How to use'];
// The only columns the page may change. Everything else is read-only to it.
var WRITABLE = {
  'Dinners': ['Cooked', 'Cooked by', 'Notes'],
  'Prep day': ['Done', 'Done by'],
  'Groceries': ['Got it', 'Got by'],
  'Orders': ['Checked out', 'Checked out by']
};

// Optional: fill these in so setKey also logs a ready-made link for the page.
// KITCHEN_URL is this script's web app address (ends in /exec), from Deploy > Manage deployments.
// KITCHEN_NAMES is the first names to tick with, comma-separated, e.g. 'Sam, Alex'.
var KITCHEN_PAGE = 'https://ajwtech.github.io/recipes/kitchen/';
var KITCHEN_URL = '';
var KITCHEN_NAMES = '';

/** Run once from the editor. It makes a key and shows it in the log (View > Logs). */
function setKey() {
  var key = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('KITCHEN_KEY', key);
  Logger.log('Your kitchen key: ' + key);
  if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(KITCHEN_URL)) {
    var names = KITCHEN_NAMES.split(',').map(function (s) { return s.trim(); }).filter(String).slice(0, 6);
    var cfg = JSON.stringify({ url: KITCHEN_URL, key: key, names: names });
    var code = Utilities.base64EncodeWebSafe(cfg, Utilities.Charset.UTF_8).replace(/=+$/, '');
    Logger.log('Open this link on each phone to connect it (keep it private): ' + KITCHEN_PAGE + '#k=' + code);
  }
  return key;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function keyOk_(k) {
  var want = PropertiesService.getScriptProperties().getProperty('KITCHEN_KEY');
  if (!want) return 'no_key';
  return String(k || '') === want ? '' : 'bad_key';
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var bad = keyOk_(p.key);
  if (bad) return out_({ ok: false, error: bad });
  var ss = SpreadsheetApp.getActiveSpreadsheet(), tabs = {};
  TABS.forEach(function (n) {
    var sh = ss.getSheetByName(n);
    tabs[n] = sh ? sh.getDataRange().getDisplayValues() : [];
  });
  return out_({ ok: true, tabs: tabs, at: new Date().toISOString() });
}

function doPost(e) {
  var p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad_json' }); }
  var bad = keyOk_(p.key);
  if (bad) return out_({ ok: false, error: bad });
  if (p.action !== 'write') return out_({ ok: false, error: 'bad_action' });
  var allow = WRITABLE[p.tab];
  if (!allow) return out_({ ok: false, error: 'bad_tab' });
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(p.tab);
  if (!sh) return out_({ ok: false, error: 'bad_tab' });
  var row = Number(p.row);
  if (!(row >= 2 && row <= sh.getLastRow())) return out_({ ok: false, error: 'bad_row' });
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) return out_({ ok: false, error: 'busy', message: 'The sheet is busy. Try again.' });
  try {
    var width = sh.getLastColumn();
    var head = sh.getRange(1, 1, 1, width).getDisplayValues()[0];
    var cur = sh.getRange(row, 1, 1, width).getDisplayValues()[0];
    var checks = p.check || [];
    for (var i = 0; i < checks.length; i++) {
      if (String(cur[checks[i][0]] || '') !== String(checks[i][1])) return out_({ ok: false, error: 'moved' });
    }
    var edits = p.edits || [];
    for (var j = 0; j < edits.length; j++) {
      var col = Number(edits[j][0]);
      if (!(col >= 0 && col < width) || allow.indexOf(head[col]) < 0) return out_({ ok: false, error: 'not_allowed' });
    }
    edits.forEach(function (ed) {
      var v = ed[1];
      if (v === true || v === false) {
        sh.getRange(row, Number(ed[0]) + 1).setValue(v);
      } else {
        var t = String(v == null ? '' : v).slice(0, 500);
        if (/^[=+\-@]/.test(t)) t = "'" + t;
        sh.getRange(row, Number(ed[0]) + 1).setValue(t);
      }
    });
    return out_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
