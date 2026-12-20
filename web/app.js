const $ = s => document.querySelector(s);
const token = location.hash.slice(1) || sessionStorage.getItem('t') || '';
sessionStorage.setItem('t', token); history.replaceState(null, '', '/');
let info = {}, termCwd = '', z = 10;

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids); return e;
}
const btn = (label, fn) => el('button', { textContent: label, onclick: fn });
const say = msg => { $('#status').textContent = msg; };

async function api(name, data = {}) {
  const r = await fetch('/api/' + name, { method: 'POST', headers: { 'X-Token': token }, body: JSON.stringify(data) });
  const j = await r.json();
  if (!r.ok) { say('⚠ ' + j.error); throw new Error(j.error); }
  return j;
}

/* in-page dialog: unlike browser pop-ups, it can be clicked by hand */
function ask(message, value) {
  return new Promise(done => {
    document.querySelector('.modal')?.querySelector('.no').click();
    const input = value === undefined ? null : el('input', { value });
    const close = ok => { box.remove(); done(ok ? (input ? input.value : true) : null); };
    const no = btn('Cancel', () => close(false)); no.className = 'no';
    const box = el('div', { className: 'modal' }, el('div', {}, el('p', { textContent: message }),
      ...(input ? [input] : []), el('div', { className: 'row' }, btn('OK', () => close(true)), no)));
    document.body.append(box);
    if (input) { input.onkeydown = e => e.key === 'Enter' && close(true); input.focus(); input.select(); }
  });
}

/* ---------- windows ---------- */
const wins = {};
function openPanel(id) {
  if (wins[id]) { wins[id].hidden = false; focusWin(wins[id]); return wins[id]; }
  const [title, build, w, h] = PANELS[id];
  const desk = $('#desk'), n = Object.keys(wins).length;
  const body = el('div', { className: 'body' });
  const bar = el('div', { className: 'bar' }, title);
  const win = el('div', { className: 'win' }, bar, body);
  bar.append(el('div', {}, btn('–', () => win.hidden = true), ' ', btn('✕', () => { clearInterval(win.timer); win.remove(); delete wins[id]; })));
  Object.assign(win.style, { width: w + 'px', height: Math.min(h, desk.clientHeight - 20) + 'px', left: 30 + n * 46 + 'px', top: 16 + n * 30 + 'px' });
  bar.onpointerdown = e => {
    if (e.target.tagName === 'BUTTON') return;
    const dx = e.clientX - win.offsetLeft, dy = e.clientY - win.offsetTop;
    bar.setPointerCapture(e.pointerId);
    bar.onpointermove = m => moveWin(win, m.clientX - dx, m.clientY - dy);
    bar.onpointerup = () => bar.onpointermove = null;
  };
  win.addEventListener('pointerdown', () => focusWin(win));
  desk.append(win); wins[id] = win; focusWin(win); build(body, win);
  return win;
}
function moveWin(win, x, y) {
  const d = $('#desk');
  win.style.left = Math.min(Math.max(x, 80 - win.offsetWidth), d.clientWidth - 80) + 'px';
  win.style.top = Math.min(Math.max(y, 0), d.clientHeight - 30) + 'px';
}
function focusWin(w) { w.style.zIndex = ++z; }
const topWin = () => Object.values(wins).filter(w => !w.hidden).sort((a, b) => b.style.zIndex - a.style.zIndex)[0];

/* ---------- panels ---------- */
let browseTo;
function filesPanel(body) {
  const path = el('input'), list = el('div'), drives = el('div', { className: 'row' });
  let cur = '', parent = '';
  async function load(p) {
    const r = await api('list', { path: p }); cur = r.path; parent = r.parent; path.value = cur; say(cur);
    drives.replaceChildren(...r.drives.map(d => btn(d, () => load(d))));
    list.replaceChildren(...r.items.map(i => el('div', { className: 'item' },
      el('span', { textContent: (i.dir ? '📁 ' : '📄 ') + i.name, onclick: () => i.dir ? load(i.path) : editFile(i.path) }),
      btn('Open', () => api('open', { path: i.path })),
      btn('Rename', async () => { const name = await ask('New name', i.name); if (name) { await api('rename', { path: i.path, name }); load(cur); } }),
      btn('Trash', async () => { if (await ask('Move to HoloDesk trash? ' + i.path)) { await api('trash', { path: i.path }); load(cur); } }))));
  }
  browseTo = load;
  path.onkeydown = e => e.key === 'Enter' && load(path.value);
  body.append(el('div', { className: 'row' }, btn('↑ Up', () => load(parent)), btn('Home', () => load('~')), path,
    btn('New folder', async () => { const n = await ask('Folder name', ''); if (n) { await api('mkdir', { path: cur + '/' + n }); load(cur); } })), drives, list);
  load('~');
}

async function editFile(path) {
  const { text } = await api('read', { path });
  openPanel('notes').load(path, text);
}
function notesPanel(body, win) {
  const path = el('input', { placeholder: 'File path, e.g. ~/note.txt' });
  const area = el('textarea', { placeholder: 'Write here. Say "type hello" to dictate.' });
  win.load = (p, t) => { path.value = p; area.value = t; };
  win.area = area;
  body.append(el('div', { className: 'row' }, path, btn('Save', async () => {
    if (!path.value) return say('Enter a file path first');
    await api('write', { path: path.value, text: area.value }); say('Saved ' + path.value);
  })), area);
}

let allApps = [], appSearch;
async function appsPanel(body) {
  const q = el('input', { placeholder: 'Search installed apps' }), grid = el('div', { className: 'grid' });
  const draw = () => grid.replaceChildren(...allApps.filter(a => a.toLowerCase().includes(q.value.toLowerCase())).map(a => btn(a, () => launch(a))));
  appSearch = s => { q.value = s; draw(); };
  q.oninput = draw;
  body.append(el('div', { className: 'row' }, q), grid);
  allApps = (await api('apps')).apps; draw();
}
async function launch(name) { await api('launch', { name }); say('Launching ' + name); }

function termPanel(body) {
  const out = el('pre'), inp = el('input', { placeholder: 'Type a command and press Enter' });
  const history = []; let h = 0;
  inp.onkeydown = async e => {
    if (e.key === 'ArrowUp' && h > 0) inp.value = history[--h];
    if (e.key !== 'Enter' || !inp.value.trim()) return;
    const cmd = inp.value; inp.value = ''; history.push(cmd); h = history.length;
    out.append(`\n${termCwd}> ${cmd}\n`);
    const r = await api('run', { cmd, cwd: termCwd }); termCwd = r.cwd; out.append(r.out); out.scrollTop = out.scrollHeight;
  };
  body.append(out, el('div', { className: 'row' }, inp));
}

function systemPanel(body, win) {
  const box = el('div'); body.append(box);
  async function tick() {
    if (win.hidden) return;
    const s = await api('stats');
    if (!s.available) return box.replaceChildren('Install psutil for system stats: pip install psutil');
    const meter = (n, v) => el('div', {}, `${n} ${Math.round(v)}%`, el('div', { className: 'meter' }, el('div', { style: `width:${v}%` })));
    box.replaceChildren(meter('CPU', s.cpu), meter('Memory', s.ram), meter('Disk', s.disk),
      ...(s.battery != null ? [meter('Battery', s.battery)] : []), el('p', { textContent: 'Top processes by memory' }),
      ...s.procs.map(p => el('div', { className: 'item' }, el('span', { textContent: `${p.name} (${p.pid}) ${(p.memory_percent || 0).toFixed(1)}%` }),
        btn('End', async () => { if (await ask('End ' + p.name + '?')) { await api('kill', { pid: p.pid }); tick(); } }))));
  }
  tick(); win.timer = setInterval(tick, 3000);
}

function mediaPanel(body) {
  const keys = [['Volume −', 'volumedown'], ['Volume +', 'volumeup'], ['Mute', 'volumemute'], ['Play / Pause', 'playpause'], ['Previous', 'prevtrack'], ['Next', 'nexttrack']];
  body.append(el('div', { className: 'grid' }, ...keys.map(([l, k]) => btn(l, () => api('input', { type: 'key', key: k })))));
}

function helpPanel(body) {
  body.innerHTML = `<b>Gestures</b><ul style="padding-left:18px">
<li>☝️ Index finger: move cursor</li><li>🤏 Pinch thumb + index: click. Hold to drag a window</li>
<li>Hover click (top bar): hold the cursor still 1.2s to click</li>
<li>✌️ Two fingers, move up/down: scroll</li><li>✋ Open palm, hold 1s: open Apps</li>
<li>✊ Fist, hold 1s: minimise top window (in Real mouse mode: turns it off)</li></ul>
<b>Voice</b><ul style="padding-left:18px">
<li>"open files / apps / terminal / system / notes / media / help"</li><li>"click OK", "click Home", "click Downloads"</li><li>"launch chrome"</li><li>"search for lofi music"</li>
<li>"go to downloads" (desktop, documents, home)</li><li>"type hello world", "press enter"</li>
<li>"volume up / volume down / mute / play / pause"</li><li>"close window", "minimise", "mouse off", "stop listening"</li></ul>`;
}

const PANELS = {
  files: ['Files', filesPanel, 640, 420], apps: ['Apps', appsPanel, 560, 400], term: ['Terminal', termPanel, 560, 340],
  system: ['System', systemPanel, 420, 420], notes: ['Notes', notesPanel, 460, 320], media: ['Media', mediaPanel, 340, 200],
  help: ['Help', helpPanel, 400, 420],
};
for (const [id, [title]] of Object.entries(PANELS)) $('#dock').append(btn(title, () => openPanel(id)));

/* ---------- voice ---------- */
async function command(text) {
  const t = text.trim().replace(/[.!?]$/, ''), l = t.toLowerCase(); say('🎤 ' + t);
  let m;
  if ((m = l.match(/^(?:click|press|select|tap)(?: on)? (.+)$/)) && clickByName(m[1])) return;
  const panel = { files: 'files', apps: 'apps', terminal: 'term', system: 'system', notes: 'notes', media: 'media', help: 'help' };
  if ((m = l.match(/^(?:open|show) (\w+)$/)) && panel[m[1]]) return openPanel(panel[m[1]]);
  if ((m = l.match(/^(?:launch|start|open) (.+)$/))) {
    const apps = allApps.length ? allApps : (allApps = (await api('apps')).apps);
    const hit = apps.find(a => a.toLowerCase() === m[1]) || apps.find(a => a.toLowerCase().includes(m[1]));
    return hit ? launch(hit) : say('No app called ' + m[1]);
  }
  if ((m = l.match(/^search (?:for )?(.+)$/))) {
    if (!window.open('https://www.google.com/search?q=' + encodeURIComponent(m[1]), '_blank')) say('Allow pop-ups for this page to search by voice');
    return;
  }
  if ((m = l.match(/^go to (desktop|documents|downloads|home)$/))) {
    openPanel('files'); const d = m[1];
    return browseTo(d === 'home' ? '~' : '~/' + d[0].toUpperCase() + d.slice(1));
  }
  if ((m = t.match(/^type (.+)$/i))) {
    if (osMouse) return api('input', { type: 'type', text: m[1] });
    const box = document.activeElement;
    if (box?.matches('input,textarea')) { box.value += m[1]; box.dispatchEvent(new Event('input')); return; }
    openPanel('notes').area.value += m[1] + ' '; return;
  }
  if ((m = l.match(/^press (enter|escape|tab|space|backspace)$/))) return api('input', { type: 'key', key: m[1] === 'escape' ? 'esc' : m[1] });
  const media = { 'volume up': 'volumeup', 'volume down': 'volumedown', mute: 'volumemute', play: 'playpause', pause: 'playpause' };
  if (media[l]) return api('input', { type: 'key', key: media[l] });
  if (l === 'close window') return topWin()?.querySelector('.bar button:last-child').click();
  if (l === 'minimise' || l === 'minimize') { const w = topWin(); if (w) w.hidden = true; return; }
  if (l === 'mouse off') return setOS(false);
  if (l === 'stop listening') return toggleMic();
  say('Unknown command: ' + t);
}

function clickByName(name) {
  const clean = s => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const root = $('.modal') || document.body;
  const z_ = e => +(e.closest('.win')?.style.zIndex || 0);
  const all = [...root.querySelectorAll('button, .item span')].filter(e => e.offsetParent && clean(e.textContent))
    .sort((a, b) => z_(b) - z_(a));
  const want = clean(name);
  const hit = all.find(e => clean(e.textContent) === want) || all.find(e => clean(e.textContent).includes(want));
  hit?.click();
  return !!hit;
}

let rec = null;
function toggleMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return say('Voice needs Chrome or Edge');
  if (rec) { const r = rec; rec = null; r.stop(); $('#bMic').classList.remove('on'); $('#bMic').textContent = 'Start voice'; return; }
  rec = new SR(); rec.continuous = true; rec.lang = 'en-IN';
  rec.onresult = e => command(e.results[e.results.length - 1][0].transcript).catch(err => say('⚠ ' + err.message));
  rec.onerror = e => { say('Voice: ' + e.error); if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(e.error)) toggleMic(); };
  rec.onend = () => rec?.start();
  rec.start(); $('#bMic').classList.add('on'); $('#bMic').textContent = 'Listening…';
}

let osMouse = false;
function setOS(on) {
  if (on && !info.mouse) return say('Real mouse needs: pip install pyautogui (then restart)');
  osMouse = on; $('#bOS').classList.toggle('on', on); $('#bOS').textContent = 'Real mouse: ' + (on ? 'ON' : 'OFF');
  if (on) say('Gestures now control your computer. Hold a fist to stop. Keep this window visible.');
}

$('#bMic').onclick = toggleMic;
$('#bOS').onclick = () => setOS(!osMouse);
setInterval(() => $('#clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 1000);
api('info').then(i => { info = i; openPanel('help'); }).catch(() => say('⚠ Open the exact link printed by server.py'));
