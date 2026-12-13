// The daily run in the browser: the app's ten shapes for today, one try, the app's own scoring.
// The shapes were written out by the app's code (Tools/webdaily), and today's date picks them.
// The score, the bars and the run of days are kept in this browser and sent nowhere.
(() => {
  'use strict';
  const { Stage, Sound, judge, verdict, figures, count, calm, now, GOALS } = Split;
  const $ = id => document.getElementById(id);
  const LENGTH = 10, KEY = 'split.daily', LINK = 'https://alisahba.github.io/split-site/daily/';
  const CREAM = '#F3EEE3', INK = '#121212';
  const CIRCLE = 'M1 0C1 .5523 .5523 1 0 1C-.5523 1 -1 .5523 -1 0C-1 -.5523 -.5523 -1 0 -1C.5523 -1 1 -.5523 1 0Z';

  // ---------- The day, and what is remembered ----------

  const asked = /[?&]day=(\d{8})\b/.exec(location.search);          // ?day=20261213, for checking
  const trial = !!asked && ['localhost', '127.0.0.1'].includes(location.hostname);
  const dayOf = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const dateOf = n => new Date(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100);
  const today = () => trial ? +asked[1] : dayOf(new Date());
  const before = n => { const d = dateOf(n); d.setDate(d.getDate() - 1); return dayOf(d); };
  const named = (n, month) => dateOf(n).toLocaleDateString('en-GB', { day: 'numeric', month });

  // { day, marks: [[symbol, points]…], streak, open, met }
  // `open` is true while a shape is on screen: a page closed in the middle of one has missed it.
  let saved = { day: 0, marks: [], streak: 0, open: false, met: false, sound: true };
  try { saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* nothing kept */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* a private window: play on without it */ } };
  const total = () => saved.marks.reduce((a, [, p]) => a + p, 0);
  const begun = () => saved.day === day, finished = () => begun() && saved.marks.length >= LENGTH;

  let day = today(), run = null, loading = null;
  let place = 0, shape = null, practising = false, after = null;
  let left = 0, limit = 0, ticking = false, since = 0, held = 1, lastTick = 0;
  let paused = false;

  // ---------- Getting the ten ----------

  async function load() {
    const wanted = day, month = `${String(day).slice(0, 4)}-${String(day).slice(4, 6)}`;
    const get = async (url, kind) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r[kind](); };
    const rows = (await get(`days/${month}.json`, 'json'))[day];
    if (!rows) throw new Error(`no run for ${day}`);
    const outlines = await Promise.all(rows.map(r => get(`shapes/${r[0]}.txt`, 'text')));
    const made = rows.map(([, turn, symbol, bg, fill, ink, margin, time], i) => ({ d: outlines[i], turn, symbol, bg: '#' + bg, fill: '#' + fill, ink: '#' + ink, margin, time }));
    if (wanted === day) run = made;
  }
  const fetchRun = () => (loading = load().catch(e => { loading = null; throw e; }));

  // ---------- The stage ----------

  const stage = new Stage($('stage'), $('touch'), {
    place() {
      const w = innerWidth, h = innerHeight;
      // A phone on its side: the shape to the right of the words.
      if (h < 480 && w > h) return { w, h, x: w * 0.68, y: h * 0.5 + 26, scale: Math.min(w * 0.22, (h - 80) * 0.42) };
      const short = h < 640, scale = Math.max(60, Math.min(w * 0.39, h * 0.25, (h - (short ? 300 : 390)) * 0.42));
      // Practice has a button under the result, so its circle sits a little higher and smaller.
      return practising ? { w, h, x: w / 2, y: h * 0.44, scale: Math.min(scale, (h - (short ? 330 : 430)) * 0.4) } : { w, h, x: w / 2, y: h * 0.5, scale };
    },
    onCut(parts, used) {
      mark(used);
      if (!parts) return;
      stopClock();
      const r = judge(parts, shape.symbol, shape.margin);
      r.word = verdict(r);
      Sound.verdict(r.kind, r.off, shape.margin);
      if (r.kind === 'perfect') stage.pulse(); else if (r.kind === 'fail') stage.shake();
      settle(r);
    },
    onTap() { if (after && !paused && now() - after.at > 0.5) after.run(); },
  });

  // The whole window takes the colour, the browser's own bars included.
  function colours(bg, ink) {
    document.body.style.setProperty('--now', bg);
    document.body.style.setProperty('--text', ink);
    document.documentElement.style.background = bg;
    document.querySelector('meta[name=theme-color]').content = bg;
  }
  const mark = used => [...$('marks').children].forEach((m, i) => m.classList.toggle('used', i < used));

  function ask(s) {
    const g = $('goal');
    if (g.textContent !== s.symbol) { g.textContent = s.symbol; g.classList.remove('rise'); void g.offsetWidth; g.classList.add('rise'); }
    g.setAttribute('aria-label', { '÷2': 'Two equal parts', '÷3': 'Three equal parts, two cuts', '÷4': 'Four equal parts, two cuts', '⅓': 'Cut a third off', '¼': 'Cut a quarter off' }[s.symbol]);
    $('marks').classList.toggle('none', GOALS[s.symbol].cuts < 2);
    mark(0);
  }

  function put(s) {
    shape = s; after = null;
    colours(s.bg, s.ink); ask(s);
    const band = $('band'); band.className = 'band out';
    stage.show(s);
  }

  // ---------- A run ----------

  // One try on a circle first, with no clock, for someone who has not been here before.
  function practise() {
    practising = true; stage.size();
    document.querySelector('.line').classList.add('practice');
    $('score').textContent = 'Practice'; $('place').textContent = ''; $('pause').hidden = true; $('ready').hidden = true;
    held = 1; drawClock(1, false);
    stage.hint = true;
    put({ d: CIRCLE, turn: 0, symbol: '÷2', bg: CREAM, fill: INK, ink: INK, margin: 10 });
  }

  function begin() {
    practising = false; stage.size();
    stage.hint = false;
    document.querySelector('.line').classList.remove('practice');
    $('pause').hidden = false; $('ready').hidden = true;
    if (!begun()) {
      saved = { ...saved, day, marks: [], streak: saved.day === before(day) ? saved.streak + 1 : 1, met: true };
    }
    $('score').textContent = total().toLocaleString('en-GB');
    next();
  }

  function next() {
    place = saved.marks.length;
    if (place >= LENGTH) return finish();
    $('place').textContent = `${place + 1}/${LENGTH}`;
    const s = run[place];
    saved.open = true; keep();
    put(s);
    left = limit = s.time; lastTick = Math.ceil(limit);
    since = now() + 0.35; ticking = true; clock();
    if (paused) since = now();
  }

  // What a cut came to, or the clock running out: shown, kept, and on to the next.
  function settle(r) {
    const band = $('band');
    $('verdict').innerHTML = [...r.word].map((c, i) => `<b style="animation-delay:${(i * 0.022).toFixed(3)}s">${c === ' ' ? '&nbsp;' : c}</b>`).join('');
    if (r.percents) figures($('figures'), r.percents); else { $('figures').textContent = ''; $('figures').dataset.parts = 0; }
    $('points').textContent = r.points && !practising ? `+${r.points}` : '';
    band.className = 'band'; void band.offsetWidth; band.classList.add('in');
    if (practising) { $('ready').hidden = false; saved.met = true; keep(); return; }
    const was = total();
    saved.marks.push([shape.symbol, r.points]); saved.open = false; keep();
    count($('score'), was, total());
    const on = saved.marks.length < LENGTH ? run[saved.marks.length] : null;
    later(r.kind === 'fail' ? 2 : 1.55, () => leave(on ? on.bg : INK, on ? on.ink : CREAM, next));
  }

  function leave(bg, ink, then) {
    stage.leave(bg);
    document.body.style.setProperty('--text', ink);
    $('band').classList.add('out');
    $('ready').hidden = true;
    later(calm ? 0.05 : 0.42, then);
  }

  // One thing waiting to happen at a time, held while the game is paused.
  let waiting = 0;
  function later(seconds, run) {
    clearTimeout(waiting);
    after = { at: now(), due: now() + seconds, run() { clearTimeout(waiting); after = null; run(); } };
    if (!paused) waiting = setTimeout(() => after && after.run(), seconds * 1000);
  }

  function finish() {
    stopClock(); stage.clear();
    $('hud').hidden = true;
    Sound.play('over');
    showOver();
  }

  // ---------- The clock ----------

  function drawClock(part, late) { $('clock').style.transform = `scaleX(${Math.max(0, part)})`; document.querySelector('.clock').classList.toggle('late', late); }
  function clock() {
    if (!ticking || paused) return;
    const t = now() - since;
    if (t < 0 && left === limit) { const p = Math.min(1, 1 + t / 0.35), e = p * p * (3 - 2 * p); drawClock(held + (1 - held) * e, false); }
    else {
      const rest = left - Math.max(0, t);
      drawClock(rest / limit, rest < 3);
      if (rest <= 3 && Math.ceil(rest) < lastTick && rest > 0) Sound.play('tick');
      lastTick = Math.min(lastTick, Math.ceil(rest));
      if (rest <= 0) return timeUp();
    }
    requestAnimationFrame(clock);
  }
  function stopClock() {
    if (!ticking) return;
    ticking = false;
    held = Math.max(0, (left - Math.max(0, now() - since)) / limit);
    drawClock(held, false);
  }
  function timeUp() {
    stopClock(); held = 0; drawClock(0, false);
    stage.drop(); Sound.play('fail');
    settle({ word: 'Too slow.', kind: 'fail', points: 0 });
  }

  // ---------- Pausing changes nothing: the same shape, the time that was left ----------

  function pause() {
    if (paused || $('hud').hidden || practising) return;
    paused = true;
    if (ticking) { left -= Math.max(0, now() - since); }
    if (after) { after.left = Math.max(0.05, after.due - now()); clearTimeout(waiting); }
    stage.letGo();
    const p = $('paused');
    p.style.setProperty('--paper', shape.bg); p.style.setProperty('--word', shape.ink);
    p.classList.remove('going'); p.hidden = false; fill(p);
  }
  function resume() {
    const p = $('paused');
    p.classList.add('going');
    // The game carries on only once nothing is in front of it.
    setTimeout(() => {
      p.hidden = true; paused = false;
      if (after) { after.due = now() + after.left; waiting = setTimeout(() => after && after.run(), after.left * 1000); }
      if (ticking) { since = now(); clock(); }
      stage.wake();
    }, calm ? 0 : 200);
  }

  // ---------- The screens around it ----------

  const fill = screen => screen.querySelectorAll('.inked').forEach(t => { t.classList.remove('filling'); void t.offsetWidth; t.classList.add('filling'); });
  function away(screen, then) { screen.classList.add('going'); setTimeout(() => { screen.hidden = true; screen.classList.remove('going'); then?.(); }, calm ? 0 : 200); }

  function showCover() {
    colours(CREAM, INK);
    $('date').textContent = named(day, 'long');
    const half = begun() && saved.marks.length < LENGTH;
    $('play').say(half ? `Carry on from ${Math.min(saved.marks.length + 1, LENGTH)}` : 'Play');
    $('over').hidden = true; $('hud').hidden = true; $('cover').hidden = false;
    fill($('cover'));
  }

  function showOver() {
    colours(INK, CREAM);
    $('cover').hidden = true; $('over').hidden = false;
    fill($('over'));
    count($('total'), 0, total(), 0, 0.9, 0.15);
    $('streak').textContent = saved.streak >= 2 ? `${saved.streak} days running. Back tomorrow.` : 'Back tomorrow.';
    $('bars').innerHTML = saved.marks.map(([symbol, p], i) =>
      `<div class="${p ? '' : 'missed'}"><i style="--high:${(level(p) * 100).toFixed(1)}%;animation-delay:${(0.2 + i * 0.05).toFixed(2)}s"></i><b class="tight">${symbol}</b></div>`).join('');
    const cut = saved.marks.filter(m => m[1] > 0).length, perfect = saved.marks.filter(m => m[1] >= 200).length;
    $('bars').setAttribute('aria-label', `${cut} of ${LENGTH} cut, ${perfect} perfect`);
  }
  const level = p => p >= 200 ? 1 : p <= 0 ? 0 : 0.2 + 0.55 * Math.min(p, 100) / 100;

  // The same three lines the app makes: the day, the score with its ten bars, the link.
  const asText = () => `Split daily, ${named(saved.day, 'short')}\n${total().toLocaleString('en-GB')}  ${saved.marks.map(([, p]) => '▁▂▃▄▅▆▇█'[Math.round(level(p) * 7)]).join('')}\n${LINK}`;

  async function share() {
    const text = asText(), say = w => { $('share').say(w); setTimeout(() => $('share').say('Share'), 2200); };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); say('Copied. Now paste it.'); }
    catch {
      const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
      const done = document.execCommand('copy'); t.remove(); say(done ? 'Copied. Now paste it.' : 'Your browser won’t copy');
    }
  }

  // ---------- The five symbols, each shown as a circle cut that way ----------

  $('kinds').innerHTML = [['÷2', [0], 1], ['÷3', [-0.265, 0.265], 1], ['÷4', [0], 2], ['⅓', [0.265], 1], ['¼', [0.404], 1]].map(([symbol, at, ways], i) => {
    const lines = at.map(y => `<path d="M-1.3 ${y}H1.3"/>`).join('') + (ways === 2 ? '<path d="M0 -1.3V1.3"/>' : '');
    return `<div><svg viewBox="-1 -1 2 2" aria-hidden="true"><circle r="1" fill="${INK}"/><g stroke="${CREAM}" stroke-width=".13" transform="rotate(-24)">${lines}</g></svg><b class="tight">${symbol}</b></div>`;
  }).join('');

  // ---------- Pressing things ----------

  $('play').onclick = async () => {
    Sound.ready(); Sound.play('start');
    const note = $('trouble'); note.hidden = true;
    if (day !== today()) { day = today(); run = null; loading = null; }
    try { if (!run) await (loading || fetchRun()); }
    catch { note.textContent = 'Today’s shapes didn’t load. Check your connection and press Play again.'; note.hidden = false; return; }
    $('hud').hidden = false; stage.size();
    away($('cover'));
    if (begun() || saved.met) begin(); else practise();
  };
  $('go').onclick = () => { Sound.play('start'); if (after) return; leave(run[0].bg, run[0].ink, begin); };
  $('pause').onclick = () => { Sound.play('tap'); pause(); };
  $('resume').onclick = () => { Sound.ready(); Sound.play('tap'); resume(); };
  $('share').onclick = () => { Sound.ready(); Sound.play('tap'); share(); };
  const soundRow = () => { const s = $('sound').querySelector('span'); s.textContent = saved.sound ? 'On' : 'Off'; s.classList.toggle('full', saved.sound); Sound.on = saved.sound; };
  $('sound').onclick = () => { saved.sound = !saved.sound; keep(); soundRow(); Sound.play('tap'); };
  soundRow();

  addEventListener('resize', () => stage.size());
  addEventListener('keydown', e => { if (e.key === 'Escape') paused ? resume() : pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); return; }
    // Back on another day: yesterday's result gives way to today's ten.
    if (day !== today() && $('hud').hidden) { day = today(); run = null; fetchRun().catch(() => {}); showCover(); }
  });

  // ---------- Opening the page ----------

  if (trial && /[?&]fresh\b/.test(location.search)) { saved = { ...saved, day: 0, marks: [], streak: 0, open: false, met: !/[?&]new\b/.test(location.search) }; keep(); }
  // Closed or reloaded with a shape on screen: that shape is spent, the rest are still there.
  if (begun() && saved.open && saved.marks.length < LENGTH) {
    saved.open = false;
    const n = saved.marks.length;
    fetchRun().then(() => { if (saved.marks.length === n) { saved.marks.push([run[n].symbol, 0]); keep(); } finished() ? showOver() : showCover(); }).catch(() => { saved.open = true; showCover(); });
  } else {
    if (finished()) showOver(); else { showCover(); fetchRun().catch(() => {}); }
  }
})();
