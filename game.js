'use strict';
/* =========================================================
   모찌의 구출 대작전!  (Mochi's Rescue Mission)
   러너 + 쫓아오는 이웃 피하기 / 4개 세계 × 5 스테이지 + 무한 모드
   ========================================================= */
const W = 960, H = 540, GROUND = 440, PX = 180, OL = '#5a4033';
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
let dpr = 1, scale = 1, offX = 0, offY = 0;
const W3D = window.W3 || null;          // 3D 세계 (없으면 2D로 그림)
const backdrop = { wi: 0, cam: 0 };
function resize() {
  dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  scale = Math.min(innerWidth / W, innerHeight / H);
  offX = (innerWidth - W * scale) / 2; offY = (innerHeight - H * scale) / 2;
  if (W3D) W3D.resize(offX, offY, W * scale, H * scale, dpr);
}
addEventListener('resize', resize); resize();

/* ---------------- 저장 ---------------- */
const SAVE_KEY = 'mochi-rescue-save-v1';
const NW = 5, SPW = 5, NST = NW * SPW, ENDLESS_SLOT = NW;   // 세계 5개 × 스테이지 5개
const defUpg = () => ({ hp: 0, atk: 0, cd: 0, magnet: 0, coin: 0 });
// 업그레이드는 세계마다 따로 저장 (0~3: 세계, 4: 무한 달리기)
// saved[w] = 그 세계의 이웃을 약으로 구했는지
const defSave = () => ({ cleared: 0, coins: 0, upgW: [0, 1, 2, 3, 4, 5].map(defUpg), level: 1, xp: 0, endlessBest: 0, seen: {}, saved: {}, mute: false, ending: false, lang: 'ko' });
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) {
      if (s.upgW && s.upgW.length === 5) s.upgW.splice(4, 0, defUpg());   // 예전 저장(세계 4개) : 무한 달리기 칸을 한 칸 뒤로
      const d = defSave(), upgW = d.upgW.map((u, i) => Object.assign(u, (s.upgW && s.upgW[i]) || {}));
      return Object.assign(d, s, { upgW, seen: Object.assign({}, s.seen || {}), saved: Object.assign({}, s.saved || {}) });
    }
  } catch (e) {}
  return defSave();
}
let save = loadSave();
if (window.I18N) I18N.set('ko');   // 새 게임은 아직 한국어만 (번역은 나중에)
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

let upgSlot = 0;                               // 지금 적용되는 업그레이드 칸 (세계 번호, 5 = 별빛 달리기)
const curUpg = () => save.upgW[upgSlot];
const upgSlotName = i => i === ENDLESS_SLOT ? '무한 달리기' : WORLDS[i].name;
const maxHp = () => 3 + curUpg().hp;
const atkPow = () => 1 + 0.5 * curUpg().atk + 0.15 * (save.level - 1);
const cdMul = () => 1 - 0.06 * curUpg().cd;
const magnetR = () => 50 + curUpg().magnet * 45;
const coinMul = () => 1 + 0.2 * curUpg().coin;
const needXp = l => 60 + l * 40;
function addXp(x) { save.xp += x; while (save.xp >= needXp(save.level)) { save.xp -= needXp(save.level); save.level++; } }

const UPG = [
  { k: 'hp', name: '최대 하트', icon: 'heart', desc: l => `하트 ${3 + l}개`, max: 3, base: 1000, flat: true },   // 하트는 1개에 별 1000
  { k: 'atk', name: '하트 공격력', icon: 'atk', desc: l => `공격력 +${(l * 0.5).toFixed(1)}`, max: 10, base: 420 },
  { k: 'cd', name: '스킬 쿨타임', icon: 'cd', desc: l => `쿨타임 -${l * 6}%`, max: 8, base: 540 },
  { k: 'magnet', name: '별사탕 자석', icon: 'magnet', desc: l => `자석 범위 ${50 + l * 45}`, max: 5, base: 360 },
  { k: 'coin', name: '별사탕 보너스', icon: 'coin', desc: l => `획득량 +${l * 20}%`, max: 5, base: 540 },
];
const upgCost = (u, l) => u.flat ? u.base : Math.round(u.base * Math.pow(l + 1, 1.6));

/* ---------------- 사운드 ---------------- */
let actx = null;
function ensureAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (actx && actx.state === 'suspended') actx.resume();
}
function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0) {
  if (save.mute || !actx || !freq) return;
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  jump: () => tone(520, 0.14, 'square', 0.05, 320),
  coin: () => { tone(988, 0.07, 'square', 0.04); setTimeout(() => tone(1319, 0.1, 'square', 0.04), 55); },
  hit: () => tone(220, 0.28, 'sawtooth', 0.08, -140),
  shot: () => tone(760, 0.08, 'triangle', 0.06, 260),
  stomp: () => tone(330, 0.12, 'square', 0.07, -160),
  boss: () => { tone(140, 0.4, 'sawtooth', 0.08, -50); setTimeout(() => tone(110, 0.5, 'sawtooth', 0.08, -40), 250); },
  clear: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.09), i * 110)),
  fail: () => [523, 440, 349, 262].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.08), i * 150)),
  skill: () => tone(440, 0.3, 'triangle', 0.08, 500),
  click: () => tone(680, 0.06, 'triangle', 0.06),
  heal: () => { tone(660, 0.1, 'sine', 0.08); setTimeout(() => tone(880, 0.15, 'sine', 0.08), 90); },
};
const MEL = [659, 784, 880, 784, 659, 523, 587, 659, 523, 587, 659, 784, 659, 587, 523, 0];
const MEL_BOSS = [330, 0, 392, 330, 0, 440, 392, 0, 330, 0, 494, 440, 392, 0, 349, 0];
const bgm = { t: 0, i: 0 };
function bgmUpdate(dt) {
  if (save.mute || !actx) return;
  bgm.t -= dt;
  if (bgm.t <= 0) {
    const boss = scene === 'play' && run && run.boss && !run.boss.dead;
    bgm.t = boss ? 0.17 : 0.24;
    const m = boss ? MEL_BOSS : MEL, f = m[bgm.i % m.length];
    if (f) tone(f, 0.2, 'triangle', 0.022);
    if (bgm.i % 4 === 0) tone((m[bgm.i % m.length] || m[0]) / 4, 0.35, 'sine', 0.035);
    bgm.i++;
  }
}

/* ---------------- 입력 ---------------- */
const keys = {}, justPressed = new Set();
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;   // 암호 입력 칸에서 글자를 칠 땐 게임 키로 안 써요
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!e.repeat) justPressed.add(e.code);
  keys[e.code] = true; ensureAudio();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (scene === 'play' && run && run.failT < 0 && run.clearT < 0) paused = true; });
const pressed = c => justPressed.has(c);
const mouse = { x: -1, y: -1 };
let buttons = [], lastButtons = [], holdRelease = null;
let touchUI = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const toGame = e => ({ x: (e.clientX - offX) / scale, y: (e.clientY - offY) / scale });
cv.addEventListener('pointermove', e => { const p = toGame(e); mouse.x = p.x; mouse.y = p.y; });
cv.addEventListener('pointerdown', e => {
  ensureAudio();
  const p = toGame(e); mouse.x = p.x; mouse.y = p.y;
  if (e.pointerType === 'touch') touchUI = true;
  for (let i = lastButtons.length - 1; i >= 0; i--) {
    const b = lastButtons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.disabled) return;
      if (b.hold) { b.hold(true); holdRelease = b.hold; return; }
      if (!b.quiet) SFX.click();
      if (b.cb) b.cb();
      return;
    }
  }
  sceneClick(p);
});
addEventListener('pointerup', () => { if (holdRelease) { holdRelease(false); holdRelease = null; } });
addEventListener('pointercancel', () => { if (holdRelease) { holdRelease(false); holdRelease = null; } });

/* ---------------- 그리기 도우미 ---------------- */
const tr = s => (window.I18N ? I18N.tr(s) : s);   // 화면에 그릴 글자를 지금 언어로 바꾸기
function font(sz, w = 700) { ctx.font = `${w} ${sz}px ${window.I18N ? I18N.font() : '"Jua","Malgun Gothic","맑은 고딕","Apple SD Gothic Neo",sans-serif'}`; }
function txt(s, x, y, size, col = OL, align = 'center', stroke = null) {
  const t = tr(s);
  if (t !== s) {   // 번역한 글자가 원래(한국어)보다 길면 자리에 맞게 조금 작게
    font(size); const w0 = ctx.measureText(s).width * 1.12 + 6, w1 = ctx.measureText(t).width;
    if (w1 > w0) size = Math.max(size * 0.62, size * w0 / w1);
    s = t;
  }
  font(size); ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineWidth = Math.max(4, size / 4.5); ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function rr(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/* 입체 음영 : 왼쪽 위에서 빛이 들어오는 둥근 그라데이션 */
const _hex = {};
function hexRgb(h) {
  if (_hex[h]) return _hex[h];
  let s = h.replace('#', ''); if (s.length === 3) s = s.split('').map(c => c + c).join('');
  const n = parseInt(s, 16); return (_hex[h] = [n >> 16 & 255, n >> 8 & 255, n & 255]);
}
function mix(h, to, a) {
  const c = hexRgb(h), d = to === 'w' ? [255, 255, 255] : [62, 38, 78];
  return '#' + c.map((v, i) => Math.round(v + (d[i] - v) * a).toString(16).padStart(2, '0')).join('');
}
function shadeFill(fill, x, y, rx, ry) {
  if (typeof fill !== 'string' || fill[0] !== '#' || fill.length > 7) return fill;
  const r = Math.max(Math.abs(rx), Math.abs(ry), 1);
  const g = ctx.createRadialGradient(x - rx * 0.38, y - ry * 0.48, r * 0.05, x, y, r * 1.12);
  const c = hexRgb(fill), light = (c[0] + c[1] + c[2]) / 3 > 225;
  if (light) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, fill); g.addColorStop(1, '#e6d6ec'); }
  else { g.addColorStop(0, mix(fill, 'w', 0.6)); g.addColorStop(0.42, fill); g.addColorStop(1, mix(fill, 'd', 0.3)); }
  return g;
}
function ell(x, y, rx, ry, fill, stroke = true, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = stroke ? shadeFill(fill, x, y, rx, ry) : fill; ctx.fill(); }
  if (stroke) ctx.stroke();
}
function tri(a, b, c, d, e, f, fill, stroke = true) {
  ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) ctx.stroke();
}
function starPath(x, y, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.5 : r;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
}
function drawStar(x, y, r, col, ol = OL, lw = 2, rot = 0) {
  ctx.save(); ctx.lineJoin = 'round'; starPath(x, y, r, rot); ctx.fillStyle = col; ctx.fill();
  if (ol) { ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke(); } ctx.restore();
}
function heartPath(x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.9, y - s * 1.1, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.9, y - s * 1.1, x + s * 1.3, y, x, y + s * 0.9); ctx.closePath();
}
function drawHeart(x, y, s, col, ol = OL, lw = 2.5) {
  ctx.save(); heartPath(x, y, s); ctx.fillStyle = col; ctx.fill();
  if (ol) { ctx.lineWidth = lw; ctx.strokeStyle = ol; ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(x - s * 0.45, y - s * 0.35, s * 0.18, s * 0.12, -0.6, 0, 7); ctx.fill();
  ctx.restore();
}
function fluff(cx, cy, r, col, ol, lw = 3) {
  const C = [[0, 0, 1], [-0.95, 0.2, 0.68], [0.95, 0.2, 0.68], [-0.45, -0.4, 0.72], [0.48, -0.35, 0.66]];
  if (ol) { ctx.lineWidth = lw * 2; ctx.strokeStyle = ol; for (const c of C) { ctx.beginPath(); ctx.arc(cx + c[0] * r, cy + c[1] * r, c[2] * r, 0, 7); ctx.stroke(); } }
  ctx.fillStyle = shadeFill(col, cx, cy, r * 1.6, r * 1.2); for (const c of C) { ctx.beginPath(); ctx.arc(cx + c[0] * r, cy + c[1] * r, c[2] * r, 0, 7); ctx.fill(); }
}
function btn(x, y, w, h, label, cb, o = {}) {
  const hov = !o.disabled && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const r = o.r != null ? o.r : Math.min(18, h / 2), dy = hov ? -2 : 0;
  ctx.save();
  ctx.fillStyle = 'rgba(90,64,51,.25)'; rr(x, y + 5, w, h, r); ctx.fill();
  ctx.fillStyle = o.disabled ? '#ddd3dc' : (o.color || '#ff9ec4'); rr(x, y + dy, w, h, r); ctx.fill();
  if (hov) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill(); }
  ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.45)'; rr(x + 8, y + dy + 5, w - 16, Math.max(4, h * 0.22), 6); ctx.fill();
  if (o.disabled) txt(label, x + w / 2, y + h / 2 + dy + 1, o.size || 22, '#9a8f99');
  else txt(label, x + w / 2, y + h / 2 + dy + 1, o.size || 22, o.text || '#fff', 'center', o.text ? null : OL);
  ctx.restore();
  buttons.push({ x, y, w, h, cb, disabled: o.disabled, hold: o.hold, quiet: o.quiet });
}
function hitArea(x, y, w, h, cb, o = {}) { buttons.push({ x, y, w, h, cb, quiet: o.quiet }); }

/* ---------------- 캐릭터 ---------------- */
// 모찌 / 블루 : 귀가 축 늘어진 하얀 강아지
const MOCHI = { eyes: 'mochi' }, BLUE = { eyes: 'dot', ear: '#b9cdf5', bow: true };
function puppyEar(x, y, rot, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); ctx.ellipse(0, 14, 12.5, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = shadeFill('#ffffff', 0, 14, 12.5, 22); ctx.fill();
  if (col) {
    const g = ctx.createLinearGradient(0, -8, 0, 36);
    g.addColorStop(0, mix(col, 'd', 0.12)); g.addColorStop(0.7, col); g.addColorStop(1, 'rgba(255,255,255,0.5)');
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.stroke(); ctx.restore();
}
function drawFace(o, eyeY = -50, eyeX = 11, mouthY = -42) {
  const blink = !o.noBlink && (performance.now() % 3200) < 110;
  ctx.save(); ctx.globalAlpha *= 0.6;
  ell(-eyeX - 6, eyeY + 7, 7, 4.5, '#ffb3c6', false); ell(eyeX + 6, eyeY + 7, 7, 4.5, '#ffb3c6', false);
  ctx.restore();
  ctx.lineWidth = 2.6; ctx.strokeStyle = OL; ctx.lineCap = 'round';
  const face = o.face || 'normal';
  if (face === 'happy' || face === 'hurt') {
    ctx.beginPath();
    ctx.moveTo(-eyeX - 4, eyeY - 4); ctx.lineTo(-eyeX + 2, eyeY); ctx.lineTo(-eyeX - 4, eyeY + 4);
    ctx.moveTo(eyeX + 4, eyeY - 4); ctx.lineTo(eyeX - 2, eyeY); ctx.lineTo(eyeX + 4, eyeY + 4); ctx.stroke();
    if (face === 'hurt') { ctx.fillStyle = '#9fd3ff'; ctx.beginPath(); ctx.ellipse(eyeX + 16, eyeY - 10, 3.5, 5, 0, 0, 7); ctx.fill(); }
  } else if (face === 'sad') {
    ctx.beginPath(); ctx.arc(-eyeX, eyeY + 2, 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(eyeX, eyeY + 2, 4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = '#9fd3ff'; ctx.beginPath(); ctx.ellipse(-eyeX, eyeY + 8, 2.5, 4, 0, 0, 7); ctx.fill();
  } else if (blink) {
    ctx.beginPath(); ctx.moveTo(-eyeX - 4, eyeY); ctx.lineTo(-eyeX + 4, eyeY); ctx.moveTo(eyeX - 4, eyeY); ctx.lineTo(eyeX + 4, eyeY); ctx.stroke();
  } else if (o.eyes === 'mochi') {
    ctx.lineWidth = 1.6;
    ell(-eyeX, eyeY, 4.4, 5.8, '#9a86e0'); ell(eyeX, eyeY, 4.4, 5.8, '#6aa6ff');
    ell(-eyeX + 1.4, eyeY - 2, 1.7, 1.9, '#fff', false); ell(eyeX + 1.4, eyeY - 2, 1.7, 1.9, '#fff', false);
    ell(-eyeX - 1.3, eyeY + 2.4, 0.9, 0.9, '#fff', false); ell(eyeX - 1.3, eyeY + 2.4, 0.9, 0.9, '#fff', false);
  } else {
    ell(-eyeX, eyeY, 3.4, 4, '#3a2a22', false); ell(eyeX, eyeY, 3.4, 4, '#3a2a22', false);
    ell(-eyeX + 1, eyeY - 1.4, 1.2, 1.2, '#fff', false); ell(eyeX + 1, eyeY - 1.4, 1.2, 1.2, '#fff', false);
  }
  // 입
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-4, mouthY); ctx.quadraticCurveTo(0, mouthY + (face === 'sad' ? -3 : 7), 4, mouthY);
  if (face !== 'sad') { ctx.closePath(); ctx.fillStyle = '#e86a7a'; ctx.fill(); }
  ctx.stroke();
}
/* 직접 그린 캐릭터 그림 (2D 화면용) */
const SPR2 = {};
['mochi_excited', 'mochi_heart', 'mochi_sleep', 'mochi_peek', 'blue_front', 'blue_smile', 'blue_wow', 'blue_sleep', 'blue_peek', 'byeoli_front', 'byeoli_star', 'byeoli_angry', 'byeoli_sleep', 'byeoli_peek']
  .forEach(n => { const im = new Image(); im.onload = () => { SPR2[n] = im; }; im.src = 'art/' + n + '.png'; });
function sprite2D(n, x, y, s, o) {
  const im = SPR2[n]; if (!im) return false;
  const k = s * 0.4, w = im.width * k, h = im.height * k;
  const bob = o.running ? Math.abs(Math.sin(o.phase || 0)) * 4 * s : 0;
  ctx.save(); ctx.translate(x, y - bob); if (o.running) ctx.rotate(-0.06 + Math.sin(o.phase || 0) * 0.05); if (o.flip) ctx.scale(-1, 1);
  ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore(); return true;
}
function spriteName(who, o) {
  const f = o.face || 'normal';
  const T = { mochi: ['mochi_excited', 'mochi_heart', 'mochi_peek', 'mochi_peek', 'mochi_sleep'], blue: ['blue_front', 'blue_smile', 'blue_wow', 'blue_peek', 'blue_sleep'], byeoli: ['byeoli_front', 'byeoli_star', 'byeoli_angry', 'byeoli_peek', 'byeoli_sleep'] }[who];
  return o.slide ? T[4] : f === 'happy' ? T[1] : f === 'hurt' ? T[2] : f === 'sad' ? T[3] : T[0];
}
function drawPuppy(x, y, s, o = {}) {
  const who = o.bow ? 'blue' : 'mochi';
  if (sprite2D(spriteName(who, o), x, y, s, o)) {
    if (o.flower || o.hat) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth = 3; ctx.strokeStyle = OL;
      if (o.flower) { ctx.lineWidth = 2; for (let k = 0; k < 5; k++) { const a = k * 1.2566; ell(-34 + Math.cos(a) * 7, -70 + Math.sin(a) * 7, 6, 6, '#ff9ec4'); } ell(-34, -70, 4, 4, '#ffe066'); }
      if (o.hat) { ell(0, -84, 28, 7, '#8a6248'); ctx.fillStyle = shadeFill('#a57a5c', 0, -96, 16, 14); rr(-16, -108, 32, 24, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ff9ec4'; ctx.fillRect(-16, -90, 32, 5); }
      ctx.restore();
    }
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (o.flip) ctx.scale(-1, 1);
  if (o.slide) ctx.scale(1.25, 0.62);
  ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.lineJoin = 'round';
  const ph = o.phase || 0, run = o.running;
  ctx.translate(0, run ? -Math.abs(Math.sin(ph)) * 3 : 0);
  const f = run ? Math.sin(ph) * 6 : 0;
  ell(-11 + f, -4, 9, 6, '#fff'); ell(11 - f, -4, 9, 6, '#fff');
  ell(0, -22, 22, 19, '#fff');
  const a = run ? Math.cos(ph) * 3 : 0;
  ell(-15, -26 + a, 6, 7, '#fff'); ell(15, -26 - a, 6, 7, '#fff');
  if (o.heart) drawHeart(0, -28, 9, '#ff9bb3', OL, 2);
  if (o.bouquet) { for (let i = 0; i < 5; i++) ell(-6 + (i % 3) * 6, -36 + Math.floor(i / 3) * 6, 4, 4, '#9cc4ff', true); }
  ell(0, -52, 31, 25, '#fff');
  const flap = run ? Math.sin(ph) * 0.2 : Math.sin(performance.now() / 600) * 0.05;
  puppyEar(-26, -62, 0.38 + flap, o.ear); puppyEar(26, -62, -0.38 - flap, o.ear);
  if (o.bow) {
    ctx.lineWidth = 2;
    tri(0, -33, -10, -39, -10, -27, '#a9c8ff'); tri(0, -33, 10, -39, 10, -27, '#a9c8ff'); ell(0, -33, 3, 3, '#cfe0ff');
    ctx.lineWidth = 3;
  }
  if (o.flower) { ctx.lineWidth = 2; for (let k = 0; k < 5; k++) { const a = k * 1.2566; ell(-24 + Math.cos(a) * 6, -74 + Math.sin(a) * 6, 5, 5, '#ff9ec4'); } ell(-24, -74, 3.5, 3.5, '#ffe066'); ctx.lineWidth = 3; }
  if (o.hat) { ell(0, -74, 24, 6, '#8a6248'); ctx.fillStyle = shadeFill('#a57a5c', 0, -86, 14, 12); rr(-14, -96, 28, 22, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ff9ec4'; ctx.fillRect(-14, -80, 28, 5); }
  drawFace(o);
  ctx.restore();
}
// 별이 : 별 머리핀을 한 삼색 고양이
function drawCat(x, y, s, o = {}) {
  if (!o.sil && sprite2D(spriteName('byeoli', o), x, y, s, o)) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (o.flip) ctx.scale(-1, 1);
  const C = o.sil ? { w: '#4a4060', p: '#4a4060', b: '#4a4060', y: '#4a4060' } : { w: '#fffaf5', p: '#ffc2cf', b: '#c9a08a', y: '#ffd66b' };
  ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const ph = o.phase || 0, run = o.running;
  ctx.translate(0, run ? -Math.abs(Math.sin(ph)) * 3 : 0);
  const tw = Math.sin(performance.now() / 300) * 4;
  ctx.beginPath(); ctx.moveTo(16, -14); ctx.quadraticCurveTo(42, -20 + tw, 34, -42);
  ctx.lineWidth = 11; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = C.w; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = OL; ell(34, -42, 5, 5, C.b);
  const f = run ? Math.sin(ph) * 6 : 0;
  ell(-10 + f, -4, 8.5, 6, C.w); ell(10 - f, -4, 8.5, 6, C.w);
  ell(0, -22, 21, 18, C.w);
  ell(-14, -26, 6, 7, C.w); ell(14, -26, 6, 7, C.w);
  if (o.star) drawStar(0, -30, 11, C.y, OL, 2);
  tri(-28, -58, -21, -88, -4, -72, C.w); tri(28, -58, 21, -88, 4, -72, C.b);
  if (!o.sil) { ctx.lineWidth = 0; tri(-23, -64, -20, -80, -11, -70, C.p, false); ctx.lineWidth = 3; }
  ell(0, -50, 30, 24, C.w);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, -50, 30, 24, 0, 0, 7); ctx.clip(); ell(19, -66, 17, 13, C.b, false); ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, -50, 30, 24, 0, 0, 7); ctx.stroke();
  drawStar(22, -66, 9, C.y, OL, 2, 0.2);
  if (!o.sil) drawFace(Object.assign({ eyes: 'dot' }, o), -48, 11, -40);
  else { txt('?', 0, -48, 26, '#fff'); }
  ctx.restore();
}
// 보스
const BOSS_TYPES = ['robot', 'ufo', 'octo', 'golem', 'alien'];
function angryFace(ex, ey, eyeCol = '#3a2a22') {
  ell(-ex, ey, 6, 7, eyeCol, false); ell(ex, ey, 6, 7, eyeCol, false);
  ell(-ex + 2, ey - 2, 2, 2, '#fff', false); ell(ex + 2, ey - 2, 2, 2, '#fff', false);
  ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.strokeStyle = OL;
  ctx.beginPath(); ctx.moveTo(-ex - 11, ey - 17); ctx.lineTo(-ex + 8, ey - 10); ctx.moveTo(ex + 11, ey - 17); ctx.lineTo(ex - 8, ey - 10); ctx.stroke();
  ctx.save(); ctx.globalAlpha *= 0.5; ell(-ex - 10, ey + 14, 9, 5, '#ff9bb3', false); ell(ex + 10, ey + 14, 9, 5, '#ff9bb3', false); ctx.restore();
}
function drawBoss(type, x, y, s, t, hurt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (hurt > 0 && Math.floor(t * 30) % 2 === 0) ctx.globalAlpha = 0.5;
  ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  switch (type) {
    case 'robot': {
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -78); ctx.lineTo(0, -104); ctx.stroke();
      ell(0, -110, 10, 10, Math.floor(t * 4) % 2 ? '#ff6b8b' : '#ffd66b');
      ell(-86, 10 + Math.sin(t * 4) * 8, 18, 26, '#cfd8ea'); ell(86, 10 - Math.sin(t * 4) * 8, 18, 26, '#cfd8ea');
      const bg = ctx.createLinearGradient(-70, -78, 70, 80); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.5, '#dfe6f2'); bg.addColorStop(1, '#8f9ab8');
      ctx.fillStyle = bg; rr(-70, -78, 140, 140, 34); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2e3550'; rr(-52, -58, 104, 70, 20); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.shadowColor = '#7fe0ff'; ctx.shadowBlur = 14; angryFace(24, -26, '#7fe0ff'); ctx.restore();
      ctx.fillStyle = '#ff9ec4'; rr(-30, 26, 60, 18, 9); ctx.fill(); ctx.stroke();
      ell(-46, 76, 22, 14, '#8f9ab8'); ell(46, 76, 22, 14, '#8f9ab8');
      break;
    }
    case 'ufo': {
      ctx.save(); ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 6); ctx.fillStyle = '#fff6a8';
      ctx.beginPath(); ctx.moveTo(-40, 30); ctx.lineTo(40, 30); ctx.lineTo(90, 190); ctx.lineTo(-90, 190); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, -20, 52, 50, 0, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = shadeFill('#bfefff', 0, -40, 52, 40); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, -20, 50, 48, 0, Math.PI, 0); ctx.clip();
      ell(0, -26, 26, 24, '#b8f06a'); angryFace(10, -30); ctx.restore();
      ell(0, 0, 110, 32, '#ffb3d1');
      for (let k = 0; k < 7; k++) { const a = k / 6; ctx.save(); ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 10; ell(-84 + a * 168, 6 + Math.sin(a * Math.PI) * 10, 7, 7, (Math.floor(t * 8) + k) % 2 ? '#ffe066' : '#fff'); ctx.restore(); }
      break;
    }
    case 'alien': {
      ctx.lineWidth = 4;
      ctx.fillStyle = shadeFill('#8a56c9', 0, 40, 100, 70);
      ctx.beginPath(); ctx.moveTo(-60, -10); ctx.quadraticCurveTo(-120, 80, -90, 110); ctx.lineTo(90, 110); ctx.quadraticCurveTo(120, 80, 60, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 30, -70); ctx.quadraticCurveTo(s * 60, -120, s * 44 + Math.sin(t * 3) * 6, -140); ctx.stroke();
        ctx.save(); ctx.shadowColor = '#ff7ad1'; ctx.shadowBlur = 16; ell(s * 44 + Math.sin(t * 3) * 6, -140, 10, 10, '#ff7ad1'); ctx.restore();
      }
      ell(0, -10, 78, 72, '#b8f06a');
      ctx.beginPath(); ctx.moveTo(-40, -74); ctx.lineTo(-44, -112); ctx.lineTo(-20, -92); ctx.lineTo(0, -122); ctx.lineTo(20, -92); ctx.lineTo(44, -112); ctx.lineTo(40, -74); ctx.closePath();
      ctx.fillStyle = shadeFill('#ffd34d', 0, -96, 44, 26); ctx.fill(); ctx.stroke();
      ell(0, -92, 6, 6, '#ff6b8b');
      ctx.save(); ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 18; angryFace(30, -14, '#ffe066'); ell(0, -38, 9, 11, '#ffe066', false); ctx.restore();
      ctx.lineWidth = 3; ctx.fillStyle = '#3a2a3a';
      ctx.beginPath(); ctx.moveTo(-24, 18); ctx.quadraticCurveTo(0, 42, 24, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
      tri(-12, 19, -6, 26, 0, 20, '#fff', false); tri(4, 20, 10, 26, 14, 19, '#fff', false);
      break;
    }
    case 'bear': {
      ell(-50, -56, 21, 21, '#ffb6d5'); ell(50, -56, 21, 21, '#ffb6d5');
      ell(-50, -56, 10, 10, '#ff8fbf', false); ell(50, -56, 10, 10, '#ff8fbf', false);
      fluff(0, 0, 60, '#ffc4de', OL, 2.5);
      ctx.lineWidth = 3; ell(0, 20, 24, 16, '#fff0f6'); ell(0, 12, 7, 5, OL, false);
      angryFace(26, -12);
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 34, 8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      break;
    }
    case 'golem': {
      ctx.lineWidth = 4;
      ctx.fillStyle = '#7d72a8'; rr(-100, -14 + Math.sin(t * 3) * 6, 32, 62, 15); ctx.fill(); ctx.stroke();
      rr(68, -14 - Math.sin(t * 3) * 6, 32, 62, 15); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shadeFill('#a59bc7', 0, 0, 90, 90); rr(-72, -78, 144, 152, 44); ctx.fill(); ctx.stroke();
      for (const c of [[-40, 30, 12], [30, 42, 9], [45, -45, 10], [-48, -40, 8], [8, -58, 7]]) ell(c[0], c[1], c[2], c[2] * 0.7, '#857aad', false);
      ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4); ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(-40, 10); ctx.lineTo(-30, 50); ctx.moveTo(60, -10); ctx.lineTo(44, 20); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 14; angryFace(28, -12, '#ffe066'); ctx.restore();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-18, 18); ctx.lineTo(-9, 12); ctx.lineTo(0, 18); ctx.lineTo(9, 12); ctx.lineTo(18, 18); ctx.stroke();
      break;
    }
    case 'octo': {
      for (let i = 0; i < 6; i++) {
        const bx = -50 + i * 20;
        ctx.beginPath(); ctx.moveTo(bx, 20);
        for (let k = 1; k <= 6; k++) ctx.lineTo(bx + Math.sin(t * 4 + i + k * 0.8) * 9 + (i - 2.5) * k * 2.2, 20 + k * 13);
        ctx.lineWidth = 18; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 12; ctx.strokeStyle = '#c9b4ff'; ctx.stroke();
      }
      ctx.lineWidth = 4; ctx.strokeStyle = OL;
      ctx.beginPath(); ctx.ellipse(0, -10, 74, 64, 0, Math.PI, 0); ctx.quadraticCurveTo(70, 34, 0, 30); ctx.quadraticCurveTo(-70, 34, -74, -10); ctx.closePath();
      ctx.save(); ctx.shadowColor = '#9fe6ff'; ctx.shadowBlur = 25; ctx.fillStyle = shadeFill('#b49cff', 0, -20, 74, 60); ctx.fill(); ctx.restore(); ctx.stroke();
      ell(-30, -44, 16, 9, 'rgba(255,255,255,.6)', false, -0.5);
      angryFace(28, -10);
      ctx.lineWidth = 3; ell(0, 12, 7, 6, '#ff9bb3');
      break;
    }
    case 'thunder': {
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-8, 30); ctx.lineTo(18, 30); ctx.lineTo(4, 66); ctx.lineTo(22, 66); ctx.lineTo(-14, 120); ctx.lineTo(-2, 78); ctx.lineTo(-20, 78); ctx.closePath();
      ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.stroke();
      fluff(0, 0, 60, '#c8c4da', OL, 2.5);
      angryFace(24, -4);
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-12, 22); ctx.lineTo(-4, 16); ctx.lineTo(4, 22); ctx.lineTo(12, 16); ctx.stroke();
      if (Math.floor(t * 6) % 2) { drawStar(-70, -40, 8, '#ffe066'); drawStar(72, 10, 7, '#ffe066'); }
      break;
    }
    case 'king': {
      ctx.lineWidth = 4;
      fluff(0, 6, 70, '#6b5aa0', OL, 2.5);
      ctx.beginPath(); ctx.moveTo(-44, -54); ctx.lineTo(-48, -100); ctx.lineTo(-22, -76); ctx.lineTo(0, -110); ctx.lineTo(22, -76); ctx.lineTo(48, -100); ctx.lineTo(44, -54); ctx.closePath();
      ctx.fillStyle = '#ffd34d'; ctx.fill(); ctx.stroke();
      ell(0, -72, 6, 6, '#ff6b8b'); ell(-30, -66, 4, 4, '#7fd3ff'); ell(30, -66, 4, 4, '#7fd3ff');
      angryFace(28, -6, '#ffe066');
      ctx.lineWidth = 3; ctx.fillStyle = '#3a2a3a';
      ctx.beginPath(); ctx.moveTo(-22, 18); ctx.quadraticCurveTo(0, 40, 22, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
      tri(-12, 19, -6, 26, 0, 20, '#fff', false); tri(4, 20, 10, 26, 14, 19, '#fff', false);
      break;
    }
  }
  ctx.restore();
}
function drawSlime(x, y, col, t, s = 1) {
  ctx.save(); ctx.translate(x, y);
  const sq = Math.sin(t * 8) * 0.08; ctx.scale(s * (1 - sq), s * (1 + sq));
  ctx.lineWidth = 3; ctx.strokeStyle = OL;
  ctx.beginPath(); ctx.moveTo(-22, 0); ctx.bezierCurveTo(-24, -30, -12, -38, 0, -38); ctx.bezierCurveTo(12, -38, 24, -30, 22, 0); ctx.closePath();
  ctx.fillStyle = col; ctx.fill(); ctx.stroke();
  ell(-9, -27, 5, 3, 'rgba(255,255,255,.65)', false, -0.5);
  ell(-7, -17, 2.6, 3.4, OL, false); ell(7, -17, 2.6, 3.4, OL, false);
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -25); ctx.lineTo(-4, -22); ctx.moveTo(12, -25); ctx.lineTo(4, -22); ctx.stroke();
  ctx.save(); ctx.globalAlpha = 0.5; ell(-13, -10, 4, 2.5, '#ff8fab', false); ell(13, -10, 4, 2.5, '#ff8fab', false); ctx.restore();
  ctx.restore();
}

/* ---------------- 세계 ---------------- */
const WORLDS = [
  { name: '모찌네 동네', sky: ['#ffcfe4', '#fff6fb'], far: '#ffdcec', near: '#ffc2da', ground: '#ffd96a', top: '#fff6d0', tile: '#e8b84a', slime: '#b8f06a', spike: '#ff6f9e', deco: 'house', light: 'sun', shot: '#ffffff',
    chaser: { key: 'gomsun', name: '곰순이 아주머니', short: '곰순이', img: 'gomsun_angry', happy: 'gomsun_happy', weapon: 'claw', flip: true, hgt: 2.6 } },
  { name: '놀이터 가는 길', sky: ['#cfe9ff', '#fff6fb'], far: '#d8f0d0', near: '#bfe6b4', ground: '#f3d9b1', top: '#fff6e6', tile: '#c9a27a', slime: '#ffb3d1', spike: '#ff8fb8', deco: 'house', light: 'sun', shot: '#ff8fc8',
    chaser: { key: 'rose', name: '로즈', short: '로즈', img: 'rose_angry', happy: 'rose_happy', weapon: 'flower', flip: true, hgt: 2.4 } },
  { name: '놀이터', sky: ['#bfe3ff', '#fff3c8'], far: '#ffe6b0', near: '#f1dca8', ground: '#9fd3ff', top: '#e8f4ff', tile: '#6fa8d8', slime: '#9fe6c8', spike: '#ffb36b', deco: 'house', light: 'sun', shot: '#ffffff',
    chaser: { key: 'boogie', name: '부기', short: '부기', img: 'boogie_angry', happy: 'boogie_happy', weapon: 'letter', front: true, flip: true, hgt: 2.3 } },
  { name: '주민회관 가는 길', sky: ['#6a5a9a', '#ffb08a'], far: '#9a7aa8', near: '#7a6a9a', ground: '#c9b8ff', top: '#f0e8ff', tile: '#8a7ab8', slime: '#ff9ccf', spike: '#ffe066', deco: 'house', light: 'sun', shot: '#8a5a3a',
    chaser: { key: 'bamtol', name: '밤톨이', short: '밤톨이', img: 'bamtol_angry', happy: 'bamtol_happy', weapon: 'thorn', flip: false, hgt: 2.2 } },
  { name: '마을 입구 가는 밤길', sky: ['#1b2250', '#4a4a8a'], far: '#2e3470', near: '#3a4078', ground: '#7a8ac8', top: '#c8d0ff', tile: '#5a64a0', slime: '#9fe6ff', spike: '#ffe066', deco: 'house', light: 'moons', shot: '#ffffff',
    chaser: { key: 'olly', name: '올리', short: '올리', img: 'olly_angry', happy: 'olly_happy', weapon: 'ring', flip: false, hgt: 2.4 } },
];
function hills(col, cam, par, base, amp, freq) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W + 16; x += 16) {
    const wx = x + cam * par;
    ctx.lineTo(x, base - Math.abs(Math.sin(wx * freq)) * amp - Math.sin(wx * freq * 0.37) * amp * 0.4);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.stroke();
}
function drawDeco(wi, cam, t) {
  const par = 0.45, sp = 260, start = Math.floor(cam * par / sp) - 1;
  ctx.lineWidth = 3; ctx.strokeStyle = OL;
  for (let i = start; i < start + 6; i++) {
    const m = ((i % 7) + 7) % 7;
    const x = i * sp - cam * par + m * 11, h = (m * 13) % 40, by = GROUND + 6;
    switch (WORLDS[wi].deco) {
      case 'house': {
        const c = ['#fff4e0', '#e8f3ff', '#fff0f6'][m % 3], roof = ['#ff9ec4', '#9fc4ff', '#ffc66b'][m % 3];
        ctx.fillStyle = c; rr(x - 40, by - 80 - h * 0.5, 80, 80 + h * 0.5, 8); ctx.fill(); ctx.stroke();
        tri(x - 52, by - 78 - h * 0.5, x, by - 124 - h * 0.5, x + 52, by - 78 - h * 0.5, roof);
        ctx.fillStyle = '#fff3a8'; rr(x - 26, by - 60 - h * 0.5, 18, 18, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c99a7a'; rr(x + 6, by - 40, 20, 40, 8); ctx.fill(); ctx.stroke();
        break;
      }
      case 'moon': {
        ctx.fillStyle = '#c5c0e0'; ctx.beginPath(); ctx.ellipse(x, by - 10, 40 + h * 0.5, 12, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#a9a3cf'; ctx.beginPath(); ctx.ellipse(x, by - 8, 26 + h * 0.4, 7, 0, 0, 7); ctx.fill();
        if (m % 3 === 0) { ctx.fillStyle = '#fff'; rr(x + 40, by - 90, 4, 80, 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ff9ec4'; tri(x + 44, by - 90, x + 78, by - 78, x + 44, by - 66, '#ff9ec4'); drawHeart(x + 56, by - 78, 5, '#fff', null); }
        break;
      }
      case 'planet': {
        const yy = by - 200 - h * 2 + Math.sin(t + i) * 8, r = 16 + m * 4, c = ['#ff9ec4', '#9fd3ff', '#ffd66b', '#b8f06a'][m % 4];
        ell(x, yy, r, r, c);
        ctx.save(); ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, yy, r * 1.7, r * 0.45, -0.3, 0, 7); ctx.stroke(); ctx.restore();
        ctx.fillStyle = '#9b8fd6'; ctx.beginPath(); ctx.ellipse(x + 60, by - 6, 30, 16, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
        break;
      }
      case 'alien': {
        ctx.save(); ctx.strokeStyle = OL; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x, by); ctx.quadraticCurveTo(x - 20, by - 60, x + 6, by - 110 - h); ctx.stroke();
        ctx.strokeStyle = '#7fe0a8'; ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
        const glow = 0.6 + 0.4 * Math.sin(t * 3 + i);
        ctx.save(); ctx.globalAlpha = glow; ell(x + 6, by - 118 - h, 16, 16, ['#ff7ad1', '#ffe066', '#9fd3ff'][m % 3]); ctx.restore();
        ctx.fillStyle = '#c8a4ff'; ctx.beginPath(); ctx.ellipse(x + 70, by - 34, 30, 18, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; rr(x + 62, by - 34, 16, 34, 6); ctx.fill(); ctx.stroke();
        break;
      }
      case 'lolli': {
        ctx.fillStyle = '#fff'; rr(x - 4, by - 120 - h, 8, 120 + h, 4); ctx.fill(); ctx.stroke();
        const c = ['#ff9ec4', '#ffd66b', '#a9e5ff'][m % 3];
        ell(x, by - 132 - h, 28, 28, c);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath();
        for (let a = 0; a < 12; a += 0.3) ctx.lineTo(x + Math.cos(a) * a * 2, by - 132 - h + Math.sin(a) * a * 2);
        ctx.stroke(); ctx.strokeStyle = OL; ctx.lineWidth = 3;
        break;
      }
      case 'cookieTree': {
        ctx.fillStyle = '#a8703f'; rr(x - 9, by - 110 - h, 18, 110 + h, 6); ctx.fill(); ctx.stroke();
        fluff(x, by - 130 - h, 42, '#e8b97a', OL, 1.5);
        for (let k = 0; k < 4; k++) ell(x - 22 + k * 15, by - 136 - h + (k % 2) * 14, 4, 3, '#6b3f24', false);
        break;
      }
      case 'bubble': {
        for (let k = 0; k < 3; k++) {
          const yy = by - 40 - ((t * 40 + k * 110 + m * 60) % 340), xx = x + Math.sin(t * 2 + k) * 10 + k * 30;
          ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(xx, yy, 8 + k * 4, 0, 7); ctx.stroke();
          ell(xx - 3, yy - 3, 2, 2, 'rgba(255,255,255,.9)', false);
        }
        ctx.fillStyle = '#ff9ec4'; ctx.strokeStyle = OL; ctx.lineWidth = 3;
        if (m % 2) { ctx.beginPath(); ctx.moveTo(x, by); ctx.quadraticCurveTo(x - 10, by - 40, x + 4, by - 70 - h); ctx.lineWidth = 6; ctx.strokeStyle = '#7fcf9a'; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = OL; }
        break;
      }
      case 'cloud': {
        ctx.fillStyle = '#fff'; rr(x - 22, by - 100 - h, 44, 100 + h, 14); ctx.fill(); ctx.stroke();
        fluff(x, by - 110 - h, 40, '#fff', OL, 1.5);
        break;
      }
      case 'castle': {
        ctx.fillStyle = '#3d3563'; rr(x - 28, by - 170 - h, 56, 170 + h, 6); ctx.fill();
        tri(x - 36, by - 168 - h, x, by - 220 - h, x + 36, by - 168 - h, '#2e2850', false);
        ctx.fillStyle = (Math.floor(t * 2 + m) % 3) ? '#ffe9a0' : '#ffd34d'; rr(x - 8, by - 140 - h, 16, 22, 8); ctx.fill();
        break;
      }
    }
  }
}
function drawBG(wi, cam, t) {
  if (W3D) { backdrop.wi = wi; backdrop.cam = cam; return; }
  const Wd = WORLDS[wi];
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, Wd.sky[0]); g.addColorStop(1, Wd.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (Wd.stars) {
    for (let i = 0; i < 50; i++) {
      const sx = (i * 137 - cam * 0.03) % W, sy = (i * 71) % 300;
      ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i));
      drawStar((sx + W) % W, sy + 10, 1.5 + (i % 3), '#fff6c2', null);
    }
    ctx.globalAlpha = 1;
    // 성운
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18;
    const ng = ctx.createRadialGradient(300, 120, 10, 300, 120, 260); ng.addColorStop(0, '#ff7ad1'); ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  // 광원 (빛 번짐)
  const lx = 800, ly = 95;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(lx, ly, 10, lx, ly, 380);
  lg.addColorStop(0, Wd.stars ? 'rgba(160,200,255,.35)' : 'rgba(255,245,200,.55)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); ctx.restore();
  if (Wd.light === 'sun') ell(lx, ly, 44, 44, '#fff3b0', false);
  if (Wd.light === 'rainbow') {
    ctx.save(); ctx.globalAlpha = 0.55; ctx.lineWidth = 14;
    ['#ff9ec4', '#ffd66b', '#b8f0a0', '#9fd3ff', '#c9b8ff'].forEach((c, k) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(640, 420, 300 - k * 14, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); });
    ctx.restore(); ell(lx, ly, 40, 40, '#fff6c8', false);
  }
  if (Wd.light === 'earth') { ell(lx, ly, 46, 46, '#6fb6ff'); ctx.save(); ctx.globalAlpha = 0.9; ell(lx - 14, ly - 8, 16, 11, '#8fe0a0', false); ell(lx + 16, ly + 14, 12, 8, '#8fe0a0', false); ctx.restore(); }
  if (Wd.light === 'moons') { ell(lx, ly, 40, 40, '#e8d6ff'); ell(lx - 110, ly + 40, 20, 20, '#ffb3e0'); }
  // 아주 먼 산 (대기 원근)
  ctx.save(); ctx.globalAlpha = 0.45; hills(mix(Wd.far, 'w', 0.35), cam, 0.08, 300, 110, 0.003); ctx.restore();
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 260 - cam * 0.1) % (W + 320) + W + 320) % (W + 320) - 160;
    ctx.globalAlpha = Wd.stars ? 0.3 : 0.95;
    fluff(cx, 60 + (i * 37) % 90, 22 + (i % 3) * 6, '#ffffff', null);
    ctx.globalAlpha = 1;
  }
  hills(Wd.far, cam, 0.2, 330, 70, 0.005);
  // 안개층
  const fg = ctx.createLinearGradient(0, 250, 0, 400); fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, Wd.stars ? 'rgba(180,160,255,.28)' : 'rgba(255,255,255,.45)');
  ctx.fillStyle = fg; ctx.fillRect(0, 250, W, 150);
  drawDeco(wi, cam, t);
  hills(Wd.near, cam, 0.5, 395, 40, 0.009);
  // 떠다니는 빛가루
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const px = ((i * 173 - cam * (0.3 + (i % 3) * 0.2) + Math.sin(t + i) * 20) % W + W) % W, py = 60 + (i * 97 + t * 12 * (1 + i % 2)) % 340;
    ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 2 + i);
    ctx.fillStyle = Wd.stars ? '#c9b8ff' : '#fff6d0'; ctx.beginPath(); ctx.arc(px, py, 1.5 + (i % 3), 0, 7); ctx.fill();
  }
  ctx.restore();
}
// 전경(카메라 앞) 흐릿한 실루엣 – 깊이감
function drawForeground(wi, cam) {
  if (W3D) return;
  const Wd = WORLDS[wi], sp = 820, par = 1.45, start = Math.floor(cam * par / sp) - 1;
  ctx.save(); ctx.filter = 'blur(5px)'; ctx.globalAlpha = 0.9;
  ctx.fillStyle = mix(Wd.near, 'd', 0.55);
  for (let i = start; i < start + 3; i++) {
    const x = i * sp - cam * par + ((i * 131) % 200), m = ((i % 4) + 4) % 4;
    if (m === 3) continue;
    ctx.beginPath(); ctx.ellipse(x, H + 10, 90 + m * 30, 60 + m * 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 70, H + 20, 60, 50, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function vignette(a = 0.38) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(30,15,45,${a})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function groundShadow(x, feetY, w, baseY = GROUND) {
  const hgt = Math.max(0, baseY - feetY), k = Math.max(0.25, 1 - hgt / 260);
  ctx.save(); ctx.globalAlpha = 0.28 * k; ctx.fillStyle = '#2a1830';
  ctx.beginPath(); ctx.ellipse(x, baseY + 2, w * k, w * 0.22 * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawGroundSeg(sx, w, Wd) {
  ctx.save();
  const gg = ctx.createLinearGradient(0, GROUND, 0, H);
  gg.addColorStop(0, Wd.ground); gg.addColorStop(1, mix(Wd.ground, 'd', 0.55));
  ctx.fillStyle = gg; rr(sx, GROUND, w, H - GROUND + 30, 12); ctx.fill();
  ctx.save(); ctx.clip();
  // 구멍 쪽 옆면 그림자
  const sg = ctx.createLinearGradient(sx, 0, sx + 26, 0); sg.addColorStop(0, 'rgba(40,20,50,.35)'); sg.addColorStop(1, 'rgba(40,20,50,0)');
  ctx.fillStyle = sg; ctx.fillRect(sx, GROUND, 26, H);
  const sg2 = ctx.createLinearGradient(sx + w, 0, sx + w - 26, 0); sg2.addColorStop(0, 'rgba(40,20,50,.35)'); sg2.addColorStop(1, 'rgba(40,20,50,0)');
  ctx.fillStyle = sg2; ctx.fillRect(sx + w - 26, GROUND, 26, H);
  ctx.fillStyle = 'rgba(40,20,50,.18)'; ctx.fillRect(sx, GROUND + 22, w, 6);
  ctx.strokeStyle = Wd.tile; ctx.lineWidth = 2;
  for (let row = 0; row < 3; row++) {
    const y = GROUND + 18 + row * 36;
    ctx.beginPath(); ctx.moveTo(sx, y + 18); ctx.lineTo(sx + w, y + 18); ctx.stroke();
    const off = row % 2 ? 24 : 0;
    for (let tx = sx - ((sx % 48) + 48) % 48 + off; tx < sx + w; tx += 48) { ctx.beginPath(); ctx.moveTo(tx, y - 18); ctx.lineTo(tx, y + 18); ctx.stroke(); }
  }
  ctx.fillStyle = Wd.top; ctx.fillRect(sx, GROUND - 2, w, 12);
  ctx.beginPath();
  for (let tx = sx; tx < sx + w; tx += 24) { ctx.moveTo(tx, GROUND + 10); ctx.arc(tx + 12, GROUND + 10, 12, 0, Math.PI); }
  ctx.fill();
  ctx.restore();
  rr(sx, GROUND, w, H - GROUND + 30, 12); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  ctx.restore();
}
function drawGround(cam, gaps, wi) {
  if (W3D) return;
  const Wd = WORLDS[wi], a0 = cam - 60, end = cam + W + 60;
  let cur = a0;
  for (const g of gaps) {
    if (g.x1 < a0 || g.x0 > end) continue;
    if (g.x0 > cur) drawGroundSeg(cur - cam, g.x0 - cur, Wd);
    cur = Math.max(cur, g.x1);
  }
  if (cur < end) drawGroundSeg(cur - cam, end - cur, Wd);
}

/* ---------------- 스토리 ---------------- */
const STAGE_LINES = [
  ['모찌', '동네가 이상해졌어… 일단 놀이터로 가자!'],
  ['모찌', '골목마다 장애물이 가득해. 조심조심!'],
  ['모찌', '뒤에서 곰순이 아주머니가 쫓아와! 달려!'],
  ['모찌', '아주머니 발톱이 더 많이 날아와!'],
  ['모찌', '어딘가에 약병이 있을 거야. 꼭 찾아야 해!'],
  ['모찌', '꽃향기 나는 산책길이야. 놀이터까지 얼마 안 남았어!'],
  ['모찌', '울타리 너머로 놀이터가 보일 것 같아!'],
  ['모찌', '로즈 언니가 꽃을 던져! 꽃은 독이야!'],
  ['모찌', '눈앞이 빙글빙글… 정신 차리자!'],
  ['모찌', '약병을 찾아서 로즈 언니를 구하자!'],
  ['블루', '셋이 함께라면 무섭지 않아! 부기 아저씨를 쫓아가자!'],
  ['별이', '놀이터 기구 사이로 길이 복잡해! 발밑 조심!'],
  ['별이', '부기 아저씨가 편지를 던져! 피해!'],
  ['블루', '조금만 더! 아저씨를 놓치면 안 돼!'],
  ['모찌', '이번엔 꼭 붙잡자! 약병도 잊지 마!'],
  ['별이', '주민회관까지 달려가자!'],
  ['블루', '해가 지고 있어. 서두르자!'],
  ['모찌', '밤톨이가 가시를 날려! 맞으면 점프를 못 해!'],
  ['별이', '가시가 점점 많아져! 슬라이드도 잊지 마!'],
  ['모찌', '약병을 찾아서 밤톨이를 구하자!'],
  ['별이', '깜깜한 밤길이야. 마을 입구까지 달려가자!'],
  ['블루', '반딧불이 반짝여… 발밑을 잘 봐!'],
  ['모찌', '올리가 음파 링을 뿜어! 테두리에 닿으면 안 돼!'],
  ['별이', '링이 점점 많아져! 크기를 보고 피해!'],
  ['모찌', '약병을 찾아서 올리를 구하자!'],
];
// 대사 : [말하는 사람, 글, { img: 큰 그림, pic: 이웃 그림, group: 'trio'|'mochi', letter: 편지 }]
const HOUSE = { img: 'story_house' }, PHONE = { phone: true }, TRIO = { group: 'trio' };
const HALL = { img: 'story_hall' }, INSIDE = { img: 'hall_inside' }, HALL_NIGHT = { img: 'story_hall', night: true };   // 전화 : 말하는 친구 그림만
const STORY = {
  prologue: [
    ['', '몽글몽글 마을에 사는 하얀 강아지 모찌.', HOUSE],
    ['', '오늘도 단짝 블루, 친구 별이와 해가 질 때까지 신나게 놀았어요.', TRIO],
    ['모찌', '오늘 진짜 재밌었다! 내일 또 놀자 ♡', TRIO],
    ['블루', '응! 내일 놀이터에서 만나 ♡', TRIO],
    ['별이', '늦으면 안 돼! 안녕~!', TRIO],
    ['', '모찌는 신나게 집으로 돌아왔어요.', HOUSE],
    ['모찌', '엄마, 아빠! 다녀왔습니다~!', HOUSE],
    ['', '…… 집 안이 조용해요. 아무도 대답하지 않아요.', HOUSE],
    ['모찌', '엄마…? 아빠…? 어디 계세요…?'],
    ['', '모찌는 얼른 친구들에게 전화를 걸었어요.', PHONE],
    ['모찌', '블루야! 우리 집에 엄마 아빠가 안 계셔…!', PHONE],
    ['블루', '뭐?! 우리 집도 아무도 없어…!', PHONE],
    ['별이', '우리 집도야! 엄마 아빠가 갑자기 사라졌어!', PHONE],
    ['모찌', '…그럼 놀이터에서 만나자. 같이 찾아보자!', PHONE],
    ['블루', '응, 놀이터에서 만나! 조심해서 와, 모찌야!', PHONE],
    ['', '전화를 끊고, 모찌는 현관문을 열었어요.', HOUSE],
    ['', '그런데… 늘 보던 동네가 아니었어요. 길 곳곳에 이상한 장애물들이 가득했어요!'],
    ['모찌', '이게 다 뭐야…? 일단 친구들을 만나러 가야 해!'],
    ['', '[조작] 스페이스·↑ 점프(2단)  ↓ 슬라이드  Q 하트  W 리본 보호막  E 무지개 대시'],
  ],
  chase0: [
    ['', '그때, 뒤에서 쿵쿵 발소리가 들렸어요.'],
    ['곰순이 아주머니', '크르릉…! 꼬마 강아지… 놓치지 않겠다…!', { pic: 'gomsun_angry' }],
    ['모찌', '곰순이 아주머니?! 맛있는 밥을 해 주시던 아주머니가 왜…?', { pic: 'gomsun_angry' }],
    ['모찌', '머리에 이상한 기계가 붙어 있어! 누군가 조종하고 있나 봐!', { pic: 'gomsun_angry' }],
    ['', '흰 발톱이 뒤에서 날아와요! 낮게 오면 점프, 높게 오면 ↓ 슬라이드!'],
    ['', '발톱에 맞을 때마다 아주머니가 가까워져요. 4번 맞으면 붙잡혀요!'],
    ['', '하트를 다 잃기 전에 목표 지점까지 달려요. Q를 누르면 뒤로도 하트가 날아가 아주머니를 멈칫하게 해요.'],
  ],
  pre0: [
    ['', '이번 길 어딘가에 반짝이는 약병이 숨어 있어요. 아주 높은 곳에 있어서 2단 점프를 잘 써야 해요!'],
    ['모찌', '저 약이면 곰순이 아주머니를 원래대로 되돌릴 수 있을 거야!'],
  ],
  rescue0: [
    ['', '목표 지점에 도착하자, 곰순이 아주머니가 털썩 주저앉았어요.', { pic: 'gomsun_angry' }],
    ['모찌', '아주머니, 이거 드세요. 길에서 찾은 약이에요!', { pic: 'gomsun_angry' }],
    ['', '모찌가 약병을 건네자, 아주머니 머리의 기계가 펑! 하고 떨어졌어요.', { pic: 'gomsun_happy' }],
    ['곰순이 아주머니', '어머… 모찌야? 내가 왜 여기 있지…? 머리가 핑 돌아…', { pic: 'gomsun_happy' }],
    ['모찌', '다행이다! 아주머니가 돌아오셨어요!', { pic: 'gomsun_happy' }],
    ['곰순이 아주머니', '고마워, 모찌야. 친구들 만나러 가는 길이니? 조심해서 가렴 ♡', { pic: 'gomsun_happy' }],
    ['', '모찌는 다시 놀이터를 향해 달려가요.'],
  ],
  nopotion0: [
    ['', '목표 지점에 도착했지만, 곰순이 아주머니는 아직 사나운 얼굴이에요.', { pic: 'gomsun_angry' }],
    ['모찌', '약병을 못 찾았어… 이대로는 아주머니가 돌아오지 않으실 거야.', { pic: 'gomsun_angry' }],
    ['', '곰순이 아주머니를 구하지 않을 거야?', { pic: 'gomsun_angry' }],
  ],
  intro1: [
    ['', '모찌는 놀이터로 가는 산책길로 들어섰어요. 꽃 향기가 솔솔 나요.'],
    ['모찌', '블루랑 별이는 무사할까…? 서두르자!'],
  ],
  chase1: [
    ['', '꽃집 쪽에서 꽃잎이 휘날리더니, 누군가 달려왔어요.'],
    ['로즈', '킁킁… 강아지 냄새…! 꽃으로 꽁꽁 묶어 주겠어!', { pic: 'rose_angry' }],
    ['모찌', '꽃집 로즈 언니?! 언니 머리에도 그 기계가…!', { pic: 'rose_angry' }],
    ['', '로즈의 꽃은 독이에요! 맞으면 5초 동안 눈앞이 어질어질해져서 별과 장애물이 뒤바뀌어 보여요.'],
    ['', '어질어질할 때는 별처럼 보이는 것(진짜 장애물)을 먹으면 별이 늘고, 장애물처럼 보이는 것(진짜 별)을 먹으면 하트가 줄어요!'],
    ['', '꽃을 4번 맞으면 붙잡혀요. 목표 지점까지 달려요!'],
  ],
  pre1: [
    ['', '이번 길에도 약병이 숨어 있어요. 높은 곳을 잘 보세요!'],
    ['모찌', '로즈 언니도 꼭 구할 거야!'],
  ],
  rescue1: [
    ['', '로즈가 비틀비틀 멈춰 섰어요.', { pic: 'rose_angry' }],
    ['모찌', '로즈 언니, 이 약을 마셔 봐요!', { pic: 'rose_angry' }],
    ['', '약을 마시자 머리의 기계가 툭 떨어지고, 화관의 꽃들이 다시 활짝 피었어요.', { pic: 'rose_happy' }],
    ['로즈', '어머나… 모찌잖아? 내가 꽃을 던졌다고…? 미안해…!', { pic: 'rose_happy' }],
    ['로즈', '고마워. 이 꽃은 진짜 선물이야. 친구들이 놀이터에서 기다릴 거야 ♡', { pic: 'rose_happy' }],
    ['', '모찌는 드디어 놀이터에 다다랐어요!'],
  ],
  nopotion1: [
    ['', '목표 지점에 도착했지만, 로즈는 아직 사나운 얼굴이에요.', { pic: 'rose_angry' }],
    ['모찌', '약병을 못 찾았어… 이대로면 로즈 언니는 계속 저 모습일 거야.', { pic: 'rose_angry' }],
    ['', '로즈를 구하지 않을 거야?', { pic: 'rose_angry' }],
  ],
  intro2: [
    ['', '드디어 놀이터에 도착했어요!', TRIO],
    ['블루', '모찌야!! 무사했구나!', TRIO],
    ['별이', '오는 길에 이웃들이 이상해져서 엄청 힘들었어!', TRIO],
    ['모찌', '나도야! 다들 머리에 이상한 기계를 달고 있었어.', TRIO],
    ['별이', '저기 봐! 우체부 부기 아저씨야!', { pic: 'boogie_angry' }],
    ['블루', '편지를 잔뜩 들고 있어… 저 편지에 뭔가 단서가 있지 않을까?', { pic: 'boogie_angry' }],
    ['모찌', '좋아, 셋이 같이 부기 아저씨를 쫓아가자!', TRIO],
    ['', '별이와 함께 달리면 [R] 별똥별을 쓸 수 있어요! 화면의 적과 공격을 한 번에 지워요.'],
  ],
  chase2: [
    ['부기', '배달… 방해하지 마…! 편지 받아라!', { pic: 'boogie_angry' }],
    ['', '부기는 앞에서 도망가며 편지를 던져요! 맞으면 4초 동안 화면 일부가 까맣게 가려져요.'],
    ['', '3·4 스테이지는 목표 지점까지 가면 돼요. 5 스테이지에서는 부기를 꼭 붙잡아야 해요!'],
    ['', 'Q 하트로 부기를 맞히면 조금씩 가까워져요. 편지에 맞으면 멀어져요.'],
  ],
  pre2: [
    ['', '이번엔 부기 아저씨를 꼭 붙잡아야 해요! 약병도 길 어딘가에 숨어 있어요.'],
    ['별이', '약병이 없으면 아저씨를 되돌릴 수 없어. 꼭 챙기자!'],
  ],
  rescue2: [
    ['', '드디어 부기를 붙잡았어요!', { pic: 'boogie_angry' }],
    ['모찌', '부기 아저씨, 이 약을 드세요!', { pic: 'boogie_angry' }],
    ['', '부기가 약을 꿀꺽 마시자, 머리의 기계가 툭 떨어졌어요.', { pic: 'boogie_happy' }],
    ['부기', '으음… 여기가 어디지…? 모찌, 블루, 별이…?', { pic: 'boogie_happy' }],
    ['별이', '아저씨! 그 편지 좀 보여 주세요!', { pic: 'boogie_happy' }],
    ['', '편지에는 이렇게 쓰여 있었어요.', { letter: true }],
    ['', '「X월 X일, 마을 동물 여러분들은 오후 2시까지 주민회관에 모여 주시기 바랍니다.」', { letter: true }],
    ['부기', '우체국에 들어온 편지라서, 나라에서 주민 모두에게 보내는 줄 알았어. 그래서 집집마다 배달하고 나도 주민회관에 갔지…', { pic: 'boogie_happy' }],
    ['부기', '그런데 주민회관에 도착하고 나서부터는… 어떻게 된 건지 모르겠어. 모두 잠에 빠져들었고, 눈을 떠 보니 지금이야.', { pic: 'boogie_happy' }],
    ['블루', '그럼 엄마 아빠들도 주민회관에…!', TRIO],
    ['모찌', '아저씨는 여기서 조금 쉬세요. 우리가 주민회관에 가 볼게요!', TRIO],
  ],
  nopotion2: [
    ['', '부기를 붙잡았지만, 약병이 없어요…', { pic: 'boogie_angry' }],
    ['부기', '크르르… 놔라…! 편지… 배달해야 해…!', { pic: 'boogie_angry' }],
    ['별이', '약을 먹여야 아저씨가 돌아오고 편지도 볼 수 있어. 약병 없이는 다음으로 갈 수 없어!', { pic: 'boogie_angry' }],
  ],
  intro3: [
    ['', '해가 뉘엿뉘엿 지는 저녁. 셋은 주민회관으로 향했어요.', TRIO],
    ['별이', '저 멀리 주민회관 지붕이 보여!', TRIO],
    ['블루', '조금만 더 가면 돼. 다 같이 힘내자!', TRIO],
  ],
  chase3: [
    ['', '그때, 빵집 쪽에서 데굴데굴 무언가가 굴러왔어요.'],
    ['밤톨이', '…손님… 아니야… 침입자…! 가시 받아라!', { pic: 'bamtol_angry' }],
    ['모찌', '빵집 밤톨이까지…!', { pic: 'bamtol_angry' }],
    ['', '밤톨이의 가시에 맞으면 3초 동안 점프를 할 수 없어요! 4번 맞으면 붙잡혀요.'],
    ['', '하트를 다 잃기 전에 목표 지점까지 달려요!'],
  ],
  pre3: [
    ['', '주민회관 바로 앞 길에도 약병이 숨어 있어요!'],
    ['블루', '밤톨이도 꼭 구해 주자!', TRIO],
  ],
  rescue3: [
    ['', '밤톨이가 숨을 헐떡이며 멈춰 섰어요.', { pic: 'bamtol_angry' }],
    ['모찌', '밤톨아, 이 약을 마셔 봐!', { pic: 'bamtol_angry' }],
    ['', '머리의 기계가 톡 떨어지고, 밤톨이가 눈을 깜빡였어요.', { pic: 'bamtol_happy' }],
    ['밤톨이', '어…? 나 빵 굽다가… 주민회관에 갔었는데…? 고마워, 모찌야!', { pic: 'bamtol_happy' }],
    ['', '주민회관이 바로 눈앞이에요. 저 안에서는 무슨 일이…?', TRIO],
  ],
  // 주민회관 (4세계 → 5세계 사이)
  hallA: [
    ['', '드디어 주민회관에 도착했어요.', HALL],
    ['모찌', '엄마! 아빠! 여기 계세요?', HALL],
    ['', '끼이익… 문을 열어 보니, 주민회관 안은 텅텅 비어 있었어요.', INSIDE],
    ['블루', '아무도 없어… 다들 어디 간 거지?', INSIDE],
    ['별이', '어? 저기 바닥에 뭔가 떨어져 있어!', INSIDE],
    ['', '바닥에는 분홍 꽃무늬 손수건 한 장이 떨어져 있었어요.', { clue: 'hanky' }],
    ['모찌', '이건… 우리 엄마 아빠 손수건 같아! 엄마 아빠도 여기 왔었던 거야!', { clue: 'hanky' }],
    ['블루', '그럼 여기 어딘가에 단서가 더 있을지도 몰라.', TRIO],
    ['별이', '좋아, 셋이서 구석구석 찾아보자!', TRIO],
    ['', '[단서 찾기] 주민회관 안에 숨은 단서 3개 (적의 비밀 쪽지 · 돋보기 · 암호해독기)를 찾아 눌러 보세요!', INSIDE],
  ],
  hallB: [
    ['', '단서 3개를 모두 찾았어요!', { clue: 'items' }],
    ['블루', '이 쪽지… 그냥 점만 콕콕 찍혀 있는 것 같은데?', { clue: 'note' }],
    ['별이', '돋보기로 자세히 봐 봐!', { clue: 'note' }],
    ['', '돋보기로 비밀 쪽지를 들여다보자, 아주 작은 글씨로 여러 기호들이 빼곡하게 쓰여 있었어요.', { clue: 'zoom' }],
    ['모찌', '글자가 아니라 기호들이야… 이게 무슨 뜻이지?', { clue: 'zoom' }],
    ['블루', '아까 찾은 암호해독기를 봐! 한글 자음과 모음이 기호랑 하나씩 짝지어 있어!', { clue: 'decoder' }],
    ['별이', '그럼 이걸로 쪽지를 풀 수 있겠다. 같이 해독해 보자!', { clue: 'decoder' }],
    ['', '[암호 풀기] 해독기를 보고 기호를 한글로 바꿔서, 쪽지에 쓰인 문장을 입력하세요!', { clue: 'decoder' }],
  ],
  hallC: [
    ['', '「감염시킨 동물 중 10마리를 마을 입구에 데려갈 테니, 오후 5시 30분, 우주선을 입구에 대기시킬 것」', { clue: 'answer' }],
    ['블루', '감염시킨 동물…? 우주선…?!', TRIO],
    ['별이', '누군가 마을 동물들을 우주선에 태워서 데려가려는 거야!', TRIO],
    ['모찌', '엄마 아빠도 그 10마리 안에 있을지 몰라…! 지금 몇 시지?', TRIO],
    ['', '시계를 확인해 보니… 벌써 오후 7시가 지나 있었어요.', HALL_NIGHT],
    ['블루', '어느새 밤이 됐어… 5시 30분은 한참 지났잖아!', HALL_NIGHT],
    ['별이', '아직 늦지 않았을지도 몰라. 마을 입구로 달려가자!', HALL_NIGHT],
    ['모찌', '엄마, 아빠… 조금만 기다려요. 우리가 꼭 구하러 갈게요!', HALL_NIGHT],
    ['', '[5세계 열림] 마을 입구 가는 밤길'],
  ],
  chase4: [
    ['', '깜깜한 밤길, 나무 위에서 "부엉… 부엉…" 소리가 들려왔어요.'],
    ['올리', '부엉…! 시끄러운 꼬마들… 조용히… 시켜 주겠다…!', { pic: 'olly_angry' }],
    ['별이', '도서관 사서 올리잖아?! 올리 머리에도 그 기계가 있어!', { pic: 'olly_angry' }],
    ['', '올리는 입에서 하얀 음파 링을 뿜어요! 링 안쪽으로 쏙 통과하는 건 괜찮지만, 테두리에 닿으면 하트가 반 개 줄어요.'],
    ['', '땅에 닿는 큰 링은 그대로 달려서 안쪽으로 통과! 공중에 뜬 링은 슬라이드로 밑으로 지나거나, 점프해서 가운데로 통과해요.'],
    ['', '작은 링은 점프로 넘어가요. 링 테두리에 4번 맞으면 붙잡혀요. 목표 지점까지 달려요!'],
  ],
  pre4: [
    ['', '마을 입구로 가는 마지막 밤길에도 약병이 숨어 있어요!'],
    ['모찌', '올리도 꼭 원래대로 돌려놓을 거야!', TRIO],
  ],
  rescue4: [
    ['', '올리가 날개를 축 늘어뜨리며 멈춰 섰어요.', { pic: 'olly_angry' }],
    ['모찌', '올리, 이 약을 마셔 봐!', { pic: 'olly_angry' }],
    ['', '머리의 기계가 톡 떨어지고, 올리가 동그란 안경 너머로 눈을 깜빡였어요.', { pic: 'olly_happy' }],
    ['올리', '부엉…? 내가 왜 여기 있지…? 고마워, 얘들아. 이제 머리가 맑아졌어.', { pic: 'olly_happy' }],
    ['', '마을 입구가 바로 저 앞이에요…!', TRIO],
    ['', '- 다음 이야기는 곧 찾아올게요! -'],
  ],
  nopotion4: [
    ['', '목표 지점에 도착했지만, 올리는 아직 사나운 얼굴이에요.', { pic: 'olly_angry' }],
    ['모찌', '약병을 못 찾았어… 올리를 이대로 둘 수는 없는데…', { pic: 'olly_angry' }],
    ['', '올리를 구하지 않을 거야?', { pic: 'olly_angry' }],
  ],
  nopotion3: [
    ['', '목표 지점에 도착했지만, 밤톨이는 아직 사나운 얼굴이에요.', { pic: 'bamtol_angry' }],
    ['모찌', '약병을 못 찾았어… 밤톨이를 이대로 둘 수는 없는데…', { pic: 'bamtol_angry' }],
    ['', '밤톨이를 구하지 않을 거야?', { pic: 'bamtol_angry' }],
  ],
};
const STORY_BG = id => id === 'prologue' ? 0 : id === 'hallC' ? 4 : /^hall/.test(id) ? 3 : +(id.match(/\d$/) || [0])[0];
// 이웃 이름 → 그림
const NEIGHBOR_PIC = { '곰순이 아주머니': 'gomsun_angry', '로즈': 'rose_angry', '부기': 'boogie_angry', '밤톨이': 'bamtol_angry', '올리': 'olly_angry' };
const IMG = {};
['story_house', 'phone_mochi', 'phone_blue', 'phone_byeoli', 'story_hall', 'hall_inside'].forEach(n => { const im = new Image(); im.onload = () => { IMG[n] = im; }; im.src = 'art/' + n + '.jpg'; });
['gomsun_angry', 'rose_angry', 'boogie_angry', 'bamtol_angry', 'gomsun_happy', 'rose_happy', 'boogie_happy', 'bamtol_happy', 'olly_angry', 'olly_happy'].forEach(n => { const im = new Image(); im.onload = () => { IMG[n] = im; }; im.src = 'art/' + n + '.png'; });
function drawImg(n, cx, by, h, flip) {   // 아래 가운데 기준으로 그림 그리기
  const im = IMG[n]; if (!im) return;
  const w = im.width * h / im.height;
  ctx.save(); ctx.translate(cx, by); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
}
const MOM = { eyes: 'dot', ear: '#ffd9e6', flower: true }, DAD = { eyes: 'dot', ear: '#e6d6c3', hat: true };
function drawSpeaker(name, x, y, s, face) {
  if (name === '모찌') drawPuppy(x, y, s, Object.assign({ face }, MOCHI));
  else if (name === '블루') drawPuppy(x, y, s, Object.assign({ face }, BLUE));
  else if (name === '별이') drawCat(x, y, s, { face });
}
// 무한 모드 랭크
const RANKS = [[0, '아이언', '#8a7f86'], [800, '브론즈', '#c98a5a'], [1600, '실버', '#a9b4c6'], [2600, '골드', '#e6b84a'], [3800, '플래티넘', '#5fc4b8'],
  [5200, '에메랄드', '#3fbf7f'], [7000, '다이아몬드', '#6fa8ff'], [9000, '마스터', '#c06fe0'], [11500, '그랜드마스터', '#e0506f'], [15000, '챌린저', '#ffd34d']];
function rankOf(m) { let r = RANKS[0]; for (const k of RANKS) if (m >= k[0]) r = k; return r; }

/* ---------------- 장면 상태 ---------------- */
let scene = 'title', sceneT = 0, paused = false, run = null, story = null, result = null;
let mapWorld = 0, mapSel = 0, resetArm = 0;

function startGame() {
  ensureAudio();
  if (!save.seen.prologue) playStory('prologue', () => startStage(0)); else goMap();
}
// choice : 마지막 대사에서 고르는 버튼 [{ label, cb }]
function playStory(id, after, choice) { scene = 'story'; sceneT = 0; story = { id, lines: STORY[id], i: 0, typed: 0, after, choice }; }
function storyAdvance() {
  const L = story.lines[story.i];
  if (story.typed < tr(L[1]).length) { story.typed = tr(L[1]).length; return; }
  if (story.choice && story.i >= story.lines.length - 1) return;   // 고를 때까지 기다리기
  story.i++; story.typed = 0;
  if (story.i >= story.lines.length) storyEnd();
}
function storyEnd() {
  if (story.choice) { story.i = story.lines.length - 1; story.typed = 999; return; }   // 건너뛰기 → 바로 선택지
  save.seen[story.id] = true;
  persist();
  const a = story.after; story = null; if (a) a(); else goMap();
}
function storyChoose(cb) { save.seen[story.id] = true; persist(); story = null; cb(); }
function goMap(sel) {
  scene = 'map'; sceneT = 0; paused = false;
  mapSel = sel != null ? sel : Math.min(save.cleared, NST - 1);
  mapWorld = Math.floor(mapSel / SPW);
}
function goStage(i) {
  const w = Math.floor(i / SPW), s = i % SPW;
  if (i === 0 && !save.seen.prologue) return playStory('prologue', () => goStage(0));
  if (s === 0 && w === 4 && !save.seen.intro4) return startHall(i);
  if (s === 0 && w > 0 && !save.seen['intro' + w]) return playStory('intro' + w, () => goStage(i));
  if (s === 2 && !save.seen['chase' + w]) return playStory('chase' + w, () => goStage(i));
  if (s === 4 && !save.seen['pre' + w]) return playStory('pre' + w, () => goStage(i));
  startStage(i);
}

/* ---------------- 게임플레이 ---------------- */
const SKILLS = {
  q: { name: '하트', cd: 0.42, unlock: () => true, col: '#ff9ec4' },
  w: { name: '보호막', cd: 14, unlock: () => true, col: '#a9c8ff' },
  e: { name: '대시', cd: 10, unlock: () => true, col: '#b8f0c8' },
  r: { name: '별똥별', cd: 22, unlock: () => save.cleared >= SPW * 2 && !(run && scene === 'play' && run.solo), col: '#ffe066' },
};
const TIPS = {
  spike: '가시 사탕은 점프로 피해요! (스페이스 / ↑)',
  gapm: '구멍이다! 공중에서 한 번 더 누르면 2단 점프!',
  slime: '슬라임은 머리를 밟거나 Q 하트로 물리쳐요!',
  bar: '막대 사탕은 ↓ 슬라이드로 빠져나가요!',
  plat: '발판 위 별사탕을 노려 봐요!',
  popper: '땅이 들썩들썩! 밑에서 적이 튀어나와요!',
  flyer: '박쥐별이 날아와요! 낮게 오면 슬라이드, 높게 오면 점프 금지!',
  hopper: '통통 슬라임! 뛰어오를 때 밑으로 지나가거나 밟아요!',
  gate: '레이저 문! 파란 줄 높이가 바뀌어요. 보고 점프·슬라이드!',
  turret: '포탑이 총알을 쏴요! 밟거나 Q로 부숴요!',
  roller: '굴러오는 바위! 점프로 넘어요!',
};
const MODS = { wind: '돌풍', meteor: '운석우', pots: '화분 낙하', thunder: '번개', fast: '쾌속', swarm: '적 대행진', lowg: '저중력' };
// 스테이지마다 다른 개성 (패턴 가중치 + 고정 이벤트)
const STAGE_THEME = [
  { tag: '골목 질주', pats: { popper: 1.6, coins: 1 }, mods: [] },
  { tag: '창문 화분 조심', pats: { plat: 1.6, gap: 1 }, mods: ['pots'] },
  { tag: '곰순이 추격', pats: { popper: 1.6, enemy: 1.2 }, mods: [] },
  { tag: '곰순이의 분노', pats: { plat: 1.5, stairs: 1, gap: 1.2 }, mods: ['pots'] },
  { tag: '약병을 찾아라', pats: { popper: 1.5, mplat: 1.2, gap: 1.2 }, mods: [] },
  { tag: '꽃길 산책로', pats: { plat: 1.8, mplat: 1, coins: 1 }, mods: [] },
  { tag: '연못 징검다리', pats: { mplat: 2.4, doublegap: 1.6, gap: 1.2 }, mods: ['wind'] },
  { tag: '로즈 추격', pats: { flyer: 2, bar: 1.2, spikebar: 1 }, mods: [] },
  { tag: '꽃보라', pats: { hopper: 2, flyer: 1.5, doublegap: 1 }, mods: ['wind'] },
  { tag: '약병을 찾아라', pats: { mplat: 1.6, flyer: 1.5, spikebar: 1.2 }, mods: [] },
  { tag: '놀이터 입구', pats: { hopper: 2, stairs: 1.4 }, mods: [] },
  { tag: '미끄럼틀 계단', pats: { stairs: 2.4, mplat: 1.6, doublegap: 1.4 }, mods: [] },
  { tag: '부기 추격', pats: { roller: 2, popper: 1.5, gap: 1 }, mods: [] },
  { tag: '편지 폭풍', pats: { gate: 2, flyer: 1.6, spikebar: 1.2 }, mods: ['meteor'] },
  { tag: '부기를 잡아라', pats: { roller: 1.6, stairs: 1.5, mplat: 1.5, doublegap: 1.2 }, mods: [] },
  { tag: '저녁 골목', pats: { popper: 2.4, hopper: 1.6, bar: 1.2 }, mods: [] },
  { tag: '번개 구름', pats: { flyer: 2.4, bar: 1.4, spikebar: 1.4 }, mods: ['thunder'] },
  { tag: '밤톨이 추격', pats: { turret: 2, gate: 1.6, gauntlet: 1.4 }, mods: [] },
  { tag: '가시 폭풍', pats: { roller: 2, gate: 2, doublegap: 1.4 }, mods: ['thunder'] },
  { tag: '약병을 찾아라', pats: { turret: 1.6, popper: 1.6, gauntlet: 1.4, mplat: 1.2 }, mods: [] },
  { tag: '깜깜한 밤길', pats: { lflower: 1.5, popper: 1.6, gum: 1.2 }, mods: [] },
  { tag: '반딧불 숲', pats: { flyer: 2.2, mplat: 1.5, doublegap: 1.3 }, mods: ['wind'] },
  { tag: '올리 추격', pats: { hopper: 1.8, gate: 1.5, gum: 1.2 }, mods: [] },
  { tag: '부엉부엉 음파', pats: { lflower: 1.8, roller: 1.6, spikebar: 1.3 }, mods: ['thunder'] },
  { tag: '약병을 찾아라', pats: { turret: 1.5, mplat: 1.5, gauntlet: 1.4, gum: 1.3 }, mods: [] },
];
function worldPats(w) {
  const a = STAGE_THEME[w * SPW].pats, b = STAGE_THEME[w * SPW + 2].pats, o = {};
  for (const k in a) o[k] = a[k] * 0.7; for (const k in b) o[k] = (o[k] || 0) + b[k] * 0.7; return o;
}
const ENEMY = new Set(['slime', 'popper', 'hopper', 'flyer', 'turret', 'roller', 'lflower']);
const ENEMY_PATS = new Set(['enemy', 'popper', 'hopper', 'flyer', 'turret', 'combo']);
function rng32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// 3·4·5 스테이지는 1.3배 빨라요
const stageSpeed = (w, s) => (390 + w * 18 + s * 8) * (s >= 2 ? 1.3 : 1);
const stageLen = (w, s) => (w === 2 && s === 4) ? 13000 : [5000, 5600, 6600, 7800, 9000][s] + w * 450;
function newRun(mode, idx = 0) {
  const w = Math.floor(idx / SPW), s = idx % SPW;
  upgSlot = mode === 'endless' ? ENDLESS_SLOT : w;
  return {
    mode, idx, world: mode === 'stage' ? w : 0, stg: s, isBoss: false,
    solo: mode === 'stage' && w < 2,   // 1·2 세계는 모찌 혼자 (친구들은 놀이터에서 만나요)
    chase: null, gotPotion: false, potTip: false, stuck: 0, sealed: 0, halluc: 0, blackout: 0, blackPos: [600, 280], noJump: 0, caught: false, escaped: false,
    cam: 0, speed: mode === 'stage' ? stageSpeed(w, s) : 380, length: stageLen(w, s),
    ents: [], gaps: [], shots: [], bshots: [], parts: [], boss: null, coins: 0, t: 0,
    cd: { q: 0, w: 0, e: 0, r: 0 },
    player: { y: GROUND, vy: 0, onGround: true, jumps: 0, slide: false, inv: 0, shield: 0, dash: 0, hp: maxHp(), hurtT: 0, plat: null },
    banner: null, banner2: null, shake: 0, clearT: -1, failT: -1, touchJump: false, touchSlide: false, coinSfx: 0, bossCoinT: 2, bossCount: 0, hist: [],
    mods: [], spMul: 1, lowg: false, modT: 3, lastPat: '', themePats: {}, modText: '', lastW: -1,
  };
}
function genChunk(R, x, diff, rng) {
  const E = R.ents, G = R.gaps, TP = R.themePats || {}, swarm = R.mods.includes('swarm');
  const base = [['coins', 1.0], ['spike', 1.6], ['gap', 1.4 + diff * 0.08], ['enemy', 1.6], ['bar', diff >= 2 ? 1.3 : 0],
    ['plat', diff >= 3 ? 1 : 0], ['combo', diff >= 4 ? 1 + diff * 0.08 : 0], ['gauntlet', diff >= 9 ? 0.5 + diff * 0.05 : 0], ['heal', diff < 10 ? 0.16 : 0.08],
    ['popper', diff >= 4 ? 0.6 : 0], ['flyer', diff >= 6 ? 0.6 : 0], ['hopper', diff >= 6 ? 0.5 : 0], ['mplat', diff >= 5 ? 0.5 : 0],
    ['doublegap', diff >= 7 ? 0.6 : 0], ['stairs', diff >= 7 ? 0.4 : 0], ['spikebar', diff >= 6 ? 0.6 : 0], ['roller', diff >= 8 ? 0.5 : 0],
    ['gate', diff >= 10 ? 0.5 : 0], ['turret', diff >= 12 ? 0.5 : 0], ['gum', diff >= 2 ? 1.1 : 0], ['lflower', diff >= 4 ? 1.1 + diff * 0.03 : 0]];
  const pats = base.map(([k, w]) => [k, (w + (TP[k] || 0)) * (swarm && ENEMY_PATS.has(k) ? 2 : 1)]);
  let tot = 0; for (const p of pats) tot += p[1];
  let pick = 'coins';
  for (let tries = 0; tries < 3; tries++) {
    let r = rng() * tot;
    for (const p of pats) { r -= p[1]; if (r <= 0) { pick = p[0]; break; } }
    if (pick !== R.lastPat) break;
  }
  R.lastPat = pick;
  const coinLine = (x0, y, n, dx = 42) => { for (let i = 0; i < n; i++) E.push({ type: 'coin', x: x0 + i * dx, y }); };
  const coinArc = (x0, w, h, n) => { for (let i = 0; i < n; i++) { const f = i / (n - 1); E.push({ type: 'coin', x: x0 + f * w, y: GROUND - 40 - Math.sin(f * Math.PI) * h }); } };
  const sp = () => 30 + diff * 5 + rng() * 30;
  const gapW = (mx = 265) => Math.min(mx, 110 + diff * 8 + rng() * 60);
  const popper = (px) => E.push({ type: 'popper', x: px, jy: 0, vy: 0, st: 0, trig: 140 + rng() * 230, cd: 0, t: rng() * 6 });
  switch (pick) {
    case 'coins': coinLine(x, GROUND - 40 - (rng() < 0.5 ? 0 : 70), 6); if (diff >= 6 && rng() < 0.5) E.push({ type: 'spike', x: x + 300 }); return x + 360;
    case 'spike': {
      const n = diff > 5 && rng() < 0.45 ? 2 : 1;
      for (let i = 0; i < n; i++) E.push({ type: 'spike', x: x + 60 + i * 40 });
      coinArc(x + 20, 80 + n * 40, 120, 5); return x + 180 + n * 40;
    }
    case 'gap': {
      const gw = gapW();
      G.push({ x0: x + 60, x1: x + 60 + gw }); E.push({ type: 'gapm', x: x + 60 });
      coinArc(x + 30, gw + 60, 130, 6); return x + 60 + gw + 80;
    }
    case 'doublegap': {
      const g1 = gapW(190), g2 = gapW(190), land = 90 + rng() * 40;
      G.push({ x0: x + 60, x1: x + 60 + g1 }); E.push({ type: 'gapm', x: x + 60 });
      const x2 = x + 60 + g1 + land; G.push({ x0: x2, x1: x2 + g2 });
      coinArc(x + 30, g1 + 60, 120, 4); coinArc(x2 - 30, g2 + 60, 120, 4); return x2 + g2 + 90;
    }
    case 'enemy': {
      const n = diff >= 3 && rng() < 0.5 ? (diff >= 9 && rng() < 0.4 ? 3 : 2) : 1;
      for (let i = 0; i < n; i++) E.push({ type: 'slime', x: x + 120 + i * 150, sp: sp(), t: rng() * 6 });
      coinLine(x + 100, GROUND - 130, 4); return x + 200 + n * 150;
    }
    case 'popper': {
      const n = diff >= 7 && rng() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) popper(x + 120 + i * 230);
      coinLine(x + 60, GROUND - 40, 3); return x + 260 + n * 230;
    }
    case 'hopper': {
      const n = diff >= 8 && rng() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) E.push({ type: 'hopper', x: x + 160 + i * 200, sp: 20 + rng() * 40, t: 0, jy: 0, vy: 0, wait: rng() * 0.5 });
      coinLine(x + 120, GROUND - 160, 4); return x + 280 + n * 200;
    }
    case 'flyer': {
      const n = diff >= 8 && rng() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) E.push({ type: 'flyer', x: x + 420 + i * 260, y: rng() < 0.55 ? GROUND - 50 : GROUND - 125, sp: 90 + diff * 6, t: rng() * 6 });
      coinLine(x + 60, GROUND - 40, 4); return x + 420 + n * 260;
    }
    case 'bar': {
      const n = diff >= 7 && rng() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) { E.push({ type: 'bar', x: x + 80 + i * 170, w: 56 }); coinLine(x + 60 + i * 170, GROUND - 18, 3, 40); }
      return x + 200 + n * 170;
    }
    case 'spikebar': {
      E.push({ type: 'spike', x: x + 60 }); coinArc(x + 30, 100, 110, 4);
      E.push({ type: 'bar', x: x + 440, w: 56 }); coinLine(x + 420, GROUND - 18, 3, 40);
      return x + 600;
    }
    case 'plat': {
      const pw = 200 + rng() * 60, py = GROUND - 110 - rng() * 30;
      E.push({ type: 'plat', x: x + 60, y: py, w: pw });
      coinLine(x + 90, py - 30, Math.floor(pw / 45));
      if (diff >= 3 && rng() < 0.6) { G.push({ x0: x + 90, x1: x + 30 + pw }); E.push({ type: 'gapm', x: x + 90 }); }
      return x + 60 + pw + 80;
    }
    case 'mplat': {
      const pw = 170 + rng() * 50, by = GROUND - 95 - rng() * 20;
      G.push({ x0: x + 50, x1: x + 70 + pw }); E.push({ type: 'gapm', x: x + 50 });
      E.push({ type: 'plat', x: x + 60, y: by, by, w: pw, amp: 35 + rng() * 25 + Math.min(20, diff), ph: rng() * 6 });
      coinLine(x + 80, by - 60, Math.floor(pw / 45));
      return x + 70 + pw + 90;
    }
    case 'stairs': {
      const pw = 140;
      for (let i = 0; i < 3; i++) E.push({ type: 'plat', x: x + 60 + i * 190, y: GROUND - 85 - i * 70, w: pw });
      G.push({ x0: x + 240, x1: x + 60 + 2 * 190 + pw }); E.push({ type: 'gapm', x: x + 240 });
      coinLine(x + 440, GROUND - 255, 3); E.push({ type: 'coin', x: x + 130, y: GROUND - 120 });
      return x + 60 + 2 * 190 + pw + 100;
    }
    case 'roller': {
      E.push({ type: 'roller', x: x + 700, sp: 150 + diff * 8, go: false, rot: 0 });
      if (diff >= 10 && rng() < 0.5) E.push({ type: 'roller', x: x + 1050, sp: 150 + diff * 8, go: false, rot: 0 });
      coinLine(x + 60, GROUND - 40, 4); return x + 520;
    }
    case 'gate': {
      const n = diff >= 12 && rng() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) E.push({ type: 'gate', x: x + 120 + i * 260, low: rng() < 0.5, flip: rng() < 0.35 + diff * 0.025, ft: 0.8 + rng() * 0.5, t: 0 });
      coinLine(x + 60, GROUND - 40, 3); return x + 260 + n * 260;
    }
    case 'gum': {   // 껌 : 밟으면 1.5초 동안 꼼짝 못 해요
      const n = diff >= 8 && rng() < 0.45 ? 2 : 1;
      for (let i = 0; i < n; i++) E.push({ type: 'gum', x: x + 80 + i * 170, w: 54 + rng() * 14 });
      coinArc(x + 50, 110 + (n - 1) * 170, 110, 4 + n);
      if (diff >= 6 && rng() < 0.4) { E.push({ type: 'slime', x: x + 330 + (n - 1) * 170, sp: sp(), t: 0 }); return x + 460 + (n - 1) * 170; }
      return x + 240 + (n - 1) * 170;
    }
    case 'lflower': {   // 레이저 꽃 : 양옆으로 레이저를 쏴요 (낮으면 점프, 높으면 슬라이드)
      const tall = rng() < 0.5;
      E.push({ type: 'lflower', x: x + 330, tall, t: rng() * 1.1, st: 0 });
      if (tall) coinLine(x + 150, GROUND - 18, 5); else coinArc(x + 120, 220, 120, 5);
      if (diff >= 9 && rng() < 0.4) { E.push({ type: 'lflower', x: x + 760, tall: !tall, t: rng() * 1.1, st: 0 }); return x + 990; }
      return x + 560;
    }
    case 'turret': {
      E.push({ type: 'turret', x: x + 300, t: 0.3 + rng() * 0.5 });
      coinArc(x + 260, 100, 120, 4); return x + 480;
    }
    case 'combo': {
      const r = rng();
      if (r < 0.33) {
        E.push({ type: 'spike', x: x + 60 }); E.push({ type: 'slime', x: x + 330, sp: sp(), t: 0 });
        coinArc(x + 30, 100, 120, 4); return x + 460;
      }
      if (r < 0.66 && diff >= 5) {
        const gw = gapW(200); G.push({ x0: x + 60, x1: x + 60 + gw }); E.push({ type: 'gapm', x: x + 60 });
        popper(x + 60 + gw + 200); coinArc(x + 30, gw + 60, 130, 5); return x + 60 + gw + 360;
      }
      const gw = 110 + rng() * 60;
      G.push({ x0: x + 60, x1: x + 60 + gw }); E.push({ type: 'gapm', x: x + 60 });
      E.push({ type: 'bar', x: x + 60 + gw + 130, w: 56 });
      coinArc(x + 30, gw + 60, 130, 5); return x + 60 + gw + 260;
    }
    case 'gauntlet': {
      E.push({ type: 'spike', x: x + 60 });
      E.push({ type: 'bar', x: x + 260, w: 56 });
      const gw = 120 + rng() * 50; G.push({ x0: x + 430, x1: x + 430 + gw }); E.push({ type: 'gapm', x: x + 430 });
      E.push({ type: 'slime', x: x + 520 + gw + 160, sp: sp(), t: 0 });
      coinArc(x + 400, gw + 60, 130, 5); return x + 520 + gw + 300;
    }
    case 'heal': E.push({ type: 'heal', x: x + 100, y: GROUND - 120 }); coinLine(x + 40, GROUND - 40, 4); return x + 240;
  }
  return x + 200;
}
// 약병 자리 : 구멍 위 아주 높은 곳 (2단 점프를 정확히 해야 잡혀요)
function potionChunk(R, x, rng) {
  const E = R.ents, G = R.gaps, gw = 210;
  E.push({ type: 'spike', x: x + 40 });
  G.push({ x0: x + 170, x1: x + 170 + gw }); E.push({ type: 'gapm', x: x + 170 });
  E.push({ type: 'potion', x: x + 170 + gw * 0.55, y: GROUND - 218 });
  if (R.world >= 1) E.push({ type: 'flyer', x: x + 170 + gw + 520, y: GROUND - 125, sp: 90, t: 0 });
  return x + 170 + gw + 160;
}
function buildStage(R) {
  const rng = rng32((Date.now() ^ (R.idx * 7919)) | 0);   // 도전할 때마다 코스가 달라짐
  const w = R.world, s = R.stg, diff = 3 + w * 2 + s * 1.5;
  const potX = s === 4 ? R.length * (w === 2 ? 0.3 : 0.55) : Infinity;
  let x = 900, potDone = s !== 4;
  while (x < R.length - 500) {
    if (!potDone && x > potX) { x = potionChunk(R, x, rng) + 40; potDone = true; continue; }
    x = genChunk(R, x, diff, rng) + 30 + rng() * 70 * Math.max(0.2, 1 - (w * 2 + s) * 0.06);
  }
  if (!(w === 2 && s === 4)) R.ents.push({ type: 'goal', x: R.length });
  if (s >= 2) R.chase = makeChaser(w, s);
}
function rollMods(R) {
  const th = STAGE_THEME[R.idx], mods = th.mods.slice();
  const pool = ['wind', 'meteor', 'thunder', 'fast', 'swarm'].filter(m => !mods.includes(m) && !(m === 'meteor' && mods.includes('pots')));
  let extra = R.stg < 2 ? (Math.random() < 0.4 ? 1 : 0) : (R.world >= 2 && Math.random() < 0.5 ? 2 : 1);
  for (let i = 0; i < extra && pool.length; i++) mods.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  R.mods = mods; R.lowg = mods.includes('lowg'); R.themePats = th.pats;
  R.modText = th.tag + (mods.length ? '  |  ' + mods.map(m => MODS[m]).join(' · ') : '');
}
function startStage(i) {
  run = newRun('stage', i); rollMods(run); buildStage(run);
  scene = 'play'; paused = false; sceneT = 0;
  const L = STAGE_LINES[i]; run.banner = { sp: L[0], text: L[1], t: 3.2 };
  run.banner2 = { sp: '별이', text: '이번 코스: ' + run.modText.replace('  |  ', ' — '), t: 2.6 };
}
function startEndless() {
  run = newRun('endless'); run.rng = rng32(Date.now() | 0); run.genX = 900; run.nextBoss = 5000; run.modNext = 2500;
  run.themePats = worldPats(0); run.modText = '무한 모드';
  scene = 'play'; paused = false; sceneT = 0;
  run.banner = { sp: '별이', text: '무한 달리기! 챌린저까지 가 보자!', t: 3 };
}
/* ---------- 쫓아오는 이웃 (곰순이·로즈·밤톨이는 뒤에서, 부기는 앞에서) ---------- */
const MAX_CATCH = 4;
function makeChaser(w, s, lvl) {
  const c = WORLDS[w].chaser, L = lvl != null ? lvl : s - 2;   // 3스테이지=0, 4=1, 5=2
  return Object.assign({}, c, {
    on: true, w, lvl: L, step: 0, stun: 0, heartHits: 0, hitCd: 0, t: 0, warn: [],
    sx: c.front ? W + 120 : -160, d: 560,
    atkT: 2.2, gap: Math.max(1.05, 2.7 - L * 0.42 - w * 0.12),   // 공격 간격 : 단계가 오를수록 짧아져요
    catchMode: c.front && s === 4,                              // 부기 5스테이지 : 붙잡아야 끝나요
  });
}
const SHOT_H = { low: GROUND - 17, high: GROUND - 52, air: GROUND - 96 };
// 올리의 음파 링 : 가운데 높이 cy, 반지름 R. 테두리(두께 RING_TH)에 닿으면 하트 반 개
const RING = { big: { cy: GROUND - 60, R: 72 }, float: { cy: GROUND - 110, R: 62 }, small: { cy: GROUND - 22, R: 30 } }, RING_TH = 7;
const warnY = (C, h) => C.weapon === 'ring' ? RING[h].cy : SHOT_H[h];
function chaserVolley(R, C) {
  const n = C.lvl <= 0 ? 1 : C.lvl === 1 ? (Math.random() < 0.55 ? 2 : 1) : (Math.random() < 0.35 ? 3 : 2);
  let last = '';
  for (let i = 0; i < n; i++) {
    let kinds = C.weapon === 'ring' ? ['big', 'float'] : ['low', 'high'];
    if (C.lvl >= 1 && C.weapon !== 'thorn') kinds.push(C.weapon === 'ring' ? 'small' : 'air');
    if (C.weapon === 'thorn' && R.noJump > 0) kinds = ['high'];   // 점프를 못 할 땐 숙여서 피할 수 있는 높이로만
    let h; do { h = kinds[Math.floor(Math.random() * kinds.length)]; } while (h === last && kinds.length > 1 && Math.random() < 0.6);
    last = h;
    C.warn.push({ h, t: 0.62 + i * 0.5 });
  }
}
function chaserThrow(R, C, h) {
  const y = SHOT_H[h], rel = 300 + C.lvl * 30 + C.w * 15;
  if (C.weapon === 'ring') {   // 입에서 작게 나와서 크게 퍼지며 날아와요
    const g = RING[h]; R.bshots.push({ k: 'ring', h, x: R.cam + C.sx, y0: GROUND - 50, y: GROUND - 50, ty: g.cy, R: 6, R1: g.R, age: 0, vx: R.speed * R.spMul + rel * 0.72, rot: 0, chase: true });
    SFX.shot(); return;
  }
  if (C.front) R.bshots.push({ k: C.weapon, x: R.cam + C.sx - 40, y, r: 15, vx: -rel, rot: 0, chase: true });
  else R.bshots.push({ k: C.weapon, x: R.cam + C.sx + 50, y, r: 15, vx: R.speed * R.spMul + rel, rot: 0, chase: true });
  SFX.shot();
}
// 이웃의 공격에 맞았을 때
function chaserHit(R, C, b) {
  const P = R.player;
  if (P.shield > 0) { puff(b.x - R.cam, b.y, '#a9c8ff', 8); return true; }
  if (C.hitCd > 0) return false;
  C.hitCd = 0.9; R.shake = 0.3; SFX.hit(); P.hurtT = 0.5; puff(PX, P.y - 30, '#ffffff', 10);
  if (b.k === 'flower') { R.halluc = 5; R.banner = { sp: '모찌', text: '으앗, 꽃 독이야! 5초 동안 별과 장애물이 뒤바뀌어 보여!', t: 2.4 }; }
  if (b.k === 'thorn') { R.noJump = 3; floatText(PX, P.y - 90, '점프 불가!', '#ff7a8a'); }
  if (b.k === 'ring') { hurt(true, 0.5); floatText(PX, P.y - 110, '하트 -½', '#ff7a8a'); if (R.failT >= 0) return true; }
  if (b.k === 'letter') {
    R.blackout = 4; R.blackPos = [[640, 270], [520, 230], [720, 320], [560, 330]][Math.floor(Math.random() * 4)];
    C.d = Math.min(900, C.d + 60); floatText(PX + 40, P.y - 80, '부기가 멀어졌어!', '#fff');
    return true;
  }
  C.step++;
  floatText(PX - 30, P.y - 90, `${C.short}에게 ${C.step}/${MAX_CATCH}`, '#ff7a8a');
  if (C.step >= MAX_CATCH) { R.caught = true; R.failT = 0; P.vy = -420; SFX.fail(); R.banner = { sp: '모찌', text: `${C.short}에게 붙잡혔어…!`, t: 2 }; R.banner2 = null; }
  return true;
}
function updateChase(R, dt) {
  const C = R.chase; if (!C || !C.on) return;
  C.t += dt; C.stun = Math.max(0, C.stun - dt); C.hitCd = Math.max(0, C.hitCd - dt);
  if (C.front) {
    if (C.catchMode) C.d += (9 + C.w * 2) * dt;   // 가만히 두면 점점 멀어져요
    else C.d += ((470 + Math.sin(C.t * 0.7) * 110) - C.d) * Math.min(1, dt * 0.8);
    C.sx += (PX + C.d - C.sx) * Math.min(1, dt * 3);
    if (C.catchMode && C.d <= 95 && R.clearT < 0) { R.clearT = 0; SFX.clear(); R.banner = { sp: '모찌', text: '부기 아저씨를 붙잡았다!', t: 2 }; R.banner2 = null; return; }
    if (C.catchMode && C.d > 860 && R.failT < 0) { R.escaped = true; R.failT = 0; SFX.fail(); R.banner = { sp: '별이', text: '부기 아저씨가 너무 멀리 도망갔어…', t: 2 }; R.banner2 = null; return; }
  } else {
    const tx = 8 + C.step * 32 + (C.stun > 0 ? -34 : 0) + Math.sin(C.t * 3) * 6;
    C.sx += (tx - C.sx) * Math.min(1, dt * 2.5);
  }
  if ((C.front ? C.sx < W + 200 : C.sx > -60) && C.t > 1.2 && C.stun <= 0 && R.clearT < 0) {
    C.atkT -= dt;
    if (C.atkT <= 0 && C.warn.length === 0) { chaserVolley(R, C); C.atkT = C.gap * (0.8 + Math.random() * 0.4); }
  }
  for (const q of C.warn) { q.t -= dt; if (q.t <= 0) { q.done = true; chaserThrow(R, C, q.h); } }
  C.warn = C.warn.filter(q => !q.done);
}
// Q 하트가 이웃에게 맞았을 때
function heartHitsChaser(R, C) {
  C.stun = Math.max(C.stun, 0.7); C.heartHits++; C.atkT += 0.25;
  if (C.front) { C.d = Math.max(60, C.d - 24); floatText(C.sx, GROUND - 150, '가까워졌다!', '#ffe066'); }
  else if (C.heartHits % 8 === 0 && C.step > 0) { C.step--; floatText(C.sx + 30, GROUND - 150, '멀어졌다!', '#ffe066'); }
  puff(C.sx + (C.front ? -20 : 30), GROUND - 70, '#ff9ec4', 6);
}
function makeBoss(wi, hp) { return { type: BOSS_TYPES[wi], wi, hp, maxHp: hp, sx: W + 140, tx: 760, y: 240, t: 0, atkT: 2.4, hurt: 0, dead: false, deadT: 0, q: [], hist: [] }; }
function curWorld(R) { return R.mode === 'stage' ? R.world : Math.floor(R.cam / 5000) % NW; }
function puff(x, y, col, n = 8, sp = 180, kind = 'dot') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8);
    run.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.4, max: 0.9, col, kind, size: 3 + Math.random() * 4 });
  }
}
function floatText(x, y, text, col = '#fff') { run.parts.push({ x, y, vx: 0, vy: -70, life: 0.9, max: 0.9, kind: 'text', text, col }); }
function hurt(force, amt = 1) {
  const R = run, P = R.player;
  if (R.failT >= 0 || R.clearT >= 0) return false;
  if (!force && (P.inv > 0 || P.shield > 0)) return false;   // 대시 중에도 맞으면 하트가 줄어요
  P.hp = Math.max(0, Math.round((P.hp - amt) * 2) / 2); P.inv = 1.0; P.hurtT = 0.5; R.shake = 0.3; SFX.hit(); puff(PX, P.y - 30, '#ff8fab', 10);
  if (P.hp <= 0) { R.failT = 0; P.vy = -520; SFX.fail(); }
  return true;
}
function damageBoss(d) {
  const R = run, B = R.boss; if (!B || B.dead) return;
  B.hp -= d; B.hurt = 0.15;
  floatText(B.sx - 30 + Math.random() * 40, B.y - 70, '-' + (Math.round(d * 10) / 10), '#ffe066');
  if (B.hp <= 0) { B.hp = 0; B.dead = true; B.deadT = 0; B.q.length = 0; R.shake = 0.7; R.bshots.length = 0; SFX.clear(); }
}
function enemyY(e) {
  switch (e.type) {
    case 'slime': return GROUND - 18;
    case 'popper': case 'hopper': return GROUND - e.jy - 18;
    case 'flyer': return e.y + Math.sin(e.t * 5) * 8;
    case 'turret': return GROUND - 22;
    case 'roller': return GROUND - 26;
    case 'lflower': return GROUND - (e.tall ? 52 : 26);
  }
  return GROUND - 20;
}
function killEnemy(R, e, sx) {
  e.dead = true; puff(sx, enemyY(e), e.type === 'turret' ? '#c9c2d6' : e.type === 'roller' ? '#b9a48f' : WORLDS[curWorld(R)].slime, 10);
  R.coins += coinMul(); SFX.stomp();
}
// 환각 중에 별처럼 보이는 장애물을 먹으면 별 +1
const HALLU_T = new Set(['slime', 'hopper', 'flyer', 'roller']);
function halluCollect(R, e, sx, y) {
  e.dead = true; R.coins += coinMul();
  if (R.coinSfx <= 0) { SFX.coin(); R.coinSfx = 0.05; }
  puff(sx, y, '#ffe066', 6, 120);
}
function useSkill(k) {
  const R = run; if (!R || paused || R.failT >= 0 || R.clearT >= 0) return;
  const P = R.player, S = SKILLS[k];
  if (!S.unlock() || R.cd[k] > 0) return;
  if (R.sealed > 0) { if (!R.sealSaid) { R.sealSaid = 0.5; floatText(PX, P.y - 110, '무력화! 스킬을 못 써!', '#c06bff'); } return; }
  R.cd[k] = S.cd * cdMul();
  if (k === 'q') {
    R.shots.push({ x: R.cam + PX + 24, y: P.y - (P.slide ? 18 : 34), vx: R.speed + 720, t: 0 });
    if (R.chase && R.chase.on && !R.chase.front) R.shots.push({ x: R.cam + PX - 24, y: P.y - (P.slide ? 18 : 34), vx: R.speed - 760, t: 0, back: true });   // 뒤로도 하나
    SFX.shot();
  }
  if (k === 'w') { P.shield = 3.5; SFX.skill(); puff(PX, P.y - 30, '#a9c8ff', 14); }
  if (k === 'e') { P.dash = 0.75; P.vy = 0; if (P.y > GROUND) P.y = GROUND; SFX.skill(); }
  if (k === 'r') {
    SFX.skill(); R.shake = 0.45;
    for (let i = 0; i < 18; i++) R.parts.push({ x: Math.random() * W + 200, y: -Math.random() * 250, vx: -520, vy: 760, life: 1.2, max: 1.2, kind: 'star', col: '#ffe066', size: 12 + Math.random() * 8 });
    for (const e of R.ents) if (ENEMY.has(e.type) && !e.dead && e.x - R.cam < W + 40 && e.x > R.cam - 40) killEnemy(R, e, e.x - R.cam);
    R.bshots.length = 0;
    if (R.boss) damageBoss(atkPow() * 10);
    const C = R.chase;
    if (C && C.on) { C.warn.length = 0; C.stun = 2; if (C.front) C.d = Math.max(60, C.d - 120); else if (C.step > 0) C.step--; floatText(C.sx, GROUND - 160, '별똥별!', '#ffe066'); }
  }
}
// 낙하물/번개를 놓을 자리 (다른 장애물과 겹치면 불공평하므로 피함)
function clearSpot(R, x, pad) {
  for (const g of R.gaps) if (x > g.x0 - pad && x < g.x1 + pad) return false;
  for (const e of R.ents) if ((e.type === 'bar' || e.type === 'gate' || e.type === 'spike' || e.type === 'plat' || e.type === 'popper' || e.type === 'turret') && x > e.x - pad && x < e.x + (e.w || 40) + pad) return false;
  return true;
}
function tipOnce(R, key, text) { if (save.seen['tip_' + key]) return; save.seen['tip_' + key] = true; persist(); R.banner = { sp: '별이', text, t: 3 }; }
function spawnDrop(R, ahead) {
  const warn = 0.55, base = R.cam + PX + R.speed * R.spMul * (warn + 0.75);
  for (let i = 0; i < 4; i++) {
    const x = base + ahead + i * 90;
    if (!clearSpot(R, x, 110)) continue;
    R.bshots.push({ k: 'drop', x, y: -60, vy: 0, r: 18, vx: 0, warn, rot: 0, pot: R.mods.includes('pots') && !R.boss });
    tipOnce(R, 'drop', '바닥에 빨간 표시! 뭔가 떨어져요. 떨어진 건 점프로 넘어요!');
    return true;
  }
  return false;
}
function spawnBolt(R) {
  const warn = 0.85, x = R.cam + PX + R.speed * R.spMul * warn + (Math.random() - 0.5) * 50;
  if (!clearSpot(R, x, 120)) return false;
  R.bshots.push({ k: 'bolt', x, y: GROUND, r: 0, vx: 0, warn, act: 0.22, rot: 0 });
  tipOnce(R, 'bolt', '번개는 공중에 떠 있어요! ↓ 슬라이드로 번개 밑을 기어서 지나가요!');
  return true;
}
/* ---------- 보스 공격: 보스마다 고유 패턴 + 2페이즈 + 최후의 발악 ---------- */
const BOSS_KIT = {
  robot: { p1: ['low', 'high', 'salvo2', 'shock'], p2: ['salvo3', 'minion', 'beam', 'popup', 'quake'] },
  ufo: { p1: ['high', 'beam', 'minion', 'bounce', 'drop'], p2: ['drop3', 'beam2', 'flyer', 'bolt', 'salvo2'] },
  octo: { p1: ['wave', 'bounce', 'split', 'low'], p2: ['rain', 'homing', 'wave2', 'beam', 'flyer'] },
  golem: { p1: ['roll', 'shock', 'drop', 'high'], p2: ['quake', 'drop3', 'rollhigh', 'popup', 'split'] },
  alien: { p1: ['homing', 'split', 'beam', 'wave', 'roll', 'salvo2'], p2: ['barrage', 'beam2', 'drop3', 'flyer', 'bolt', 'quake', 'rain'] },
};
const COMBO = {
  salvo2: [['low', 0], ['high', 0.5]],
  salvo3: [['low', 0], ['high', 0.45], ['low', 0.9]],
  beam2: [['beamL', 0], ['beamH', 1.1]],
  drop3: [['drop', 0], ['drop', 0.3], ['drop', 0.6]],
  rain: [['bounce', 0], ['bounce', 0.35], ['bounce', 0.7]],
  wave2: [['wave', 0], ['wave', 0.6]],
  quake: [['shock', 0], ['shock', 0.42], ['shock', 0.84]],
  rollhigh: [['roll', 0], ['high', 0.75]],
};
function bossShot(R, B, k, lvl) {
  const bx = R.cam + B.sx - 50, rel = (150 + lvl * 40) * (0.88 + Math.random() * 0.24);
  switch (k) {
    case 'low': R.bshots.push({ k, x: bx, y: GROUND - 17, r: 17, vx: -rel, rot: 0 }); break;
    case 'high': R.bshots.push({ k, x: bx, y: GROUND - 52, r: 14, vx: -rel * 1.1, rot: 0 }); break;
    case 'bounce': R.bshots.push({ k, x: bx, y: B.y, r: 16, vx: -rel * 0.8, vy: -200, rot: 0 }); break;
    case 'shock': R.bshots.push({ k, x: bx, y: GROUND - 12, r: 13, vx: -rel * 1.3, rot: 0 }); R.shake = Math.max(R.shake, 0.15); break;
    case 'roll': R.bshots.push({ k, x: bx, y: GROUND - 26, r: 26, vx: -rel * 0.75, rot: 0 }); break;
    case 'wave': R.bshots.push({ k, x: bx, y: GROUND - 70, by: GROUND - 70, ph: Math.random() * 6, r: 14, vx: -rel * 0.7, rot: 0 }); break;
    case 'homing': R.bshots.push({ k, x: bx, y: B.y, r: 15, vx: -rel * 0.65, rot: 0 }); break;
    case 'split': R.bshots.push({ k, x: bx, y: GROUND - 95, r: 22, vx: -rel * 0.85, rot: 0, lvl }); break;
    case 'beamL': case 'beamH': {
      const warn = Math.max(0.5, 0.9 - lvl * 0.06), act = 0.35;
      R.bshots.push({ k: 'beam', y: k === 'beamL' ? GROUND - 18 : GROUND - 48, warn, act, x: 0, vx: 0, r: 9, rot: 0 });
      B.rest = warn + act + 1.0;   // 레이저가 끝난 뒤 1초 동안은 아무 공격도 하지 않기
      break;
    }
    case 'drop': spawnDrop(R, 120 + Math.random() * 320); break;
    case 'bolt': spawnBolt(R); break;
    case 'minion': R.ents.push({ type: 'slime', x: R.cam + W + 30, sp: 60 + lvl * 10, t: 0 }); break;
    case 'flyer': R.ents.push({ type: 'flyer', x: R.cam + W + 40, y: Math.random() < 0.55 ? GROUND - 50 : GROUND - 125, sp: 100 + lvl * 15, t: 0 }); break;
    case 'popup': { const x = R.cam + PX + 430 + Math.random() * 200; if (clearSpot(R, x, 60)) R.ents.push({ type: 'popper', x, jy: 0, vy: 0, st: 0, trig: 150 + Math.random() * 200, cd: 0, t: 0 }); break; }
  }
}
function bossAttack(R, B, lvl) {
  const kit = BOSS_KIT[B.type] || BOSS_KIT.robot;
  const ph2 = B.hp < B.maxHp * 0.5, frenzy = B.hp < B.maxHp * 0.25 && lvl >= 3;
  const pool = ph2 || lvl >= 4.5 ? kit.p1.concat(kit.p2, kit.p2) : kit.p1;
  let k, tries = 0;
  do { k = pool[Math.floor(Math.random() * pool.length)]; } while (B.hist.includes(k) && ++tries < 8);
  B.hist.push(k); if (B.hist.length > 2) B.hist.shift();
  let seq;
  if (k === 'beam') seq = [[Math.random() < 0.5 ? 'beamL' : 'beamH', 0]];
  else if (k === 'barrage') { seq = []; for (let i = 0; i < 4; i++) seq.push([['low', 'high', 'bounce', 'homing'][Math.floor(Math.random() * 4)], i * 0.45]); }
  else seq = COMBO[k] || [[k, 0]];
  let extra = 0;
  for (const [kk, d] of seq) { B.q.push({ k: kk, d }); extra = Math.max(extra, d); }
  if (frenzy && Math.random() < 0.45) { B.q.push({ k: ['low', 'high', 'bounce', 'homing'][Math.floor(Math.random() * 4)], d: extra + 0.6 }); extra += 0.6; }
  B.tx = 710 + Math.random() * 90;
  return extra;
}
function playerBox(P) { return { x0: PX - 18, x1: PX + 18, y0: P.y - (P.slide ? 32 : 56), y1: P.y }; }
const overlap = (a, x0, y0, x1, y1) => a.x0 < x1 && a.x1 > x0 && a.y0 < y1 && a.y1 > y0;
function circleRect(cx, cy, r, b) {
  const nx = Math.max(b.x0, Math.min(cx, b.x1)), ny = Math.max(b.y0, Math.min(cy, b.y1));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
function updateParts(R, dt) {
  for (const p of R.parts) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'dot') p.vy += 500 * dt; p.life -= dt; }
  R.parts = R.parts.filter(p => p.life > 0);
}
function updatePlay(dt) {
  const R = run, P = R.player;
  R.t += dt; R.shake = Math.max(0, R.shake - dt);
  if (R.banner) { R.banner.t -= dt; if (R.banner.t <= 0) { R.banner = R.banner2 || null; R.banner2 = null; } }
  if (R.failT >= 0) {
    R.failT += dt; P.vy += 1500 * dt; P.y += P.vy * dt; updateParts(R, dt);
    if (R.failT > 1.5) finishStage(false);
    return;
  }
  if (R.clearT >= 0) {
    R.clearT += dt; R.cam += R.speed * 0.6 * dt; updateParts(R, dt);
    if (Math.random() < 0.3) puff(Math.random() * W, Math.random() * 200, ['#ffe066', '#ff9ec4', '#a9c8ff'][Math.floor(Math.random() * 3)], 1, 80);
    if (R.clearT > 1.6) finishStage(true);
    return;
  }
  // 입력
  R.halluc = Math.max(0, R.halluc - dt); R.blackout = Math.max(0, R.blackout - dt); R.noJump = Math.max(0, R.noJump - dt);
  let jump = pressed('Space') || pressed('ArrowUp') || pressed('KeyZ') || R.touchJump; R.touchJump = false;
  if (jump && R.noJump > 0) { jump = false; if (!R.njSaid) { R.njSaid = 0.6; floatText(PX, P.y - 100, '가시 때문에 점프 불가!', '#ff7a8a'); } }
  R.njSaid = Math.max(0, (R.njSaid || 0) - dt); R.sealSaid = Math.max(0, (R.sealSaid || 0) - dt);
  R.sealed = Math.max(0, R.sealed - dt);
  if (R.stuck > 0) { R.stuck = Math.max(0, R.stuck - dt); jump = false; }
  const slideHeld = keys.ArrowDown || keys.KeyS || R.touchSlide;
  if (pressed('KeyQ') || pressed('KeyJ')) useSkill('q');
  if (pressed('KeyW') || pressed('KeyK')) useSkill('w');
  if (pressed('KeyE') || pressed('KeyL')) useSkill('e');
  if (pressed('KeyR') || pressed('Semicolon')) useSkill('r');
  for (const k in R.cd) R.cd[k] = Math.max(0, R.cd[k] - dt);
  P.inv = Math.max(0, P.inv - dt); P.shield = Math.max(0, P.shield - dt); P.hurtT = Math.max(0, P.hurtT - dt);
  // 속도/이동
  if (R.mode === 'endless') {
    R.speed = Math.min(720, 380 + R.cam / 110); R.world = curWorld(R);
    if (R.world !== R.lastW) { R.lastW = R.world; R.themePats = worldPats(R.world); }
    if (R.cam > R.modNext) {
      R.modNext += 2500;
      const pool = ['wind', 'meteor', 'thunder', 'fast', 'swarm', 'pots'];
      R.mods = [pool[Math.floor(Math.random() * pool.length)]];
      if (R.cam > 15000) { const m2 = pool[Math.floor(Math.random() * pool.length)]; if (!R.mods.includes(m2)) R.mods.push(m2); }
      R.modText = '무한 모드  |  ' + R.mods.map(m => MODS[m]).join(' · ');
      if (!R.boss) R.banner = { sp: '별이', text: '코스가 바뀌었어! ' + R.mods.map(m => MODS[m]).join(' · '), t: 2.4 };
    }
  }
  R.spMul = (R.mods.includes('fast') ? 1.12 : 1) * (R.mods.includes('wind') ? 1 + 0.2 * Math.sin(R.t * 1.1) : 1);
  const sp = R.stuck > 0 ? 0 : R.speed * R.spMul * (P.dash > 0 ? 1.8 : 1);
  const GRV = R.lowg ? 1500 : 2300, J1 = R.lowg ? -700 : -820, J2 = R.lowg ? -600 : -720;
  R.cam += sp * dt;
  const wx = R.cam + PX;
  const inGap = R.gaps.some(g => wx > g.x0 + 8 && wx < g.x1 - 8);
  // 움직이는 발판
  for (const e of R.ents) if (e.type === 'plat' && e.amp) e.y = e.by + Math.sin(R.t * 2 + e.ph) * e.amp;
  if (P.plat && P.vy >= 0 && !jump && Math.abs(P.y - P.plat.y) < 14 && wx > P.plat.x - 12 && wx < P.plat.x + P.plat.w + 12) { P.y = P.plat.y; P.vy = 0; P.onGround = true; P.jumps = 0; }
  if (jump) {
    if (P.onGround) { P.vy = J1; P.jumps = 1; P.onGround = false; SFX.jump(); }
    else if (P.jumps < 2) { P.vy = J2; P.jumps = 2; SFX.jump(); puff(PX, P.y, '#fff', 6, 120); }
  }
  P.slide = slideHeld && P.onGround && !(R.stuck > 0);
  if (slideHeld && !P.onGround && P.dash <= 0) P.vy += 2600 * dt;
  if (P.dash > 0) { P.dash -= dt; P.vy = 0; if (Math.random() < 0.6) R.parts.push({ x: PX - 20, y: P.y - 30 + Math.random() * 30, vx: -300, vy: 0, life: 0.4, max: 0.4, kind: 'rainbow', col: `hsl(${(R.t * 600) % 360},90%,75%)`, size: 8 }); }
  else P.vy += GRV * dt;
  const prevY = P.y; P.y += P.vy * dt;
  P.onGround = false; P.plat = null;
  if (!inGap && P.y >= GROUND && prevY <= GROUND + 30) { P.y = GROUND; P.vy = 0; P.onGround = true; P.jumps = 0; }
  for (const e of R.ents) if (e.type === 'plat' && P.vy >= 0 && wx > e.x - 12 && wx < e.x + e.w + 12 && prevY <= e.y + 4 && P.y >= e.y) { P.y = e.y; P.vy = 0; P.onGround = true; P.jumps = 0; P.plat = e; }
  if (P.slide && !P.onGround) P.slide = false;
  R.hist.unshift({ y: P.y, s: P.slide, g: P.onGround }); if (R.hist.length > 30) R.hist.pop();
  // 구멍에 빠짐
  if (P.y > H + 60) {
    hurt(true);
    if (R.failT < 0) {
      const g = R.gaps.find(g => wx >= g.x0 - 60 && wx <= g.x1 + 60);
      if (g) R.cam = g.x1 + 30 - PX;
      P.y = GROUND; P.vy = 0; P.inv = 1.6; P.onGround = true; P.jumps = 0;
    }
  }
  // 무한 모드 생성
  if (R.mode === 'endless') {
    const diff = Math.min(20, 4 + Math.floor(R.cam / 2200));
    if (!R.boss) while (R.genX < R.cam + W + 600) R.genX = genChunk(R, R.genX, diff, R.rng) + 50 + R.rng() * 70;
    if (!(R.chase && R.chase.on) && R.cam >= R.nextBoss) {
      const wi = [0, 1, 3][R.bossCount % 3];
      R.chase = makeChaser(wi, 2, Math.min(2, Math.floor(R.bossCount / 2))); R.chase.left = 22;
      R.banner = { sp: '별이', text: WORLDS[wi].chaser.name + ' 등장! 22초 동안 버텨!', t: 3 }; SFX.boss();
    }
    if (R.chase && R.chase.on) {
      R.chase.left -= dt;
      if (R.chase.left <= 0) {
        const bonus = 15 + R.bossCount * 5; R.coins += bonus; floatText(PX + 60, 200, '+' + bonus + ' 별사탕', '#ffe066');
        R.chase = null; R.bossCount++; R.nextBoss = R.cam + 5000;
      }
    }
    R.ents = R.ents.filter(e => e.x > R.cam - 400);
    R.gaps = R.gaps.filter(g => g.x1 > R.cam - 400);
  }
  // 보스 등장 (스테이지)
  if (R.mode === 'stage' && R.isBoss && !R.boss && wx > R.length - 200) {
    R.boss = makeBoss(R.world, WORLDS[R.world].bossHp);
    R.banner = { sp: '별이', text: WORLDS[R.world].bossName + ' 등장! 패턴을 보고 피하면서 Q!', t: 3 }; SFX.boss();
  }
  // 코스 이벤트 (운석·화분·번개)
  if (!R.boss && (R.mode === 'endless' || wx < R.length - 900)) {
    R.modT -= dt;
    if (R.modT <= 0) {
      const ev = R.mods.filter(m => m === 'meteor' || m === 'pots' || m === 'thunder');
      let ok = true;
      if (ev.length) { const m = ev[Math.floor(Math.random() * ev.length)]; ok = m === 'thunder' ? spawnBolt(R) : spawnDrop(R, 100 + Math.random() * 350); }
      R.modT = ok ? 2.0 + Math.random() * 2.2 - Math.min(0.8, R.world * 0.15) : 0.4;
    }
  }
  // 엔티티
  const pb = playerBox(P), mr = magnetR();
  const enemyTouch = (e, sx, top, bot, stomp, already) => {
    if (!already && !overlap(pb, sx - 18, top, sx + 18, bot)) return;
    if (R.halluc > 0 && HALLU_T.has(e.type)) { halluCollect(R, e, sx, enemyY(e)); return; }
    if (P.shield > 0) { killEnemy(R, e, sx); return; }
    if (stomp && P.vy > 0 && prevY <= top + 18) { killEnemy(R, e, sx); P.vy = -620; P.jumps = 1; floatText(sx, top - 20, '+1'); return; }
    hurt();
  };
  for (const e of R.ents) {
    if (e.dead) continue;
    const sx = e.x - R.cam;
    if (sx > W + 200) continue;
    if (TIPS[e.type] && !save.seen['tip_' + e.type] && sx < 720 && sx > PX) {
      save.seen['tip_' + e.type] = true; persist();
      R.banner = { sp: e.type === 'slime' || e.type === 'gapm' || e.type === 'popper' ? '별이' : '블루', text: TIPS[e.type], t: 3.2 };
    }
    switch (e.type) {
      case 'coin': {
        const dx = PX - sx, dy = (P.y - 30) - e.y, d = Math.hypot(dx, dy);
        if (R.halluc > 0) {   // 환각 : 별이 장애물로 보이고, 먹으면 하트가 줄어요
          if (d < 26) { e.dead = true; hurt(); puff(sx, e.y, '#ff6f9e', 6, 120); }
          break;
        }
        if (d < mr && d > 1) { e.x += dx / d * 650 * dt; e.y += dy / d * 650 * dt; }
        if (d < 30) {
          e.dead = true; R.coins += coinMul();
          if (R.coinSfx <= 0) { SFX.coin(); R.coinSfx = 0.05; }
          puff(sx, e.y, '#ffe066', 4, 100);
        }
        break;
      }
      case 'spike':
        if (overlap(pb, sx + 8, GROUND - 26, sx + 32, GROUND)) { if (R.halluc > 0 && !e.rock) halluCollect(R, e, sx, GROUND - 20); else hurt(); }
        break;
      case 'potion': {
        if (!R.potTip && sx < 760) { R.potTip = true; R.banner = { sp: '모찌', text: '반짝이는 약병이다! 2단 점프로 잡아!', t: 2.6 }; }
        if (Math.hypot(PX - sx, P.y - 30 - e.y) < 34) {
          e.dead = true; R.gotPotion = true; SFX.heal(); setTimeout(SFX.clear, 120); puff(sx, e.y, '#ff7ad1', 18, 220); puff(sx, e.y, '#ffe066', 12, 160);
          floatText(sx, e.y - 30, '약병 획득!', '#ff7ad1');
          R.banner = { sp: '모찌', text: '약병을 찾았어! 이제 목표 지점까지만 가면 돼!', t: 2.4 }; R.banner2 = null;
        }
        break;
      }
      case 'bar': if (overlap(pb, sx + 4, -40, sx + e.w - 4, GROUND - 46)) hurt(); break;
      case 'slime': e.x -= e.sp * dt; e.t += dt; enemyTouch(e, sx, GROUND - 34, GROUND, true); break;
      case 'popper': {
        const dist = sx - PX; e.t += dt;
        if (e.st === 0) { if (dist < e.trig && dist > -30) { e.st = 1; e.vy = R.lowg ? 700 : 820; puff(sx, GROUND - 4, '#b9a48f', 8, 160); } }
        else if (e.st === 1) { e.jy += e.vy * dt; e.vy -= GRV * dt; if (e.jy <= 0) { e.jy = 0; e.st = 2; e.cd = 0.5; } }
        else { e.cd -= dt; if (e.cd <= 0) e.st = 0; }
        if (e.st === 1) enemyTouch(e, sx, GROUND - e.jy - 36, GROUND - e.jy, true);
        break;
      }
      case 'hopper': {
        e.x -= e.sp * dt; e.t += dt;
        if (e.jy <= 0 && e.vy <= 0) { e.jy = 0; e.wait -= dt; if (e.wait <= 0) { e.vy = R.lowg ? 560 : 680; e.wait = 0.3 + Math.random() * 0.25; } }
        else { e.jy += e.vy * dt; e.vy -= GRV * dt; if (e.jy < 0) { e.jy = 0; e.vy = 0; } }
        enemyTouch(e, sx, GROUND - e.jy - 34, GROUND - e.jy, true);
        break;
      }
      case 'flyer': {
        e.x -= e.sp * dt; e.t += dt;
        if (circleRect(sx, enemyY(e), 15, pb)) enemyTouch(e, sx, 0, 0, false, true);
        break;
      }
      case 'turret': {
        e.t -= dt;
        if (sx < W - 30 && sx > PX + 150 && e.t <= 0) {
          e.t = 1.6 - Math.min(0.6, R.world * 0.12);
          const hi = Math.random() < 0.5;
          R.bshots.push({ k: hi ? 'high' : 'low', x: e.x - 10, y: hi ? GROUND - 52 : GROUND - 17, r: hi ? 14 : 15, vx: -(120 + R.world * 20), rot: 0 });
          SFX.shot();
        }
        enemyTouch(e, sx, GROUND - 44, GROUND, true);
        break;
      }
      case 'roller': {
        if (sx < W + 40) e.go = true;
        if (e.go) { e.x -= e.sp * dt; e.rot -= dt * 6; }
        if (circleRect(sx, GROUND - 26, 23, pb)) enemyTouch(e, sx, 0, 0, false, true);
        break;
      }
      case 'gum':
        if (!e.used && P.onGround && P.y >= GROUND - 1 && PX > sx + 4 && PX < sx + e.w - 4) {
          e.used = true; R.stuck = 1.5; SFX.hit(); R.shake = 0.15;
          floatText(PX, P.y - 90, '껌에 붙었어! 꼼짝 못 해!', '#ff6fb5');
          tipOnce(R, 'gum', '분홍 껌을 밟으면 1.5초 동안 꼼짝 못 해요! 점프로 넘어가요.');
        }
        if (e.used) e.stretch = R.stuck > 0 ? 1.5 - R.stuck : (e.stretch || 0);
        break;
      case 'lflower': {
        if (sx < W + 40) e.t += dt;
        const ph = e.t % 2.3, st = ph < 1.2 ? 0 : ph < 1.75 ? 1 : 2;   // 0 쉬기 · 1 모으기 · 2 발사
        if (st === 2 && e.st !== 2 && sx < W) SFX.shot();
        e.st = st;
        if (sx < W + 40 && sx > PX + 120) tipOnce(R, 'lflower', '레이저 꽃이 양옆으로 레이저를 쏴요! 맞으면 3초 동안 스킬을 못 써요. 낮으면 점프, 높으면 슬라이드!');
        if (st === 2 && P.shield <= 0 && P.inv <= 0) {
          const by = GROUND - (e.tall ? 52 : 24);
          if (overlap(pb, sx - 190, by - 7, sx + 190, by + 7)) {
            const hp0 = P.hp; hurt();
            if (P.hp < hp0) { R.sealed = 3; floatText(PX, P.y - 100, '무력화! 3초 동안 스킬 봉인', '#c06bff'); }
          }
        }
        enemyTouch(e, sx, GROUND - (e.tall ? 64 : 38), GROUND, true);
        break;
      }
      case 'gate': {
        e.t += dt;
        if (e.flip && sx < W && sx > PX + 230) { e.ft -= dt; if (e.ft <= 0) { e.low = !e.low; e.ft = 0.8 + Math.random() * 0.5; } }
        const y0 = e.low ? GROUND - 30 : GROUND - 64, y1 = e.low ? GROUND - 6 : GROUND - 38;
        if (overlap(pb, sx, y0, sx + 26, y1) && P.shield <= 0) hurt();
        break;
      }
      case 'heal':
        if (Math.hypot(PX - sx, P.y - 30 - e.y) < 36) { e.dead = true; P.hp = Math.min(maxHp(), P.hp + 1); SFX.heal(); puff(sx, e.y, '#ff6b8b', 12); floatText(sx, e.y - 30, '♥ +1', '#ff6b8b'); }
        break;
      case 'goal':
        if (wx >= e.x) { R.clearT = 0; SFX.clear(); R.banner = { sp: '모찌', text: '도착! 엄마 아빠를 찾으러 한 걸음 더!', t: 2 }; R.banner2 = null; }
        break;
    }
  }
  R.coinSfx -= dt;
  R.ents = R.ents.filter(e => !e.dead && e.x > R.cam - 300);
  // 하트 발사체
  const B = R.boss;
  const Cz = R.chase && R.chase.on ? R.chase : null;
  for (const s of R.shots) {
    s.x += s.vx * dt; s.t += dt;
    if (Cz && s.back && s.x < R.cam + Cz.sx + 40) { s.dead = true; heartHitsChaser(R, Cz); continue; }
    if (Cz && Cz.front && !s.back && s.x > R.cam + Cz.sx - 40 && s.y > GROUND - 120) { s.dead = true; heartHitsChaser(R, Cz); continue; }
    if (s.back) { if (s.x < R.cam - 60) s.dead = true; continue; }
    if (B && !B.dead && B.sx < W) s.y += (B.y - s.y) * Math.min(1, dt * 3);
    for (const e of R.ents) {
      if (!ENEMY.has(e.type) || e.dead || (e.type === 'popper' && e.st !== 1)) continue;
      if (Math.abs(e.x - s.x) < 28 && Math.abs(s.y - enemyY(e)) < 32) { killEnemy(R, e, e.x - R.cam); s.dead = true; break; }
    }
    if (!s.dead && B && !B.dead) {
      const bx = R.cam + B.sx;
      if (s.x > bx - 70 && Math.abs(s.y - B.y) < 100) { s.dead = true; damageBoss(atkPow()); puff(B.sx - 60, s.y, '#ff9ec4', 6); }
    }
    if (s.x > R.cam + W + 40) s.dead = true;
  }
  R.shots = R.shots.filter(s => !s.dead);
  // 보스
  if (B) {
    const ph2 = B.hp < B.maxHp * 0.5;
    B.t += dt; B.sx += (B.tx - B.sx) * Math.min(1, dt * 2);
    B.y = 240 + Math.sin(B.t * (ph2 ? 2.3 : 1.6)) * (ph2 ? 70 : 45); B.hurt = Math.max(0, B.hurt - dt);
    if (B.dead) {
      B.deadT += dt;
      if (Math.random() < 0.5) puff(B.sx + (Math.random() - 0.5) * 120, B.y + (Math.random() - 0.5) * 120, ['#ffe066', '#ff9ec4', '#fff'][Math.floor(Math.random() * 3)], 3, 200);
      if (B.deadT > 1.6) {
        if (R.mode === 'stage') { R.clearT = 0; R.banner = { sp: '모찌', text: '해냈다! ' + WORLDS[R.world].bossName + '을(를) 물리쳤어!', t: 2 }; }
        else {
          const bonus = 15 + R.bossCount * 5; R.coins += bonus; floatText(PX + 60, 200, '+' + bonus + ' 별사탕', '#ffe066');
          R.boss = null; R.bossCount++; R.nextBoss = R.cam + 6000; R.genX = Math.max(R.genX, R.cam + W + 100);
        }
      }
    } else {
      const lvl = R.mode === 'endless' ? B.endlessLvl : B.wi + 1;
      const frenzy = B.hp < B.maxHp * 0.25 && lvl >= 3;
      if (B.rest > 0) B.rest -= dt;   // 레이저 뒤 쉬는 시간
      else for (const q of B.q) { if (B.rest > 0) break; q.d -= dt; if (q.d <= 0) { q.done = true; bossShot(R, B, q.k, lvl); } }
      B.q = B.q.filter(q => !q.done);
      B.atkT -= dt;
      if (ph2 && !B.enragedSaid) { B.enragedSaid = true; R.shake = 0.5; SFX.boss(); R.banner = { sp: '별이', text: '2페이즈! 새로운 공격이 나와요!', t: 2.2 }; }
      if (frenzy && !B.frenzySaid) { B.frenzySaid = true; R.shake = 0.6; SFX.boss(); R.banner = { sp: '블루', text: '최후의 발악! 공격이 쉴 틈 없이 와요!', t: 2.2 }; }
      if (B.atkT <= 0 && B.sx < 800 && B.q.length === 0 && !(B.rest > 0)) {
        const extra = bossAttack(R, B, lvl);
        B.atkT = Math.max(0.7, 2.0 - lvl * 0.2) * (ph2 ? 0.75 : 1) * (frenzy ? 0.8 : 1) * (0.75 + Math.random() * 0.5) + extra * 0.8;
      }
      R.bossCoinT -= dt;
      if (R.bossCoinT <= 0) { R.bossCoinT = 2.5; for (let i = 0; i < 4; i++) R.ents.push({ type: 'coin', x: R.cam + W + 40 + i * 42, y: GROUND - 40 - (Math.random() < 0.5 ? 0 : 90) }); }
    }
  }
  updateChase(R, dt);
  for (const b of R.bshots) {
    if (b.chase) {   // 이웃이 던진 발톱·꽃·편지·가시
      b.x += b.vx * dt; b.rot += dt * (b.k === 'letter' ? 5 : 10);
      const sx = b.x - R.cam;
      if (sx < -80 || sx > W + 160) { b.dead = true; continue; }
      if (b.k === 'ring') {   // 링 안쪽은 통과 OK, 위·아래 테두리에 닿으면 아야
        b.age += dt; const f = Math.min(1, b.age / 0.3), e = 1 - (1 - f) * (1 - f);
        b.R = 6 + (b.R1 - 6) * e; b.y = b.y0 + (b.ty - b.y0) * e;
        if (!b.hit && R.chase && (overlap(pb, sx - 5, b.y - b.R - RING_TH, sx + 5, b.y - b.R + RING_TH) || overlap(pb, sx - 5, b.y + b.R - RING_TH, sx + 5, b.y + b.R + RING_TH))) {
          if (chaserHit(R, R.chase, b)) b.hit = true;
        }
        continue;
      }
      if (R.chase && circleRect(sx, b.y, b.r * 0.85, pb) && chaserHit(R, R.chase, b)) b.dead = true;
      continue;
    }
    if (b.k === 'beam') {
      if (b.warn > 0) { b.warn -= dt; continue; }
      b.act -= dt; if (b.act <= 0) { b.dead = true; continue; }
      if (pb.y0 < b.y + 9 && pb.y1 > b.y - 9) { if (P.shield <= 0) hurt(); }
      continue;
    }
    if (b.k === 'bolt') {
      if (b.warn > 0) { b.warn -= dt; continue; }
      if (!b.hit) { b.hit = true; R.shake = Math.max(R.shake, 0.25); SFX.hit(); puff(b.x - R.cam, GROUND - 10, '#fff6a8', 12, 260); }
      b.act -= dt; if (b.act <= 0) { b.dead = true; continue; }
      // 번개는 땅에서 40px 위에 떠 있어요 → 슬라이드(키 32px)로 링과 번개 사이를 기어서 지나가요
      if (Math.abs(b.x - wx) < 30 && pb.y0 < GROUND - 40 && P.shield <= 0) hurt();
      continue;
    }
    if (b.k === 'drop') {
      if (b.warn > 0) { b.warn -= dt; continue; }
      b.vy += 1800 * dt; b.y += b.vy * dt; b.rot -= dt * 6;
      if (b.y >= GROUND - 16) {
        b.dead = true;
        if (!R.gaps.some(g => b.x > g.x0 && b.x < g.x1)) R.ents.push({ type: 'spike', x: b.x - 20, rock: true, pot: b.pot });
        puff(b.x - R.cam, GROUND - 10, b.pot ? '#d98a6a' : '#c9b8a0', 10, 220); R.shake = Math.max(R.shake, 0.18);
        continue;
      }
    } else {
      b.rot -= dt * 8;
      b.x += b.vx * dt;
      if (b.k === 'bounce') { b.vy += 1500 * dt; b.y += b.vy * dt; if (b.y > GROUND - b.r) { b.y = GROUND - b.r; b.vy = -640; } }
      if (b.k === 'wave') { b.ph += dt * 5.5; b.y = b.by + Math.sin(b.ph) * 48; }
      if (b.k === 'homing') { const dy = (P.y - 30) - b.y; b.y += Math.max(-110 * dt, Math.min(110 * dt, dy)); }
      if (b.k === 'split' && b.x - R.cam < 600) {
        b.dead = true; const rel = 150 + (b.lvl || 2) * 40;
        R.bshots.push({ k: 'low', x: b.x, y: GROUND - 17, r: 15, vx: -rel, rot: 0 });
        R.bshots.push({ k: 'high', x: b.x + 140, y: GROUND - 52, r: 13, vx: -rel, rot: 0 });
        R.bshots.push({ k: 'bounce', x: b.x + 60, y: b.y, r: 14, vx: -rel * 0.8, vy: -300, rot: 0 });
        puff(b.x - R.cam, b.y, '#ffffff', 10, 200);
        continue;
      }
    }
    const sx = b.x - R.cam;
    if (sx < -60) b.dead = true;
    if (circleRect(sx, b.y, b.r * 0.85, pb)) {
      if (P.shield > 0) { b.dead = true; puff(sx, b.y, '#a9c8ff', 8); }
      else if (hurt()) b.dead = true;
    }
  }
  R.bshots = R.bshots.filter(b => !b.dead);
  updateParts(R, dt);
}
function finishStage(win) {
  const R = run;
  const earned = Math.floor(R.coins);
  let bonus = 0;
  if (R.mode === 'stage' && win) bonus = 20 + R.idx * 5;
  if (R.mode === 'endless') bonus = Math.floor(R.cam / 10 / 20);
  save.coins += earned + bonus;
  const xp = Math.floor(earned * 0.6 + bonus + (win ? 15 + R.idx * 3 : 5));
  const lv0 = save.level; addXp(xp);
  let newBest = false, dist = 0;
  if (R.mode === 'endless') { dist = Math.floor(R.cam / 10); if (dist > save.endlessBest) { save.endlessBest = dist; newBest = true; } }
  const w = R.world, last = R.mode === 'stage' && R.stg === SPW - 1;
  let firstClear = false, rescued = false;
  // 부기(3세계)는 약을 먹여야만 다음 세계가 열려요
  const canPass = !last || R.gotPotion || save.saved[w] || w !== 2;
  if (R.mode === 'stage' && win && R.idx === save.cleared && canPass) { save.cleared = Math.min(NST, save.cleared + 1); firstClear = true; }
  if (last && win && R.gotPotion && !save.saved[w]) { save.saved[w] = true; rescued = true; }
  if (last && win && w === NW - 1 && save.saved[w]) save.ending = true;
  persist();
  result = { win, earned, bonus, xp, levelUp: save.level > lv0, newBest, dist, firstClear, mode: R.mode, idx: R.idx, rescued, caught: R.caught, escaped: R.escaped, world: w };
  const go = () => { scene = 'result'; sceneT = 0; };
  if (!(last && win)) return go();
  if (rescued) return playStory('rescue' + w, go);
  if (save.saved[w]) return go();
  // 약병을 못 찾았을 때 : 다시 구할지, 일단 다음으로 갈지 고르기
  const C = WORLDS[w].chaser;
  const retry = { label: '다시 남아서 구할래!', cb: () => startStage(R.idx) };
  const next = w < NW - 1 ? { label: '일단 다음 단계로 갈래', cb: () => goStage((w + 1) * SPW) } : { label: '일단 지도로 갈래', cb: () => goMap(R.idx) };
  playStory('nopotion' + w, null, w === 2 ? [retry, { label: '지도로 돌아가기', cb: () => goMap(R.idx) }] : [retry, next]);
}
function resultPrimary() {
  if (!result) return goMap();
  if (result.mode === 'endless') return startEndless();
  if (result.win && result.idx < save.cleared && result.idx < NST - 1) return goStage(result.idx + 1);
  if (result.win) return goMap(result.idx);
  startStage(result.idx);
}

/* ---------------- 주민회관 : 단서 찾기 · 암호 풀기 ---------------- */
// 숨은그림(1344×756)을 화면(960×540)에 꽉 채워요 → 그림 좌표 × HF
const HF = 960 / 1344;
const CLUES = [
  { k: 'note', name: '적의 비밀 쪽지', x: 1002, y: 307, r: 30, crop: [978, 280, 50, 52] },
  { k: 'mag', name: '돋보기', x: 976, y: 451, r: 26, crop: [954, 424, 42, 52] },
  { k: 'dec', name: '암호해독기', x: 93, y: 450, r: 40, crop: [50, 418, 86, 62] },
];
let srch = null, ciph = null;
function startHall(idx) { playStory('hallA', () => { scene = 'search'; sceneT = 0; srch = { idx, found: {}, t: 0, done: -1, miss: [], hint: null, hintCd: 12 }; }); }
function clueCrop(k, dx, dy, dw, dh) {   // 숨은그림에서 단서 부분만 잘라 그리기
  const im = IMG.hall_inside, c = CLUES.find(q => q.k === k); if (!im || !c) return;
  const [sx, sy, sw, sh] = c.crop, s = Math.min(dw / sw, dh / sh), w = sw * s, h = sh * s;
  ctx.drawImage(im, sx, sy, sw, sh, dx + (dw - w) / 2, dy + (dh - h) / 2, w, h);
}
function searchClick(p) {
  const S = srch; if (!S || S.done >= 0) return;
  for (const c of CLUES) {
    if (S.found[c.k]) continue;
    if (Math.hypot(p.x - c.x * HF, p.y - c.y * HF) < c.r * HF + 10) {
      S.found[c.k] = S.t; SFX.coin(); S.hint = null; S.hintCd = 12;
      S.miss.push({ x: p.x, y: p.y, t: 1.4, text: c.name + ' 발견!', good: true });
      if (CLUES.every(q => S.found[q.k] != null)) { S.done = 0; SFX.clear(); }
      return;
    }
  }
  S.miss.push({ x: p.x, y: p.y, t: 1, text: ['여기엔 없어…', '음… 아니야', '다른 곳을 찾아보자'][Math.floor(Math.random() * 3)] });
}
function updateSearch(dt) {
  const S = srch; if (!S) return;
  S.t += dt; S.hintCd -= dt; if (S.hint) { S.hint.t -= dt; if (S.hint.t <= 0) S.hint = null; }
  for (const m of S.miss) m.t -= dt; S.miss = S.miss.filter(m => m.t > 0);
  if (S.done >= 0) { S.done += dt; if (S.done > 1.6) { const idx = S.idx; srch = null; playStory('hallB', () => startCipher(idx)); } }
}
function drawSearch() {
  const S = srch; if (!S) return;
  if (IMG.hall_inside) ctx.drawImage(IMG.hall_inside, 0, 0, W, H); else { ctx.fillStyle = '#f3e6d6'; ctx.fillRect(0, 0, W, H); }
  // 찾은 단서 표시
  for (const c of CLUES) if (S.found[c.k] != null) {
    const a = Math.min(1, (S.t - S.found[c.k]) * 3);
    ctx.save(); ctx.globalAlpha = a; ctx.lineWidth = 5; ctx.strokeStyle = '#ff6b8b'; ctx.beginPath(); ctx.arc(c.x * HF, c.y * HF, c.r * HF + 8 + Math.sin(S.t * 5) * 2, 0, 7); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
  }
  if (S.hint) {   // 힌트 : 대충 이 근처!
    ctx.save(); ctx.globalAlpha = Math.min(1, S.hint.t) * (0.5 + 0.3 * Math.sin(S.t * 8)); ctx.lineWidth = 6; ctx.strokeStyle = '#ffe066'; ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.arc(S.hint.x, S.hint.y, 80, 0, 7); ctx.stroke(); ctx.restore();
    txt('이 근처를 잘 봐!', S.hint.x, S.hint.y - 92, 18, '#fff', 'center', OL);
  }
  // 위쪽 안내
  ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.92)'; rr(250, 10, 460, 44, 22); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  const n = CLUES.filter(c => S.found[c.k] != null).length;
  txt(`주민회관에 숨은 단서를 찾아 눌러요!  ${n} / 3`, 480, 32, 20, OL);
  // 아래 단서 칸
  CLUES.forEach((c, i) => {
    const x = 262 + i * 148, y = 456, got = S.found[c.k] != null;
    ctx.save(); ctx.fillStyle = got ? 'rgba(255,246,250,.97)' : 'rgba(255,255,255,.8)'; rr(x, y, 140, 76, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = got ? '#ff6b8b' : OL; ctx.stroke(); ctx.restore();
    if (got) clueCrop(c.k, x + 6, y + 4, 128, 48); else txt('?', x + 70, y + 28, 30, '#c9b8d8');
    txt(c.name, x + 70, y + 64, 15, got ? '#ff4f7a' : '#8a7a90');
  });
  for (const m of S.miss) { ctx.save(); ctx.globalAlpha = Math.min(1, m.t * 2); txt(m.text, m.x, m.y - 30 - (1.4 - m.t) * 20, 18, m.good ? '#ffe066' : '#fff', 'center', OL); ctx.restore(); }
  btn(20, 470, 110, 50, '힌트', () => { const left = CLUES.filter(c => S.found[c.k] == null); if (!left.length) return; const c = left[Math.floor(Math.random() * left.length)]; S.hint = { x: c.x * HF + (Math.random() - 0.5) * 70, y: c.y * HF + (Math.random() - 0.5) * 50, t: 3 }; S.hintCd = 12; },
    { size: 20, color: '#ffe066', disabled: S.hintCd > 0 || S.done >= 0 });
  if (S.hintCd > 0 && S.done < 0) txt(Math.ceil(S.hintCd) + '초', 75, 460, 14, '#fff', 'center', OL);
  btn(846, 16, 100, 40, '지도로', () => { srch = null; goMap(); }, { size: 16, color: '#c9b8ff' });
  if (S.done >= 0) { ctx.save(); ctx.globalAlpha = Math.min(1, S.done * 2); ctx.fillStyle = 'rgba(40,30,60,.35)'; ctx.fillRect(0, 0, W, H); ctx.restore(); txt('단서를 모두 찾았어요!', 480, 250, 42, '#ffe066', 'center', OL); }
}

/* ----- 암호 ----- */
const CIPHER_MSG = '감염시킨 동물 중 10마리를 마을 입구에 데려갈 테니, 오후 5시 30분, 우주선을 입구에 대기시킬 것';
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JAMO = CHO + JUNG;   // 자음 19개 + 모음 21개 = 기호 40개
const SYM_OF = (() => { const r = rng32(5170), a = [...Array(40).keys()]; for (let i = 39; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } const m = {}; [...JAMO].forEach((ch, i) => { m[ch] = a[i]; }); return m; })();
function jamoOf(ch) {
  const c = ch.charCodeAt(0) - 0xAC00; if (c < 0 || c > 11171) return null;
  return [CHO[Math.floor(c / 588)], JUNG[Math.floor((c % 588) / 28)], ...JONG[c % 28]];
}
// 기호 하나 그리기 : 모양 8가지 × 꾸밈 5가지
function drawSym(k, x, y, s, col = '#3a2a4a') {
  const shape = k % 8, v = Math.floor(k / 8);
  ctx.save(); ctx.beginPath();
  if (shape === 0) ctx.arc(x, y, s, 0, 7);
  else if (shape === 1) ctx.rect(x - s * 0.85, y - s * 0.85, s * 1.7, s * 1.7);
  else if (shape === 2) { ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.8); ctx.lineTo(x - s, y + s * 0.8); ctx.closePath(); }
  else if (shape === 3) { ctx.moveTo(x, y - s * 1.1); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s * 1.1); ctx.lineTo(x - s, y); ctx.closePath(); }
  else if (shape === 4) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? s * 0.45 : s * 1.1; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } ctx.closePath(); }
  else if (shape === 5) heartPath(x, y + s * 0.05, s * 0.95);
  else if (shape === 6) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); } ctx.closePath(); }
  else { const t = s * 0.36; ctx.moveTo(x - t, y - s); ctx.lineTo(x + t, y - s); ctx.lineTo(x + t, y - t); ctx.lineTo(x + s, y - t); ctx.lineTo(x + s, y + t); ctx.lineTo(x + t, y + t); ctx.lineTo(x + t, y + s); ctx.lineTo(x - t, y + s); ctx.lineTo(x - t, y + t); ctx.lineTo(x - s, y + t); ctx.lineTo(x - s, y - t); ctx.lineTo(x - t, y - t); ctx.closePath(); }
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.4, s * 0.26); ctx.lineJoin = 'round';
  if (v === 0 || v === 3) ctx.fill(); else ctx.stroke();
  if (v === 2) { ctx.beginPath(); ctx.arc(x, y + (shape === 2 ? s * 0.2 : 0), s * 0.26, 0, 7); ctx.fill(); }
  if (v === 3) ctx.fillRect(x - s, y + s * 1.45, s * 2, Math.max(1.8, s * 0.34));
  if (v === 4) { ctx.beginPath(); ctx.arc(x - s * 0.45, y - s * 1.5, s * 0.2, 0, 7); ctx.arc(x + s * 0.45, y - s * 1.5, s * 0.2, 0, 7); ctx.fill(); }
  ctx.restore();
}
// 쪽지 글 : 낱말마다 [음절마다 기호 목록 또는 숫자·쉼표]
const CIPHER_WORDS = CIPHER_MSG.split(' ').map(w => ({ w, parts: [...w].map(ch => { const j = jamoOf(ch); return j ? { syms: j.map(c => SYM_OF[c]) } : { lit: ch }; }) }));
function drawCipherNote(x0, y0, wMax, sz, reveal = 0, lh) {   // 쪽지에 기호 글 쓰기
  const adv = sz * 2.35, sylGap = sz * 1.3, wordGap = sz * 2.6; lh = lh || sz * 5.4;
  font(Math.round(sz * 2.3));
  const widthOf = W_ => W_.parts.reduce((a, p) => a + (p.syms ? p.syms.length * adv : ctx.measureText(p.lit).width + 4) + sylGap, 0);
  let x = x0, y = y0;
  CIPHER_WORDS.forEach((Wd, wi) => {
    const ww = widthOf(Wd);
    if (x > x0 && x + ww > x0 + wMax) { x = x0; y += lh; }
    const sx = x;
    for (const p of Wd.parts) {
      if (p.syms) { p.syms.forEach((k, i) => drawSym(k, x + adv * i + adv / 2, y, sz)); x += p.syms.length * adv + sylGap; }
      else { txt(p.lit, x + 2, y + 1, Math.round(sz * 2.3), '#3a2a4a', 'left'); x += ctx.measureText(p.lit).width + 4 + sylGap; }
    }
    if (wi < reveal) txt(Wd.w, sx + ww / 2 - sylGap / 2, y + sz * 2.9, Math.round(sz * 2), '#ff4f7a');
    x += wordGap;
  });
}
function drawDecoder(x0, y0, cw, sz) {   // 암호해독기 : 자음·모음 ↔ 기호
  ctx.save(); ctx.fillStyle = '#8a5a3a'; rr(x0 - 14, y0 - 34, cw * 21 + 28, 172, 16); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = '#fff6e8'; rr(x0 - 6, y0 - 4, cw * 21 + 12, 136, 10); ctx.fill(); ctx.restore();
  txt('암 호 해 독 기', x0 + cw * 10.5, y0 - 18, 16, '#ffe9c8');
  [CHO, JUNG].forEach((row, r) => [...row].forEach((ch, i) => {
    const cx = x0 + cw * i + cw / 2 + (r === 0 ? cw : 0), cy = y0 + 22 + r * 66;
    ctx.save(); ctx.strokeStyle = 'rgba(138,90,58,.3)'; ctx.lineWidth = 1; ctx.strokeRect(cx - cw / 2 + 1, cy - 20, cw - 2, 60); ctx.restore();
    drawSym(SYM_OF[ch], cx, cy, sz);
    txt(ch, cx, cy + 27, 19, r === 0 ? '#3a6ad8' : '#d84a7a');
  }));
}
const normAns = s => s.replace(/[\s.,!?·~'"「」…\-]/g, '');
function startCipher(idx) {
  scene = 'cipher'; sceneT = 0;
  ciph = { idx, reveal: 0, msg: '', ok: -1, tries: 0 };
  const inp = document.createElement('input');
  inp.type = 'text'; inp.id = 'cipherInput'; inp.placeholder = '해독한 문장을 한글로 입력하세요'; inp.autocomplete = 'off';
  Object.assign(inp.style, { position: 'fixed', zIndex: 5, border: '3px solid #5a4a6a', borderRadius: '14px', padding: '0 14px', outline: 'none', background: '#fffdf8', color: '#3a2a4a', fontFamily: 'inherit', boxSizing: 'border-box' });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); cipherSubmit(); } e.stopPropagation(); });
  document.body.appendChild(inp); ciph.inp = inp; setTimeout(() => inp.focus(), 50);
}
function cipherClose() { if (ciph && ciph.inp) ciph.inp.remove(); }
function cipherSubmit() {
  const C = ciph; if (!C || C.ok >= 0) return;
  const a = normAns(C.inp.value), b = normAns(CIPHER_MSG);
  if (!a) { C.msg = '먼저 해독한 문장을 입력해 주세요!'; return; }
  if (a === b) { C.ok = 0; C.msg = ''; SFX.clear(); C.inp.blur(); C.inp.disabled = true; return; }
  C.tries++; SFX.hit();
  let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++;
  C.msg = n === 0 ? '첫 글자부터 다시 확인해 봐요!' : n >= b.length ? '글자가 너무 많아요. 끝부분을 확인해 봐요!' : `앞에서부터 ${n}글자는 맞았어요! 그 다음 글자를 다시 해독해 봐요.`;
}
function updateCipher(dt) {
  const C = ciph; if (!C) return;
  if (C.ok >= 0) { C.ok += dt; if (C.ok > 1.8) { const idx = C.idx; cipherClose(); ciph = null; playStory('hallC', () => { save.seen.intro4 = true; persist(); goStage(idx); }); } }
}
function placeCipherInput() {   // 화면 크기에 맞춰 입력 칸 위치 맞추기
  const C = ciph; if (!C || !C.inp) return;
  Object.assign(C.inp.style, { left: (offX + 40 * scale) + 'px', top: (offY + 400 * scale) + 'px', width: (600 * scale) + 'px', height: (52 * scale) + 'px', fontSize: Math.max(12, 22 * scale) + 'px' });
}
function drawCipher() {
  const C = ciph; if (!C) return;
  if (IMG.hall_inside) ctx.drawImage(IMG.hall_inside, 0, 0, W, H);
  ctx.fillStyle = 'rgba(40,30,60,.45)'; ctx.fillRect(0, 0, W, H);
  // 비밀 쪽지
  ctx.save(); ctx.translate(480, 100); ctx.rotate(-0.006); ctx.fillStyle = '#fbf3df'; rr(-462, -90, 924, 178, 10); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt('적의 비밀 쪽지 (돋보기로 크게 본 모습)', 480, 22, 14, '#a08f88');
  drawCipherNote(36, 56, 890, 7.6, C.ok >= 0 ? 99 : C.reveal, 48);
  drawDecoder(39, 238, 42, 7.6);
  placeCipherInput();
  btn(652, 400, 128, 52, '확인', cipherSubmit, { size: 22, color: '#ff9ec4', disabled: C.ok >= 0 });
  btn(790, 400, 150, 52, '힌트 (낱말 1개)', () => { C.reveal = Math.min(CIPHER_WORDS.length, C.reveal + 1); }, { size: 17, color: '#ffe066', disabled: C.ok >= 0 || C.reveal >= CIPHER_WORDS.length });
  txt(C.msg || '해독기에서 기호를 찾아 자음·모음으로 바꾸고, 모아서 글자를 만들어요. (띄어쓰기는 상관없어요)', 480, 482, 17, C.msg ? '#ffe066' : '#fff', 'center', OL);
  btn(846, 500, 100, 34, '지도로', () => { cipherClose(); ciph = null; goMap(); }, { size: 15, color: '#c9b8ff' });
  if (C.ok >= 0) { ctx.save(); ctx.globalAlpha = Math.min(1, C.ok * 2); ctx.fillStyle = 'rgba(40,30,60,.45)'; ctx.fillRect(0, 0, W, H); ctx.restore(); txt('해독 성공!', 480, 260, 48, '#ffe066', 'center', OL); }
}
// 이야기 속 단서 그림
function drawClue(k, bob) {
  const x = 140, y = 16, w = 680, h = 340;
  ctx.save(); ctx.fillStyle = '#fff'; rr(x - 8, y - 2, w + 16, h + 16, 18); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  rr(x, y + 6, w, h, 12); ctx.clip();
  if (IMG.hall_inside) ctx.drawImage(IMG.hall_inside, 120, 60, 1100, 1100 * h / w, x, y + 6, w, h);
  ctx.fillStyle = 'rgba(255,248,240,.55)'; ctx.fillRect(x, y, w, h + 10);
  const cx = 480, cy = 190 + bob * 0.4;
  if (k === 'hanky') {   // 분홍 꽃무늬 손수건
    ctx.translate(cx, cy); ctx.rotate(-0.12);
    ctx.fillStyle = '#ffc8dc'; ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 - Math.PI / 4; ctx.lineTo(Math.cos(a) * 160, Math.sin(a) * 115); } ctx.closePath(); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.fillStyle = '#fff'; for (let i = -104; i <= 104; i += 16) { ctx.beginPath(); ctx.arc(i, -72, 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(i, 72, 4, 0, 7); ctx.fill(); } for (let i = -64; i <= 64; i += 16) { ctx.beginPath(); ctx.arc(-104, i, 4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(104, i, 4, 0, 7); ctx.fill(); }
    for (const [fx, fy] of [[-50, -20], [40, 30], [10, -50], [-20, 50], [70, -30]]) { for (let p = 0; p < 5; p++) { const a = p * 1.256; ell(fx + Math.cos(a) * 9, fy + Math.sin(a) * 9, 7, 7, '#ff8fb8', false); } ell(fx, fy, 5, 5, '#ffe066', false); }
    drawHeart(90, 60, 14, '#ff6b8b');
  } else if (k === 'items') {
    CLUES.forEach((c, i) => { const bx = 190 + i * 200; ctx.fillStyle = '#fff'; rr(bx, 70, 180, 210, 18); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#ff6b8b'; ctx.stroke(); clueCrop(c.k, bx + 10, 82, 160, 150); txt(c.name, bx + 90, 256, 19, OL); });
  } else if (k === 'note' || k === 'zoom' || k === 'answer') {
    ctx.translate(cx, cy); ctx.rotate(-0.04);
    ctx.fillStyle = '#fbf3df'; rr(-300, -130, 600, 260, 8); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.rotate(0.04); ctx.translate(-cx, -cy);
    if (k === 'note') { ctx.fillStyle = '#7a6a80'; for (let r = 0; r < 6; r++) for (let i = 0; i < 70; i++) if ((i * 7 + r * 3) % 9) ctx.fillRect(200 + i * 8, 100 + r * 30 + bob * 0.4, 2, 2); }
    if (k === 'answer') {
      const ls = ['감염시킨 동물 중 10마리를', '마을 입구에 데려갈 테니,', '오후 5시 30분,', '우주선을 입구에 대기시킬 것'];
      ls.forEach((l, i) => txt(l, cx, 112 + i * 44 + bob * 0.4, 28, '#3a2a4a'));
    }
    if (k === 'zoom') {
      ctx.fillStyle = '#7a6a80'; for (let r = 0; r < 6; r++) for (let i = 0; i < 70; i++) if ((i * 7 + r * 3) % 9) ctx.fillRect(200 + i * 8, 100 + r * 30, 2, 2);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 120, 0, 7); ctx.fillStyle = '#fbf3df'; ctx.fill(); ctx.clip();
      ctx.translate(cx - 140, cy - 60); ctx.scale(1, 1);
      drawCipherNote(0, 0, 900, 9, 0, 54); ctx.restore();
      ctx.save(); ctx.lineWidth = 12; ctx.strokeStyle = '#5a4a3a'; ctx.beginPath(); ctx.arc(cx, cy, 124, 0, 7); ctx.stroke();
      ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx + 96, cy + 96); ctx.lineTo(cx + 170, cy + 160); ctx.stroke();
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(cx - 50, cy - 60, 40, 18, -0.6, 0, 7); ctx.fill(); ctx.restore();
    }
  } else if (k === 'decoder') {
    const k2 = 0.72; ctx.translate(480 - 455 * k2, 190 - 86 * k2 + bob * 0.3); ctx.scale(k2, k2); drawDecoder(14, 34, 42, 7.6);
  }
  ctx.restore();
}
function drawNightOver(x, y, w, h) {   // 주민회관 그림을 밤으로
  const k = h / 756;
  ctx.save(); rr(x, y, w, h, 12); ctx.clip();
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#4a4f9a'; ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(16,18,60,.35)'; ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = 'lighter';
  for (const [ix, iy, r] of [[643, 468, 40], [812, 468, 40], [505, 470, 50], [865, 470, 40], [1062, 470, 60], [305, 322, 30], [497, 305, 30], [1057, 340, 30]]) {
    const gx = x + ix * k, gy = y + iy * k, g = ctx.createRadialGradient(gx, gy, 2, gx, gy, r * k * 1.5);
    g.addColorStop(0, 'rgba(255,214,120,.5)'); g.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = g; ctx.fillRect(gx - r * 3, gy - r * 3, r * 6, r * 6);
  }
  ctx.globalCompositeOperation = 'source-over';
  ell(x + w - 80, y + 60, 28, 28, '#fff6c8', false); ell(x + w - 68, y + 52, 24, 24, 'rgba(60,64,130,.9)', false);
  for (let i = 0; i < 26; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * Math.sin(sceneT * 3 + i)) + ')'; ctx.fillRect(x + (i * 97) % w, y + 10 + (i * 53) % 120, 2, 2); }
  ctx.restore();
}

/* ---------------- 장면별 업데이트 ---------------- */
function sceneClick(p) {
  if (scene === 'story') storyAdvance();
  else if (scene === 'play' && !paused && run) run.touchJump = true;
  else if (scene === 'search') searchClick(p);
}
function update(dt) {
  sceneT += dt; bgmUpdate(dt);
  if (pressed('KeyM')) { save.mute = !save.mute; persist(); }
  if (helpOpen) { if (pressed('Escape') || pressed('KeyH') || pressed('Enter')) helpOpen = false; else if (pressed('ArrowRight')) helpPage = (helpPage + 1) % HELP.length; else if (pressed('ArrowLeft')) helpPage = (helpPage + HELP.length - 1) % HELP.length; return; }
  if (pressed('KeyH') && scene !== 'story') { openHelp(); return; }
  if (resetArm > 0) resetArm -= dt;
  switch (scene) {
    case 'title': if (pressed('Enter') || pressed('Space')) startGame(); break;
    case 'story':
      if (story) {
        story.typed = Math.min(tr(story.lines[story.i][1]).length, story.typed + dt * 38);
        if (pressed('Enter') || pressed('Space') || pressed('KeyZ')) storyAdvance();
        else if (pressed('Escape') && story) storyEnd();
      }
      break;
    case 'map': {
      const maxSel = Math.min(save.cleared, NST - 1);
      if (pressed('ArrowRight')) { mapSel = Math.min(maxSel, mapSel + 1); mapWorld = Math.floor(mapSel / SPW); SFX.click(); }
      if (pressed('ArrowLeft')) { mapSel = Math.max(0, mapSel - 1); mapWorld = Math.floor(mapSel / SPW); SFX.click(); }
      if (pressed('Enter') || pressed('Space')) goStage(mapSel);
      if (pressed('KeyU')) { upgSlot = mapWorld; scene = 'shop'; }
      break;
    }
    case 'play':
      if (pressed('Escape') || pressed('KeyP')) paused = !paused;
      if (!paused) updatePlay(dt);
      break;
    case 'shop': if (pressed('Escape')) goMap(mapSel); break;
    case 'search': updateSearch(dt); break;
    case 'cipher': updateCipher(dt); break;
    case 'result':
      if (sceneT > 0.4 && (pressed('Enter') || pressed('Space'))) resultPrimary();
      if (pressed('Escape')) goMap(result && result.mode === 'stage' ? (result.firstClear ? Math.min(save.cleared, NST - 1) : result.idx) : undefined);
      break;
  }
}

/* ---------------- 설명서 ---------------- */
let helpOpen = false, helpPage = 0;
const HELP = [
  { tab: '조작 · 스킬', rows: [
    ['Space', '#9fd3ff', '점프  (↑ / Z)', '공중에서 한 번 더 누르면 2단 점프! 구멍과 높은 장애물을 넘어요.'],
    ['↓', '#9fd3ff', '슬라이드  (S)', '누르고 있으면 낮게 미끄러져요. 높게 날아오는 공격은 슬라이드로 피해요.'],
    ['Q', '#ff9ec4', 'Q · 하트 발사  (J)', '앞으로 하트를 쏴요. 뒤에서 이웃이 쫓아올 땐 뒤로도 하나 날아가 멈칫하게 해요.'],
    ['W', '#a9c8ff', 'W · 리본 보호막  (K)', '3.5초 동안 모든 공격을 막고, 부딪힌 적은 물리쳐요. 쿨타임 14초.'],
    ['E', '#b8f0c8', 'E · 무지개 대시  (L)', '0.75초 동안 빠르게 돌진! 공중에서 쓰면 수평으로 날아 구멍도 건너요. 무적은 아니라서 장애물에 맞으면 하트가 줄어요. 쿨타임 10초.'],
    ['R', '#ffe066', 'R · 별이의 별똥별  (;)', '화면의 적·공격을 모두 지우고 이웃을 한 칸 밀어내요. 놀이터에서 별이를 만나면 쓸 수 있어요.'],
    ['Esc', '#c9b8ff', '일시정지 (P) · 소리 (M) · 설명서 (H)', '상점에서 하트·공격력·쿨타임·자석·별사탕 보너스를 강화할 수 있어요.'],
  ] },
  { tab: '쫓아오는 이웃', rows: [
    ['곰', '#c99a7a', '곰순이 아주머니 (1세계)', '흰 발톱을 던져요. 낮으면 점프, 높으면 슬라이드, 아주 높으면 점프하지 마요.'],
    ['로', '#ff8fc8', '로즈 (2세계)', '독꽃을 던져요. 맞으면 5초 동안 별과 장애물이 뒤바뀌어 보여요!'],
    ['어', '#ffe066', '어질어질할 때는', '별처럼 보이는 것(진짜 장애물)은 먹어도 돼요(별 +1). 장애물처럼 보이는 것(진짜 별)을 먹으면 하트 -1.'],
    ['부', '#9fd3ff', '부기 (3세계)', '앞에서 도망가며 편지를 던져요. 맞으면 4초 동안 화면 일부가 까매져요. 5스테이지에선 Q로 맞혀 붙잡아요!'],
    ['밤', '#a57a5c', '밤톨이 (4세계)', '가시를 날려요. 맞으면 3초 동안 점프를 못 해요.'],
    ['올', '#c9b8ff', '올리 (5세계)', '하얀 음파 링을 뿜어요. 링 안쪽은 통과해도 되지만, 테두리에 닿으면 하트 반 개가 줄어요!'],
    ['4', '#ff6b8b', '4번 맞으면 붙잡혀요', '이웃의 공격은 하트를 깎지 않지만(올리의 링만 하트 반 개), 4번 맞으면 붙잡혀서 실패해요.'],
    ['약', '#ff7ad1', '약병 (5스테이지)', '높은 곳에 숨어 있어요. 약병을 가지고 도착하면 이웃이 원래대로 돌아와요!'],
  ] },
  { tab: '적 · 장애물', rows: [
    ['슬', '#ff9ec4', '슬라임', '밟거나 Q로 물리쳐요.'],
    ['쏙', '#ffb36b', '땅속 기습', '땅이 들썩이면 아래서 튀어나와요! 높이 떴을 땐 밑으로 지나가요.'],
    ['통', '#b8f06a', '통통 슬라임', '계속 뛰어요. 뛰는 틈에 지나가거나 밟아요.'],
    ['박', '#c9b8ff', '박쥐별', '낮게 오면 슬라이드, 높게 오면 점프 금지!'],
    ['돌', '#b9a48f', '굴러오는 바위', '마주 굴러와요. 점프로 넘거나 Q!'],
    ['▲', '#ff7a8a', '가시 · 떨어진 화분', '점프로 넘어요. 낙하물은 땅에 박혀 가시가 돼요.'],
    ['막', '#ff9ec4', '막대 사탕', '위에서 내려와요. 슬라이드로 통과!'],
    ['레', '#3a9bff', '레이저 문', '파란 줄 높이가 바뀌어요. 아래면 점프, 위면 슬라이드.'],
    ['꽃', '#ff4fd8', '레이저 꽃', '반짝 빛을 모은 뒤 양옆으로 레이저! 맞으면 3초 동안 스킬을 못 써요(무력화).'],
    ['껌', '#ff9ccf', '분홍 껌', '밟으면 1.5초 동안 꼼짝 못 해요. 점프로 넘어가요!'],
    ['판', '#a9c8ff', '움직이는 발판 · 포탑', '발판은 위아래로 움직여요. 포탑은 높고 낮은 총알을 쏴요.'],
  ] },
  { tab: '코스 이벤트', rows: [
    ['?', '#ffe066', '랜덤 코스', '도전할 때마다 코스 배치가 새로 바뀌어요. 외워서 깰 수 없어요!'],
    ['3', '#ff6b8b', '3·4·5 스테이지', '1.3배 빨라지고 장애물이 많아져요. 갈수록 목표 지점도 멀어져요.'],
    ['풍', '#9fd3ff', '돌풍', '달리는 속도가 빨라졌다 느려졌다 해요. 점프 타이밍 주의!'],
    ['운', '#c9b8a0', '운석 · 화분 낙하', '바닥의 빨간 표시에 뭔가 떨어져 가시가 돼요. 점프로 넘어가요.'],
    ['번', '#f0d860', '번개', '번개는 링 위 공중에 떠요. 슬라이드로 링과 번개 사이를 기어가요!'],
    ['쾌', '#ff9ec4', '쾌속', '평소보다 12% 빨라요.'],
    ['적', '#9cdc5a', '적 대행진', '적이 두 배로 나와요.'],
  ] },
];
function openHelp() { helpOpen = true; helpPage = 0; SFX.click(); if (scene === 'play') paused = true; }
function drawHelp() {
  buttons = [];
  ctx.fillStyle = 'rgba(40,30,50,.6)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.fillStyle = '#fffaf3'; rr(40, 16, 880, 508, 28); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt('설명서', 480, 46, 28, '#fff', 'center', OL);
  HELP.forEach((p, i) => btn(70 + i * 208, 68, 196, 38, p.tab, () => { helpPage = i; SFX.click(); }, { size: 17, color: i === helpPage ? '#ff9ec4' : '#d9cfe8' }));
  const rows = HELP[helpPage].rows, two = rows.length > 7;
  rows.forEach((r, i) => {
    const col = two ? Math.floor(i / 5) : 0, row = two ? i % 5 : i;
    const x = 66 + col * 422, y = 120 + row * (two ? 68 : 48), w = two ? 406 : 828, h = two ? 62 : 43;
    ctx.fillStyle = i % 2 ? '#fff0f6' : '#f6f0ff'; rr(x, y, w, h, 14); ctx.fill();
    ctx.save(); ctx.fillStyle = r[1]; rr(x + 8, y + (h - 34) / 2, 56, 34, 10); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
    txt(r[0], x + 36, y + h / 2 + 1, r[0].length > 2 ? 14 : 18, '#fff', 'center', OL);
    if (two) {
      txt(r[2], x + 74, y + 17, 16, OL, 'left');
      font(13); const ln = wrapText(r[3], w - 84);
      ln.slice(0, 2).forEach((l, k) => txt(l, x + 74, y + 37 + k * 15, 13, '#8a6f66', 'left'));
    } else {
      txt(r[2], x + 74, y + h / 2 - 9, 16, OL, 'left');
      txt(r[3], x + 74, y + h / 2 + 11, 13, '#8a6f66', 'left');
    }
  });
  btn(400, 472, 160, 42, '닫기', () => { helpOpen = false; }, { size: 20, color: '#c9b8ff' });
}

/* ---------------- 장면별 그리기 ---------------- */
function muteBtn(x, y) { btn(x, y, 46, 46, save.mute ? '♪×' : '♪', () => { save.mute = !save.mute; persist(); }, { size: 20, color: '#c9b8ff' }); }
function coinBadge(x, y, n) {
  ctx.fillStyle = 'rgba(255,255,255,.85)'; rr(x, y, 150, 40, 20); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  drawStar(x + 22, y + 20, 13, '#ffe066', OL, 2.5);
  txt(String(Math.floor(n)), x + 92, y + 21, 22, OL);
}
function drawTitle() {
  const t = sceneT;
  drawBG(0, t * 40, t);
  drawGround(t * 140, [], 0);
  const bob = Math.sin(t * 3) * 6;
  ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.75)'; rr(230, 40 + bob, 500, 170, 40); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt('모찌의', 480, 82 + bob, 38, '#fff', 'center', OL);
  txt('구출 대작전!', 480, 148 + bob, 66, '#ffe066', 'center', OL);
  drawHeart(258, 70 + bob, 14, '#ff9ec4'); drawStar(704, 70 + bob, 16, '#ffe066'); drawStar(726, 186 + bob, 10, '#a9c8ff');
  drawImg('gomsun_angry', 120, GROUND + 8 + Math.abs(Math.sin(t * 9)) * -6, 190, true);
  groundShadow(600, GROUND, 30); groundShadow(720, GROUND, 32); groundShadow(850, GROUND, 34);
  drawCat(600, GROUND, 1.2, { running: true, phase: t * 14 + 2 });
  drawPuppy(720, GROUND, 1.25, Object.assign({ running: true, phase: t * 14 + 1, face: 'happy' }, BLUE));
  drawPuppy(850, GROUND, 1.35, Object.assign({ running: true, phase: t * 14 }, MOCHI));
  drawForeground(0, t * 140); vignette(0.3);
  btn(380, 250, 200, 64, save.cleared > 0 || save.seen.prologue ? '이어하기' : '시작하기', startGame, { size: 30 });
  txt('스페이스 / Enter', 480, 336, 16, OL);
  btn(400, 360, 160, 46, '설명서', openHelp, { size: 20, color: '#c9b8ff' });
  muteBtn(900, 14);
  btn(800, 488, 146, 38, resetArm > 0 ? '한 번 더 누르면 초기화' : '데이터 초기화', () => {
    if (resetArm > 0) { save = defSave(); persist(); resetArm = 0; } else resetArm = 3;
  }, { size: resetArm > 0 ? 12 : 15, color: resetArm > 0 ? '#ff7a8a' : '#cbbfd2' });
}
function drawStory() {
  const S = story; if (!S) return;
  const L = S.lines[S.i], sp = L[0], o = L[2] || {}, wi = STORY_BG(S.id);
  drawBG(wi, sceneT * 30, sceneT); drawGround(sceneT * 30, [], wi);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, 0, W, H);
  const face = /♡|좋아|고마워|다행|하하|우와|무사/.test(L[1]) ? 'happy' : (/…|\?!/.test(L[1]) && sp === '모찌' ? 'sad' : 'normal');
  const bob = Math.sin(sceneT * 3) * 4;
  const pic = o.pic || NEIGHBOR_PIC[sp];
  const bigImg = o.phone ? 'phone_' + (sp === '블루' ? 'blue' : sp === '별이' ? 'byeoli' : 'mochi') : o.img;
  if (bigImg && IMG[bigImg]) {   // 직접 그린 그림을 그대로
    const im = IMG[bigImg], h = 330, w = Math.min(860, im.width * h / im.height), x = 480 - w / 2;
    ctx.save(); ctx.fillStyle = '#fff'; rr(x - 8, 14, w + 16, h + 16, 18); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    rr(x, 22, w, h, 12); ctx.clip(); ctx.drawImage(im, x, 22, w, h); ctx.restore();
    if (o.night) drawNightOver(x, 22, w, h);
  } else if (o.clue) drawClue(o.clue, bob);
  else if (o.letter) {   // 편지
    ctx.save(); ctx.translate(480, 190 + bob * 0.5); ctx.rotate(-0.03);
    ctx.fillStyle = '#fffaf0'; rr(-300, -150, 600, 300, 14); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.strokeStyle = '#f0d6c8'; ctx.lineWidth = 2; for (let y = -70; y < 130; y += 36) { ctx.beginPath(); ctx.moveTo(-260, y); ctx.lineTo(260, y); ctx.stroke(); }
    drawHeart(250, -112, 16, '#ff6b8b');
    ctx.restore();
    txt('주민 여러분께', 480, 82 + bob * 0.5, 26, '#7a4a3a');
    txt('X월 X일, 마을 동물 여러분들은', 480, 150 + bob * 0.5, 24, OL);
    txt('오후 2시까지 주민회관에', 480, 186 + bob * 0.5, 24, OL);
    txt('모여 주시기 바랍니다.', 480, 222 + bob * 0.5, 24, OL);
    txt('- 주민회관 -', 600, 280 + bob * 0.5, 18, '#a08f88');
  } else {
    if (pic) { ctx.save(); if (/angry/.test(pic)) { ctx.fillStyle = 'rgba(40,10,40,.18)'; ctx.fillRect(0, 0, W, H); } ctx.restore(); drawImg(pic, 700, 388 + bob, /happy/.test(pic) ? 250 : 330, /rose|gomsun/.test(pic) && !/happy/.test(pic)); }
    // 친구들 : 1·2세계는 모찌 혼자, 놀이터부터 셋이 함께
    const trio = o.group === 'trio' || (wi >= 2 && S.id !== 'prologue');
    const friend = sp && !NEIGHBOR_PIC[sp];
    const lx = pic ? 240 : 480;
    if (friend && !trio) drawSpeaker(sp, pic ? 240 : 220, 378 + bob, 2.5, face);
    else if (friend && trio) {
      drawSpeaker(sp, pic ? 200 : 220, 378 + bob, 2.4, face);
      if (!pic) { if (sp !== '별이') drawCat(520, 378, 1.05, { flip: true }); if (sp !== '블루') drawPuppy(640, 378, 1.1, Object.assign({ flip: true }, BLUE)); if (sp !== '모찌') drawPuppy(760, 378, 1.15, Object.assign({ flip: true }, MOCHI)); }
    } else if (trio) {
      drawCat(lx - 125, 378, 1.25, { face: 'happy' });
      drawPuppy(lx, 378, 1.45, Object.assign({ face: 'happy' }, MOCHI));
      drawPuppy(lx + 125, 378, 1.35, Object.assign({ flip: true, face: 'happy' }, BLUE));
    } else drawPuppy(pic ? 250 : 480, 378, 1.6, Object.assign({ face: /…/.test(L[1]) ? 'sad' : 'normal' }, MOCHI));
  }
  vignette(0.4);
  // 대화창
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(50, 380, 860, 140, 26); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  if (sp) {
    font(22); const nw = ctx.measureText(tr(sp)).width + 40;
    ctx.fillStyle = NEIGHBOR_PIC[sp] ? '#b9a8ff' : '#ff9ec4'; rr(80, 360, nw, 40, 20); ctx.fill(); ctx.stroke();
    txt(sp, 80 + nw / 2, 381, 22, '#fff', 'center', OL);
  }
  font(24);
  const lines = wrapText(L[1], 790);
  let left = Math.floor(S.typed);
  lines.forEach((ln, i) => {
    const show = ln.slice(0, Math.max(0, left)); left -= ln.length;
    txt(show, 85, 428 + i * 34, 24, OL, 'left');
  });
  const done = S.typed >= tr(L[1]).length, atChoice = S.choice && S.i >= S.lines.length - 1;
  if (done && !atChoice && Math.floor(sceneT * 3) % 2) tri(870, 492, 890, 492, 880, 504, OL, false);
  ctx.restore();
  txt(`${S.i + 1} / ${S.lines.length}`, 860, 400, 14, '#a08f88');
  if (atChoice && done) {   // 선택지
    ctx.save(); ctx.fillStyle = 'rgba(40,30,50,.35)'; ctx.fillRect(0, 0, W, 372); ctx.restore();
    S.choice.forEach((c, i) => btn(480 - 300 + i * 320, 250, 280, 70, c.label, () => storyChoose(c.cb), { size: 21, color: i === 0 ? '#ff9ec4' : '#c9b8ff' }));
  } else btn(820, 16, 124, 40, '건너뛰기 ▶▶', storyEnd, { size: 16, color: '#c9b8ff' });
}
function wrapText(str, maxW) {
  str = tr(str);
  const out = []; let line = '';
  for (const ch of str) {
    const t = line + ch;
    if (ctx.measureText(t).width > maxW && line) {
      const sp = line.lastIndexOf(' ');
      if (sp > 0) { out.push(line.slice(0, sp + 1)); line = line.slice(sp + 1) + ch; }
      else { out.push(line); line = ch; }
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}
const NODE_POS = [[120, 352], [290, 292], [470, 340], [650, 284], [830, 344]];
function drawMap() {
  const t = sceneT, wi = mapWorld, CH = WORLDS[wi].chaser;
  drawBG(wi, t * 25, t);
  // 길
  ctx.save(); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-20, 380); ctx.quadraticCurveTo(60, 380, NODE_POS[0][0], NODE_POS[0][1]);
  for (let k = 1; k < SPW; k++) { const [ax, ay] = NODE_POS[k - 1], [bx, by] = NODE_POS[k]; ctx.quadraticCurveTo((ax + bx) / 2, Math.min(ay, by) - 30, bx, by); }
  ctx.quadraticCurveTo(900, 380, 990, 380);
  ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(90,64,51,.25)'; ctx.stroke();
  ctx.lineWidth = 18; ctx.strokeStyle = '#fff8ee'; ctx.stroke();
  ctx.setLineDash([3, 22]); ctx.lineWidth = 8; ctx.strokeStyle = WORLDS[wi].tile; ctx.stroke();
  ctx.restore();
  // 노드
  for (let s = 0; s < SPW; s++) {
    const i = wi * SPW + s, [nx, ny] = NODE_POS[s];
    const unlocked = i <= save.cleared && i < NST, cleared = i < save.cleared, hard = s >= 2, sel = i === mapSel;
    ctx.save(); ctx.lineWidth = 4; ctx.strokeStyle = OL;
    if (sel) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 5); ell(nx, ny, 46, 46, '#fff', false); ctx.globalAlpha = 1; }
    ell(nx, ny + 6, 34, 34, 'rgba(90,64,51,.3)', false);
    ell(nx, ny, 34, 34, !unlocked ? '#d8d0dc' : s === 4 ? '#ff8fa8' : cleared ? '#ffe066' : hard ? '#ffb38a' : '#ffb3d1');
    ell(nx - 11, ny - 13, 9, 5, 'rgba(255,255,255,.6)', false, -0.5);
    if (!unlocked) { ctx.fillStyle = '#9a8f99'; rr(nx - 11, ny - 4, 22, 18, 4); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#9a8f99'; ctx.beginPath(); ctx.arc(nx, ny - 5, 7, Math.PI, 0); ctx.stroke(); }
    else txt(`${wi + 1}-${s + 1}`, nx, ny + 2, 20, '#fff', 'center', OL);
    if (cleared) drawStar(nx + 27, ny - 25, 11, '#ffe066');
    ctx.restore();
    if (unlocked) hitArea(nx - 38, ny - 38, 76, 76, () => { if (mapSel === i) goStage(i); else mapSel = i; });
  }
  // 이웃 (3스테이지부터 등장) · 구출하면 웃는 얼굴
  const saved = save.saved[wi], ci = saved ? CH.happy : CH.img;
  if (wi * SPW + 2 <= save.cleared) {
    const px = NODE_POS[4][0] + (mapSel === wi * SPW + 4 ? -92 : 10);
    drawImg(ci, px, NODE_POS[4][1] - (mapSel === wi * SPW + 4 ? 14 : 34), saved ? 86 : 100, !CH.front && !saved && CH.flip);
    if (saved) txt('구출 완료 ♥', NODE_POS[4][0], NODE_POS[4][1] + 52, 15, '#ff6b8b', 'center', '#fff');
    else if (wi * SPW + 4 < save.cleared || (wi === 2 && save.cleared >= wi * SPW + 4)) txt('아직 못 구했어요', NODE_POS[4][0], NODE_POS[4][1] + 52, 14, '#fff', 'center', OL);
  }
  // 모찌 (현재 선택)
  if (Math.floor(mapSel / SPW) === wi) {
    const [nx, ny] = NODE_POS[mapSel % SPW];
    const by = Math.abs(Math.sin(t * 4)) * -8;
    if (wi >= 2) { drawCat(nx - 44, ny - 30 + by * 0.6, 0.55, {}); drawPuppy(nx + 42, ny - 30 + by * 0.8, 0.62, Object.assign({ flip: true }, BLUE)); }
    drawPuppy(nx, ny - 32 + by, 0.78, Object.assign({ face: 'happy' }, MOCHI));
  }
  // 상단
  ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(250, 16, 460, 56, 28); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt(`WORLD ${wi + 1}  ·  ${WORLDS[wi].name}`, 480, 45, 28, OL);
  coinBadge(16, 16, save.coins);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; rr(16, 64, 150, 30, 15); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  txt(`Lv.${save.level}`, 50, 80, 17, OL);
  ctx.fillStyle = '#eee3ea'; rr(80, 74, 76, 11, 5); ctx.fill();
  ctx.fillStyle = '#9fd3ff'; rr(80, 74, 76 * Math.min(1, save.xp / needXp(save.level)), 11, 5); ctx.fill();
  muteBtn(900, 16);
  btn(846, 16, 46, 46, '⌂', () => { scene = 'title'; sceneT = 0; }, { size: 22, color: '#c9b8ff' });
  // 월드 이동
  if (wi > 0) btn(14, 200, 54, 70, '◀', () => { mapWorld--; mapSel = Math.min(save.cleared, mapWorld * SPW + SPW - 1, NST - 1); }, { size: 26, color: '#c9b8ff' });
  if (wi < NW - 1) btn(892, 200, 54, 70, '▶', () => { mapWorld++; mapSel = Math.min(save.cleared, mapWorld * SPW + SPW - 1, NST - 1); if (mapSel < mapWorld * SPW) mapSel = mapWorld * SPW; }, { size: 26, color: '#c9b8ff', disabled: save.cleared < (wi + 1) * SPW });
  // 하단
  ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(14, 454, 932, 74, 26); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  btn(30, 466, 150, 50, '상점', () => { upgSlot = mapWorld; scene = 'shop'; sceneT = 0; }, { size: 22, color: '#ffc66b' });
  const endOk = save.cleared >= SPW;
  btn(194, 466, 190, 50, endOk ? '무한 모드' : '무한 모드 🔒', startEndless, { size: 22, color: '#9fd3ff', disabled: !endOk });
  btn(398, 466, 130, 50, '설명서', openHelp, { size: 20, color: '#c9b8ff' });
  const selInWorld = Math.floor(mapSel / SPW) === wi, ss = mapSel % SPW;
  if (selInWorld) {
    txt(`${wi + 1}-${ss + 1}  ${STAGE_THEME[mapSel].tag}`, 642, 480, 17, OL);
    txt(save.cleared > mapSel ? (ss === 4 && !saved ? '약병을 찾아 ' + CH.short + ' 구하기' : '클리어! 별사탕 모으기') : (ss >= 2 ? CH.short + ' 등장 · 1.3배 빨라요' : '아직 깨지 않은 스테이지'), 642, 504, 13, '#a08f88');
  }
  if (save.endlessBest > 0) txt(`최고 ${save.endlessBest}m · ${rankOf(save.endlessBest)[1]}`, 289, 444, 14, '#fff', 'center', OL);
  btn(756, 466, 176, 50, '출발! ▶', () => goStage(mapSel), { size: 24, disabled: !selInWorld });
}
/* ---------------- 유료 상점 (Microsoft Store 인앱 결제) ----------------
   - Microsoft Store 정책상 게임은 Microsoft Store 결제만 써야 해요.
   - 이 결제는 Store에서 설치한 앱에서만 열려요. (웹/GitHub 주소에서는 '스토어 앱 전용'으로 보여요)
   - id 는 Partner Center 에서 만든 추가 기능(Add-on)의 '제품 ID'와 똑같아야 해요. */
const IAP_ITEMS = [
  { id: 'starcandy_500', amount: 500, label: '별사탕 한 줌', tag: '' },
  { id: 'starcandy_1500', amount: 1500, label: '별사탕 한 봉지', tag: '+20% 보너스' },
  { id: 'starcandy_4000', amount: 4000, label: '별사탕 한 상자', tag: '+35% 보너스' },
];
const IAP_METHOD = 'https://store.microsoft.com/billing';
const iap = { svc: null, ready: false, details: {}, busy: false, err: '', loading: false, lastTry: 0 };
let shopTab = 0, toast = null;
function showToast(text) { toast = { text, until: performance.now() + 3200 }; }
function drawToast() {
  if (!toast) return; if (performance.now() > toast.until) { toast = null; return; }
  ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(260, 486, 440, 40, 20); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt(toast.text, 480, 507, 17, OL);
}
// 왜 결제를 못 여는지 iap.err 에 남겨요 (충전 탭 아래에 작게 보여줘요)
async function iapInit() {
  if (iap.ready || iap.loading) return;
  iap.loading = true; iap.lastTry = performance.now();
  try {
    if (!('getDigitalGoodsService' in window)) {
      const ua = navigator.userAgent, m = ua.match(/Edg\/(\d+)/);
      const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches;
      iap.err = !standalone ? 'no-app' : (m && +m[1] < 134 ? 'old-edge:' + m[1] : 'no-api' + (m ? ':' + m[1] : ''));
      return;
    }
    let svc = null;
    try { svc = await window.getDigitalGoodsService(IAP_METHOD); }
    catch (e) { iap.err = 'svc-fail:' + ((e && (e.name || e.message)) || '?'); return; }
    if (!svc) { iap.err = 'svc-null'; return; }
    iap.svc = svc;
    let det = [];
    try { det = await svc.getDetails(IAP_ITEMS.map(i => i.id)); }
    catch (e) { iap.err = 'details-fail:' + ((e && (e.name || e.message)) || '?'); return; }
    for (const d of det || []) iap.details[d.itemId] = d;
    if (!det || !det.length) { iap.err = 'no-items'; return; }
    iap.ready = true; iap.err = '';
    // 결제는 됐는데 지급 전에 앱이 꺼진 경우 → 다음 실행 때 지급
    try { const owned = await svc.listPurchases(); for (const p of owned) await iapGrant(p.itemId, p.purchaseToken); } catch (e) {}
  } catch (e) { iap.err = 'error:' + ((e && (e.name || e.message)) || '?'); }
  finally { iap.loading = false; }
}
function iapReason() {
  const e = iap.err || '';
  if (e === 'no-app') return '브라우저에서는 살 수 없어요. Microsoft Store에서 설치한 앱으로 열어 주세요.';
  if (e.startsWith('old-edge')) return 'Microsoft Edge가 오래됐어요 (버전 ' + e.split(':')[1] + '). Edge를 업데이트한 뒤 다시 켜 주세요.';
  if (e.startsWith('no-api')) return 'Store 결제 기능을 찾지 못했어요. Edge를 최신으로 업데이트하고 다시 켜 주세요.';
  if (e === 'no-items') return '상품 정보를 아직 받지 못했어요. 잠시 뒤 다시 열어 주세요.';
  if (e) return 'Store 결제 연결에 실패했어요. 잠시 뒤 다시 열어 주세요.';
  return 'Microsoft Store에서 설치한 앱에서만 구매할 수 있어요.';
}
async function iapGrant(itemId, token) {
  const it = IAP_ITEMS.find(i => i.id === itemId); if (!it || !token) return;
  save.iapTokens = save.iapTokens || [];
  if (!save.iapTokens.includes(token)) {
    save.coins += it.amount; save.iapTokens.push(token); save.iapTokens = save.iapTokens.slice(-100); persist();
    SFX.heal(); showToast('별사탕 ' + it.amount + '개가 들어왔어요! 고마워요 ♥');
  }
  try { await iap.svc.consume(token); } catch (e) {}   // 소모형: 다시 살 수 있게 '사용 완료' 처리
}
async function iapBuy(it) {
  if (!iap.ready || iap.busy) return;
  iap.busy = true;
  try {
    const req = new PaymentRequest([{ supportedMethods: IAP_METHOD, data: { sku: it.id } }]);
    const res = await req.show();
    const token = res.details && (res.details.purchaseToken || res.details.token);
    try { await res.complete('success'); } catch (e) {}
    if (token) await iapGrant(it.id, token);
    else { const owned = await iap.svc.listPurchases(); for (const p of owned) if (p.itemId === it.id) await iapGrant(p.itemId, p.purchaseToken); }
  } catch (e) { showToast('결제가 취소되었어요'); }
  iap.busy = false;
}
function iapPrice(it) {
  const d = iap.details[it.id]; if (!d || !d.price) return null;
  try { return new Intl.NumberFormat('ko-KR', { style: 'currency', currency: d.price.currency }).format(d.price.value); } catch (e) { return d.price.value + ' ' + d.price.currency; }
}
function drawChargeTab() {
  IAP_ITEMS.forEach((it, i) => {
    const x = 106 + i * 252, y = 146;
    ctx.save(); ctx.fillStyle = '#fff0f6'; rr(x, y, 236, 252, 22); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#e8c8d6'; ctx.stroke(); ctx.restore();
    for (let k = 0; k <= i; k++) drawStar(x + 118 + (k - i / 2) * 34, y + 62 - (k % 2) * 10, 24 + i * 2, '#ffe066', OL, 3, sceneT + k);
    if (it.tag) { ctx.save(); ctx.fillStyle = '#ff6b8b'; rr(x + 60, y + 104, 116, 24, 12); ctx.fill(); ctx.restore(); txt(it.tag, x + 118, y + 117, 14, '#fff'); }
    txt(it.label, x + 118, y + 146, 20, OL);
    txt('별사탕 ' + it.amount.toLocaleString() + '개', x + 118, y + 172, 17, '#8a6f66');
    const price = iapPrice(it);
    btn(x + 28, y + 192, 180, 46, iap.ready ? (iap.busy ? '결제 중…' : (price || '구매')) : '스토어 앱 전용', () => iapBuy(it),
      { size: iap.ready ? 20 : 16, color: '#ffc66b', disabled: !iap.ready || iap.busy });
  });
  if (!iap.ready && !iap.loading && performance.now() - iap.lastTry > 5000) iapInit();   // 충전 탭에 있으면 5초마다 다시 시도
  txt(iap.ready ? '결제는 Microsoft 계정으로 안전하게 진행돼요. 산 별사탕은 바로 들어와요.' : (iap.loading ? 'Store에 연결하는 중…' : iapReason()), 480, 420, 14, '#8a6f66');
  if (!iap.ready && iap.err) txt('(' + iap.err + ')', 860, 470, 11, '#b8a8a0');
  txt('뽑기(랜덤 아이템)는 없어요 · 별사탕은 게임 안에서만 쓸 수 있어요 · 보호자의 허락을 받고 구매하세요', 480, 442, 13, '#a08f88');
}
function drawShop() {
  drawBG(mapWorld, sceneT * 20, sceneT);
  ctx.fillStyle = 'rgba(0,0,0,.1)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.fillStyle = '#fffaf3'; rr(70, 24, 820, 492, 28); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt('업그레이드 상점', 480, 62, 34, '#fff', 'center', OL);
  coinBadge(710, 40, save.coins);
  drawPuppy(130, 120, 0.8, Object.assign({ face: 'happy' }, MOCHI));
  txt(`Lv.${save.level}  공격력 ${atkPow().toFixed(2)}`, 160, 98, 17, OL, 'left');
  ctx.fillStyle = '#eee3ea'; rr(160, 112, 200, 12, 6); ctx.fill();
  ctx.fillStyle = '#9fd3ff'; rr(160, 112, 200 * Math.min(1, save.xp / needXp(save.level)), 12, 6); ctx.fill();
  txt(`경험치 ${save.xp}/${needXp(save.level)}`, 370, 118, 13, '#a08f88', 'left');
  txt(`${upgSlotName(upgSlot)} 전용 업그레이드 · 다른 세계에서는 따로 사야 해요`, 480, 141, 13, '#e0679a');
  UPG.forEach((u, i) => {
    const y = 150 + i * 62, l = curUpg()[u.k], c = upgCost(u, l), maxed = l >= u.max;
    ctx.fillStyle = '#fff0f6'; rr(100, y, 760, 56, 18); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#e8c8d6'; ctx.stroke();
    if (u.icon === 'heart') drawHeart(134, y + 28, 13, '#ff6b8b');
    else if (u.icon === 'atk') drawHeart(134, y + 28, 13, '#ff9ec4');
    else if (u.icon === 'cd') { ell(134, y + 28, 15, 15, '#a9c8ff'); ctx.beginPath(); ctx.moveTo(134, y + 28); ctx.lineTo(134, y + 18); ctx.moveTo(134, y + 28); ctx.lineTo(142, y + 30); ctx.stroke(); }
    else if (u.icon === 'magnet') { ctx.lineWidth = 8; ctx.strokeStyle = '#ff7a8a'; ctx.beginPath(); ctx.arc(134, y + 26, 11, Math.PI, 0, true); ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = OL; }
    else drawStar(134, y + 28, 15, '#ffe066');
    txt(u.name, 162, y + 19, 21, OL, 'left');
    txt(u.desc(l) + (maxed ? '  (최대)' : '   →   ' + u.desc(l + 1)), 162, y + 41, 15, '#8a6f66', 'left');
    for (let k = 0; k < u.max; k++) { ctx.fillStyle = k < l ? '#ff9ec4' : '#eadde4'; rr(480 + k * 18, y + 22, 13, 13, 4); ctx.fill(); }
    btn(700, y + 8, 146, 40, maxed ? 'MAX' : '★ ' + c, () => {
      if (save.coins >= c && !maxed) { save.coins -= c; curUpg()[u.k]++; persist(); SFX.heal(); }
    }, { size: 19, disabled: maxed || save.coins < c, color: '#ffc66b' });
  });
  btn(380, 462, 200, 44, '돌아가기', () => goMap(mapSel), { size: 22, color: '#c9b8ff' });
}
function drawSkillHUD(R) {
  const order = ['q', 'w', 'e', 'r'];
  order.forEach((k, i) => {
    const S = SKILLS[k], cx = 664 + i * 76, cy = 486, r = 31, un = S.unlock();
    ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = OL;
    ell(cx, cy + 4, r, r, 'rgba(90,64,51,.3)', false);
    ell(cx, cy, r, r, un ? S.col : '#d8d0dc');
    if (un) {
      if (k === 'q') drawHeart(cx, cy - 2, 12, '#ff6b8b');
      if (k === 'w') { ctx.lineWidth = 2; tri(cx, cy - 2, cx - 14, cy - 10, cx - 14, cy + 6, '#7aa6f0'); tri(cx, cy - 2, cx + 14, cy - 10, cx + 14, cy + 6, '#7aa6f0'); }
      if (k === 'e') { ctx.lineWidth = 5; ['#ff8fab', '#ffe066', '#8fe0a8', '#8fc4ff'].forEach((c, j) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(cx, cy + 8, 18 - j * 5, Math.PI, 0); ctx.stroke(); }); }
      if (k === 'r') drawStar(cx, cy - 2, 15, '#fff6c2');
      const frac = R.sealed > 0 ? 1 : R.cd[k] / (S.cd * cdMul());
      if (R.sealed > 0) { ctx.fillStyle = 'rgba(120,60,170,.6)'; ell(cx, cy, r, r, 'rgba(120,60,170,.6)', false); txt('✕', cx, cy, 24, '#fff', 'center', OL); }
      else if (frac > 0) {
        ctx.fillStyle = 'rgba(60,40,60,.55)'; ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.closePath(); ctx.fill();
        if (S.cd > 1) txt(Math.ceil(R.cd[k]) + '', cx, cy, 20, '#fff', 'center', OL);
      }
    } else { ctx.fillStyle = '#9a8f99'; rr(cx - 9, cy - 3, 18, 15, 3); ctx.fill(); ctx.strokeStyle = '#9a8f99'; ctx.beginPath(); ctx.arc(cx, cy - 4, 6, Math.PI, 0); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.strokeStyle = OL; ctx.lineWidth = 2.5; rr(cx - 13, cy - r - 10, 26, 20, 8); ctx.fill(); ctx.stroke();
    txt(k.toUpperCase(), cx, cy - r, 14, OL);
    ctx.restore();
    hitArea(cx - r, cy - r - 10, r * 2, r * 2 + 10, () => useSkill(k), { quiet: true });
  });
}
function drawPlay() {
  const R = run; if (!R) return;
  const P = R.player, wi = curWorld(R), Wd = WORLDS[wi];
  ctx.save();
  const B = R.boss;
  if (!W3D) {
  if (R.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * R.shake, (Math.random() - 0.5) * 14 * R.shake);
  drawBG(wi, R.cam, R.t);
  // 막대 사탕 (뒤)
  for (const e of R.ents) {
    const sx = e.x - R.cam; if (sx < -120 || sx > W + 120) continue;
    if (e.type === 'bar') {
      ctx.save(); rr(sx, -20, e.w, GROUND - 46 + 20, 18); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
      ctx.fillStyle = Wd.spike; for (let y = -40; y < GROUND; y += 34) { ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + e.w, y - 22); ctx.lineTo(sx + e.w, y - 6); ctx.lineTo(sx, y + 16); ctx.closePath(); ctx.fill(); }
      ctx.restore(); rr(sx, -20, e.w, GROUND - 46 + 20, 18); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = '#fff'; rr(sx + e.w / 2 - 16, GROUND - 84, 32, 26, 8); ctx.fill(); ctx.stroke();
      txt('↓', sx + e.w / 2, GROUND - 71, 20, Wd.spike);
    }
  }
  drawGround(R.cam, R.gaps, wi);
  for (const e of R.ents) {
    const sx = e.x - R.cam; if (sx < -120 || sx > W + 120) continue;
    switch (e.type) {
      case 'plat': {
        ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = OL;
        ctx.fillStyle = Wd.near; rr(sx, e.y, e.w, 24, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = Wd.top; rr(sx + 6, e.y + 3, e.w - 12, 8, 4); ctx.fill();
        ctx.restore(); break;
      }
      case 'coin': {
        const sp = Math.cos(R.t * 5 + e.x * 0.05);
        ctx.save(); ctx.translate(sx, e.y + Math.sin(R.t * 4 + e.x) * 3); ctx.scale(Math.max(0.25, Math.abs(sp)), 1);
        drawStar(0, 0, 12, '#ffe066', OL, 2.5); ctx.restore(); break;
      }
      case 'spike': {
        ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.lineJoin = 'round';
        tri(sx, GROUND + 2, sx + 20, GROUND - 34, sx + 40, GROUND + 2, Wd.spike);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx + 12, GROUND - 10); ctx.lineTo(sx + 26, GROUND - 18); ctx.stroke();
        ctx.restore(); break;
      }
      case 'slime': groundShadow(sx, GROUND, 22); drawSlime(sx, GROUND, Wd.slime, e.t); break;
      case 'popper': case 'hopper': case 'flyer': case 'turret': case 'roller': if (e.type !== 'popper' || e.st === 1) ell(sx, enemyY(e), 18, 18, Wd.slime); break;
      case 'gate': ctx.fillStyle = '#3a9bff'; ctx.fillRect(sx, e.low ? GROUND - 30 : GROUND - 64, 26, 24); break;
      case 'gum': ell(sx + e.w / 2, GROUND - 4, e.w / 2, 7, '#ff9ccf'); break;
      case 'lflower': { const hy = GROUND - (e.tall ? 52 : 26); ctx.fillStyle = '#6fbf6f'; ctx.fillRect(sx - 3, hy, 6, GROUND - hy); ell(sx, hy, 14, 14, e.st === 1 ? '#ff4fd8' : '#ff9ec4'); if (e.st === 2) { ctx.fillStyle = 'rgba(255,79,216,.8)'; ctx.fillRect(sx - 190, GROUND - (e.tall ? 52 : 24) - 5, 380, 10); } break; }
      case 'heal': drawHeart(sx, e.y + Math.sin(R.t * 4) * 5, 16, '#ff6b8b'); break;
      case 'goal': {
        ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = OL;
        ctx.fillStyle = '#fff'; rr(sx - 5, GROUND - 210, 10, 210, 5); ctx.fill(); ctx.stroke();
        const wv = Math.sin(R.t * 6) * 6;
        ctx.beginPath(); ctx.moveTo(sx + 5, GROUND - 205); ctx.quadraticCurveTo(sx + 45, GROUND - 200 + wv, sx + 85, GROUND - 185); ctx.quadraticCurveTo(sx + 45, GROUND - 165 - wv, sx + 5, GROUND - 160); ctx.closePath();
        ctx.fillStyle = '#a9c8ff'; ctx.fill(); ctx.stroke();
        drawHeart(sx + 38, GROUND - 184, 9, '#ff9ec4', OL, 2);
        drawStar(sx, GROUND - 218, 14, '#ffe066');
        txt('GOAL', sx, GROUND - 240, 20, '#fff', 'center', OL);
        ctx.restore(); break;
      }
    }
  }
  // 보스
  if (B) {
    groundShadow(B.sx, B.y + 120, 85);
    if (!B.dead && B.hp < B.maxHp * 0.5) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.15 * Math.sin(B.t * 8); const rg = ctx.createRadialGradient(B.sx, B.y, 20, B.sx, B.y, 150); rg.addColorStop(0, '#ff4f7a'); rg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg; ctx.fillRect(B.sx - 150, B.y - 150, 300, 300); ctx.restore(); }
    if (B.dead) { ctx.save(); ctx.globalAlpha = Math.max(0, 1 - B.deadT / 1.4); ctx.translate(B.sx, B.y); ctx.rotate(B.deadT * 2); drawBoss(B.type, 0, 0, 1, B.t, 0); ctx.restore(); }
    else drawBoss(B.type, B.sx, B.y, 1, B.t, B.hurt);
  }
  for (const b of R.bshots) {
    const sx = b.x - R.cam, col = WORLDS[B ? B.wi : wi].shot;
    if (b.k === 'beam') {
      const x1 = B ? B.sx - 60 : W;
      ctx.save();
      if (b.warn > 0) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(R.t * 30); ctx.setLineDash([14, 10]); ctx.lineWidth = 3; ctx.strokeStyle = '#3a9bff';
        ctx.beginPath(); ctx.moveTo(0, b.y); ctx.lineTo(x1, b.y); ctx.stroke(); ctx.setLineDash([]);
        txt('!', PX + 80, b.y - 22, 26, '#3a9bff', 'center', '#fff');
      } else {
        ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = '#3a9bff'; ctx.shadowBlur = 30;
        const lg2 = ctx.createLinearGradient(0, b.y - 14, 0, b.y + 14); lg2.addColorStop(0, 'rgba(0,0,0,0)'); lg2.addColorStop(0.5, '#ffffff'); lg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = '#3a9bff'; ctx.fillRect(0, b.y - 12, x1, 24); ctx.fillStyle = lg2; ctx.fillRect(0, b.y - 14, x1, 28);
      }
      ctx.restore(); continue;
    }
    ctx.save(); ctx.translate(sx, b.y); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.shadowColor = col; ctx.shadowBlur = 18;
    if (b.k === 'high') { ctx.fillStyle = col; rr(-26, -b.r, 46, b.r * 2, b.r); ctx.fill(); ctx.stroke(); drawStar(-18, 0, 7, '#fff', null); ell(10, -2, 4, 4, OL, false); }
    else { ctx.rotate(b.rot); ell(0, 0, b.r, b.r, col); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, 0, 4); ctx.stroke(); }
    ctx.restore();
  }
  // 플레이어 발사체
  ctx.save(); ctx.shadowColor = '#ff6b8b'; ctx.shadowBlur = 16;
  for (const s of R.shots) drawHeart(s.x - R.cam, s.y, 10, '#ff6b8b', OL, 2);
  ctx.restore();
  // 동료 블루 & 별이 (모찌를 따라 달리기)
  const hb = R.hist[8] || { y: P.y, s: false, g: true }, hc = R.hist[16] || hb;
  if (!R.solo) {
  groundShadow(PX - 112, hc.y, 22); groundShadow(PX - 58, hb.y, 22);
  drawCat(PX - 112, hc.y, 0.66, { running: hc.g && R.failT < 0, phase: R.t * 14 + 2, slide: hc.s });
  drawPuppy(PX - 58, hb.y, 0.7, Object.assign({ running: hb.g && R.failT < 0, phase: R.t * 14 + 1, slide: hb.s, face: R.failT >= 0 ? 'sad' : 'normal' }, BLUE));
  }
  groundShadow(PX, P.y, 26);
  // 모찌
  if (P.dash > 0) for (let i = 1; i <= 3; i++) { ctx.save(); ctx.globalAlpha = 0.25; drawPuppy(PX - i * 22, P.y, 0.78, Object.assign({}, MOCHI)); ctx.restore(); }
  ctx.save();
  if (P.inv > 0 && Math.floor(P.inv * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  const face = R.failT >= 0 ? 'sad' : P.hurtT > 0 ? 'hurt' : (!P.onGround || R.clearT >= 0) ? 'happy' : 'normal';
  drawPuppy(PX, P.y, 0.78, Object.assign({ running: P.onGround && R.failT < 0, phase: R.t * 14, slide: P.slide, face }, MOCHI));
  ctx.restore();
  if (P.shield > 0) {
    ctx.save(); ctx.globalAlpha = 0.4 + 0.3 * Math.sin(R.t * 10); ctx.lineWidth = 5; ctx.strokeStyle = '#8fb8ff';
    ctx.beginPath(); ctx.arc(PX, P.y - 30, 46, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(169,200,255,.2)'; ctx.fill(); ctx.restore();
  }
  } // !W3D
  // 파티클
  for (const p0 of R.parts) {
    let p = p0; if (W3D) { const q = W3D.proj(p0.x, p0.y, R.cam); p = Object.assign({}, p0, { x: q[0], y: q[1] }); }
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max * 1.5));
    if (p.kind === 'text') txt(p.text, p.x, p.y, 20, p.col, 'center', OL);
    else if (p.kind === 'star') drawStar(p.x, p.y, p.size, p.col, OL, 2, p.life * 5);
    else if (p.kind === 'rainbow') { ctx.fillStyle = p.col; rr(p.x - 12, p.y - 4, 24, 8, 4); ctx.fill(); }
    else { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  drawForeground(wi, R.cam);
  const C = R.chase && R.chase.on ? R.chase : null;
  if (!W3D && C) drawImg(C.img, C.sx, GROUND + 6, C.hgt * 40 * 1.1, C.flip);   // 3D가 없을 때
  // 공격 예고 : 어느 높이로 오는지 미리 보여줘요
  if (C) for (const q of C.warn) {
    const y = W3D ? W3D.proj(PX, warnY(C, q.h), R.cam)[1] : warnY(C, q.h), bx = C.front ? Math.min(W - 40, C.sx - 70) : 40;
    if (W3D && C.front) { /* 화면 안 */ }
    ctx.save(); ctx.globalAlpha = 0.55 + 0.45 * Math.sin(R.t * 26);
    const lab = { low: '점프', high: '숙여', air: '가만', big: '가만', float: '숙여', small: '점프' }[q.h];
    ctx.fillStyle = lab === '점프' ? '#ffe066' : lab === '숙여' ? '#9fd3ff' : '#ff9ec4'; rr(bx - 26, y - 16, 52, 32, 14); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
    txt(lab, bx, y + 1, 15, OL);
    txt(C.front ? '◀' : '▶', bx + (C.front ? -38 : 38), y + 1, 18, '#fff', 'center', OL);
    ctx.restore();
  }
  // 환각 : 화면이 분홍빛으로 일렁여요
  if (R.halluc > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, R.halluc) * (0.16 + 0.08 * Math.sin(R.t * 6)); ctx.fillStyle = '#ff7ad1'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  // 편지 먹물 : 화면 일부가 까맣게
  if (R.blackout > 0) {
    const a = Math.min(1, R.blackout * 2, (4 - R.blackout) * 6), [bx, by] = R.blackPos;
    ctx.save(); ctx.globalAlpha = a;
    for (const [dx, dy, rr0] of [[0, 0, 230], [-150, 60, 150], [160, -50, 170], [60, 110, 140], [-90, -100, 130]]) {
      const g = ctx.createRadialGradient(bx + dx, by + dy, rr0 * 0.55, bx + dx, by + dy, rr0);
      g.addColorStop(0, '#0d0a12'); g.addColorStop(1, 'rgba(13,10,18,0)'); ctx.fillStyle = g; ctx.fillRect(bx + dx - rr0, by + dy - rr0, rr0 * 2, rr0 * 2);
    }
    ctx.restore();
  }
  vignette(B && !B.dead ? 0.5 : 0.36);
  ctx.restore();
  // HUD
  for (let i = 0; i < maxHp(); i++) { drawHeart(30 + i * 34, 32, 13, P.hp >= i + 1 ? '#ff6b8b' : '#e9dde3'); if (P.hp > i && P.hp < i + 1) { ctx.save(); ctx.beginPath(); ctx.rect(30 + i * 34 - 20, 0, 20, 70); ctx.clip(); drawHeart(30 + i * 34, 32, 13, '#ff6b8b'); ctx.restore(); } }   // 반 개짜리 하트
  coinBadge(14, 56, R.coins);
  if (C && !C.front) {
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(14, 102, 196, 34, 17); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
    drawImg(C.img, 34, 134, 30);
    txt(C.short, 76, 119, 14, OL);
    for (let k = 0; k < MAX_CATCH; k++) { ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = OL; ell(122 + k * 22, 119, 8, 8, k < C.step ? '#ff6b8b' : '#efe6ea'); ctx.restore(); }
    if (C.left != null) txt(Math.ceil(C.left) + '초', 190, 150, 13, '#fff', 'center', OL);
  }
  if (R.mode === 'stage' && R.stg === SPW - 1) {
    const yy = C && !C.front ? 142 : 102;
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(14, yy, 120, 30, 15); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
    ctx.translate(34, yy + 15); ctx.lineWidth = 2; ell(0, 3, 8, 8, R.gotPotion ? '#ff7ad1' : '#e6dcea'); ctx.fillStyle = '#c98a5a'; ctx.fillRect(-3, -10, 6, 6); ctx.restore();
    txt(R.gotPotion ? '약병 ✓' : '약병 ?', 82, yy + 16, 14, R.gotPotion ? '#ff4f9a' : '#a08f88');
  }
  if (R.noJump > 0) txt(`점프 불가 ${R.noJump.toFixed(1)}`, 480, 200, 22, '#ff7a8a', 'center', '#fff');
  if (R.stuck > 0) txt(`껌에 붙었어! ${R.stuck.toFixed(1)}`, 480, 232, 22, '#ff4fa0', 'center', '#fff');
  if (R.sealed > 0) txt(`무력화 · 스킬 봉인 ${R.sealed.toFixed(1)}`, 760, 432, 16, '#a64fe0', 'center', '#fff');
  if (R.halluc > 0) txt(`어질어질 ${Math.ceil(R.halluc)}초 · 별이 위험해요!`, 480, 200, 20, '#ff4f9a', 'center', '#fff');
  if (R.mode === 'stage') {
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(320, 12, 320, 30, 15); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
    txt(`${R.world + 1}-${R.stg + 1} ${Wd.name}`, 480, 28, 17, OL);
    if (R.modText && !(C && C.catchMode)) txt(R.modText, 480, B ? 90 : 80, 13, '#fff', 'center', OL);
    if (B) {
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(280, 48, 400, 26, 13); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = '#ff6b8b'; rr(284, 52, 392 * (B.hp / B.maxHp), 18, 9); ctx.fill(); ctx.restore();
      txt(Wd.bossName, 480, 62, 14, '#fff', 'center', OL);
    } else if (C && C.catchMode) {   // 부기까지 거리
      const frac = Math.max(0, Math.min(1, (C.d - 95) / (860 - 95)));
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(330, 50, 300, 14, 7); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = frac > 0.7 ? '#ff6b8b' : '#9fd3ff'; rr(332, 52, 296 * frac, 10, 5); ctx.fill(); ctx.restore();
      drawPuppy(334, 66, 0.3, Object.assign({}, MOCHI)); drawImg('boogie_angry', 332 + 296 * frac, 66, 30);
      txt(`부기까지 ${Math.max(0, Math.round((C.d - 95) / 10))}m · Q로 맞혀서 따라잡아!`, 480, 80, 13, '#fff', 'center', OL);
    } else {
      const frac = Math.min(1, R.cam / (R.length - PX));
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(330, 50, 300, 14, 7); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = '#ff9ec4'; rr(332, 52, 296 * frac, 10, 5); ctx.fill(); ctx.restore();
      drawStar(640, 56, 10, '#ffe066');
      drawPuppy(332 + 296 * frac, 66, 0.3, Object.assign({}, MOCHI));
    }
  } else {
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(340, 12, 280, 34, 17); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
    const dm = Math.floor(R.cam / 10), rk = rankOf(dm);
    txt(`${dm} m  ·`, 440, 30, 18, OL); txt(rk[1], 530, 30, 18, rk[2], 'center', OL);
    if (B) {
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.88)'; rr(280, 52, 400, 24, 12); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = '#ff6b8b'; rr(284, 56, 392 * (B.hp / B.maxHp), 16, 8); ctx.fill(); ctx.restore();
    }
  }
  if (R.banner) {
    const a = Math.min(1, R.banner.t * 3);
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(230, 92, 500, 56, 22); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
    if (R.solo && R.banner.sp !== '모찌') R.banner.sp = '모찌';
    if (R.banner.sp === '별이') drawCat(266, 146, 0.5, {}); else if (R.banner.sp === '블루') drawPuppy(266, 146, 0.5, Object.assign({ face: 'happy' }, BLUE)); else drawPuppy(266, 146, 0.5, Object.assign({ face: 'happy' }, MOCHI));
    font(18); const ln = wrapText(R.banner.text, 410);
    ln.forEach((l, i) => txt(l, 300, 120 + (i - (ln.length - 1) / 2) * 22, 18, OL, 'left'));
    ctx.restore();
  }
  if (R.clearT >= 0) txt('CLEAR!', 480, 230, 72 + Math.sin(R.clearT * 10) * 3, '#ffe066', 'center', OL);
  if (R.failT >= 0) txt('앗…!', 480, 230, 64, '#fff', 'center', OL);
  if (scene === 'play' && !paused) {
    drawSkillHUD(R);
    btn(900, 12, 46, 46, 'II', () => { paused = true; }, { size: 20, color: '#c9b8ff' });
    if (touchUI) {
      btn(20, 462, 118, 60, '슬라이드', null, { size: 20, color: '#9fd3ff', hold: v => { if (run) run.touchSlide = v; } });
      btn(150, 462, 100, 60, '점프', () => { if (run) run.touchJump = true; }, { size: 20, quiet: true });
    } else if (R.t < 6 && R.idx === 0 && R.mode === 'stage') {
      txt('스페이스/↑ 점프   ↓ 슬라이드   Q 하트   H 설명서', 300, 500, 15, '#fff', 'center', OL);
    }
  }
}
function drawPause() {
  ctx.fillStyle = 'rgba(40,30,50,.5)'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.fillStyle = '#fffaf3'; rr(330, 100, 300, 380, 28); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
  txt('일시정지', 480, 146, 32, OL);
  btn(380, 394, 200, 52, '설명서', openHelp, { size: 22, color: '#9fd3ff' });
  btn(380, 196, 200, 52, '계속하기', () => { paused = false; }, { size: 22 });
  btn(380, 262, 200, 52, '다시하기', () => { if (run.mode === 'endless') startEndless(); else startStage(run.idx); }, { size: 22, color: '#ffc66b' });
  btn(380, 328, 200, 52, '지도로', () => goMap(run.mode === 'stage' ? run.idx : undefined), { size: 22, color: '#c9b8ff' });
  txt('M: 소리 켜기/끄기 · H: 설명서', 480, 462, 14, '#a08f88');
}
function drawResult() {
  const r = result; if (!r) return;
  ctx.fillStyle = 'rgba(40,30,50,.45)'; ctx.fillRect(0, 0, W, H);
  const k = Math.min(1, sceneT * 4);
  ctx.save(); ctx.translate(480, 270); ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); ctx.translate(-480, -270);
  ctx.fillStyle = '#fffaf3'; rr(240, 70, 480, 400, 32); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  let title;
  if (r.mode === 'endless') title = r.newBest ? '최고 기록!' : '무한 달리기 끝!';
  else if (r.rescued) title = WORLDS[r.world].chaser.short + ' 구출 성공!';
  else if (r.caught) title = '붙잡혔어요…';
  else if (r.escaped) title = '놓쳤어요…';
  else title = r.win ? '스테이지 클리어!' : '아쉬워요…';
  txt(title, 480, 116, 38, r.win || r.newBest ? '#ffe066' : '#fff', 'center', OL);
  drawPuppy(r.win || r.newBest ? 420 : 480, 236, 1.2, Object.assign({ face: r.win || r.newBest ? 'happy' : 'sad' }, MOCHI));
  if ((r.win || r.newBest) && (r.mode === 'endless' || r.world >= 2)) { drawPuppy(540, 236, 1.1, Object.assign({ flip: true, face: 'happy' }, BLUE)); drawCat(330, 236, 1.0, { face: 'happy' }); }
  if (r.rescued) drawImg(WORLDS[r.world].chaser.happy, 570, 240, 120);
  let y = 276;
  if (r.mode === 'endless') { const rk = rankOf(r.dist); txt(`달린 거리  ${r.dist} m`, 420, y, 22, OL); txt(rk[1], 580, y, 24, rk[2], 'center', OL); y += 32; }
  txt(`별사탕 +${r.earned}${r.bonus ? `  (보너스 +${r.bonus})` : ''}`, 480, y, 21, OL); y += 30;
  txt(`경험치 +${r.xp}${r.levelUp ? `   레벨 업! Lv.${save.level}` : ''}`, 480, y, 19, r.levelUp ? '#ff6b8b' : '#8a6f66'); y += 28;
  if (!r.win && r.mode === 'stage') txt(r.caught ? '공격이 오는 높이를 보고 점프·슬라이드! W 보호막도 써 봐요.' : r.escaped ? 'Q 하트로 부기를 계속 맞혀야 가까워져요!' : '상점에서 하트와 공격력을 강화해 보세요!', 480, y, 16, '#a08f88');
  ctx.restore();
  if (sceneT < 0.3) return;
  const toMap = () => goMap(r.mode === 'stage' ? (r.firstClear ? Math.min(save.cleared, NST - 1) : r.idx) : undefined);
  btn(266, 396, 130, 52, '지도', toMap, { size: 22, color: '#c9b8ff' });
  btn(410, 396, 130, 52, '상점', () => { if (r.mode === 'stage') mapSel = r.firstClear ? Math.min(save.cleared, NST - 1) : r.idx; mapWorld = Math.floor(mapSel / SPW); upgSlot = r.mode === 'endless' ? ENDLESS_SLOT : mapWorld; scene = 'shop'; }, { size: 22, color: '#ffc66b' });
  const primary = r.mode === 'endless' ? '다시 달리기' : (r.win && r.idx < save.cleared && r.idx < NST - 1 ? '다음 ▶' : (r.win ? '완료' : '다시하기'));
  btn(554, 396, 140, 52, primary, resultPrimary, { size: 22 });
}

/* ---------------- 메인 루프 ---------------- */
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.033, Math.max(0, (ts - lastTs) / 1000)); lastTs = ts;
  buttons = [];
  try { update(dt); } catch (e) { console.error(e); }
  if (W3D) {
    try {
      const v = (scene === 'play' || scene === 'result') && run ? { run, wi: curWorld(run), cam: run.cam } : { run: null, wi: backdrop.wi, cam: backdrop.cam };
      W3D.render(v);
    } catch (e) { console.error(e); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (W3D) ctx.clearRect(0, 0, cv.width, cv.height);
  else { ctx.fillStyle = '#2b2233'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  try {
    switch (scene) {
      case 'title': drawTitle(); break;
      case 'story': drawStory(); break;
      case 'map': drawMap(); break;
      case 'play': drawPlay(); if (paused) drawPause(); break;
      case 'shop': drawShop(); break;
      case 'search': drawSearch(); break;
      case 'cipher': drawCipher(); break;
      case 'result': drawPlay(); drawResult(); break;
    }
    drawToast();
    if (helpOpen) drawHelp();
  } catch (e) { console.error(e); }
  ctx.restore();
  lastButtons = buttons; justPressed.clear();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
