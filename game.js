'use strict';
/* Tower of Hanoi — implementazione originale PewPlay.
   Tre pioli d'ottone, dischi laccati numerati da 1 (piccolo) a N
   (grande) su vassoio di noce. Zero barre: pannello torre in alto
   a sinistra, mosse grandi in alto al centro, fullscreen rosso +
   pausa/audio in alto a destra (fullscreen anche in menu). */
(function () {
  var PREFIX = 'tower-of-hanoi:';
  var COLORS = ['#f6c453', '#ef8354', '#d64541', '#b84a6e', '#5b7fb8', '#2e8b8b', '#4fae62', '#7a9e43'];
  var PEG_NAMES = ['left', 'middle', 'right'];
  var $ = function (id) { return document.getElementById(id); };
  var boardEl = $('board'), msgEl = $('msg');

  function load(key, fallback) {
    try { var v = localStorage.getItem(PREFIX + key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* pieno/bloccato */ }
  }
  function remove(key) { try { localStorage.removeItem(PREFIX + key); } catch (e) {} }

  var muted = !!load('muted', false);
  var n = 7;                 // numero di dischi
  var pegs = [[], [], []];   // ogni piolo: dischi dal basso (grande) alla cima (piccolo)
  var moves = 0, seconds = 0, lifted = -1, history = [], over = false, paused = false;
  var timer = null, customN = 5;

  /* ---------- audio da codice ---------- */
  var actx = null;
  function tone(freq, dur, type, gain, when) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var t = actx.currentTime + (when || 0);
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* niente audio */ }
  }
  function sndLift() { tone(520, 0.09, 'sine', 0.08); }
  function sndDrop(size) { tone(300 + size * 45, 0.14, 'triangle', 0.14); }
  function sndBad() { tone(150, 0.18, 'square', 0.05); }
  function sndWin() { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.13, i * 0.13); }); }

  /* ---------- regole ---------- */
  function minimum() { return Math.pow(2, n) - 1; }
  function top(p) { return pegs[p].length ? pegs[p][pegs[p].length - 1] : 0; }
  function legal(from, to) {
    if (from === to || !pegs[from].length) return false;
    return !pegs[to].length || top(to) > top(from);
  }
  function starsFor(m) {
    var min = minimum();
    if (m <= Math.ceil(min * 1.26)) return 3;
    if (m <= Math.ceil(min * 1.8)) return 2;
    return 1;
  }
  function fmt(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  /* Mossa ottimale successiva verso il piolo obiettivo (ricorsione classica):
     il disco k va sull'obiettivo solo quando tutti i più piccoli stanno
     sul piolo libero; altrimenti si sistema prima la torre piccola. */
  function posOf(disk) { for (var p = 0; p < 3; p++) if (pegs[p].indexOf(disk) >= 0) return p; return 0; }
  function solveStep(k, goal) { // restituisce [da, a, disco] o null se i primi k sono già a posto
    if (k === 0) return null;
    var p = posOf(k);
    if (p === goal) return solveStep(k - 1, goal);
    var spare = 3 - p - goal;
    var sub = solveStep(k - 1, spare);
    return sub || [p, goal, k];
  }
  function distance(k, goal) {
    if (k === 0) return 0;
    var p = posOf(k);
    if (p === goal) return distance(k - 1, goal);
    return distance(k - 1, 3 - p - goal) + 1 + (Math.pow(2, k - 1) - 1);
  }

  /* ---------- disegno ---------- */
  var pegEls = [];
  function buildBoard() {
    boardEl.innerHTML = ''; pegEls = [];
    for (var p = 0; p < 3; p++) {
      (function (p) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'peg'; b.dataset.peg = p;
        b.innerHTML = '<span class="rod"></span><span class="stack"></span><span class="base"></span>';
        b.addEventListener('click', function () { onPeg(p); });
        boardEl.appendChild(b); pegEls.push(b);
      })(p);
    }
  }
  function diskWidth(size) {
    return (n === 1 ? 70 : 30 + (size - 1) * 66 / (n - 1)) + '%';
  }
  function render() {
    for (var p = 0; p < 3; p++) {
      var stack = pegEls[p].querySelector('.stack');
      stack.innerHTML = '';
      pegs[p].forEach(function (size, i) {
        var d = document.createElement('span');
        d.className = 'disk' + (lifted === p && i === pegs[p].length - 1 ? ' lifted' : '');
        d.style.width = diskWidth(size);
        d.style.background = COLORS[(size - 1) % COLORS.length];
        d.textContent = size;
        stack.appendChild(d);
      });
      var label = PEG_NAMES[p] + ' peg: ' + (pegs[p].length
        ? pegs[p].length + (pegs[p].length === 1 ? ' disk' : ' disks') + ', top disk ' + top(p)
        : 'empty');
      if (lifted === p) label += ', disk ' + top(p) + ' lifted';
      pegEls[p].setAttribute('aria-label', label);
      pegEls[p].classList.toggle('legal', lifted >= 0 && legal(lifted, p));
    }
    $('hud-mode-name').textContent = n === 7 ? 'Classic Seven' : n + ' disks';
    $('hud-mode-sub').textContent = 'Perfect in ' + minimum() + ' moves · never bigger on smaller';
    $('moves').textContent = moves;
    $('minimum').textContent = minimum();
    $('clock').textContent = fmt(seconds);
    var st = starsFor(Math.max(moves, minimum()));
    $('stars').textContent = '★★★☆☆☆'.slice(3 - st, 6 - st);
    $('btn-undo').disabled = !history.length || over;
  }
  function say(text) { msgEl.textContent = text; }
  function clearHint() {
    pegEls.forEach(function (el) { el.classList.remove('hint-from', 'hint-to'); });
  }

  /* ---------- partita ---------- */
  function persist() {
    if (over) { remove('progress'); return; }
    save('progress', { n: n, pegs: pegs, moves: moves, seconds: seconds });
  }
  function startClock() {
    stopClock();
    timer = setInterval(function () {
      if (!paused && !over) { seconds++; $('clock').textContent = fmt(seconds); if (seconds % 5 === 0) persist(); }
    }, 1000);
  }
  function stopClock() { if (timer) { clearInterval(timer); timer = null; } }

  function newGame(count) {
    n = count; pegs = [[], [], []];
    for (var s = n; s >= 1; s--) pegs[0].push(s);
    moves = 0; seconds = 0; lifted = -1; history = []; over = false; paused = false;
    $('start').classList.add('hidden');
    $('play').classList.remove('hidden');
    $('btn-pause').classList.remove('hidden');
    $('overlay').classList.add('hidden');
    buildBoard(); render(); clearHint();
    say('Lift the top disk from a peg, then drop it on another peg.');
    persist(); startClock();
  }
  function continueGame() {
    var pr = load('progress', null);
    if (!pr || !pr.pegs) return;
    n = pr.n; pegs = pr.pegs; moves = pr.moves || 0; seconds = pr.seconds || 0;
    lifted = -1; history = []; over = false; paused = false;
    $('start').classList.add('hidden');
    $('play').classList.remove('hidden');
    $('btn-pause').classList.remove('hidden');
    $('overlay').classList.add('hidden');
    buildBoard(); render();
    say('Welcome back: ' + moves + ' moves so far. The tower is yours to finish.');
    startClock();
  }

  function doMove(from, to) {
    var size = pegs[from].pop();
    pegs[to].push(size);
    history.push([from, to]);
    moves++; lifted = -1; clearHint();
    sndDrop(size); render(); persist();
    if (pegs[1].length === n || pegs[2].length === n) return win();
    say('Disk ' + size + ' to the ' + PEG_NAMES[to] + ' peg. ' + moves + ' moves, best possible ' + minimum() + '.');
  }
  function onPeg(p) {
    if (over || paused || suppressClick) return;
    if (lifted < 0) {
      if (!pegs[p].length) { say('The ' + PEG_NAMES[p] + ' peg is empty: pick a peg with disks.'); sndBad(); return; }
      lifted = p; clearHint(); sndLift(); render();
      say('Disk ' + top(p) + ' lifted. Choose a peg to drop it on, or tap the same peg to put it back.');
    } else if (p === lifted) {
      lifted = -1; render(); say('Disk put back. No move counted.');
    } else if (legal(lifted, p)) {
      doMove(lifted, p);
    } else {
      sndBad();
      pegEls[p].classList.remove('shake'); void pegEls[p].offsetWidth; pegEls[p].classList.add('shake');
      say('Disk ' + top(lifted) + ' cannot rest on the smaller disk ' + top(p) + '. Pick another peg.');
    }
  }
  function undo() {
    if (!history.length || over || paused) return;
    var m = history.pop();
    pegs[m[0]].push(pegs[m[1]].pop());
    moves--; lifted = -1; clearHint(); sndLift(); render(); persist();
    say('Move taken back. ' + moves + ' moves now.');
  }
  function hint() {
    if (over || paused) return;
    var goal = distance(n, 2) <= distance(n, 1) ? 2 : 1;
    var step = solveStep(n, goal);
    clearHint();
    if (!step) { say('The tower is already home.'); return; }
    lifted = -1; render();
    pegEls[step[0]].classList.add('hint-from');
    pegEls[step[1]].classList.add('hint-to');
    say('Hint: move disk ' + step[2] + ' from the ' + PEG_NAMES[step[0]] + ' peg to the ' + PEG_NAMES[step[1]] +
        ' peg. From here the tower can still be finished in ' + distance(n, goal) + ' moves.');
    tone(880, 0.12, 'sine', 0.07);
  }
  function win() {
    over = true; stopClock(); remove('progress'); sndWin(); render();
    var best = load('best', {});
    var prev = best[n];
    var isBest = !prev || moves < prev.moves || (moves === prev.moves && seconds < prev.seconds);
    if (isBest) { best[n] = { moves: moves, seconds: seconds }; save('best', best); }
    var stars = '★★★☆☆☆'.slice(3 - starsFor(moves), 6 - starsFor(moves));
    var perfect = moves === minimum();
    showPanel('Tower complete', stars + '  ' + moves + ' moves in ' + fmt(seconds) +
      (perfect ? ' — a perfect solution, not one move wasted!' :
        '. The best possible is ' + minimum() + ' moves.') +
      (isBest ? ' New best for ' + n + ' disks!' : ' Your best with ' + n + ' disks is ' + prev.moves + ' moves.'),
      'Play again', function () { newGame(n); },
      n < 8 ? 'Try ' + (n + 1) + ' disks' : null, n < 8 ? function () { newGame(n + 1); } : null);
  }

  /* ---------- pannello pausa / fine ---------- */
  var primaryFn = null, extraFn = null;
  function showPanel(eyebrow, text, primaryLabel, onPrimary, extraLabel, onExtra) {
    $('ov-title').textContent = eyebrow;
    $('ov-text').textContent = text;
    $('ov-primary').textContent = primaryLabel; primaryFn = onPrimary;
    var ex = $('ov-extra');
    if (extraLabel) { ex.textContent = extraLabel; ex.classList.remove('hidden'); extraFn = onExtra; }
    else { ex.classList.add('hidden'); extraFn = null; }
    $('overlay').classList.remove('hidden');
    $('ov-primary').focus();
  }
  function pauseGame() {
    if (over || $('play').classList.contains('hidden')) return;
    paused = true; persist();
    showPanel('Paused', 'The tower waits for you: ' + moves + ' moves, ' + fmt(seconds) + ' on the clock.',
      'Resume', function () { paused = false; $('overlay').classList.add('hidden'); },
      'Restart tower', function () { newGame(n); });
  }
  function toMenu() {
    paused = false; stopClock(); persist();
    $('overlay').classList.add('hidden');
    $('play').classList.add('hidden');
    $('btn-pause').classList.add('hidden');
    $('start').classList.remove('hidden');
    refreshStart();
  }
  $('ov-primary').addEventListener('click', function () { if (primaryFn) primaryFn(); });
  $('ov-extra').addEventListener('click', function () { if (extraFn) extraFn(); });
  $('ov-secondary').addEventListener('click', toMenu);
  $('btn-pause').addEventListener('click', function () { pauseGame(); this.blur(); });

  /* ---------- trascinamento (Pointer Events) ---------- */
  var drag = null, suppressClick = false;
  boardEl.addEventListener('pointerdown', function (e) {
    if (over || paused) return;
    var pegEl = e.target.closest ? e.target.closest('.peg') : null;
    if (!pegEl) return;
    var p = +pegEl.dataset.peg;
    if (!pegs[p].length) return;
    drag = { from: p, x: e.clientX, y: e.clientY, active: false, ghost: null };
  });
  boardEl.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 10) {
      drag.active = true; lifted = -1; clearHint(); render();
      var size = top(drag.from);
      var g = document.createElement('span');
      g.className = 'disk'; g.id = 'ghost'; g.textContent = size;
      var w = pegEls[drag.from].clientWidth * parseFloat(diskWidth(size)) / 100;
      g.style.width = w + 'px';
      var srcDisk = pegEls[drag.from].querySelector('.disk:last-child');
      g.style.height = (srcDisk ? srcDisk.offsetHeight : 38) + 'px';
      g.style.background = COLORS[(size - 1) % COLORS.length];
      document.body.appendChild(g); drag.ghost = g; sndLift();
    }
    if (drag.active && drag.ghost) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; }
  });
  function endDrag(e) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.ghost) d.ghost.remove();
    if (!d.active) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 60);
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var pegEl = el && el.closest ? el.closest('.peg') : null;
    if (!pegEl) { say('Disk ' + top(d.from) + ' put back.'); render(); return; }
    var to = +pegEl.dataset.peg;
    if (to === d.from) { say('Disk ' + top(d.from) + ' put back. No move counted.'); render(); }
    else if (legal(d.from, to)) doMove(d.from, to);
    else {
      sndBad();
      pegEls[to].classList.remove('shake'); void pegEls[to].offsetWidth; pegEls[to].classList.add('shake');
      say('Disk ' + top(d.from) + ' cannot rest on the smaller disk ' + top(to) + '.');
      render();
    }
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', endDrag);

  /* ---------- comandi ---------- */
  $('btn-undo').addEventListener('click', function () { undo(); this.blur(); });
  $('btn-hint').addEventListener('click', function () { hint(); this.blur(); });
  $('btn-restart').addEventListener('click', function () { if (!over && !paused) newGame(n); this.blur(); });
  function refreshSound() {
    $('btn-sound').setAttribute('aria-pressed', String(!muted));
    $('btn-sound').setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
    $('btn-sound').querySelector('.wave').style.display = muted ? 'none' : '';
  }
  $('btn-sound').addEventListener('click', function () {
    muted = !muted; save('muted', muted); refreshSound(); this.blur();
    if (!muted) sndLift();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && fsElement()) return; // Esc leaves fullscreen, no pause
    if (!$('overlay').classList.contains('hidden')) {
      if (e.key === 'Escape' && paused) { paused = false; $('overlay').classList.add('hidden'); }
      return;
    }
    if ($('play').classList.contains('hidden')) return;
    var k = e.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3') { onPeg(+k - 1); }
    else if (k === 'u') undo();
    else if (k === 'h') hint();
    else if (k === 'r') { if (!over) newGame(n); }
    else if (k === 'p') pauseGame();
    else if (e.key === 'Escape') {
      if (lifted >= 0) { lifted = -1; render(); say('Disk put back. No move counted.'); }
      else pauseGame();
    } else return;
    if (k !== ' ') e.preventDefault();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && !$('play').classList.contains('hidden') && !over && !paused) pauseGame();
  });

  /* ---------- schermata iniziale ---------- */
  $('btn-classic').addEventListener('click', function () { newGame(7); });
  $('btn-custom').addEventListener('click', function () { newGame(customN); });
  $('btn-continue').addEventListener('click', continueGame);
  $('seg-disks').addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button[data-n]') : null;
    if (!b) return;
    customN = +b.dataset.n;
    Array.prototype.forEach.call(this.querySelectorAll('button'), function (x) {
      x.setAttribute('aria-pressed', String(x === b));
    });
    $('btn-custom').textContent = 'Start with ' + customN + ' disks';
  });
  function refreshStart() {
    var pr = load('progress', null);
    var cont = $('btn-continue');
    if (pr && pr.pegs && pr.moves > 0) {
      cont.textContent = 'Continue saved tower (' + pr.n + ' disks, ' + pr.moves + ' moves)';
      cont.classList.remove('hidden');
    } else cont.classList.add('hidden');
    var best = load('best', {});
    var parts = Object.keys(best).sort().map(function (k) {
      return k + ' disks: ' + best[k].moves + ' moves';
    });
    $('record').textContent = parts.length ? 'Your best — ' + parts.join(' · ') : '';
  }
  /* fullscreen: red button inside the game, menu included.
     iPhone Safari has no element fullscreen: button stays hidden.
     If the request is refused it hides too. */
  var btnFs = $('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function () {
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
      btnFs.blur();
    } catch (err) { btnFs.classList.add('hidden'); }
  });

  refreshSound(); refreshStart();

  // hooks for headless tests and screenshots
  window.__towerOfHanoi = {
    state: function () {
      return { n: n, pegs: pegs.map(function (p) { return p.slice(); }),
        moves: moves, minimum: minimum(), lifted: lifted, over: over, paused: paused };
    },
    start: newGame, peg: onPeg, hint: hint, undo: undo, pause: pauseGame
  };
})();
