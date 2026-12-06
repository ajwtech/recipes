/**
 * Kitchen Live bridge for a household plan sheet.
 * Paste into the sheet's Extensions > Apps Script, run setKey once, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * The page sends the key with every call. Anyone with the web app address AND the key
 * can read the plan tabs and tick the checkbox columns below. Nothing else.
 * Spec: https://ajwtech.github.io/recipes/agents/#kitchen
 *
 * Optional ElevenLabs reply voices. The page never holds an ElevenLabs key: it asks this script, with the
 * same kitchen key, and this script calls ElevenLabs. Add these in Project Settings > Script Properties:
 *   ELEVENLABS_API_KEY        your ElevenLabs API key (turns the voices on)
 *   ELEVENLABS_VOICE_<NAME>   a voice ID per person, NAME in capitals as it appears in the sheet, e.g. ELEVENLABS_VOICE_SAM
 *                             (people without one get a stock voice)
 *   TTS_DAILY_CHARS           optional daily limit in characters, default 4000 (about 4 minutes of speech)
 * After pasting a new version of this file, use Deploy > Manage deployments > Edit > New version, so the address stays the same.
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
  var props = PropertiesService.getScriptProperties();
  return out_({ ok: true, tabs: tabs, at: new Date().toISOString(), tts: !!props.getProperty('ELEVENLABS_API_KEY') });
}

// ---------- ElevenLabs speech, for this household's page only ----------
var TTS_STOCK = ['pNInz6obpgDQGcFmaJgB', '21m00Tcm4TlvDq8ikWAM'];
function tts_(p) {
  var props = PropertiesService.getScriptProperties();
  var api = props.getProperty('ELEVENLABS_API_KEY');
  if (!api) return out_({ ok: false, error: 'tts_off', message: 'No ElevenLabs key in the script properties' });
  var text = String(p.text || '').replace(/\s+/g, ' ').trim();
  if (!text) return out_({ ok: false, error: 'empty' });
  if (text.length > 600) return out_({ ok: false, error: 'too_long', message: 'Text over 600 characters' });
  var who = String(p.who || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  var voice = props.getProperty('ELEVENLABS_VOICE_' + who);
  if (!voice) voice = TTS_STOCK[(Number(p.idx) || 0) % TTS_STOCK.length];
  if (!/^[A-Za-z0-9]{10,40}$/.test(voice)) return out_({ ok: false, error: 'bad_voice', message: 'Check the voice ID for ' + who });
  // repeated phrases come from the cache and cost nothing
  var ck = 'tts:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, voice + '|' + text)).slice(0, 40);
  var cache = CacheService.getScriptCache(), hit = cache.get(ck);
  if (hit) return out_({ ok: true, type: 'audio/mpeg', audio: hit, cached: true });
  // daily character limit, counted before the call
  var cap = Number(props.getProperty('TTS_DAILY_CHARS') || 4000);
  var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return out_({ ok: false, error: 'busy' });
  try {
    var used = props.getProperty('TTS_USED') || '';
    var n = used.indexOf(day + ':') === 0 ? Number(used.split(':')[1]) : 0;
    if (n + text.length > cap) return out_({ ok: false, error: 'tts_cap', message: 'Daily voice limit reached' });
    props.setProperty('TTS_USED', day + ':' + (n + text.length));
  } finally { lock.releaseLock(); }
  var r = UrlFetchApp.fetch('https://api.elevenlabs.io/v1/text-to-speech/' + voice + '?output_format=mp3_22050_32', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'xi-api-key': api, accept: 'audio/mpeg' },
    payload: JSON.stringify({ text: text, model_id: props.getProperty('ELEVENLABS_MODEL') || 'eleven_flash_v2_5' })
  });
  if (r.getResponseCode() !== 200) return out_({ ok: false, error: 'tts_http', message: 'ElevenLabs answered ' + r.getResponseCode() });
  var b64 = Utilities.base64Encode(r.getContent());
  if (b64.length < 90000) cache.put(ck, b64, 21600);
  return out_({ ok: true, type: 'audio/mpeg', audio: b64 });
}

function doPost(e) {
  var p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad_json' }); }
  var bad = keyOk_(p.key);
  if (bad) return out_({ ok: false, error: bad });
  if (p.action === 'tts') return tts_(p);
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
