/* Hand tracking: MediaPipe Hands runs locally in the browser. Video never leaves your computer. */
const video = $('#video'), ctx = $('#overlay').getContext('2d'), cursor = $('#cursor');
let hands, stream, worker;
let sx = 0.5, sy = 0.5, pinched = false, pose = '', since = 0, fired = false, scrollY = null, drag = null, sending = false;

let raw = null, dwellOn = false, rest = null, trail = [], anchor = null;

function setDwell(on) {
  dwellOn = on; rest = null; cursor.classList.remove('dwell');
  $('#bDwell').classList.toggle('on', on); $('#bDwell').textContent = 'Hover click: ' + (on ? 'ON' : 'OFF');
}
$('#bDwell').onclick = () => setDwell(!dwellOn);

// click once after the pointer rests 1.2s; move away before it can click again
function dwell(g, x, y, now) {
  if (!dwellOn || g !== 'point') { rest = null; cursor.classList.remove('dwell'); return; }
  if (!rest || Math.hypot(x - rest.x, y - rest.y) > 30) {
    rest = { x, y, t: now, done: false }; cursor.classList.remove('dwell');
    void cursor.offsetWidth; cursor.classList.add('dwell'); return;
  }
  if (rest.done || now - rest.t < 1200) return;
  rest.done = true; cursor.classList.remove('dwell');
  if (osMouse) { sendMouse({ type: 'down', x: sx, y: sy }, true); sendMouse({ type: 'up' }, true); return; }
  const t = document.elementFromPoint(x, y);
  if (!t) return;
  const win = t.closest('.win'); if (win) focusWin(win);
  if (t.matches('input,textarea')) t.focus(); else t.click();
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function classify(p) {
  const size = dist(p[0], p[9]) || 1;
  const up = [8, 12, 16, 20].map(t => dist(p[t], p[0]) > dist(p[t - 2], p[0]) * 1.15);
  const ratio = dist(p[4], p[8]) / size;
  if (!up.some(Boolean) && dist(p[8], p[0]) / size < 1.2) return 'fist';
  if (ratio < (pinched ? 0.45 : 0.3)) return 'pinch';
  if (up.every(Boolean)) return 'palm';
  if (up[0] && up[1] && !up[2] && !up[3]) return 'scroll';
  return 'point';
}

async function sendMouse(data, important) {
  if (sending && !important) return;       // drop stale moves
  sending = true;
  try { await api('input', data); } catch { setOS(false); } finally { sending = false; }
}

function release() {
  if (!pinched) return;
  pinched = false; drag = null; anchor = null; cursor.classList.remove('down');
  if (osMouse) sendMouse({ type: 'up' }, true);
}

function press(x, y) {
  pinched = true; cursor.classList.add('down');
  if (osMouse) return sendMouse({ type: 'down', x: sx, y: sy }, true);
  const t = document.elementFromPoint(x, y);
  if (!t) return;
  const win = t.closest('.win');
  if (win) focusWin(win);
  const bar = t.closest('.bar');
  if (bar && t.tagName !== 'BUTTON') { drag = { win, dx: x - win.offsetLeft, dy: y - win.offsetTop }; return; }
  if (t.matches('input,textarea')) t.focus(); else t.click();
}

function onResults(r) {
  ctx.clearRect(0, 0, 320, 240);
  const p = r.multiHandLandmarks?.[0];
  if (!p) { release(); pose = ''; scrollY = null; cursor.hidden = true; rest = null; trail = []; cursor.classList.remove('dwell'); $('#gesture').textContent = 'No hand'; return; }
  ctx.fillStyle = '#ffd400';
  for (const q of p) { ctx.beginPath(); ctx.arc(q.x * 320, q.y * 240, 4, 0, 7); ctx.fill(); }

  const g = classify(p), now = performance.now();
  $('#gesture').textContent = g;
  if (g !== pose) { pose = g; since = now; fired = false; scrollY = null; }

  // mirror, and stretch the middle of the camera view to the full screen
  const tip = p[8], map = v => Math.min(Math.max((v - 0.18) / 0.64, 0), 1);
  if (g === 'point' || g === 'pinch') {
    if (anchor && raw) { sx = raw.x; sy = raw.y; }
    const tx = map(1 - tip.x), ty = map(tip.y);
    const a = Math.min(0.8, 0.2 + Math.hypot(tx - sx, ty - sy) * 4);   // smooth small jitter, stay fast on big moves
    sx += (tx - sx) * a; sy += (ty - sy) * a;
    raw = { x: sx, y: sy };
  }
  // pinching drags the fingertip, so click where the pointer was just before
  if (g === 'point') { trail.push({ x: sx, y: sy, t: now }); while (trail.length && now - trail[0].t > 200) trail.shift(); }
  if (g === 'pinch') {
    if (!pinched) { anchor = trail[0] || { x: sx, y: sy }; sx = anchor.x; sy = anchor.y; }
    else if (anchor && Math.hypot(sx - anchor.x, sy - anchor.y) < 0.03) { sx = anchor.x; sy = anchor.y; }
    else anchor = null;   // moved far enough: it is a drag
  }
  const x = sx * (innerWidth - 1), y = sy * (innerHeight - 1);
  cursor.hidden = osMouse; cursor.style.left = x + 'px'; cursor.style.top = y + 'px';
  document.querySelectorAll('button.hover').forEach(b => b.classList.remove('hover'));
  if (!osMouse) document.elementFromPoint(x, y)?.closest('button')?.classList.add('hover');

  if (g === 'pinch') {
    if (!pinched) press(x, y);
    else if (osMouse) sendMouse({ type: 'move', x: sx, y: sy });
    else if (drag) moveWin(drag.win, x - drag.dx, y - drag.dy);
    dwell(g, x, y, now);
    return;
  }
  release();
  dwell(g, x, y, now);
  if (g === 'point' && osMouse) sendMouse({ type: 'move', x: sx, y: sy });
  if (g === 'scroll') {
    if (scrollY !== null) {
      const dy = tip.y - scrollY;
      if (Math.abs(dy) > 0.008) {
        if (osMouse) sendMouse({ type: 'scroll', dy: Math.round(-dy * (info.os === 'Windows' ? 3000 : 150)) });
        else {
          let t = document.elementFromPoint(x, y);
          while (t && !(t.scrollHeight > t.clientHeight && /auto|scroll/.test(getComputedStyle(t).overflowY))) t = t.parentElement;
          t?.scrollBy(0, dy * 1400);
        }
      }
    }
    scrollY = tip.y;
  }
  if (!fired && now - since > 1000) {
    if (g === 'palm' && !osMouse) { fired = true; openPanel('apps'); }
    if (g === 'fist') { fired = true; if (osMouse) setOS(false); else { const w = topWin(); if (w) w.hidden = true; } }
  }
}

async function toggleCam() {
  const b = $('#bCam');
  if (stream) {
    release(); worker.terminate(); stream.getTracks().forEach(t => t.stop()); stream = null;
    $('#cam').hidden = cursor.hidden = true; b.classList.remove('on'); b.textContent = 'Start hand tracking'; return;
  }
  try {
    say('Starting camera…');
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    video.srcObject = stream; await video.play(); $('#cam').hidden = false;
    if (!hands) {
      hands = new Hands({ locateFile: f => 'vendor/' + f });
      hands.setOptions({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: 0.7, minTrackingConfidence: 0.6 });
      hands.onResults(r => stream && onResults(r));
    }
    // Worker timer keeps ticking when unfocused; the next tick is requested only after a frame
    // finishes, so slow computers still have time to stay responsive.
    worker = new Worker(URL.createObjectURL(new Blob(['onmessage=()=>setTimeout(()=>postMessage(0),30)'])));
    worker.onmessage = async () => {
      const w = worker;
      try { await hands.send({ image: video }); } catch (e) { say('⚠ Tracking: ' + e.message); }
      if (stream && w === worker) w.postMessage(0);
    };
    worker.postMessage(0);
    b.classList.add('on'); b.textContent = 'Stop hand tracking'; say('Show your hand to the camera');
  } catch (e) {
    stream?.getTracks().forEach(t => t.stop()); stream = null; say('⚠ Camera: ' + e.message);
  }
}
$('#bCam').onclick = toggleCam;
