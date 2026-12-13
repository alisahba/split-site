// The game, in the browser: measuring a cut, drawing the shape and the line, the clicks.
// Used by the home page (cut.js) and the daily run (daily/daily.js). It follows the app's own
// rules and timings. The measuring half has no page in it, so Tools/webdaily/check.js can run
// it on the Mac against the app's answers.
(root => {
  'use strict';

  // ---------- Measuring ----------

  // A shape's outline, turned, as straight pieces short enough that nothing shows.
  function outline(d, turn = 0) {
    const c = Math.cos(turn), s = Math.sin(turn), segs = [];
    let x = 0, y = 0, sx = 0, sy = 0;
    const line = (a, b) => { if (a !== x || b !== y) segs.push([x, y, a, b]); x = a; y = b; };
    const bend = (f, reach) => {
      const x0 = x, y0 = y, n = Math.min(48, Math.max(6, Math.ceil(reach * 40)));
      for (let i = 1; i <= n; i++) { const [a, b] = f(i / n, x0, y0); line(a, b); }
    };
    const rx = /([MLQCZ])([^MLQCZ]*)/g;
    let m;
    while ((m = rx.exec(d))) {
      const n = (m[2].match(/-?[\d.]+/g) || []).map(Number), q = [];
      for (let i = 0; i < n.length; i += 2) q.push([n[i] * c - n[i + 1] * s, n[i] * s + n[i + 1] * c]);
      if (m[1] === 'M') { if (x !== sx || y !== sy) line(sx, sy); [[x, y]] = q; sx = x; sy = y; }
      else if (m[1] === 'L') line(q[0][0], q[0][1]);
      else if (m[1] === 'Z') line(sx, sy);
      else if (m[1] === 'Q') {
        const [a, b] = q;
        bend((t, u, v) => { const k = 1 - t; return [k * k * u + 2 * k * t * a[0] + t * t * b[0], k * k * v + 2 * k * t * a[1] + t * t * b[1]]; },
          Math.hypot(a[0] - x, a[1] - y) + Math.hypot(b[0] - a[0], b[1] - a[1]));
      } else {
        const [a, b, e] = q;
        bend((t, u, v) => { const k = 1 - t, A = k * k * k, B = 3 * k * k * t, C = 3 * k * t * t, D = t * t * t;
          return [A * u + B * a[0] + C * b[0] + D * e[0], A * v + B * a[1] + C * b[1] + D * e[1]]; },
          Math.hypot(a[0] - x, a[1] - y) + Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(e[0] - b[0], e[1] - b[1]));
      }
    }
    if (x !== sx || y !== sy) line(sx, sy);
    return segs;
  }

  // Where the row at height y lies inside the shape: [from, to, from, to…]
  function inside(segs, y) {
    const hits = [];
    for (const [x0, y0, x1, y1] of segs) {
      if ((y0 <= y) === (y1 <= y)) continue;
      hits.push([x0 + (x1 - x0) * (y - y0) / (y1 - y0), y1 > y0 ? 1 : -1]);
    }
    return spansOf(hits);
  }
  function spansOf(hits) {
    hits.sort((a, b) => a[0] - b[0]);
    const out = [];
    let wind = 0;
    for (const [x, way] of hits) {
      if (wind === 0) out.push(x);
      wind += way;
      if (wind === 0) out.push(x);
    }
    return out;
  }

  // A cut is { x, y, ux, uy }: a point on it and which way it runs.
  const cutOf = (a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: a.x, y: a.y, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l }; };

  // How the cuts divide the shape: every piece's share, its middle, and which side of each cut
  // it is on. Rows are added up exactly from side to side, and the shape is turned first so
  // that no cut runs along a row.
  function pieces(segs, cuts) {
    let best = 0, steepest = -1;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 12;
      const low = Math.min(...cuts.map(k => Math.abs(k.ux * Math.sin(a) + k.uy * Math.cos(a))));
      if (low > steepest) { steepest = low; best = a; }
    }
    const c = Math.cos(best), s = Math.sin(best);
    const spin = (x, y) => [x * c - y * s, x * s + y * c];
    const turned = segs.map(([a, b, e, f]) => [...spin(a, b), ...spin(e, f)]);
    const lines = cuts.map(k => { const [x, y] = spin(k.x, k.y), [ux, uy] = spin(k.ux, k.uy); return { x, y, ux, uy }; });
    let top = Infinity, bottom = -Infinity;
    for (const [, y0, , y1] of turned) { top = Math.min(top, y0, y1); bottom = Math.max(bottom, y0, y1); }
    const rows = 1000, step = (bottom - top) / rows, found = new Map();
    // Each piece of outline is put down only in the rows it passes through.
    const hits = Array.from({ length: rows }, () => []);
    for (const [x0, y0, x1, y1] of turned) {
      if (y0 === y1) continue;
      const way = y1 > y0 ? 1 : -1, lo = Math.min(y0, y1), hi = Math.max(y0, y1), lean = (x1 - x0) / (y1 - y0);
      for (let j = Math.max(0, Math.ceil((lo - top) / step - 0.5)); j < rows; j++) {
        const y = top + (j + 0.5) * step;
        if (y >= hi) break;
        if (y >= lo) hits[j].push([x0 + lean * (y - y0), way]);
      }
    }
    let total = 0;
    for (let j = 0; j < rows; j++) {
      const y = top + (j + 0.5) * step, spans = spansOf(hits[j]);
      const at = lines.map(l => l.x + l.ux * (y - l.y) / l.uy);
      for (let i = 0; i + 1 < spans.length; i += 2) {
        const stops = [spans[i], ...at.filter(x => x > spans[i] && x < spans[i + 1]).sort((a, b) => a - b), spans[i + 1]];
        for (let k = 0; k + 1 < stops.length; k++) {
          const w = stops[k + 1] - stops[k], mid = (stops[k] + stops[k + 1]) / 2;
          const sides = lines.map(l => -l.uy * (mid - l.x) + l.ux * (y - l.y) >= 0 ? 1 : -1), key = sides.join();
          let p = found.get(key);
          if (!p) found.set(key, p = { sides, area: 0, x: 0, y: 0 });
          p.area += w; p.x += w * mid; p.y += w * y; total += w;
        }
      }
    }
    return [...found.values()].map(p => {
      const x = p.x / p.area, y = p.y / p.area;
      return { sides: p.sides, share: p.area / total, x: x * c + y * s, y: -x * s + y * c };
    }).filter(p => p.share > 0.004);      // slivers thinner than this are not pieces, as in the app
  }

  // Left to right, or top to bottom: the order the figures are shown in.
  function ordered(list) {
    const xs = list.map(p => p.x), ys = list.map(p => p.y);
    const across = Math.max(...xs) - Math.min(...xs) >= (Math.max(...ys) - Math.min(...ys)) * 0.8;
    return [...list].sort((a, b) => across ? a.x - b.x : a.y - b.y);
  }

  // Whether the line drawn from a to b runs right across the shape, give or take a finger's width.
  function crosses(segs, a, b) {
    const k = cutOf(a, b), length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!length) return false;
    // Turn everything so the line lies along a row, and look at that row.
    const turned = segs.map(([x0, y0, x1, y1]) => [x0 * k.ux + y0 * k.uy, y0 * k.ux - x0 * k.uy, x1 * k.ux + y1 * k.uy, y1 * k.ux - x1 * k.uy]);
    const row = inside(turned, a.y * k.ux - a.x * k.uy);
    if (!row.length) return true;
    const from = a.x * k.ux + a.y * k.uy;
    return row[0] - from >= -0.06 && row[row.length - 1] - from <= length + 0.06;
  }

  // ---------- Judging ----------

  const GOALS = {
    '÷2': { target: 50, cuts: 1, parts: 2, within: 0.5 }, '⅓': { target: 100 / 3, cuts: 1, within: 0.5 }, '¼': { target: 25, cuts: 1, within: 0.5 },
    '÷3': { target: 100 / 3, cuts: 2, parts: 3, within: 1 }, '÷4': { target: 25, cuts: 2, parts: 4, within: 1 },
  };

  // Figures to a tenth that always add up to 100.
  function percents(shares) {
    const total = shares.reduce((a, b) => a + b, 0), exact = shares.map(v => v / total * 1000), tenths = exact.map(Math.floor);
    const spare = 1000 - tenths.reduce((a, b) => a + b, 0);
    exact.map((v, i) => [v - tenths[i], i]).sort((a, b) => b[0] - a[0]).slice(0, spare).forEach(([, i]) => tenths[i]++);
    return tenths.map(v => v / 10);
  }

  function judge(list, symbol, margin) {
    const goal = GOALS[symbol], shares = list.map(p => p.share), total = shares.reduce((a, b) => a + b, 0);
    const exact = shares.map(v => v / total * 100);
    let off, wrong = 0;
    if (symbol === '÷2') off = Math.abs(exact[0] - 50);
    else if (goal.cuts === 1) off = Math.abs(Math.min(...exact) - goal.target);
    else if (exact.length === goal.parts) off = Math.max(...exact.map(v => Math.abs(v - goal.target)));
    else { off = 99; wrong = exact.length; }
    off = Math.round(off * 10) / 10;
    const kind = off <= goal.within ? 'perfect' : off <= margin ? 'pass' : 'fail';
    const points = kind === 'perfect' ? 200 : kind === 'pass' ? Math.max(5, Math.round(100 - 10 * (goal.cuts > 1 ? off * 0.6 : off))) : 0;
    return { percents: percents(shares), off, wrong, kind, points };
  }

  const WORDS = {
    perfect: ['Perfect.', 'Exactly.', 'Dead on.', 'Spotless.'], sharp: ['Sharp.', 'Very close.', 'Tidy.', 'Nearly.'],
    close: ['Close.', 'Good.', 'Decent.'], fine: ['Fine.', 'It’ll do.', 'Roughly.'], just: ['Just.', 'Barely.', 'Generous.'],
    off: ['No.', 'Not quite.', 'Off.', 'Unlucky.'], way: ['Way off.', 'Not even close.', 'Oh dear.'],
  };
  function verdict({ kind, off, wrong }) {
    if (wrong) return `That’s ${['no', 'one', 'two', 'three', 'four'][wrong]}.`;
    const set = kind === 'perfect' ? 'perfect' : kind === 'fail' ? (off > 15 ? 'way' : 'off') : off <= 1.5 ? 'sharp' : off <= 3 ? 'close' : off <= 6 ? 'fine' : 'just';
    return WORDS[set][Math.floor(Math.random() * WORDS[set].length)];
  }

  const Split = { outline, pieces, ordered, crosses, cutOf, percents, judge, verdict, GOALS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Split; return; }

  // ---------- Moving ----------

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const easeOut = t => 1 - Math.pow(1 - clamp(t), 3), easeIn = t => Math.pow(clamp(t), 3);
  // A spring let go at 0 and settling at 1, t seconds on.
  function spring(t, response, damping) {
    if (t <= 0) return 0;
    if (calm) return 1;
    const w = 2 * Math.PI / response, d = w * Math.sqrt(1 - damping * damping), e = Math.exp(-damping * w * t);
    return 1 - e * (Math.cos(d * t) + damping * w / d * Math.sin(d * t));
  }
  const now = () => performance.now() / 1000;
  const any = (a, b) => a + Math.random() * (b - a);

  // ---------- The stage: one shape, the line, the pieces ----------

  // `place` says where the shape sits: { w, h, x, y, scale } in page points.
  class Stage {
    constructor(canvas, touch, { place, onCut, onAim, onTap }) {
      Object.assign(this, { canvas, touch, place, onCut, onAim, onTap });
      this.ctx = canvas.getContext('2d');
      this.shape = null; this.cuts = []; this.live = false; this.state = 'empty';
      this.specks = []; this.fingers = new Map(); this.owner = null; this.frame = 0;
      this.blade = null; this.shakeAt = -9; this.hint = false;
      const on = (k, f) => touch.addEventListener(k, f);
      on('pointerdown', e => this.down(e)); on('pointermove', e => this.moved(e));
      on('pointerup', e => this.up(e)); on('pointercancel', e => this.lost(e));
      // Keeps Safari from reading a line begun near the screen's edge as "go back".
      touch.addEventListener('touchstart', e => { if (this.live && e.cancelable) e.preventDefault(); }, { passive: false });
      new ResizeObserver(() => this.size()).observe(canvas);
      this.size();
    }

    size() {
      const dpr = Math.min(devicePixelRatio || 1, 3), at = this.place();
      this.at = at;
      const w = Math.round(at.w * dpr), h = Math.round(at.h * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      this.dpr = dpr;
      this.paint();
    }

    // { d, turn, bg, fill, ink, symbol }
    show(shape) {
      if (!shape.segs) { shape.path = new Path2D(shape.d); shape.segs = outline(shape.d, shape.turn); }
      this.shape = shape; this.cuts = []; this.parts = null; this.next = null; this.blade = null;
      this.state = 'aim'; this.born = now(); this.live = true; this.known = 1;
      // A finger already down starts its line on this shape from where it is now.
      for (const f of this.fingers.values()) f.from = null;
      this.owner = null;
      this.wake();
    }

    // The clock ran out: the shape drops away.
    drop() { this.live = false; this.state = 'drop'; this.gone = now(); this.letGo(); this.wake(); }

    // The gap opens until the next colour fills the stage.
    leave(next) { this.next = next; this.state = this.state === 'drop' ? 'drop' : 'part'; this.leftAt = now(); this.wake(); }

    clear() { this.state = 'empty'; this.shape = null; this.live = false; this.specks = []; this.letGo(); this.paint(); }
    letGo() { for (const f of this.fingers.values()) f.from = null; this.owner = null; }

    // --- The finger: one at a time, the one that is moving ---

    spot(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    stagePoint(p) { return { x: (p.x - this.at.x) / this.at.scale, y: (p.y - this.at.y) / this.at.scale }; }

    down(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = this.spot(e);
      try { this.touch.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ }
      this.fingers.set(e.pointerId, { start: p, from: this.live ? p : null, at: p, shape: this.shape });
    }
    moved(e) {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      f.at = this.spot(e);
      if (!this.live) return;
      if (!f.from || f.shape !== this.shape) { f.from = f.at; f.shape = this.shape; f.shed = null; return; }
      if (this.owner === null && Math.hypot(f.at.x - f.from.x, f.at.y - f.from.y) > 10) { this.owner = e.pointerId; this.hint = false; this.onAim?.(); }
      if (this.owner === e.pointerId) { this.trail(f); this.wake(); }
    }
    up(e) {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      f.at = this.spot(e);
      const mine = this.owner === e.pointerId;
      this.forget(e.pointerId);
      if (!this.live) { if (Math.hypot(f.at.x - f.start.x, f.at.y - f.start.y) < 24) this.onTap?.(); return; }
      if (!mine || !f.from || Math.hypot(f.at.x - f.from.x, f.at.y - f.from.y) < 44) return;
      this.swipe(f.from, f.at);
    }
    lost(e) { this.forget(e.pointerId); }
    forget(id) {
      this.fingers.delete(id);
      if (this.owner === id) { this.owner = null; for (const f of this.fingers.values()) f.from = f.at; }
      this.wake();
    }

    swipe(p, q) {
      const a = this.stagePoint(p), b = this.stagePoint(q), cut = cutOf(a, b);
      const list = crosses(this.shape.segs, a, b) ? pieces(this.shape.segs, [...this.cuts, cut]) : [];
      // A line that stops inside the shape, or misses it, cuts nothing and costs nothing.
      if (list.length <= this.known) { this.shakeAt = now(); Sound.play('miss'); this.wake(); return; }
      this.cuts.push(cut); this.known = list.length;
      this.flash(cut); this.burst(p, q);
      Sound.play('cut');
      const done = this.cuts.length >= GOALS[this.shape.symbol].cuts;
      if (done) { this.live = false; this.letGo(); this.parts = ordered(list); this.state = 'cut'; this.cutAt = now(); }
      this.wake();
      this.onCut?.(done ? this.parts : null, this.cuts.length);
    }

    flash(cut) { const t = -(cut.x * cut.ux + cut.y * cut.uy); this.blade = { x: cut.x + cut.ux * t, y: cut.y + cut.uy * t, ux: cut.ux, uy: cut.uy, born: now() }; }
    shake() { this.shakeAt = now() + 0.15; this.wake(); }
    pulse() { this.pulseAt = now() + 0.1; this.wake(); }

    // --- Shavings ---

    trail(f) {
      const last = f.shed, t = now();
      if (!last) { f.shed = { ...f.at, t }; return; }
      const dx = f.at.x - last.x, dy = f.at.y - last.y, gone = Math.hypot(dx, dy);
      if (gone < 4 || calm) return;
      const speed = Math.min(1500, gone / Math.max(t - last.t, 1 / 240)), ux = dx / gone, uy = dy / gone, vx = -uy, vy = ux;
      for (let i = 0; i < Math.min(6, Math.floor(gone / 4)); i++) {
        const back = i * 4 + any(0, 3), off = any(-1.5, 1.5), x = f.at.x - ux * back + vx * off, y = f.at.y - uy * back + vy * off;
        if (Math.random() < 0.7) {
          const thrown = speed * any(0.08, 0.3), side = any(-1, 1) * (36 + speed * 0.16);
          this.specks.push({ born: t, x, y, vx: -ux * thrown + vx * side, vy: -uy * thrown + vy * side, size: any(0.7, 1.4), life: any(0.3, 0.62), streak: true });
        } else {
          const side = any(-1, 1) * any(14, 46), lag = any(4, 22);
          this.specks.push({ born: t, x, y, vx: vx * side - ux * lag, vy: vy * side - uy * lag, size: any(1, 2.2), life: any(0.5, 0.9), streak: false });
        }
      }
      if (this.specks.length > 150) this.specks.splice(0, this.specks.length - 150);
      f.shed = { ...f.at, t };
    }
    burst(p, q) {
      if (calm) return;
      const k = cutOf(p, q), reach = this.at.scale * 1.05, along = (this.at.x - p.x) * k.ux + (this.at.y - p.y) * k.uy;
      const x = p.x + k.ux * along, y = p.y + k.uy * along, vx = -k.uy, vy = k.ux, t = now();
      for (let i = 0; i < 46; i++) {
        const d = any(-reach, reach), side = Math.random() < 0.5 ? 1 : -1, out = any(50, 300) * side, slide = any(-60, 60);
        this.specks.push({ born: t, x: x + k.ux * d + vx * side * 1.5, y: y + k.uy * d + vy * side * 1.5, vx: vx * out + k.ux * slide, vy: vy * out + k.uy * slide,
          size: any(0.7, 1.6), life: any(0.28, 0.6), streak: Math.random() < 0.8 });
      }
    }
    dust(colour) {
      const c = this.ctx, t = now(), drag = 6.5;
      c.lineCap = 'round'; c.strokeStyle = c.fillStyle = colour;
      for (const s of this.specks) {
        const t1 = t - s.born, a = t1 / s.life;
        if (a < 0 || a >= 1) continue;
        const slow = Math.exp(-drag * t1), gone = (1 - slow) / drag, x = s.x + s.vx * gone, y = s.y + s.vy * gone, fade = (1 - a) * (1 - a);
        if (s.streak) {
          const v = Math.hypot(s.vx, s.vy) || 1, tail = Math.min(16, v * slow * 0.035);
          c.globalAlpha = 0.8 * fade; c.lineWidth = s.size * 2 * (1 - 0.45 * a);
          c.beginPath(); c.moveTo(x, y); c.lineTo(x - s.vx / v * tail, y - s.vy / v * tail); c.stroke();
        } else {
          c.globalAlpha = 0.55 * fade; c.beginPath(); c.arc(x, y, s.size * (1 - 0.55 * a), 0, 7); c.fill();
        }
      }
      c.globalAlpha = 1; c.lineCap = 'butt';
    }

    // --- Drawing: only while something moves ---

    wake() { if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; if (this.paint()) this.wake(); }); }

    inShape(f) { const c = this.ctx, { x, y, scale } = this.at; c.save(); c.translate(x, y); c.scale(scale, scale); c.rotate(this.shape.turn); f(c); c.restore(); }
    clipToShape(f) { const c = this.ctx; c.save(); this.inShapeClip(); f(c); c.restore(); }
    inShapeClip() {
      const c = this.ctx, { x, y, scale } = this.at;
      c.translate(x, y); c.scale(scale, scale); c.rotate(this.shape.turn); c.clip(this.shape.path);
      c.rotate(-this.shape.turn); c.scale(1 / scale, 1 / scale); c.translate(-x, -y);
    }
    ends(k, reach) { const { x, y, scale } = this.at, px = x + k.x * scale, py = y + k.y * scale; return [px - k.ux * reach, py - k.uy * reach, px + k.ux * reach, py + k.uy * reach]; }
    band(k, half, colour) {
      const c = this.ctx, [a, b, e, f] = this.ends(k, 4000), nx = -k.uy * half, ny = k.ux * half;
      c.fillStyle = colour; c.beginPath(); c.moveTo(a + nx, b + ny); c.lineTo(e + nx, f + ny); c.lineTo(e - nx, f - ny); c.lineTo(a - nx, b - ny); c.closePath(); c.fill();
    }
    hairline(x0, y0, x1, y1) {
      const c = this.ctx, s = this.shape, stroke = (colour, w) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = colour; c.lineWidth = w; c.stroke(); };
      c.lineCap = 'round'; stroke(s.ink, 1.5); c.lineCap = 'butt';
      this.clipToShape(() => stroke(s.bg, 3));
    }
    ring(x, y, r) { const c = this.ctx; c.beginPath(); c.arc(x, y, r, 0, 7); c.strokeStyle = this.shape.ink; c.lineWidth = 2; c.stroke(); }

    // Draws one picture. True while there is more movement to come.
    paint() {
      const c = this.ctx, s = this.shape, t = now();
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      c.clearRect(0, 0, this.at.w, this.at.h);
      if (!s) return false;
      let busy = false;
      const { x, y, scale, w, h } = this.at;
      this.specks = this.specks.filter(k => t - k.born < k.life);
      if (this.specks.length) busy = true;

      c.save();
      const sh = t - this.shakeAt;
      if (sh > 0 && sh < 0.4 && !calm) c.translate(Math.sin(sh / 0.4 * Math.PI * 6) * 7 * (1 - sh / 0.4), 0);
      if (sh < 0.4) busy = true;

      if (this.state === 'aim') {
        const age = t - this.born, grown = 0.86 + 0.14 * spring(age, 0.5, 0.74);
        if (age < 1) busy = true;
        c.save(); c.globalAlpha = clamp(age / 0.2);
        c.translate(x, y); c.scale(grown, grown); c.translate(-x, -y);
        this.inShape(g => { g.fillStyle = s.fill; g.fill(s.path); });
        c.restore();
        for (const k of this.cuts) { const [a, b, e, f] = this.ends(k, 3000); this.clipToShape(() => { c.beginPath(); c.moveTo(a, b); c.lineTo(e, f); c.strokeStyle = s.bg; c.lineWidth = 3; c.stroke(); }); }
        const f = this.owner !== null && this.fingers.get(this.owner);
        if (f && f.from) { this.hairline(f.from.x, f.from.y, f.at.x, f.at.y); this.ring(f.from.x, f.from.y, 7); }
        else if (this.hint && !calm) { this.showHint(t); busy = true; }
      } else if (this.state === 'cut' || this.state === 'part') {
        const age = t - this.cutAt, going = this.state === 'part' ? easeIn((t - this.leftAt) / 0.4) : 0;
        const rest = 7 * spring(age, 0.3, 0.5), spread = rest + (Math.hypot(w, h) - rest) * going, slip = 9 * spring(age, 0.5, 0.72);
        if (age < 1 || (going > 0 && going < 1) || (this.state === 'part' && going === 0)) busy = true;
        if (this.next && going) this.band(this.cuts[this.cuts.length - 1], Math.max(0, spread - 7), this.next);
        for (const p of this.parts) {
          let dx = 0, dy = 0;
          this.cuts.forEach((k, i) => { dx += -k.uy * p.sides[i] * spread; dy += k.ux * p.sides[i] * spread; });
          if (this.cuts.length === 1) { const k = this.cuts[0]; dx += k.ux * p.sides[0] * slip; dy += k.uy * p.sides[0] * slip; }
          c.save(); c.translate(dx, dy);
          this.cuts.forEach((k, i) => {
            const [a, b, e, f] = this.ends(k, 3000), nx = -k.uy * p.sides[i] * 3000, ny = k.ux * p.sides[i] * 3000;
            c.beginPath(); c.moveTo(a, b); c.lineTo(e, f); c.lineTo(e + nx, f + ny); c.lineTo(a + nx, b + ny); c.closePath(); c.clip();
          });
          this.inShape(g => { g.fillStyle = s.fill; g.fill(s.path); });
          c.restore();
        }
      } else if (this.state === 'drop') {
        const fall = easeIn((t - this.gone - 0.15) / 0.6), down = this.next ? easeIn((t - this.leftAt) / 0.4) : 0;
        if (fall < 1 || (this.next && down < 1)) busy = true;
        if (fall < 1) { c.save(); c.translate(x, y + h * fall); c.rotate(0.28 * fall); c.translate(-x, -y); this.inShape(g => { g.fillStyle = s.fill; g.fill(s.path); }); c.restore(); }
        if (this.next) { c.fillStyle = this.next; c.fillRect(-20, 0, w + 40, (h + 40) * down); }
      }
      c.restore();

      if (this.specks.length) { this.dust(s.ink); if (this.state === 'aim') this.clipToShape(() => this.dust(s.bg)); }
      if (this.blade) {
        const age = (t - this.blade.born) / 0.28, half = 3.5 * (1 - easeOut(age));
        if (age < 1) {
          const [a, b, e, f] = this.ends(this.blade, 900), mx = (a + e) / 2, my = (b + f) / 2, nx = -this.blade.uy * half, ny = this.blade.ux * half;
          c.fillStyle = s.ink; c.beginPath(); c.moveTo(a, b); c.lineTo(mx + nx, my + ny); c.lineTo(e, f); c.lineTo(mx - nx, my - ny); c.closePath(); c.fill();
          busy = true;
        } else this.blade = null;
      }
      if (this.pulseAt && !calm) {
        for (let i = 0; i < 2; i++) {
          const g = easeOut((t - this.pulseAt - i * 0.12) / 0.75);
          if (t < this.pulseAt + i * 0.12 || g >= 1) continue;
          c.globalAlpha = 0.9 * (1 - g); c.strokeStyle = s.ink; c.lineWidth = 10 - 9.5 * g;
          c.beginPath(); c.arc(x, y, scale * (0.9 + (1.4 + i * 0.5) * g), 0, 7); c.stroke(); c.globalAlpha = 1;
        }
        if (t < this.pulseAt + 1) busy = true; else this.pulseAt = 0;
      }
      return busy;
    }

    // A finger showing the way, for someone who has never played.
    showHint(t) {
      const c = this.ctx, cycle = (t - this.born) % 2.4, p = clamp((cycle - 0.4) / 0.8), e = p * p * (3 - 2 * p), r = Math.min(this.at.scale * 1.25, this.at.w / 2 - 22), { x, y } = this.at;
      const ax = x - r, ay = y + r * 0.3, hx = ax + 2 * r * e, hy = ay - r * 0.6 * e;
      c.globalAlpha = cycle < 0.4 ? cycle / 0.4 : cycle > 1.7 ? clamp(1 - (cycle - 1.7) / 0.4) : 1;
      this.hairline(ax, ay, hx, hy); this.ring(hx, hy, 16);
      c.globalAlpha = 1;
    }
  }

  // ---------- Sound: the app's own clicks, made on the spot ----------

  const Sound = {
    on: true, ctx: null, made: {},
    // Browsers only allow sound after a press, so this is called from one.
    ready() {
      try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state !== 'running') this.ctx.resume(); } catch { this.ctx = null; }
    },
    recipe(name) {
      const pass = [640, 760, 880, 1000, 1120];
      if (name.startsWith('pass')) { const g = +name[4]; return [[0, pass[g], 0.15, 0.005, 0.9, g ? 0.3 : 0]]; }
      return { cut: [[0, 380, 0.3, 0.008, 0.6, 0.4]], perfect: [[0, 1250, 0.15, 0.005, 0.9, 0.3], [0.055, 1700, 0.15, 0.005, 0.9, 0.3]],
        fail: [[0, 190, 0.24, 0.012, 0.7, 0]], tick: [[0, 2000, 0.06, 0.002, 0.9, 0.2]], start: [[0, 620, 0.14, 0.005, 0.9, 0.3], [0.06, 930, 0.14, 0.005, 0.9, 0.3]],
        over: [[0, 700, 0.15, 0.006, 0.9, 0.3], [0.08, 440, 0.16, 0.008, 0.9, 0.3]], tap: [[0, 1500, 0.09, 0.003, 0.9, 0.3]], miss: [[0, 0, 0.05, 0.002, 1, 1]] }[name];
    },
    make(name) {
      const rate = this.ctx.sampleRate, parts = this.recipe(name), n = Math.ceil(rate * Math.max(...parts.map(p => p[0] + p[3] * 7 + 0.01)));
      const buffer = this.ctx.createBuffer(1, n, rate), out = buffer.getChannelData(0);
      for (const [at, f, gain, fade, fall, grit] of parts) {
        const from = Math.floor(at * rate), len = Math.floor(fade * 7 * rate);
        let phase = 0, slow = 0;
        for (let i = 0; i < len && from + i < n; i++) {
          const t = i / rate, env = Math.min(1, t / 0.0006) * Math.pow(0.5, t / fade) * Math.min(1, (len - i) / (0.004 * rate));
          if (f) { phase += 2 * Math.PI * f * Math.pow(fall, t / (fade * 7)) / rate; out[from + i] += Math.sin(phase) * gain * env; }
          if (grit && t < (f ? 0.004 : 0.008)) { const v = Math.random() * 2 - 1; slow += (v - slow) * 0.3; out[from + i] += (v - slow) * gain * grit * Math.pow(0.5, t / (f ? 0.0009 : fade)); }
        }
      }
      return buffer;
    },
    play(name, after = 0) {
      if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
      const s = this.ctx.createBufferSource();
      s.buffer = this.made[name] || (this.made[name] = this.make(name));
      s.connect(this.ctx.destination); s.start(this.ctx.currentTime + after);
    },
    verdict(kind, off, margin) { this.play(kind === 'perfect' ? 'perfect' : kind === 'fail' ? 'fail' : `pass${Math.min(4, Math.floor(clamp(1 - off / Math.max(margin, 0.1)) * 5))}`, 0.12); },
  };

  // ---------- Type and buttons ----------

  // Not every computer has a typeface with narrow widths; those get the nearest one they have.
  (() => {
    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:900 100px system-ui';
    probe.textContent = '50.0/50.0 Split';
    const width = () => probe.getBoundingClientRect().width;
    document.body.append(probe);
    const full = width(); probe.style.fontStretch = '50%'; const narrow = width();
    probe.style.fontStretch = ''; probe.style.fontWeight = 820; const a = width(); probe.style.fontWeight = 840; const b = width();
    probe.remove();
    if (narrow > full * 0.95) document.documentElement.classList.add('no-narrow');
    // Every weight between thin and heavy is there, so a title can fill up smoothly.
    if (a !== b) document.documentElement.classList.add('ink');
  })();

  // A figure that counts up to where it lands.
  function count(el, from, to, places = 0, seconds = 0.5, delay = 0) {
    const started = now() + delay, put = v => { el.textContent = places ? v.toFixed(places) : Math.round(v).toLocaleString('en-GB'); };
    clearInterval(el.counting); cancelAnimationFrame(el.counting);
    if (calm || from === to) return put(to);
    put(from);
    const step = () => { const t = (now() - started) / seconds; put(from + (to - from) * easeOut(t)); if (t < 1) el.counting = requestAnimationFrame(step); };
    el.counting = requestAnimationFrame(step);
  }

  // The figures of a cut: 50.0 / 50.0
  function figures(el, values) {
    el.innerHTML = values.map(() => '<span></span>').join('<i>/</i>');
    el.dataset.parts = values.length;
    el.setAttribute('aria-label', values.map(v => v.toFixed(1)).join(' / '));
    el.querySelectorAll('span').forEach((n, i) => count(n, 100 / values.length, values[i], 1, 0.5, 0.1));
  }

  // A button is cut when it is pressed, and no two presses running are cut alike.
  const CUTS = [[-0.16, 0.5, 0, 8], [0.22, 0.38, -4, -7], [1.2, 0.6, 0, 5], [-0.09, 0.64, 5, -8], [0.14, 0.5, 3, 9], [-1.3, 0.42, 0, -5], [-0.25, 0.34, -6, 7], [0.08, 0.68, -2, -8]];
  let turn = Math.floor(Math.random() * CUTS.length);
  function block(el) {
    const words = el.innerHTML;
    el.innerHTML = `<span class="whole">${words}</span><span class="half" aria-hidden="true">${words}</span><span class="half" aria-hidden="true">${words}</span>`;
    const [a, b] = el.querySelectorAll('.half');
    let timer;
    const press = () => {
      clearTimeout(timer);
      const w = el.offsetWidth, h = el.offsetHeight, [angle, across, lift, slip] = CUTS[turn];
      turn = (turn + 1) % CUTS.length;
      const ux = Math.cos(angle), uy = Math.sin(angle), x = w * across, y = h / 2 + lift, far = w + h, pt = (p, q) => `${p}px ${q}px`;
      const side = s => `polygon(${pt(x - ux * far, y - uy * far)},${pt(x + ux * far, y + uy * far)},${pt(x + ux * far - uy * far * s, y + uy * far + ux * far * s)},${pt(x - ux * far - uy * far * s, y - uy * far + ux * far * s)})`;
      [[a, 1], [b, -1]].forEach(([half, s]) => {
        half.style.clipPath = side(s);
        half.style.setProperty('--go', `translate(${(ux * slip - uy * 2.5) * s}px, ${(uy * slip + ux * 2.5) * s}px)`);
      });
      el.classList.add('cut', 'open');
    };
    const release = () => { if (!el.classList.contains('open')) return; timer = setTimeout(() => { el.classList.remove('open'); timer = setTimeout(() => el.classList.remove('cut'), 320); }, 90); };
    el.addEventListener('pointerdown', press);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => el.addEventListener(k, release));
    el.say = text => el.querySelectorAll('span').forEach(s => { s.textContent = text; });
  }
  document.querySelectorAll('.block').forEach(block);

  root.Split = Object.assign(Split, { Stage, Sound, count, figures, calm, now });
})(typeof window === 'undefined' ? globalThis : window);
