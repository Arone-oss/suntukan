const cv = document.getElementById('game'), c = cv.getContext('2d');
const W = 800, H = 450, G = 380;
const menu = document.getElementById('menu'), msg = document.getElementById('msg');

/* ---------- INPUT (keyboard + touch buttons) ---------- */
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = false);
document.querySelectorAll('[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => keys[k] = false));
});
const inp = () => ({
  l: keys.ArrowLeft || keys.KeyA || keys.L,
  r: keys.ArrowRight || keys.KeyD || keys.R,
  u: keys.ArrowUp || keys.KeyW || keys.Space || keys.U,
  p: keys.KeyJ || keys.P,
  k: keys.KeyK || keys.K,
  b: keys.KeyL || keys.B
});

/* ---------- SOUND ---------- */
let ac;
function snd(f, d, type = 'square') {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f; g.gain.value = .05;
    o.connect(g); g.connect(ac.destination); o.start();
    g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d);
    o.stop(ac.currentTime + d);
  } catch (e) {}
}

/* ---------- GAME DATA ---------- */
// Moves: dur = total frames, hit = frame the hit lands, rng = reach, dmg = damage
const A = {
  p: { dur: 18, hit: 7, rng: 62, dmg: 6, stun: 12, kb: 10 },
  k: { dur: 30, hit: 13, rng: 82, dmg: 10, stun: 20, kb: 20 }
};
// Difficulty: blk = block chance, atk = attack chance, cd = wait between attacks, spd = walk speed
const LV = [
  { blk: .02, atk: .015, cd: 60, spd: 2.4 },
  { blk: .05, atk: .03, cd: 40, spd: 3.2 },
  { blk: .09, atk: .06, cd: 26, spd: 3.8 }
];
const mk = (x, face, col, name, spd) => ({ x, y: G, vy: 0, face, hp: 100, col, name, spd, act: null, t: 0, stun: 0, blk: false, ko: false, wins: 0 });

let st = 'menu', p, e, round, time, tick, banner, bt, lvl, shake = 0, fx = [], aiCd = 0, blkT = 0;

/* ---------- FIGHT LOGIC ---------- */
function strike(f, o, a) {
  if (Math.abs(f.x - o.x) > a.rng || Math.abs(f.y - o.y) > 60) return;
  if (o.blk) { o.hp -= a.dmg * .15; o.x += f.face * 6; snd(90, .06, 'sawtooth'); return; }
  o.hp -= a.dmg; o.stun = a.stun; o.act = null; o.t = 0; o.x += f.face * a.kb;
  fx.push({ x: o.x, y: o.y - 80, t: 12 });
  snd(70, .15, 'sawtooth'); shake = 6;
}

function step(f, o, i) {
  const air = f.y < G;
  if (!f.ko) {
    if (f.stun > 0) { f.stun--; f.blk = false; }
    else if (f.act) {
      f.blk = false; f.t++;
      const a = A[f.act];
      if (f.t === a.hit) strike(f, o, a);
      if (f.t >= a.dur) { f.act = null; f.t = 0; }
    } else {
      f.blk = !!i.b && !air;
      if (!f.blk) {
        if (i.l) f.x -= f.spd;
        if (i.r) f.x += f.spd;
        if (i.u && !air) f.vy = -13;
        if (i.p) { f.act = 'p'; f.t = 0; snd(200, .08); }
        else if (i.k) { f.act = 'k'; f.t = 0; snd(150, .1); }
      }
    }
    f.face = o.x >= f.x ? 1 : -1;
  }
  f.vy += .7; f.y += f.vy;
  if (f.y >= G) { f.y = G; f.vy = 0; }
  f.x = Math.max(40, Math.min(W - 40, f.x));
  const dx = Math.abs(f.x - o.x);
  if (dx < 34 && Math.abs(f.y - o.y) < 40) f.x += (f.x < o.x ? -1 : 1) * (34 - dx) / 2;
}

function ai(f, o) {
  const d = Math.abs(f.x - o.x), i = {}, L = LV[lvl];
  if (aiCd > 0) aiCd--;
  if (o.act && d < 100 && Math.random() < L.blk) blkT = 18;
  if (blkT > 0) { blkT--; i.b = true; }
  else if (d > 66) { if (o.x > f.x) i.r = 1; else i.l = 1; }
  else if (aiCd <= 0 && Math.random() < L.atk * 3) { if (Math.random() < .55) i.p = 1; else i.k = 1; aiCd = L.cd; }
  else if (d < 45 && Math.random() < .02) { if (o.x > f.x) i.l = 1; else i.r = 1; }
  if (Math.random() < .004) i.u = 1;
  return i;
}

/* ---------- ROUNDS ---------- */
function newRound() {
  p.x = 220; e.x = 580; p.hp = e.hp = 100; p.stun = e.stun = 0;
  p.act = e.act = null; p.ko = e.ko = false; p.y = e.y = G; p.vy = e.vy = 0;
  p.blk = e.blk = false; time = 60; tick = 0; st = 'intro'; bt = 90; banner = 'ROUND ' + round;
}
function start(l) {
  lvl = l; p = mk(220, 1, '#d33', 'KUYA JUN', 4); e = mk(580, -1, '#37c', 'TONYO', LV[l].spd);
  round = 1; newRound(); menu.style.display = 'none';
}
document.querySelectorAll('.lv').forEach(b => b.onclick = () => start(+b.dataset.lv));

function update() {
  if (shake > 0) shake--;
  fx = fx.filter(s => --s.t > 0);
  if (st === 'intro') {
    bt--; if (bt < 30) banner = 'FIGHT!';
    if (bt <= 0) st = 'fight';
  } else if (st === 'fight') {
    step(p, e, inp()); step(e, p, ai(e, p));
    if (++tick % 60 === 0) time--;
    if (p.hp <= 0 || e.hp <= 0 || time <= 0) {
      p.hp = Math.max(0, p.hp); e.hp = Math.max(0, e.hp);
      const w = p.hp > e.hp ? p : e.hp > p.hp ? e : null;
      if (w) w.wins++;
      if (p.hp === 0) p.ko = true;
      if (e.hp === 0) e.ko = true;
      banner = (p.hp === 0 || e.hp === 0) ? 'K.O.!' : (w ? w.name + ' WINS!' : 'DRAW');
      st = 'end'; bt = 150; snd(60, .5, 'sawtooth');
    }
  } else if (st === 'end') {
    step(p, e, {}); step(e, p, {});
    if (--bt <= 0) {
      if (p.wins >= 2 || e.wins >= 2) {
        st = 'menu';
        msg.textContent = p.wins >= 2 ? 'PANALO KA! Ikaw ang hari ng kanto. Rematch?' : 'TALO KA... Si Tonyo ang hari ng kanto. Rematch?';
        menu.style.display = 'flex';
      } else { round++; newRound(); }
    }
  }
}

/* ---------- DRAWING ---------- */
// Background is drawn once and reused
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
(function () {
  const b = bg.getContext('2d');
  const g = b.createLinearGradient(0, 0, 0, G);
  g.addColorStop(0, '#1b1040'); g.addColorStop(.6, '#c2455a'); g.addColorStop(1, '#f4a259');
  b.fillStyle = g; b.fillRect(0, 0, W, H);
  b.fillStyle = '#ffd27a'; b.beginPath(); b.arc(400, 300, 60, 0, 7); b.fill();
  b.fillStyle = '#2a1a3a';
  [[0, 200, 140, 180], [150, 250, 100, 130], [560, 230, 110, 150], [690, 180, 110, 200]].forEach(r => b.fillRect(...r));
  b.fillStyle = '#ffd966';
  for (let x = 15; x < 130; x += 30) for (let y = 215; y < 260; y += 32) b.fillRect(x, y, 12, 16);
  for (let y = 195; y < 340; y += 32) { b.fillRect(705, y, 12, 16); b.fillRect(740, y, 12, 16); }
  // sari-sari store
  b.fillStyle = '#3a7d44'; b.fillRect(20, 285, 170, 95);
  b.fillStyle = '#8a5a2b'; b.fillRect(10, 270, 190, 16);
  b.fillStyle = '#111'; b.fillRect(40, 320, 60, 60);
  b.fillStyle = '#fff'; b.font = 'bold 15px Arial'; b.fillText('SARI-SARI STORE', 36, 304);
  // jeepney
  b.fillStyle = '#1e6091'; b.fillRect(600, 318, 180, 56);
  b.fillStyle = '#ffd23f'; b.fillRect(600, 340, 180, 8);
  b.fillStyle = '#e9ecef'; for (let x = 612; x < 770; x += 38) b.fillRect(x, 324, 28, 14);
  b.fillStyle = '#111'; [640, 745].forEach(x => { b.beginPath(); b.arc(x, 374, 16, 0, 7); b.fill(); });
  b.fillStyle = '#fff'; b.font = 'bold 12px Arial'; b.fillText('PARA PO', 650, 362);
  // string lights
  const cols = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#80ed99'];
  for (let x = 0; x <= W; x += 28) {
    const y = 40 + Math.sin(x / 800 * Math.PI * 4) * 12 + 22;
    b.fillStyle = cols[(x / 28) % 4]; b.beginPath(); b.arc(x, y, 5, 0, 7); b.fill();
  }
  // road
  b.fillStyle = '#2b2b33'; b.fillRect(0, G, W, H - G);
  b.fillStyle = '#555'; b.fillRect(0, G, W, 6);
  b.fillStyle = '#ddd'; for (let x = 10; x < W; x += 90) b.fillRect(x, G + 45, 45, 4);
})();

function drawF(f) {
  const s = f.face, skin = '#e0a070';
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath();
  c.ellipse(f.x, G + 6, Math.max(8, 28 - (G - f.y) / 8), 7, 0, 0, 7); c.fill();
  c.save(); c.translate(f.x, f.y);
  if (f.ko) c.rotate(-s * 1.5);
  else if (f.stun > 0 && f.stun % 4 < 2) c.globalAlpha = .6;
  const lean = f.stun > 0 ? -s * 8 : 0;
  c.lineCap = 'round';
  const ln = (x1, y1, x2, y2, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
  const kick = f.act === 'k' && f.t > 7 && f.t < 22, pun = f.act === 'p' && f.t > 4 && f.t < 14;
  ln(0, -45, -s * 14, 0, 11, '#222');
  if (kick) ln(0, -45, s * 72, -52, 11, '#222'); else ln(0, -45, s * 14, 0, 11, '#222');
  ln(0, -45, lean, -92, 24, f.col);
  if (f.blk) { ln(lean, -85, s * 20, -100, 9, skin); ln(lean, -80, s * 24, -90, 9, skin); }
  else {
    if (pun) ln(lean, -85, s * 60, -92, 9, skin); else ln(lean, -85, s * 18, -68, 9, skin);
    ln(lean, -85, -s * 14, -66, 9, skin);
  }
  c.fillStyle = skin; c.beginPath(); c.arc(lean, -108, 14, 0, 7); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(lean, -112, 14, Math.PI, 0); c.fill();
  c.fillStyle = '#000'; c.fillRect(lean + s * 6 - 1, -110, 3, 3);
  c.restore();
}

function bar(x, w, f, dir) {
  c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x - 2, 18, w + 4, 24);
  const bw = w * f.hp / 100;
  c.fillStyle = f.hp > 30 ? '#4c4' : '#e44';
  c.fillRect(dir > 0 ? x : x + w - bw, 20, bw, 20);
  c.fillStyle = '#fff'; c.font = 'bold 14px Arial'; c.textAlign = dir > 0 ? 'left' : 'right';
  c.fillText(f.name, dir > 0 ? x : x + w, 58);
  for (let i = 0; i < 2; i++) {
    c.fillStyle = i < f.wins ? '#ffd23f' : '#555'; c.beginPath();
    c.arc(dir > 0 ? x + w - 10 - i * 20 : x + 10 + i * 20, 70, 6, 0, 7); c.fill();
  }
}

function render() {
  c.save();
  if (shake > 0) c.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
  c.drawImage(bg, 0, 0);
  if (p) {
    drawF(e); drawF(p);
    fx.forEach(s => { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(s.x, s.y, 26 - s.t, 0, 7); c.stroke(); });
    c.restore();
    bar(30, 300, p, 1); bar(470, 300, e, -1);
    c.fillStyle = '#fff'; c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.fillText(Math.max(0, time), 400, 42);
    if (st === 'intro' || st === 'end') {
      c.font = 'bold 64px Impact, Arial Black'; c.lineWidth = 8; c.strokeStyle = '#000';
      c.strokeText(banner, 400, 230); c.fillStyle = '#ffd23f'; c.fillText(banner, 400, 230);
    }
  } else c.restore();
}

/* ---------- MAIN LOOP (fixed 60 steps per second) ---------- */
let last = 0, acc = 0;
function loop(ts) {
  acc += Math.min(ts - last, 100); last = ts;
  while (acc >= 16.67) { update(); acc -= 16.67; }
  render(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
