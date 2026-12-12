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
 *
 * Optional Chef, the household's AI. The page never holds an AI key either. Add these Script Properties:
 *   AI_PROVIDER        which AI service to call. Supported now: anthropic. (More can be added in CHEF_PROVIDERS below.)
 *   AI_API_KEY         your API key for that provider (turns Chef on)
 *   AI_MODEL           optional model name. Default for anthropic: claude-opus-5-5. claude-haiku-5-5 is faster and costs far less.
 *   AI_CACHE_TTL       optional: 1h keeps the cached prompt for an hour instead of 5 minutes (costs more to write, less when you talk on and off)
 *   AI_DAILY_CALLS     optional daily limit on Chef calls, default 150
 *   AI_DAILY_UNITS     optional daily limit in input-token equivalents, default 400000 (output counts 5x, cache reads 0.1x)
 *   AI_HISTORY_TURNS   optional: how many recent log lines Chef reads first, default 40
 *   AI_ADDRESS_MODEL   optional model for the "was that said to Chef?" check, default claude-haiku-5-5
 *   AI_DAILY_ADDRESS   optional daily limit on those checks, default 300
 * The "was that said to Chef?" check runs only in the few seconds after Chef answers, when someone may follow up
 * without the wake word. The phone sends that line and the last few turns; nothing from it is saved in the sheet.
 * Chef keeps one shared conversation for the household in a tab named Conversation, created on first use: who spoke,
 * from which phone, what was said and what Chef answered. It holds your transcripts, so keep the sheet private.
 * "Hey Kitchen" commands get a short line there too; it is also how two phones that heard the same command agree
 * which one acts.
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
  var wake = null;
  try { wake = JSON.parse(props.getProperty('WAKE_WORDS') || 'null'); } catch (err) { wake = null; }
  return out_({ ok: true, tabs: tabs, at: new Date().toISOString(), tts: !!props.getProperty('ELEVENLABS_API_KEY'),
    chef: !!props.getProperty('AI_API_KEY'), wake: wake });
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
  if (p.action === 'chat') return chat_(p);
  if (p.action === 'log') return log_(p);
  if (p.action === 'setWake') return setWake_(p);
  if (p.action === 'addressed') return addressed_(p);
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

// ---------- wake words, shared by both phones ----------
function setWake_(p) {
  var w = p.words || {}, clean = {}, n = 0;
  for (var k in w) {
    if (n++ > 8) break;
    var name = String(k).slice(0, 24), word = String(w[k] || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (name && word) clean[name] = word;
  }
  PropertiesService.getScriptProperties().setProperty('WAKE_WORDS', JSON.stringify(clean));
  return out_({ ok: true, wake: clean });
}

// ---------- the shared conversation log ----------
var CONV = 'Conversation';
var CONV_HEAD = ['Time', 'Speaker', 'Device', 'Channel', 'Said', 'Reply', 'Actions', 'Tokens'];
function convSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(CONV);
  if (!sh) {
    sh = ss.insertSheet(CONV);
    sh.getRange(1, 1, 1, CONV_HEAD.length).setValues([CONV_HEAD]).setFontWeight('bold');
    sh.getRange('A:H').setNumberFormat('@');
    sh.setFrozenRows(1);
    sh.setColumnWidth(5, 360); sh.setColumnWidth(6, 420);
  }
  return sh;
}
function cell_(v, max) {
  var t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 1000);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}
function stamp_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'); }
function append_(row) { convSheet_().appendRow(row.map(function (v, i) { return cell_(v, i === 5 ? 1500 : 1000); })); }

// Two phones hear the same words. The first to claim a command within a few seconds acts; the other stays quiet.
function claim_(kind, sig, device, secs) {
  var cache = CacheService.getScriptCache();
  var ck = kind + ':' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sig)).slice(0, 32);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return true;
  try {
    var had = cache.get(ck);
    if (had && had !== device) return false;
    cache.put(ck, device, secs);
    return true;
  } finally { lock.releaseLock(); }
}
function normSaid_(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }

function log_(p) {
  var device = String(p.device || '').slice(0, 40), act = String(p.act || '').slice(0, 80);
  if (!act) return out_({ ok: false, error: 'empty' });
  var first = claim_('k', act, device, 8);
  if (first) append_([stamp_(), p.who || 'unknown', device, 'kitchen', p.said, '', act, '']);
  return out_({ ok: true, first: first });
}

// ---------- Chef ----------
var CHEF_SYSTEM = [
  'You are Chef, the AI helper built into Kitchen Live, a household meal-prep page. Someone in the household is talking to you',
  'hands-free on their phone while they shop, prep or cook. Your reply is read aloud by a speech voice, then shown on screen.',
  '',
  'How to answer:',
  '- Talk like a calm, capable friend in the kitchen. One to three short sentences unless they ask for more.',
  '- Plain spoken sentences only: no lists, headings, markdown, emoji or links. Spell out what a voice should say.',
  '- Give amounts in grams first, with a kitchen volume after when it helps ("about 225 grams, roughly a cup").',
  '- Food safety matters: give safe internal temperatures and holding times when raw meat, poultry or leftovers come up.',
  '- If you are not sure, say so briefly rather than guessing.',
  '- You cannot buy, order, message anyone or change the plan beyond what the kitchen tool does. Say so if asked.',
  '- Offer only what you can actually do: answer from what you are given, or run a kitchen command from the list below.',
  '  Never offer to open an app, their phone\'s calendar, a website, or to send or look anything up elsewhere.',
  '  "Go to the calendar" means this page\'s own week view, nothing more.',
  '',
  'What you know:',
  '- The household shares one conversation with you across their phones. The log you are given has every recent line,',
  '  marked with who said it, from which phone, and whether it went to Chef or to Kitchen (the free voice commands).',
  '  Use it: if one person asked something a minute ago, the other may be following up. Do not repeat answers already given.',
  '- After the log comes what the page shows right now: the mode, the screen, this week\'s dinners and the current step.',
  '  It can also list the dinner dates on the household menu (the calendar and the mirror use these; where they differ',
  '  from older dates, go by the menu) and a proposed batch that is not approved yet. Say plainly that a proposed batch',
  '  is only proposed: nothing is bought or prepped for it until someone approves it.',
  '',
  'The kitchen tool:',
  '- It runs the page\'s own voice commands on the phone that asked, exactly as if they had said "Hey Kitchen" and the command.',
  '- Use it when they ask you to move around, read, tick off or time something. Say what you are doing in your reply,',
  '  because the reply is spoken first and the command runs right after.',
  '- Commands it understands (use these exact words): next step; back; step 4; repeat; mark it done; undo;',
  '  set a timer for 10 minutes; stop the timer; how long is left; go to the pantry; go to the prep counter; go to the stove;',
  '  go to the fridge; go to the calendar; go to the board; go to the table; what\'s left to unpack; what\'s for Wednesday;',
  '  prep day; cook Tuesday.',
  '- "mark it done" ticks off what is on screen: the prep step, the dinner in the cook view (marks it cooked), or the meat',
  '  moved to the fridge. To mark another night\'s dinner cooked, run "cook Friday" and then "mark it done".',
  '- Only call it when they asked for that action. Never mark something done unless they said it is done.',
  '- If a command you need is not in the list, tell them it is not something the page can do yet.'
].join('\n');

var CHEF_TOOLS = [{
  name: 'kitchen',
  description: 'Run one Kitchen Live voice command on the phone that asked, as if the person had said "Hey Kitchen" and the command. Use the exact command words listed in the instructions.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: { command: { type: 'string', description: 'The command words, for example "next step" or "set a timer for 8 minutes".' } },
    required: ['command'],
    additionalProperties: false
  }
}];

// One log line, formatted the same way every time, so the cached part of the prompt stays byte-identical.
function logLine_(r) {
  var t = String(r[0] || ''), who = String(r[1] || 'unknown'), dev = String(r[2] || ''), ch = String(r[3] || ''), said = String(r[4] || '').slice(0, 600);
  var line = '[' + t + '] ' + who + (dev ? ' on ' + dev : '') + ' to ' + (ch === 'kitchen' ? 'Kitchen' : 'Chef') + ': ' + said;
  if (r[5]) line += '\nChef: ' + String(r[5]).slice(0, 700);
  if (r[6] && ch !== 'kitchen') line += '\nRan: ' + String(r[6]).slice(0, 200);
  else if (r[6]) line += ' (' + String(r[6]).slice(0, 80) + ')';
  return line;
}

var CHEF_PROVIDERS = {
  anthropic: function (cfg, sys, tools, rows, now) {
    var cc = cfg.ttl === '1h' ? { type: 'ephemeral', ttl: '1h' } : { type: 'ephemeral' };
    var RECENT = 2;
    var blocks = [{ type: 'text', text: 'Shared household conversation, oldest first:' }];
    var older = rows.slice(0, Math.max(0, rows.length - RECENT)), recent = rows.slice(older.length);
    older.forEach(function (r) { blocks.push({ type: 'text', text: logLine_(r) }); });
    // breakpoint at the end of the older log: append-only, so the next call reads it from the cache
    if (older.length) blocks[blocks.length - 1].cache_control = cc;
    else blocks[0].text += ' (nothing yet)';
    blocks.push({ type: 'text', text: (recent.length ? recent.map(logLine_).join('\n') + '\n\n' : '') + now });
    var body = {
      model: cfg.model || 'claude-opus-5-5',
      max_tokens: 1500,
      system: [{ type: 'text', text: sys, cache_control: cc }],
      tools: tools,
      tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content: blocks }]
    };
    var haiku = /haiku/.test(body.model);
    if (!haiku) { body.output_config = { effort: 'low' }; body.fallbacks = 'default'; }
    var headers = { 'x-api-key': cfg.key, 'anthropic-version': '2026-10-21' };
    if (!haiku) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: headers, payload: JSON.stringify(body)
    });
    var code = r.getResponseCode(), j;
    try { j = JSON.parse(r.getContentText()); } catch (err) { j = {}; }
    if (code !== 200) {
      var msg = (j.error && j.error.message) || ('The AI service answered ' + code);
      return { error: code === 401 ? 'ai_auth' : code === 429 || code === 529 ? 'ai_busy' : 'ai_http', message: msg.slice(0, 200) };
    }
    var u = j.usage || {}, usage = { in: u.input_tokens || 0, out: u.output_tokens || 0, cr: u.cache_read_input_tokens || 0, cw: u.cache_creation_input_tokens || 0 };
    if (j.stop_reason === 'refusal') return { reply: 'I can\'t help with that one.', actions: [], usage: usage };
    var text = [], actions = [];
    (j.content || []).forEach(function (b) {
      if (b.type === 'text' && b.text) text.push(b.text);
      else if (b.type === 'tool_use' && b.name === 'kitchen' && b.input && typeof b.input.command === 'string') actions.push(b.input.command.slice(0, 80));
    });
    return { reply: text.join(' ').replace(/\s+/g, ' ').trim(), actions: actions.slice(0, 4), usage: usage };
  }
};

function chat_(p) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('AI_API_KEY');
  if (!key) return out_({ ok: false, error: 'ai_off', message: 'No AI key in the script properties' });
  var provName = String(props.getProperty('AI_PROVIDER') || 'anthropic').toLowerCase().trim();
  var prov = CHEF_PROVIDERS[provName];
  if (!prov) return out_({ ok: false, error: 'ai_provider', message: 'AI_PROVIDER "' + provName + '" is not supported yet' });
  var text = String(p.text || '').replace(/\s+/g, ' ').trim();
  if (!text) return out_({ ok: false, error: 'empty' });
  if (text.length > 1000) text = text.slice(0, 1000);
  var who = String(p.who || 'unknown').slice(0, 24), device = String(p.device || '').slice(0, 40);
  // both phones may be set to the same person; only the first asks
  if (!claim_('c', normSaid_(text), device, 12)) return out_({ ok: true, dup: true });
  // daily limits, checked before the call
  var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var used = {};
  try { used = JSON.parse(props.getProperty('AI_USED') || '{}'); } catch (err) { used = {}; }
  if (used.d !== day) used = { d: day, calls: 0, in: 0, out: 0, cr: 0, cw: 0, units: 0 };
  if (used.calls >= Number(props.getProperty('AI_DAILY_CALLS') || 150) || used.units >= Number(props.getProperty('AI_DAILY_UNITS') || 400000))
    return out_({ ok: false, error: 'ai_cap', message: 'Chef has reached today\'s limit' });
  // the shared log, in a window that moves in steps of 20 so its start (and the cache) stays put between steps
  var sh = convSheet_(), last = sh.getLastRow(), rows = [];
  if (last > 1) {
    var maxT = Math.max(10, Math.min(200, Number(props.getProperty('AI_HISTORY_TURNS') || 40)));
    var n = last - 1, start = Math.floor(Math.max(0, n - maxT) / 20) * 20;
    rows = sh.getRange(2 + start, 1, n - start, 7).getDisplayValues();
  }
  var ctx = String(p.ctx || '').slice(0, 3200);
  var now = 'Now on ' + who + '\'s page:\n' + ctx + '\n\n' + who + (device ? ' on ' + device : '') + ' says to Chef: ' + text;
  var ttl = String(props.getProperty('AI_CACHE_TTL') || '').trim() === '1h' ? '1h' : '5m';
  var res;
  try {
    res = prov({ key: key, model: props.getProperty('AI_MODEL'), ttl: ttl }, CHEF_SYSTEM, CHEF_TOOLS, rows, now);
  } catch (err) {
    return out_({ ok: false, error: 'ai_http', message: String(err && err.message || err).slice(0, 200) });
  }
  if (res.error) return out_({ ok: false, error: res.error, message: res.message });
  var u = res.usage || { in: 0, out: 0, cr: 0, cw: 0 };
  var lock = LockService.getScriptLock();
  if (lock.tryLock(5000)) {
    try {
      var cur = {};
      try { cur = JSON.parse(props.getProperty('AI_USED') || '{}'); } catch (err) { cur = {}; }
      if (cur.d !== day) cur = { d: day, calls: 0, in: 0, out: 0, cr: 0, cw: 0, units: 0 };
      cur.calls++; cur.in += u.in; cur.out += u.out; cur.cr += u.cr; cur.cw += u.cw;
      cur.units += Math.round(u.in + u.cw * (ttl === '1h' ? 2 : 1.25) + u.cr * 0.1 + u.out * 5);
      props.setProperty('AI_USED', JSON.stringify(cur));
    } finally { lock.releaseLock(); }
  }
  var reply = res.reply || (res.actions.length ? 'Okay.' : 'Sorry, I don\'t have an answer for that.');
  append_([stamp_(), who, device, 'chef', text, reply, res.actions.join('; '),
    'in ' + u.in + ', out ' + u.out + ', cache read ' + u.cr + ', cache write ' + u.cw]);
  return out_({ ok: true, reply: reply, actions: res.actions, usage: u });
}

// ---------- was that said to Chef? ----------
// One short call on the last line and up to 6 earlier turns. Any failure is "unclear", so the worst case is one
// "That for me?" and never acting on words meant for someone else. Not written to the Conversation tab.
var ADDRESS_SYSTEM = [
  'You sort lines heard by a kitchen voice assistant called Chef, in a family home. People in the kitchen talk to Chef,',
  'to each other, to children and pets, on the phone, and to themselves; a TV may be on. Decide who the LAST line was said to.',
  '- assistant: a request, question or command Chef could act on (cooking, the recipe, timers, the plan), or a direct reply',
  '  to something Chef just asked (a "yes" right after "That for me?" is for Chef).',
  '- other: plainly said to a person, a pet, a phone call or the TV: names someone else, answers someone else, or is chatter.',
  '- unclear: could be either. Prefer unclear over guessing assistant.',
  'The transcript is speech-to-text: expect missing punctuation and misheard words.',
  'Answer with exactly one word: assistant, other or unclear.'
].join('\n');

function addressed_(p) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('AI_API_KEY');
  if (!key) return out_({ ok: true, addressee: 'unclear', why: 'ai_off' });
  var provName = String(props.getProperty('AI_PROVIDER') || 'anthropic').toLowerCase().trim();
  if (provName !== 'anthropic') return out_({ ok: true, addressee: 'unclear', why: 'ai_provider' });
  var text = String(p.text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!text) return out_({ ok: true, addressee: 'other' });
  var day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return out_({ ok: true, addressee: 'unclear', why: 'busy' });
  try {
    var cur = {};
    try { cur = JSON.parse(props.getProperty('AI_USED') || '{}'); } catch (err) { cur = {}; }
    if (cur.d !== day) cur = { d: day, calls: 0, in: 0, out: 0, cr: 0, cw: 0, units: 0 };
    cur.addr = cur.addr || 0;
    if (cur.addr >= Number(props.getProperty('AI_DAILY_ADDRESS') || 300) || cur.units >= Number(props.getProperty('AI_DAILY_UNITS') || 400000))
      return out_({ ok: true, addressee: 'unclear', why: 'ai_cap' });
    cur.addr++;
    props.setProperty('AI_USED', JSON.stringify(cur));
  } finally { lock.releaseLock(); }
  var recent = (Array.isArray(p.recent) ? p.recent : []).slice(-6).map(function (t) {
    var s = String(t && t.s || 'other'); s = s === 'assistant' ? 'Chef' : s === 'owner' ? 'Speaker' : 'Someone else';
    return s + ': ' + String(t && t.t || '').replace(/\s+/g, ' ').slice(0, 300);
  });
  var content = (recent.length ? 'Earlier:\n' + recent.join('\n') + '\n\n' : '') + 'Last line:\n' + text;
  var model = props.getProperty('AI_ADDRESS_MODEL') || 'claude-haiku-5-5';
  var body = { model: model, max_tokens: 16, system: ADDRESS_SYSTEM, messages: [{ role: 'user', content: content }] };
  if (!/haiku/.test(model)) body.output_config = { effort: 'low' };
  var r;
  try {
    r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' }, payload: JSON.stringify(body)
    });
  } catch (err) { return out_({ ok: true, addressee: 'unclear', why: 'ai_http' }); }
  var j;
  try { j = JSON.parse(r.getContentText()); } catch (err) { j = {}; }
  if (r.getResponseCode() !== 200 || j.stop_reason === 'refusal') return out_({ ok: true, addressee: 'unclear', why: 'ai_http' });
  var u = j.usage || {}, said = '';
  (j.content || []).forEach(function (b) { if (b.type === 'text') said += b.text; });
  var m = /\b(assistant|other|unclear)\b/i.exec(said), a = m ? m[1].toLowerCase() : 'unclear';
  if (lock.tryLock(4000)) {
    try {
      var c2 = {};
      try { c2 = JSON.parse(props.getProperty('AI_USED') || '{}'); } catch (err) { c2 = {}; }
      if (c2.d === day) {
        c2.in += u.input_tokens || 0; c2.out += u.output_tokens || 0;
        c2.units += Math.round((u.input_tokens || 0) + (u.output_tokens || 0) * 5);
        props.setProperty('AI_USED', JSON.stringify(c2));
      }
    } finally { lock.releaseLock(); }
  }
  return out_({ ok: true, addressee: a });
}

/** Run from the editor to see today's Chef use (calls, tokens, cache reads and writes). */
function chefUsage() {
  Logger.log(PropertiesService.getScriptProperties().getProperty('AI_USED') || 'No Chef calls yet');
}
