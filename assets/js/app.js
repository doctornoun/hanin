/* ============================================================
   «حنين» — منطق التطبيق
   ============================================================ */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ------------------------------------------------ أدوات */
  const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  const ar = (n) => String(n).replace(/[0-9]/g, (d) => AR_DIGITS[+d]);
  const fmt = (sec) => {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return ar(m) + ':' + ar(String(s).padStart(2, '0'));
  };

  /* ------------------------------------------------ الصوت */
  const cache = new Map();
  const hiss = { el: null };
  let active = null;      // {src, el}
  let muted = false;

  function el(src) {
    if (!cache.has(src)) {
      const a = new Audio();
      a.src = src;
      a.preload = 'auto';
      a.loop = true;
      cache.set(src, a);
    }
    return cache.get(src);
  }

  function fade(a, to, ms) {
    const from = a.volume;
    const t0 = performance.now();
    function step(t) {
      const k = Math.min(1, (t - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function stopAll(ms) {
    cache.forEach((a) => {
      if (!a.paused) {
        fade(a, 0, ms || 220);
        setTimeout(() => { a.pause(); a.currentTime = 0; }, ms || 220);
      }
    });
    if (hiss.el && !hiss.el.paused) { hiss.el.pause(); hiss.el.currentTime = 0; }
    active = null;
  }

  function play(src, opts) {
    opts = opts || {};
    const a = el(src);
    if (active && active.el === a && !a.paused) return a;
    stopAll(180);
    a.loop = opts.loop !== false;
    a.currentTime = 0;
    a.volume = 0;
    const target = muted ? 0 : (opts.volume == null ? 1 : opts.volume);
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    fade(a, target, opts.fade == null ? 400 : opts.fade);
    active = { src: src, el: a };
    return a;
  }

  function stop() { stopAll(240); }

  /* ------------------------------------------------ التنقّل */
  const views = {};
  $$('.view').forEach((v) => { views[v.dataset.view] = v; });
  let currentView = 'home';

  function go(name) {
    if (!views[name]) return;
    currentView = name;
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.go === name));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (name === 'sounds') syncSounds();
    if (name === 'radio') syncRadioUI();
    if (name === 'tape') syncTapeUI();
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => go(t.dataset.go)));

  /* ------------------------------------------------ الرئيسية */
  const TILES = [
    { go: 'photos', img: 'assets/img/hanin-14-album.jpg', title: 'صندوق الصور', sub: '١٤ صورة من زمان', badge: 'صور' },
    { go: 'radio', img: 'assets/img/hanin-09-radio.jpg', title: 'الراديو', sub: 'دوّري المؤشر', badge: 'FM' },
    { go: 'sounds', img: 'assets/img/hanin-11-kettle.jpg', title: 'أصوات', sub: 'البلد، المطر، القطر', badge: '٨' },
    { go: 'tape', img: 'assets/img/hanin-04-cassette.jpg', title: 'شريط الكاست', sub: 'اقلبيه واسمّعي', badge: '٦' },
    { go: 'time', img: 'assets/img/hanin-02-street.jpg', title: 'الزمن', sub: 'ثمانينات · تسعينات · ألفينات', badge: '٣' },
    { go: 'memory', img: 'assets/img/hanin-13-rooftop.jpg', title: 'ذكرى اليوم', sub: 'بطاقة النهاردة', badge: '★' }
  ];
  (function buildTiles() {
    const box = $('#tiles');
    box.innerHTML = TILES.map((t) => (
      '<button class="tile" data-go="' + t.go + '">' +
      '<img src="' + t.img + '" alt="" loading="lazy">' +
      '<span class="tile-badge">' + t.badge + '</span>' +
      '<span class="tile-txt"><b>' + t.title + '</b><small>' + t.sub + '</small></span>' +
      '</button>'
    )).join('');
    $$('.tile', box).forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  })();

  /* ------------------------------------------------ التثبيت */
  let deferredPrompt = null;
  const installCard = $('#install-card');
  const installHint = $('#install-hint');
  const btnInstall = $('#btn-install');

  const standalone = window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (standalone || localStorage.getItem('hanin.installHidden') === '1') installCard.classList.add('hide');

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });
  window.addEventListener('appinstalled', () => {
    installCard.classList.add('hide');
    localStorage.setItem('hanin.installHidden', '1');
  });
  $('#install-dismiss').addEventListener('click', () => {
    installCard.classList.add('hide');
    localStorage.setItem('hanin.installHidden', '1');
  });
  btnInstall.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (err) { /* لا شيء */ }
      deferredPrompt = null;
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    installHint.textContent = ios
      ? 'على الآيفون: افتحي اللينك في سفاري، دوسي زر المشاركة ⬆️، وبعدها «إضافة إلى الشاشة الرئيسية».'
      : 'من قايمة المتصفح ⋮ اختاري «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
  });

  /* ------------------------------------------------ صندوق الصور */
  const grid = $('#photo-grid');
  grid.innerHTML = HANIN.photos.map((p, i) => (
    '<figure class="photo" data-i="' + i + '">' +
    '<img src="' + p.src + '" alt="' + p.title + '" loading="lazy">' +
    '<figcaption>' + p.title + '</figcaption>' +
    '</figure>'
  )).join('');

  const lb = $('#lightbox');
  let lbIndex = 0;
  function openLB(i) {
    lbIndex = (i + HANIN.photos.length) % HANIN.photos.length;
    const p = HANIN.photos[lbIndex];
    $('#lb-img').src = p.src;
    $('#lb-img').alt = p.title;
    $('#lb-title').textContent = p.title;
    $('#lb-text').textContent = p.text;
    $('#lb-era').textContent = p.era;
    $('#lb-count').textContent = ar(lbIndex + 1) + ' من ' + ar(HANIN.photos.length);
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeLB() {
    lb.hidden = true;
    document.body.style.overflow = '';
  }
  $$('.photo', grid).forEach((f) => f.addEventListener('click', () => openLB(+f.dataset.i)));
  $('#lb-close').addEventListener('click', closeLB);
  $('#lb-prev').addEventListener('click', () => openLB(lbIndex - 1));
  $('#lb-next').addEventListener('click', () => openLB(lbIndex + 1));
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLB(); });
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLB();
    if (e.key === 'ArrowLeft') openLB(lbIndex + 1);
    if (e.key === 'ArrowRight') openLB(lbIndex - 1);
  });

  /* ------------------------------------------------ الراديو */
  const MIN_F = 88, MAX_F = 108;
  const TOL = 0.45;
  const dialInput = $('#dial-input');
  const needle = $('#dial-needle');
  const freqOut = $('#freq');
  const chips = $('#station-chips');
  let station = null;

  (function buildTicks() {
    const g = $('#dial-ticks');
    let h = '';
    for (let f = MIN_F; f <= MAX_F + 0.001; f += 0.5) {
      const a = (-90 + ((f - MIN_F) / (MAX_F - MIN_F)) * 180) * Math.PI / 180;
      const major = Math.abs(f % 5) < 0.001;
      const r1 = 140, r2 = major ? 123 : 131;
      const x1 = 160 + r1 * Math.sin(a), y1 = 168 - r1 * Math.cos(a);
      const x2 = 160 + r2 * Math.sin(a), y2 = 168 - r2 * Math.cos(a);
      h += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) +
        '" y2="' + y2.toFixed(1) + '"' + (major ? ' class="major"' : '') + '/>';
    }
    [88, 93, 98, 103, 108].forEach((f) => {
      const a = (-90 + ((f - MIN_F) / (MAX_F - MIN_F)) * 180) * Math.PI / 180;
      const r = 103;
      const x = 160 + r * Math.sin(a);
      const y = 168 - r * Math.cos(a) + 4;
      h += '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '">' + f + '</text>';
    });
    g.innerHTML = h;
  })();

  chips.innerHTML = HANIN.stations.map((s, i) => (
    '<button class="chip" data-i="' + i + '">' + s.name + ' <small>' + ar(s.freq.toFixed(1)) + '</small></button>'
  )).join('');
  const stList = $('#station-list');
  stList.innerHTML = HANIN.stations.map((s, i) => (
    '<button class="st-row" data-i="' + i + '">' +
    '<span class="f">' + s.freq.toFixed(1) + '</span>' +
    '<span class="nm">' + s.name + '</span>' +
    '<span class="sh">' + s.show + '</span></button>'
  )).join('');
  $$('.st-row', stList).forEach((r) => r.addEventListener('click', () => {
    radioStarted = true;
    dialInput.value = HANIN.stations[+r.dataset.i].freq;
    setNeedle(parseFloat(dialInput.value));
    applyFreq(parseFloat(dialInput.value));
  }));

  $$('.chip', chips).forEach((c) => c.addEventListener('click', () => {
    radioStarted = true;
    dialInput.value = HANIN.stations[+c.dataset.i].freq;
    setNeedle(parseFloat(dialInput.value));
    applyFreq(parseFloat(dialInput.value));
  }));

  function setNeedle(f) {
    const ang = -90 + ((f - MIN_F) / (MAX_F - MIN_F)) * 180;
    needle.setAttribute('transform', 'rotate(' + ang.toFixed(2) + ' 160 168)');
    freqOut.textContent = ar(f.toFixed(1));
  }

  let tuneTimer = null;
  let radioStarted = false;
  function onTune(force) {
    radioStarted = true;
    const f = parseFloat(dialInput.value);
    setNeedle(f);
    clearTimeout(tuneTimer);
    tuneTimer = setTimeout(() => applyFreq(f, force), 180);
  }

  function nearest(f) {
    let best = null, d = 1e9;
    HANIN.stations.forEach((s) => {
      const dd = Math.abs(s.freq - f);
      if (dd < d) { d = dd; best = s; }
    });
    return d <= TOL ? best : null;
  }

  function applyFreq(f) {
    const s = nearest(f);
    const boxStatic = $('#radio-static');
    const boxStation = $('#radio-station');
    const changed = s !== station;
    station = s;
    if (s) {
      boxStatic.hidden = true;
      boxStation.hidden = false;
      $('#st-kicker').textContent = s.show;
      $('#st-title').textContent = s.name;
      $('#st-desc').textContent = s.desc;
      $('#btn-segment').hidden = !s.segment;
      if (radioStarted && (changed || !active)) play(s.audio, { loop: true, volume: 0.85 });
    } else {
      boxStatic.hidden = false;
      boxStation.hidden = true;
      $('#segment').hidden = true;
      if (radioStarted && (changed || !active)) play('assets/audio/static.mp3', { loop: true, volume: 0.55 });
    }
    syncRadioUI();
  }

  function syncRadioUI() {
    $$('.chip', chips).forEach((c) => c.classList.toggle('is-on', HANIN.stations[+c.dataset.i] === station));
    $$('.st-row', stList).forEach((r) => r.classList.toggle('is-on', HANIN.stations[+r.dataset.i] === station));
  }

  dialInput.addEventListener('input', () => onTune(false));
  setNeedle(parseFloat(dialInput.value));
  applyFreq(parseFloat(dialInput.value));

  /* --- برنامج الصبح */
  const seg = $('#segment');
  const segLines = $('#segment-lines');
  const segBed = new Audio('assets/audio/track-2.mp3');
  const segStatic = new Audio('assets/audio/static.mp3');
  segBed.loop = true; segStatic.loop = true;
  let segIndex = -1, segTimer = null;

  function segStep() {
    segIndex++;
    if (segIndex >= HANIN.segment.length) { segIndex = HANIN.segment.length - 1; return; }
    const p = document.createElement('p');
    p.className = 'seg-line is-new';
    p.textContent = HANIN.segment[segIndex];
    $$('.seg-line', segLines).forEach((x) => x.classList.remove('is-new'));
    segLines.appendChild(p);
    while (segLines.children.length > 3) segLines.removeChild(segLines.firstElementChild);
    segLines.scrollTop = segLines.scrollHeight;
    clearTimeout(segTimer);
    if (segIndex < HANIN.segment.length - 1) segTimer = setTimeout(segStep, 5200);
  }

  function openSegment() {
    stop();
    seg.hidden = false;
    segLines.innerHTML = '';
    segIndex = -1;
    segBed.volume = muted ? 0 : 0.32;
    segStatic.volume = muted ? 0 : 0.12;
    segBed.currentTime = 0; segStatic.currentTime = 0;
    segBed.play().catch(() => {}); segStatic.play().catch(() => {});
    segStep();
    seg.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function closeSegment() {
    seg.hidden = true;
    clearTimeout(segTimer);
    segBed.pause(); segStatic.pause();
  }
  $('#btn-segment').addEventListener('click', openSegment);
  $('#seg-close').addEventListener('click', closeSegment);
  $('#seg-next').addEventListener('click', () => { clearTimeout(segTimer); segStep(); });

  /* صوت البرنامج لو الملف موجود */
  fetch('assets/audio/sabah-voice.mp3', { method: 'HEAD' })
    .then((r) => { if (r.ok) { $('#seg-voice').hidden = false; } })
    .catch(() => {});
  $('#seg-voice').addEventListener('click', () => {
    const v = el('assets/audio/sabah-voice.mp3');
    v.loop = false;
    segBed.pause(); segStatic.pause();
    v.currentTime = 0; v.volume = muted ? 0 : 1;
    v.play().catch(() => {});
    v.onended = () => { if (!seg.hidden) { segBed.play().catch(() => {}); segStatic.play().catch(() => {}); } };
  });

  /* ------------------------------------------------ الأصوات */
  const sGrid = $('#sound-grid');
  let soundOn = null;
  sGrid.innerHTML = HANIN.sounds.map((s) => (
    '<button class="sound-card" data-id="' + s.id + '">' +
    '<span class="s-ico"><svg><use href="#i-' + s.icon + '"/></svg></span>' +
    '<span><span class="s-name">' + s.name + '</span>' +
    '<span class="s-note">' + s.note + '</span>' +
    '<span class="s-bars"><i></i><i></i><i></i><i></i></span></span>' +
    '</button>'
  )).join('');

  function syncSounds() {
    $$('.sound-card', sGrid).forEach((c) => c.classList.toggle('is-on', c.dataset.id === soundOn));
  }
  $$('.sound-card', sGrid).forEach((c) => c.addEventListener('click', () => {
    const s = HANIN.sounds.find((x) => x.id === c.dataset.id);
    if (soundOn === s.id) { stop(); soundOn = null; syncSounds(); return; }
    soundOn = s.id;
    play(s.src, { loop: true, volume: 0.9 });
    syncSounds();
  }));

  /* ------------------------------------------------ شريط الكاست */
  const cassette = $('#cassette');
  const trackList = $('#track-list');
  const playBtn = $('#btn-play');
  const seekFill = $('#seek-fill');
  const tNow = $('#t-now');
  const tAll = $('#t-all');
  const nowPlaying = $('#now-playing');
  let side = 'A', tIndex = 0, tapePlaying = false, tapeEl = null;

  function sideTracks() { return HANIN.sides[side]; }

  function renderTracks() {
    trackList.innerHTML = sideTracks().map((t, i) => (
      '<button class="trk' + (i === tIndex ? ' is-on' : '') + '" data-i="' + i + '">' +
      '<span class="n">' + t.n + '</span><span class="t">' + t.title + '</span>' +
      '<span class="d">' + fmt(t.dur) + '</span></button>'
    )).join('');
    $$('.trk', trackList).forEach((b) => b.addEventListener('click', () => {
      tIndex = +b.dataset.i;
      tapePlay(true);
    }));
  }

  function setNow() {
    const t = sideTracks()[tIndex];
    nowPlaying.innerHTML = 'الوش ' + (side === 'A' ? 'أ' : 'ب') + ' — <b>' + t.title + '</b>';
    tAll.textContent = fmt(t.dur);
  }

  function syncTapeUI() {
    cassette.classList.toggle('flipped', side === 'B');
    cassette.classList.toggle('playing', tapePlaying);
    playBtn.querySelector('use').setAttribute('href', tapePlaying ? '#i-pause' : '#i-play');
    $$('.trk', trackList).forEach((b, i) => b.classList.toggle('is-on', i === tIndex));
  }

  function tapePlay(restart) {
    const t = sideTracks()[tIndex];
    if (active) stopAll(120);
    if (!tapeEl || tapeEl.dataset.src !== t.src || restart) {
      if (tapeEl) tapeEl.pause();
      const a = new Audio(t.src);
      a.dataset.src = t.src;
      a.loop = false;
      a.addEventListener('timeupdate', () => {
        if (tapeEl !== a) return;
        const d = (isFinite(a.duration) && a.duration > 0) ? a.duration : t.dur;
        seekFill.style.width = Math.min(100, (a.currentTime / d) * 100) + '%';
        tNow.textContent = fmt(a.currentTime);
        tAll.textContent = fmt(d);
      });
      a.addEventListener('ended', () => { if (tapeEl === a) tapeNext(); });
      tapeEl = a;
      seekFill.style.width = '0%';
      tNow.textContent = fmt(0);
      tAll.textContent = fmt(t.dur);
    }
    tapeEl.volume = muted ? 0 : 0.95;
    tapeEl.play().catch(() => {});
    if (!hiss.el) { hiss.el = new Audio('assets/audio/cassette.mp3'); hiss.el.loop = true; }
    hiss.el.volume = muted ? 0 : 0.09;
    if (!hiss.el.dataset.on) { hiss.el.currentTime = 0; hiss.el.dataset.on = '1'; }
    hiss.el.play().catch(() => {});
    tapePlaying = true;
    setNow();
    syncTapeUI();
  }

  function tapePause() {
    if (tapeEl) tapeEl.pause();
    if (hiss.el) hiss.el.pause();
    tapePlaying = false;
    syncTapeUI();
  }

  function tapeNext() {
    const list = sideTracks();
    tIndex = (tIndex + 1) % list.length;
    tapePlay(true);
  }
  function tapePrev() {
    const list = sideTracks();
    tIndex = (tIndex - 1 + list.length) % list.length;
    tapePlay(true);
  }

  playBtn.addEventListener('click', () => { tapePlaying ? tapePause() : tapePlay(false); });
  $('#btn-next').addEventListener('click', tapeNext);
  $('#btn-prev').addEventListener('click', tapePrev);
  $('#btn-flip').addEventListener('click', () => {
    side = side === 'A' ? 'B' : 'A';
    tIndex = 0;
    tapePause();
    if (tapeEl) { tapeEl.pause(); tapeEl = null; }
    cassette.classList.toggle('flipped', side === 'B');
    renderTracks();
    setNow();
    seekFill.style.width = '0%';
    tNow.textContent = fmt(0);
    syncTapeUI();
  });
  $('#seek-bar').addEventListener('click', (e) => {
    if (!tapeEl || !tapeEl.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    const k = (r.right - e.clientX) / r.width; // RTL: اليمين = البداية
    tapeEl.currentTime = Math.min(tapeEl.duration - 0.2, Math.max(0, k * tapeEl.duration));
  });

  renderTracks();
  setNow();
  syncTapeUI();

  /* ------------------------------------------------ الزمن */
  const eraTabs = $('#era-tabs');
  const eraPanel = $('#era-panel');
  let eraIndex = 0;

  eraTabs.innerHTML = HANIN.eras.map((e, i) => (
    '<button class="era-tab' + (i === 0 ? ' is-on' : '') + '" data-i="' + i + '">' + e.name + '</button>'
  )).join('');

  function renderEra() {
    const e = HANIN.eras[eraIndex];
    eraPanel.innerHTML =
      '<div class="era-hero"><img src="' + e.img + '" alt="" loading="lazy"><h3>' + e.name + '</h3></div>' +
      '<div class="era-body" style="background:linear-gradient(180deg,' + e.paper + 'cc,' + e.paper + 'f2)">' +
      '<div class="era-objs">' + e.objects.map((o) => '<span>' + o + '</span>').join('') + '</div>' +
      '<ul class="era-lines">' + e.lines.map((l) => '<li>' + l + '</li>').join('') + '</ul>' +
      '</div>';
    $$('.era-tab', eraTabs).forEach((b, i) => b.classList.toggle('is-on', i === eraIndex));
    eraPanel.style.animation = 'none';
    void eraPanel.offsetWidth;
    eraPanel.style.animation = '';
  }
  $$('.era-tab', eraTabs).forEach((b) => b.addEventListener('click', () => {
    eraIndex = +b.dataset.i;
    renderEra();
  }));
  renderEra();

  /* ------------------------------------------------ ذكرى اليوم */
  const DAY = 86400000;
  const memIndex = Math.floor(Date.now() / DAY) % HANIN.memories.length;
  const mem = HANIN.memories[memIndex];
  $('#mem-img').src = mem.i;
  $('#mem-line').textContent = mem.t;

  const today = new Date();
  const dateTxt = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(today);
  $('#mem-date').textContent = dateTxt;

  function drawCard() {
    return new Promise((resolve) => {
      const W = 1080, H = 1350;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#f4fdf8');
      g.addColorStop(.45, '#e6f8f0');
      g.addColorStop(1, '#ddf0fa');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      // إطار زمرّدي + خط ذهبي رفيع
      x.strokeStyle = '#1fa97a';
      x.lineWidth = 6;
      x.strokeRect(34, 34, W - 68, H - 68);
      x.strokeStyle = 'rgba(201,162,39,.55)';
      x.lineWidth = 2;
      x.strokeRect(48, 48, W - 96, H - 96);

      // العنوان
      x.direction = 'rtl';
      x.textAlign = 'center';
      x.fillStyle = '#0b6b68';
      x.font = '700 62px Amiri, serif';
      x.fillText('حنين', W / 2, 150);
      x.font = '700 24px Cairo, sans-serif';
      x.fillStyle = 'rgba(45,95,98,.8)';
      x.fillText('صندوق ذكريات', W / 2, 192);

      const img = new Image();
      img.onload = () => {
        const pad = 90, iw = W - pad * 2, ih = Math.round(iw * 0.75);
        const iy = 240;
        x.fillStyle = '#ffffff';
        x.fillRect(pad - 12, iy - 12, iw + 24, ih + 24);
        x.save();
        x.beginPath();
        x.rect(pad, iy, iw, ih);
        x.clip();
        x.drawImage(img, pad, iy, iw, ih);
        x.restore();
        x.strokeStyle = 'rgba(15,138,134,.25)';
        x.lineWidth = 2;
        x.strokeRect(pad - 12, iy - 12, iw + 24, ih + 24);

        // النص
        x.fillStyle = '#123a3c';
        x.font = '400 44px Amiri, serif';
        const words = mem.t.split(' ');
        const maxW = W - 200;
        const lines = [];
        let line = '';
        words.forEach((w) => {
          const test = line ? line + ' ' + w : w;
          if (x.measureText(test).width > maxW && line) { lines.push(line); line = w; }
          else line = test;
        });
        if (line) lines.push(line);
        const startY = iy + ih + 96;
        lines.slice(0, 6).forEach((l, i) => {
          x.fillText(l, W / 2, startY + i * 62);
        });

        // التذييل
        x.strokeStyle = 'rgba(15,138,134,.28)';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(140, H - 150);
        x.lineTo(W - 140, H - 150);
        x.stroke();
        x.font = '700 26px Cairo, sans-serif';
        x.fillStyle = '#0f7d59';
        x.fillText('ذكرى اليوم · ' + dateTxt, W / 2, H - 96);

        c.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
      };
      img.onerror = () => resolve(null);
      img.src = mem.i;
    });
  }

  async function makeCard() {
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
    } catch (e) { /* تجاهل */ }
    return drawCard();
  }

  $('#btn-save').addEventListener('click', async () => {
    const btn = $('#btn-save');
    const old = btn.innerHTML;
    btn.textContent = 'بتتحفظ…';
    const blob = await makeCard();
    btn.innerHTML = old;
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hanin-memory-' + new Date().toISOString().slice(0, 10) + '.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });

  $('#btn-share').addEventListener('click', async () => {
    const blob = await makeCard();
    if (!blob) return;
    const file = new File([blob], 'hanin-memory.jpg', { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'ذكرى اليوم', text: 'من تطبيق حنين' }); } catch (e) { /* اتلغت */ }
      return;
    }
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  });

  /* ------------------------------------------------ عن التطبيق */
  const sheet = $('#sheet');
  $('#btn-about').addEventListener('click', () => { sheet.hidden = false; document.body.style.overflow = 'hidden'; });
  $('#sheet-close').addEventListener('click', () => { sheet.hidden = true; document.body.style.overflow = ''; });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) { sheet.hidden = true; document.body.style.overflow = ''; }
  });

  /* ------------------------------------------------ كتم الصوت */
  const muteBtn = $('#btn-mute');
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.classList.toggle('is-off', muted);
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteBtn.querySelector('use').setAttribute('href', muted ? '#i-mute' : '#i-sound');
    cache.forEach((a) => { a.volume = muted ? 0 : (a === (active && active.el) ? 0.9 : a.volume); });
    if (active && active.el) active.el.volume = muted ? 0 : 0.9;
    if (hiss.el) hiss.el.volume = muted ? 0 : 0.09;
    segBed.volume = muted ? 0 : 0.32;
    segStatic.volume = muted ? 0 : 0.12;
    if (tapeEl) tapeEl.volume = muted ? 0 : 0.95;
  });

  /* ------------------------------------------------ خدمة العمل دون نت */
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  /* إيقاف الصوت لو الصفحة اتخفت */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (tapePlaying) tapePause();
    }
  });

  /* أداة اختبار داخلية */
  window.__hanin = { card: makeCard, go: go };

  /* ------------------------------------------------ روابط الأقسام */
  const HASH_OK = ['home', 'photos', 'radio', 'sounds', 'tape', 'time', 'memory'];
  const startView = (location.hash || '').replace('#', '');
  if (HASH_OK.indexOf(startView) > -1) go(startView);
  window.addEventListener('hashchange', () => {
    const v = (location.hash || '').replace('#', '');
    if (HASH_OK.indexOf(v) > -1) go(v);
  });
})();
