// The playable cut at the top of the home page: the game's own shapes, always cut in half,
// with no clock and nothing to lose. The drawing and the measuring are engine.js.
(() => {
  'use strict';
  const { Stage, Sound, judge, verdict, figures, calm } = Split;
  const $ = id => document.getElementById(id), top = $('stage'), area = $('area');
  const CREAM = '#F3EEE3', INK = '#121212', BLUE = '#1F3BFF', ACID = '#C8F031', PINK = '#FF4FA3', YELLOW = '#FFD21F', RED = '#F0371E', SKY = '#9ED5FF', GREEN = '#00A859';
  const CIRCLE = 'M1 0C1 .5523 .5523 1 0 1C-.5523 1 -1 .5523 -1 0C-1 -.5523 -.5523 -1 0 -1C.5523 -1 1 -.5523 1 0Z';
  // [which of daily/shapes, its angle, background, shape, text]
  const rest = [[103, 0.37, YELLOW, INK, INK], [11, -0.2, BLUE, CREAM, CREAM], [48, 0.3, PINK, INK, INK], [15, 0.5, CREAM, RED, INK], [10, -0.4, GREEN, CREAM, CREAM], [36, 0.15, INK, YELLOW, CREAM],
    [70, -0.5, SKY, RED, INK], [106, 0.2, ACID, INK, INK], [60, -0.15, RED, CREAM, CREAM], [33, 0.3, CREAM, BLUE, INK], [24, 0.1, INK, PINK, CREAM]];
  const make = (d, turn, bg, fill, ink) => ({ d, turn, bg, fill, ink, symbol: '÷2', margin: 10 });
  const ready = [make(CIRCLE, 0, CREAM, INK, INK)];
  let at = 0, busy = false, landed = 0;
  // Each shape is fetched while the one before it is being cut. If one can't be, the next is tried.
  const asked = new Map();
  const fetchShape = i => { if (!asked.has(i)) asked.set(i, fetch(`daily/shapes/${rest[i][0]}.txt`).then(r => { if (!r.ok) throw 0; return r.text(); }).then(d => make(d, ...rest[i].slice(1))).catch(() => { asked.delete(i); return null; })); return asked.get(i); };

  const stage = new Stage($('cut'), area, {
    place() {
      const c = top.getBoundingClientRect(), a = area.getBoundingClientRect();
      return { w: c.width, h: c.height, x: a.left - c.left + a.width / 2, y: a.top - c.top + a.height / 2, scale: Math.min(a.width * 0.36, a.height * 0.42) };
    },
    onAim: () => Sound.ready(),
    onTap: () => { if (Split.now() - landed > 0.5) another(); },
    onCut(parts) {
      landed = Split.now();
      const r = judge(parts, '÷2', 10);
      $('verdict').textContent = verdict(r); figures($('numbers'), r.percents);
      $('hint').hidden = true; $('again').hidden = false;
      Sound.verdict(r.kind, r.off, 10);
      if (r.kind === 'perfect') stage.pulse(); else if (r.kind === 'fail') stage.shake();
      fetchShape(at % rest.length);
    },
  });

  // A tap on the cut shape brings the next one too, as in the game.
  const another = async () => {
    if (busy || stage.live) return;
    busy = true; Sound.ready(); Sound.play('tap');
    const s = await fetchShape(at++ % rest.length) || ready[0];
    top.style.setProperty('--fg', s.ink);
    stage.leave(s.bg);
    setTimeout(() => put(s), calm ? 20 : 420);
  };

  function put(s) {
    top.style.setProperty('--bg', s.bg); top.style.setProperty('--fg', s.ink);
    document.querySelector('meta[name=theme-color]').content = document.documentElement.style.background = s.bg;
    $('verdict').textContent = ''; $('numbers').textContent = ''; $('hint').hidden = false; $('again').hidden = true;
    stage.size(); stage.show(s); busy = false;
  }
  $('again').onclick = another;
  // The page can change shape under the drawing (a window resized, the type arriving).
  new ResizeObserver(() => stage.size()).observe(area);
  put(ready[0]); stage.hint = true; stage.wake();
})();
