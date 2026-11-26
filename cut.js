// The playable cut on the home page: a shape, a goal of two equal parts, and one drag across it.
// Everything is measured by counting the shape's pixels on each side of the line.
(() => {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('cut');
  if (!stage || !canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const verdictEl = document.getElementById('verdict');
  const numbersEl = document.getElementById('numbers');
  const hintEl = document.getElementById('hint');
  const againEl = document.getElementById('again');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const CREAM = '#F3EEE3', INK = '#121212', BLUE = '#1F3BFF', ACID = '#C8F031',
        PINK = '#FF4FA3', YELLOW = '#FFD21F', RED = '#F0371E';

  // Shapes are drawn in units: about one unit from the middle to the edge.
  const poly = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
  const shapes = [
    { bg: CREAM, fg: INK, fill: INK, turn: 0, path: () => { const p = new Path2D(); p.arc(0, 0, 1, 0, Math.PI * 2); return p; } },
    { bg: BLUE, fg: CREAM, fill: CREAM, turn: -0.5, path: () => {
        const p = new Path2D(); p.moveTo(-1, 1); p.bezierCurveTo(-1, -0.4, -0.4, -1, 1, -1); p.bezierCurveTo(1, 0.4, 0.4, 1, -1, 1); p.closePath(); return p; } },
    { bg: ACID, fg: INK, fill: INK, turn: 0.12, path: () => poly([[-0.9, -1], [-0.1, -1], [-0.1, 0.2], [0.9, 0.2], [0.9, 1], [-0.9, 1]]) },
    { bg: PINK, fg: INK, fill: INK, turn: 0.3, path: () => {
        const p = new Path2D();
        [[-0.46, -0.46], [0.46, -0.46], [0.46, 0.46], [-0.46, 0.46]].forEach(([x, y]) => { p.moveTo(x + 0.6, y); p.arc(x, y, 0.6, 0, Math.PI * 2); });
        p.rect(-0.46, -0.46, 0.92, 0.92); return p; } },
    { bg: INK, fg: CREAM, fill: YELLOW, turn: -0.2, path: () => {
        const p = new Path2D(); p.moveTo(-1, 0.8); p.lineTo(-1, 0); p.arc(0, 0, 1, Math.PI, 0); p.lineTo(1, 0.8); p.lineTo(0.4, 0.8);
        p.lineTo(0.4, 0); p.arc(0, 0, 0.4, 0, Math.PI, true); p.lineTo(-0.4, 0.8); p.closePath(); return p; } },
    { bg: YELLOW, fg: INK, fill: BLUE, turn: 0.2, path: () => poly([[0, -1.05], [1.1, 0.85], [-1.1, 0.85]]) },
    { bg: RED, fg: CREAM, fill: CREAM, turn: -0.35, path: () => { const p = new Path2D(); p.roundRect(-1.25, -0.6, 2.5, 1.2, 0.6); return p; } },
  ];

  let index = 0, shape, path;
  let w = 0, h = 0, cx = 0, cy = 0, scale = 1;
  let from = null, to = null, dragging = false;   // the line being drawn, in canvas points
  let cut = null;                                  // { p, u } once the shape has been cut
  let gap = 0, raf = 0;

  function load(i) {
    index = i % shapes.length;
    shape = shapes[index];
    path = shape.path();
    cut = null; from = to = null; gap = 0;
    stage.style.setProperty('--bg', shape.bg);
    stage.style.setProperty('--fg', shape.fg);
    verdictEl.textContent = '';
    numbersEl.textContent = '';
    hintEl.hidden = false;
    againEl.hidden = true;
    draw();
  }

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = w / 2; cy = h / 2; scale = Math.min(w * 0.3, h * 0.36);
    draw();
  }

  const place = c => { c.translate(cx, cy); c.scale(scale, scale); c.rotate(shape.turn); };

  // A line through two points, long enough to cross the whole canvas.
  function ends(p, u) {
    const reach = w + h;
    return [{ x: p.x - u.x * reach, y: p.y - u.y * reach }, { x: p.x + u.x * reach, y: p.y + u.y * reach }];
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    if (!shape) return;
    if (cut) {
      // Two pieces, each clipped to its side of the line and pushed away from it.
      const n = { x: -cut.u.y, y: cut.u.x };
      for (const side of [1, -1]) {
        ctx.save();
        ctx.translate(n.x * side * gap + cut.u.x * side * gap * 0.6, n.y * side * gap + cut.u.y * side * gap * 0.6);
        const [a, b] = ends(cut.p, cut.u), far = (w + h) * side;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.lineTo(b.x + n.x * far, b.y + n.y * far); ctx.lineTo(a.x + n.x * far, a.y + n.y * far);
        ctx.closePath(); ctx.clip();
        place(ctx);
        ctx.fillStyle = shape.fill; ctx.fill(path);
        ctx.restore();
      }
      return;
    }
    ctx.save(); place(ctx); ctx.fillStyle = shape.fill; ctx.fill(path); ctx.restore();
    if (from && to) {
      const d = Math.hypot(to.x - from.x, to.y - from.y);
      if (d < 2) return;
      const u = { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
      const [a, b] = ends(from, u);
      const stroke = (color, width) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };
      // The game's hairline: the text colour off the shape, the background colour across it.
      stroke(shape.fg, 1.5);
      ctx.save(); ctx.save(); place(ctx); ctx.clip(path); ctx.restore(); stroke(shape.bg, 3); ctx.restore();
      ctx.beginPath(); ctx.arc(to.x, to.y, 9, 0, Math.PI * 2); ctx.strokeStyle = shape.fg; ctx.lineWidth = 2; ctx.stroke();
    }
  }

  // The share of the shape on one side of the line, from 0 to 1.
  function measure(p, u) {
    const N = 260, k = 78;
    const off = document.createElement('canvas'); off.width = off.height = N;
    const c = off.getContext('2d', { willReadFrequently: true });
    c.translate(N / 2, N / 2); c.scale(k, k); c.rotate(shape.turn); c.fillStyle = '#000'; c.fill(path);
    const data = c.getImageData(0, 0, N, N).data;
    const px = (p.x - cx) / scale, py = (p.y - cy) / scale;
    let one = 0, all = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = data[(j * N + i) * 4 + 3]; if (!a) continue;
      all += a;
      const x = (i + 0.5 - N / 2) / k - px, y = (j + 0.5 - N / 2) / k - py;
      if (u.x * y - u.y * x > 0) one += a;
    }
    return all ? one / all : 0;
  }

  function verdict(off) {
    if (off <= 0.3) return 'Perfect.';
    if (off <= 1) return 'Exactly.';
    if (off <= 2.5) return 'Close.';
    if (off <= 5) return 'Fine.';
    if (off <= 10) return 'Roughly.';
    return 'Way off.';
  }

  function finish() {
    dragging = false;
    if (!from || !to) return;
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    if (d < 24) { from = to = null; draw(); return; }
    const u = { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
    const share = measure(from, u);
    // A drag that misses the shape does nothing, as in the game.
    if (share < 0.004 || share > 0.996) { from = to = null; draw(); return; }
    cut = { p: from, u };
    const a = share * 100, b = 100 - a, started = performance.now();
    verdictEl.textContent = verdict(Math.abs(a - 50));
    hintEl.hidden = true;
    againEl.hidden = false;
    const step = now => {
      const t = calm ? 1 : Math.min(1, (now - started) / 420), e = 1 - Math.pow(1 - t, 3);
      gap = 9 * e;
      const show = v => (50 + (v - 50) * e).toFixed(1);
      numbersEl.innerHTML = show(a) + '<i>/</i>' + show(b);
      draw();
      if (t < 1) raf = requestAnimationFrame(step);
    };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(step);
  }

  const point = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', e => {
    if (cut || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    dragging = true; from = to = point(e); draw();
  });
  canvas.addEventListener('pointermove', e => { if (dragging && e.isPrimary) { to = point(e); draw(); } });
  canvas.addEventListener('pointerup', e => { if (dragging && e.isPrimary) finish(); });
  canvas.addEventListener('pointercancel', () => { dragging = false; from = to = null; draw(); });
  againEl.addEventListener('click', () => load(index + 1));

  if (window.ResizeObserver) new ResizeObserver(size).observe(canvas); else window.addEventListener('resize', size);
  size();
  load(0);
})();
