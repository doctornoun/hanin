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
    if (currentView !== name) closeOverlays();
    currentView = name;
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    $$('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.go === name));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (name === 'sounds') syncSounds();
    if (name === 'radio') syncRadioUI();
    if (name === 'tape') syncTapeUI();
    if (name === 'stories') renderShelf();
    if (name === 'fav') renderFav();
    if (name !== 'sabah') stopProgramme();
    if (name !== 'radio') { try { stopLive(); } catch (e) { /* لسه بيتبني */ } }
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => go(t.dataset.go)));

  /* ------------------------------------------------ الرئيسية */
  const TILES = [
    { go: 'photos', img: 'assets/img/hanin-14-album.jpg', title: 'صندوق الصور', sub: '١٤ صورة من زمان', badge: 'صور' },
    { go: 'radio', img: 'assets/img/hanin-09-radio.jpg', title: 'الراديو', sub: 'دوّري المؤشر', badge: 'FM' },
    { go: 'sounds', img: 'assets/img/hanin-11-kettle.jpg', title: 'أصوات', sub: 'البلد، المطر، القطر', badge: '٨' },
    { go: 'tape', img: 'assets/img/hanin-04-cassette.jpg', title: 'شريط الكاست', sub: 'اقلبيه واسمّعي', badge: '٦' },
    { go: 'time', img: 'assets/img/hanin-02-street.jpg', title: 'الزمن', sub: 'ثمانينات · تسعينات · ألفينات', badge: '٣' },
    { go: 'memory', img: 'assets/img/hanin-13-rooftop.jpg', title: 'ذكرى اليوم', sub: 'بطاقة النهاردة', badge: '★' },
    { go: 'stories', img: 'assets/img/hanin-01-canal.jpg', title: 'حكاوي', sub: '٨ قصص من زمان', badge: 'حكي' },
    { go: 'sabah', img: 'assets/img/hanin-07-table.jpg', title: 'صباح الخير', sub: 'برنامج الصبح', badge: 'صبح' },
    { go: 'fav', img: 'assets/img/hanin-03-balcony.jpg', title: 'محفوظاتي', sub: 'اللي عجبك، محفوظ', badge: '♥' },
    { go: 'settings', img: 'assets/img/hanin-02-street.jpg', title: 'الإعدادات', sub: 'خط، صوت، وضع هادي', badge: '⚙' }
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
    paintFavBtn($('#lb-fav'), isFav('photo', p.id));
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

  /* --- برنامج الصبح: التشغيل كله في قسم «صباح الخير» تحت --- */
  const segBed = new Audio('assets/audio/track-2.mp3');
  const segStatic = new Audio('assets/audio/static.mp3');
  segBed.loop = true; segStatic.loop = true;
  let segIndex = -1, segTimer = null;

  /* (المشغّل نفسه تحت في قسم «صباح الخير») */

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
  muteBtn.addEventListener('click', () => { if (typeof storyAudio !== 'undefined' && storyAudio) storyAudio.volume = muted ? 0 : 1; });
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

  /* ================================================================
     الحكاوي · المحفوظات · البحث · مساحة الإعلان · وضع الليل
     ================================================================ */

  const LS = {
    get(k, d) {
      try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* التخزين ممتلئ */ } }
  };

  function closeOverlays() {
    const lbEl = document.getElementById('lightbox');
    if (lbEl && !lbEl.hidden) closeLB();
    const rdEl = document.getElementById('reader');
    if (rdEl && !rdEl.hidden) closeStory();
    const ssEl = document.getElementById('search-sheet');
    if (ssEl && !ssEl.hidden) closeSearch();
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(() => { t.classList.add('on'); });
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 280); }, 2100);
  }

  /* ---------------- وضع الليل ---------------- */
  const nightBtn = $('#btn-night');
  function applyTheme() {
    const night = LS.get('hanin.night', false) === true;
    const calm = LS.get('hanin.calm', false) === true;
    const theme = night ? 'night' : (calm ? 'calm' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    nightBtn.setAttribute('aria-pressed', night ? 'true' : 'false');
    nightBtn.setAttribute('aria-label', night ? 'وضع النهار' : 'وضع الليل');
    const use = $('#night-use');
    if (use) use.setAttribute('href', night ? '#i-sun' : '#i-moon');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'night' ? '#08222a' : (theme === 'calm' ? '#e9efe9' : '#0b6b68'));
    const ns = $('#set-night');
    if (ns) { ns.setAttribute('aria-pressed', night ? 'true' : 'false'); ns.classList.toggle('is-on', night); }
    const cs = $('#set-calm');
    if (cs) { cs.setAttribute('aria-pressed', calm ? 'true' : 'false'); cs.classList.toggle('is-on', calm); }
  }
  function setNight(on) {
    LS.set('hanin.night', on);
    if (on) LS.set('hanin.calm', false);
    applyTheme();
  }
  function setCalm(on) {
    LS.set('hanin.calm', on);
    if (on) LS.set('hanin.night', false);
    applyTheme();
  }
  applyTheme();
  nightBtn.addEventListener('click', () => {
    setNight(LS.get('hanin.night', false) !== true);
  });

  /* ---------------- المحفوظات ---------------- */
  let favs = LS.get('hanin.favs', []);
  if (!Array.isArray(favs)) favs = [];
  const favKey = (t, id) => t + ':' + id;
  const isFav = (t, id) => favs.indexOf(favKey(t, id)) > -1;
  function paintFavBtn(btn, on) { if (btn) btn.classList.toggle('is-fav', on); }

  const favList = $('#fav-list');
  function renderFav() {
    if (!favList) return;
    const items = [];
    favs.forEach((k) => {
      const parts = String(k).split(':');
      const t = parts[0], id = parts[1];
      if (t === 'photo') {
        const p = HANIN.photos.find((x) => x.id === id);
        if (p) items.push({ k: k, title: p.title, sub: p.era, img: p.src, open: 'photo:' + id });
      } else if (t === 'story') {
        const s = HANIN.stories.find((x) => x.id === id);
        if (s) items.push({ k: k, title: s.title, sub: s.kindName, img: s.cover, open: 'story:' + id });
      }
    });
    const note = $('#fav-note');
    if (note) note.hidden = items.length > 0;
    favList.innerHTML = items.map((it) => (
      '<div class="fav-item">' +
        '<img src="' + it.img + '" alt="">' +
        '<button class="fav-t" data-fav-open="' + it.open + '">' +
          '<b>' + it.title + '</b><small>' + it.sub + '</small>' +
        '</button>' +
        '<button class="fav-x" data-fav-del="' + it.k + '" aria-label="شيل من المحفوظات"><svg><use href="#i-heart"/></svg></button>' +
      '</div>'
    )).join('');
  }

  function toggleFav(t, id, btn) {
    const k = favKey(t, id);
    const i = favs.indexOf(k);
    if (i > -1) favs.splice(i, 1); else favs.push(k);
    LS.set('hanin.favs', favs);
    paintFavBtn(btn, isFav(t, id));
    renderFav();
    renderShelf();
    toast(i > -1 ? 'اتشالت من المحفوظات' : 'اتحفظت في المحفوظات');
  }

  /* ---------------- الحكاوي ---------------- */
  const shelfGrid = $('#story-grid');
  const shelfChips = $('#story-chips');
  let storyFilter = 'all';
  const prog = LS.get('hanin.progress', {}) || {};

  function storyPct(id) {
    const p = prog[id];
    const s = HANIN.stories.find((x) => x.id === id);
    if (!p || !s) return 0;
    return Math.max(0, Math.min(1, (p.line + 1) / s.lines.length));
  }

  if (shelfChips) {
    shelfChips.innerHTML = HANIN.storyKinds.map((k) => (
      '<button class="chip' + (k.id === 'all' ? ' is-on' : '') + '" data-kind="' + k.id + '">' + k.name + '</button>'
    )).join('');
    $$('.chip', shelfChips).forEach((c) => c.addEventListener('click', () => {
      storyFilter = c.dataset.kind;
      $$('.chip', shelfChips).forEach((x) => x.classList.toggle('is-on', x === c));
      renderShelf();
    }));
  }

  function renderShelf() {
    if (!shelfGrid) return;
    const list = HANIN.stories.filter((s) => storyFilter === 'all' || s.kind === storyFilter);
    shelfGrid.innerHTML = list.map((s) => {
      const pct = storyPct(s.id);
      let meta;
      if (isFav('story', s.id)) meta = '<span class="st-fav"><svg><use href="#i-heart"/></svg></span>';
      else if (pct > 0) meta = '<span><span class="st-dot part"></span>' + ar(Math.round(pct * 100)) + '٪</span>';
      else meta = '<span><span class="st-dot"></span>لسه ما اتقريتش</span>';
      return '<button class="story-card" data-story="' + s.id + '">' +
        '<span class="st-cover"><img src="' + s.cover + '" alt="" loading="lazy">' +
        '<span class="st-kind">' + s.kindName + '</span>' +
        '<span class="st-play" data-story-play="' + s.id + '" role="button" aria-label="شغّلي صوت الحكاية"><svg><use href="#i-play"/></svg></span></span>' +
        '<span class="st-body"><b>' + s.title + '</b><small>' + s.dek + '</small>' +
        '<span class="st-meta"><span>' + s.cast + '</span>' + meta + '</span></span>' +
      '</button>';
    }).join('');
    $$('[data-story]', shelfGrid).forEach((b) => b.addEventListener('click', () => openStory(b.dataset.story)));
  }

  /* --- ملفات الصوت: بنسأل لو الملف موجود، ولو موجود بيظهر الزر --- */
  const voiceReady = {};
  function probeVoice(src, cb) {
    if (Object.prototype.hasOwnProperty.call(voiceReady, src)) { cb(voiceReady[src]); return; }
    fetch(src, { method: 'HEAD' })
      .then((r) => { voiceReady[src] = !!r.ok; cb(voiceReady[src]); })
      .catch(() => { voiceReady[src] = false; cb(false); });
  }

  /* ---------------- قارئ الحكاية ---------------- */
  const reader = $('#reader');
  const rdScroll = $('#rd-scroll');
  const rdLines = $('#rd-lines');
  const rdFill = $('#rd-fill');
  let rdStory = null;
  let rdVoice = null, rdVoiceSrc = '';
  let resumeLock = 0;

  function storyText(s) {
    return s.title + '\n' + s.dek + '\n\n' +
      s.lines.map((l) => (l.who === 'راوي' ? '' : l.who + ': ') + l.t).join('\n\n') +
      '\n\n— من تطبيق «حنين»';
  }

  function updateFill() {
    if (!rdScroll || !rdFill || reader.hidden) return;
    const max = rdScroll.scrollHeight - rdScroll.clientHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, rdScroll.scrollTop / max)) : 0;
    rdFill.style.width = (p * 100).toFixed(1) + '%';
  }

  function openStory(id, autoplay) {
    const s = HANIN.stories.find((x) => x.id === id);
    if (!s || !reader) return;
    rdStory = s;
    $('#rd-kind').textContent = s.kindName;
    $('#rd-img').src = s.cover;
    $('#rd-img').alt = s.title;
    $('#rd-title').textContent = s.title;
    $('#rd-dek').textContent = s.dek;
    rdLines.innerHTML = s.lines.map((l, i) => {
      const cls = l.who === 'جدو' ? 'say geda' : (l.who === 'تيتا' ? 'say teta' : (l.who === 'راوي' ? '' : 'say'));
      const who = l.who === 'راوي' ? '' : '<span class="rd-who">' + l.who + '</span>';
      return '<p class="rd-line ' + cls + '" data-i="' + i + '">' + who + l.t + '</p>';
    }).join('');
    paintFavBtn($('#rd-fav'), isFav('story', s.id));
    rdFill.style.width = '0%';
    rdStop();
    rdReset();
    reader.hidden = false;
    document.body.style.overflow = 'hidden';
    rdScroll.scrollTop = 0;
    const resume = $('#rd-resume');
    const p = prog[s.id];
    if (p && p.line > 0 && p.line < s.lines.length) {
      requestAnimationFrame(() => {
        const line = rdLines.querySelector('[data-i="' + p.line + '"]');
        if (line) {
          const delta = line.getBoundingClientRect().top - rdScroll.getBoundingClientRect().top;
          rdScroll.scrollTop = rdScroll.scrollTop + delta - 14;
        }
        updateFill();
      });
      resume.textContent = 'رجّعناك مكان ما وقفتِ · السطر ' + ar(p.line + 1);
      resume.hidden = false;
      resumeLock = Date.now() + 1200;
      clearTimeout(openStory._t);
      openStory._t = setTimeout(() => { resume.hidden = true; }, 3800);
    } else {
      resume.hidden = true;
      setTimeout(updateFill, 60);
    }
    if (autoplay) setTimeout(rdToggle, 180);
  }

  function closeStory() {
    if (!rdStory) return;
    const boxTop = rdScroll.getBoundingClientRect().top;
    let idx = 0;
    $$('.rd-line', rdLines).forEach((el) => {
      if (el.getBoundingClientRect().top - boxTop <= 140) idx = +el.dataset.i;
    });
    prog[rdStory.id] = { line: idx, at: Date.now() };
    LS.set('hanin.progress', prog);
    rdStop();
    reader.hidden = true;
    document.body.style.overflow = '';
    rdStory = null;
    renderShelf();
  }

  /* ---------------- مشغّل صوت الحكاية ---------------- */
  const rdPlayBtn = $('#rd-play');
  const rdSeek = $('#rd-seek');
  const rdSeekFill = $('#rd-seek-fill');
  const rdTimeEl = $('#rd-time');
  const rdDurEl = $('#rd-dur');
  const rdLoadEl = $('#rd-load');
  const rdRetryEl = $('#rd-retry');
  let storyAudio = null, storySrc = '', rdSlowTimer = null;

  function fmtDur(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    const m = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return ar(m) + ':' + ar(String(secs).padStart(2, '0'));
  }
  function rdPaint(playing) {
    if (rdPlayBtn) {
      rdPlayBtn.innerHTML = playing
        ? '<svg><use href="#i-pause"/></svg>'
        : '<svg><use href="#i-play"/></svg>';
      rdPlayBtn.setAttribute('aria-label', playing ? 'وقف الصوت' : 'تشغيل الصوت');
    }
  }
  function rdLoading(on) {
    if (rdLoadEl) {
      rdLoadEl.textContent = 'بيحمّل الحكاية…';
      rdLoadEl.hidden = !on;
    }
    if (!on && rdSlowTimer) { clearTimeout(rdSlowTimer); rdSlowTimer = null; }
  }
  function rdReset() {
    if (rdSeekFill) rdSeekFill.style.width = '0%';
    if (rdTimeEl) rdTimeEl.textContent = '٠:٠٠';
    if (rdDurEl) rdDurEl.textContent = '٠:٠٠';
    rdLoading(false);
    if (rdRetryEl) rdRetryEl.hidden = true;
    rdPaint(false);
  }
  function rdStop() {
    if (storyAudio && !storyAudio.paused) storyAudio.pause();
    rdPaint(false);
  }
  function rdEnsure() {
    if (storyAudio) return storyAudio;
    const a = new Audio();
    a.preload = 'none';
    a.addEventListener('timeupdate', () => {
      if (rdTimeEl) rdTimeEl.textContent = fmtDur(a.currentTime);
      if (rdSeekFill && isFinite(a.duration) && a.duration > 0) {
        rdSeekFill.style.width = Math.min(100, (a.currentTime / a.duration) * 100) + '%';
      }
    });
    a.addEventListener('loadedmetadata', () => {
      if (rdDurEl) rdDurEl.textContent = fmtDur(a.duration);
    });
    a.addEventListener('waiting', () => { rdLoading(true); });
    a.addEventListener('playing', () => {
      rdLoading(false);
      if (rdRetryEl) rdRetryEl.hidden = true;
      rdPaint(true);
    });
    a.addEventListener('pause', () => rdPaint(false));
    a.addEventListener('ended', () => { rdReset(); });
    a.addEventListener('error', () => {
      rdLoading(false);
      rdPaint(false);
      if (rdRetryEl) rdRetryEl.hidden = false;
      toast('ملف الصوت مش موجود');
    });
    storyAudio = a;
    return a;
  }
  function rdToggle() {
    const s = rdStory;
    if (!s) return;
    const a = rdEnsure();
    if (storySrc !== s.voice) {
      storySrc = s.voice;
      a.src = s.voice;
      rdReset();
    }
    if (!a.paused) { a.pause(); return; }
    stop();
    stopLive();
    if (rdRetryEl) rdRetryEl.hidden = true;
    rdLoading(true);
    if (rdSlowTimer) clearTimeout(rdSlowTimer);
    rdSlowTimer = setTimeout(() => {
      if (a.paused || a.readyState < 3) {
        rdLoading(false);
        if (rdRetryEl) rdRetryEl.hidden = false;
      }
    }, 12000);
    a.volume = muted ? 0 : 1;
    const pr = a.play();
    if (pr && pr.then) {
      pr.then(() => { rdLoading(false); rdPaint(true); })
        .catch(() => { rdLoading(false); if (rdRetryEl) rdRetryEl.hidden = false; });
    }
  }
  function rdSeekTo(ev) {
    if (!storyAudio || !rdSeek) return;
    const r = rdSeek.getBoundingClientRect();
    if (!r.width) return;
    const cx = ev && typeof ev.clientX === 'number' ? ev.clientX : null;
    let x = cx === null ? 0 : cx - r.left;
    const frac = Math.min(1, Math.max(0, x / r.width));
    const fromRight = 1 - frac;
    const d = storyAudio.duration;
    if (isFinite(d) && d > 0) storyAudio.currentTime = fromRight * d;
  }

  if (reader) {
    $('#rd-close').addEventListener('click', closeStory);
    $('#rd-fav').addEventListener('click', () => {
      if (rdStory) toggleFav('story', rdStory.id, $('#rd-fav'));
    });
    rdScroll.addEventListener('scroll', () => {
      updateFill();
      const r = $('#rd-resume');
      if (r && !r.hidden && Date.now() > resumeLock) r.hidden = true;
    }, { passive: true });
    if (rdPlayBtn) rdPlayBtn.addEventListener('click', rdToggle);
    if (rdRetryEl) rdRetryEl.addEventListener('click', () => {
      rdRetryEl.hidden = true;
      const a = rdEnsure();
      if (a) { try { a.load(); } catch (e) { /* تجاهل */ } }
      rdToggle();
    });
    if (rdSeek) {
      rdSeek.addEventListener('click', (e) => rdSeekTo(e));
      rdSeek.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) rdSeekTo({ clientX: e.touches[0].clientX, offsetX: null });
      }, { passive: true });
    }
    $('#rd-save').addEventListener('click', () => {
      const s = rdStory;
      if (!s) return;
      const blob = new Blob([storyText(s)], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hanin-' + s.id + '.txt';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('الحكاية اتحفظت');
    });
    $('#rd-share').addEventListener('click', async () => {
      const s = rdStory;
      if (!s) return;
      const text = storyText(s);
      if (navigator.share) {
        try { await navigator.share({ title: s.title, text: text }); } catch (e) { /* اتلغت */ }
        return;
      }
      try { await navigator.clipboard.writeText(text); toast('الحكاية اتنسخت'); }
      catch (e) { toast('مش قادر ينسخ هنا'); }
    });
  }

  /* ---------------- حفظ الصور من العارض ---------------- */
  const lbFav = $('#lb-fav');
  const lbSave = $('#lb-save');
  if (lbFav) lbFav.addEventListener('click', () => {
    const p = HANIN.photos[lbIndex];
    if (p) toggleFav('photo', p.id, lbFav);
  });
  if (lbSave) lbSave.addEventListener('click', () => {
    const p = HANIN.photos[lbIndex];
    if (!p) return;
    const a = document.createElement('a');
    a.href = p.src;
    a.download = 'hanin-' + p.id + '.jpg';
    document.body.appendChild(a); a.click(); a.remove();
    toast('الصورة بتنزل في صور الموبايل');
  });

  /* ---------------- البحث ---------------- */
  const norm = (s) => String(s == null ? '' : s)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();

  const SEARCH = (function () {
    const out = [];
    HANIN.photos.forEach((p, i) => out.push({
      k: 'صورة', t: p.title, s: p.text,
      n: norm(p.title + ' ' + p.era + ' ' + p.text),
      run: () => { go('photos'); openLB(i); }
    }));
    HANIN.stories.forEach((s) => out.push({
      k: 'حكاية', t: s.title, s: s.dek,
      n: norm(s.title + ' ' + s.dek + ' ' + s.kindName + ' ' + s.lines.map((l) => l.t).join(' ')),
      run: () => { openStory(s.id); }
    }));
    HANIN.memories.forEach((m) => out.push({
      k: 'ذكرى', t: m.t.length > 48 ? m.t.slice(0, 48) + '…' : m.t, s: 'ذكرى اليوم',
      n: norm(m.t),
      run: () => { go('memory'); }
    }));
    HANIN.eras.forEach((e, i) => out.push({
      k: 'الزمن', t: e.name, s: e.objects.join(' · '),
      n: norm(e.name + ' ' + e.objects.join(' ') + ' ' + e.lines.join(' ')),
      run: () => { go('time'); eraIndex = i; renderEra(); }
    }));
    HANIN.stations.forEach((st) => out.push({
      k: 'راديو', t: st.name, s: st.show + ' · ' + st.desc,
      n: norm(st.name + ' ' + st.show + ' ' + st.desc),
      run: () => {
        go('radio');
        radioStarted = true;
        dialInput.value = st.freq;
        setNeedle(st.freq);
        applyFreq(st.freq);
      }
    }));
    HANIN.sounds.forEach((s) => out.push({
      k: 'صوت', t: s.name, s: s.note, n: norm(s.name + ' ' + s.note),
      run: () => { go('sounds'); }
    }));
    return out;
  })();

  const searchSheet = $('#search-sheet');
  const searchInput = $('#search-input');
  const searchRes = $('#search-res');
  let searchHits = [];

  function renderSearch(q) {
    if (!searchRes) return;
    const nq = norm(q).trim();
    if (!nq) {
      searchHits = [];
      searchRes.innerHTML = '<p class="sres-empty">اكتبي أي كلمة: كاسيت، ترعة، سطح، راديو، قطر، تيتا…</p>';
      return;
    }
    searchHits = SEARCH.filter((it) => it.n.indexOf(nq) > -1).slice(0, 40);
    if (!searchHits.length) {
      searchRes.innerHTML = '<p class="sres-empty">مفيش حاجة بالكلمة دي. جرّبي كلمة أقصر.</p>';
      return;
    }
    searchRes.innerHTML = searchHits.map((it, i) => (
      '<button class="sres" data-si="' + i + '">' +
        '<span class="sres-t"><b>' + it.t + '</b><small>' + it.s + '</small></span>' +
        '<span class="sres-k">' + it.k + '</span>' +
      '</button>'
    )).join('');
    $$('[data-si]', searchRes).forEach((b) => b.addEventListener('click', () => {
      const it = searchHits[+b.dataset.si];
      if (it) { closeSearch(); it.run(); }
    }));
  }

  function openSearch() {
    if (!searchSheet) return;
    searchSheet.hidden = false;
    document.body.style.overflow = 'hidden';
    searchInput.value = '';
    renderSearch('');
    setTimeout(() => { try { searchInput.focus(); } catch (e) { /* تليفون */ } }, 120);
  }
  function closeSearch() {
    if (!searchSheet) return;
    searchSheet.hidden = true;
    document.body.style.overflow = '';
  }
  $('#btn-search').addEventListener('click', openSearch);
  $('#search-close').addEventListener('click', closeSearch);
  searchSheet.addEventListener('click', (e) => { if (e.target === searchSheet) closeSearch(); });
  searchInput.addEventListener('input', () => renderSearch(searchInput.value));

  /* ---------------- مساحة الإعلان ---------------- */
  (function fillAd() {
    const ad = HANIN.ad;
    const list = $('#ad-list');
    if (list) {
      list.innerHTML = ad.placements.map((p) => (
        '<div class="ad-card"><span class="ad-n">' + p.n + '</span>' +
        '<span><b>' + p.t + '</b><span>' + p.d + '</span></span></div>'
      )).join('');
    }
    const num = $('#ad-num');
    if (num) num.textContent = ar(ad.phone);
    const call = $('#ad-call');
    if (call) call.href = 'tel:' + ad.phone;
    const wa = $('#ad-wa');
    if (wa) wa.href = ad.whatsapp;
  })();

  /* ---------------- برنامج الصبح ---------------- */
  const segLines = $('#segment-lines');
  const sabahPlay = $('#sabah-play');
  let segRunning = false;

  function segStep() {
    if (!segLines) return;
    segIndex++;
    if (segIndex >= HANIN.sabah.lines.length) { segIndex = HANIN.sabah.lines.length - 1; return; }
    const p = document.createElement('p');
    p.className = 'seg-line is-new';
    p.textContent = HANIN.sabah.lines[segIndex];
    $$('.seg-line', segLines).forEach((x) => x.classList.remove('is-new'));
    segLines.appendChild(p);
    while (segLines.children.length > 4) segLines.removeChild(segLines.firstElementChild);
    segLines.scrollTop = segLines.scrollHeight;
    clearTimeout(segTimer);
    if (segIndex < HANIN.sabah.lines.length - 1) segTimer = setTimeout(segStep, 5200);
  }

  function startProgramme() {
    if (segRunning) return;
    stop();
    segRunning = true;
    if (segLines) segLines.innerHTML = '';
    segIndex = -1;
    segBed.volume = muted ? 0 : 0.32;
    segStatic.volume = muted ? 0 : 0.12;
    segBed.currentTime = 0; segStatic.currentTime = 0;
    segBed.play().catch(() => {}); segStatic.play().catch(() => {});
    segStep();
    if (sabahPlay) sabahPlay.innerHTML = '<svg><use href="#i-pause"/></svg> وقفي البرنامج';
  }
  function stopProgramme() {
    if (!segRunning) return;
    segRunning = false;
    clearTimeout(segTimer);
    segBed.pause(); segStatic.pause();
    if (sabahPlay) sabahPlay.innerHTML = '<svg><use href="#i-play"/></svg> شغّلي البرنامج';
  }

  const segLaunch = $('#btn-segment');
  if (segLaunch) segLaunch.addEventListener('click', () => { go('sabah'); startProgramme(); });
  if (sabahPlay) sabahPlay.addEventListener('click', () => { if (segRunning) stopProgramme(); else startProgramme(); });
  const segNextBtn = $('#seg-next');
  if (segNextBtn) segNextBtn.addEventListener('click', () => { clearTimeout(segTimer); segStep(); });
  const segVoiceBtn = $('#seg-voice');
  if (segVoiceBtn) segVoiceBtn.hidden = false;
  if (segVoiceBtn) {
    segVoiceBtn.addEventListener('click', () => {
      const v = el(HANIN.sabah.voice);
      v.loop = false;
      segBed.pause(); segStatic.pause();
      v.currentTime = 0;
      v.volume = muted ? 0 : 1;
      v.play().catch(() => {});
      v.onended = () => { if (segRunning) { segBed.play().catch(() => {}); segStatic.play().catch(() => {}); } };
    });
  }

  /* ---------------- البث المباشر ---------------- */
  const liveList = $('#live-list');
  let liveEl = null, liveId = null;

  function renderLive() {
    if (!liveList) return;
    liveList.innerHTML = HANIN.live.map((st) => (
      '<button class="live-row' + (st.id === liveId ? ' is-on' : '') + '" data-live="' + st.id + '">' +
        '<span class="live-f num">' + st.freq + '</span>' +
        '<span class="live-t"><b>' + st.name + '</b><small>' + st.city + ' · ' + st.note + '</small></span>' +
        '<span class="live-b">' + (st.id === liveId ? '<span class="live-on">على الهوا</span>' : '<svg><use href="#i-play"/></svg>') + '</span>' +
      '</button>'
    )).join('');
    $$('[data-live]', liveList).forEach((b) => b.addEventListener('click', () => toggleLive(b.dataset.live)));
  }

  function stopLive() {
    if (liveEl) { try { liveEl.pause(); } catch (e) {} liveEl.onerror = null; liveEl.src = ''; }
    liveEl = null;
    liveId = null;
    renderLive();
  }

  function toggleLive(id) {
    if (liveId === id) { stopLive(); return; }
    const st = HANIN.live.find((x) => x.id === id);
    if (!st) return;
    stop();
    stopProgramme();
    stopVoice();
    if (!liveEl) { liveEl = new Audio(); liveEl.preload = 'none'; }
    liveId = id;
    renderLive();
    const fail = () => { toast('البث مش راضي يفتح — جرّبي محطة تانية'); liveId = null; renderLive(); };
    liveEl.onerror = fail;
    liveEl.src = st.src;
    liveEl.volume = muted ? 0 : 0.95;
    liveEl.play().then(() => toast('على الهوا: ' + st.name)).catch(fail);
  }

  /* ---------------- الإعدادات ---------------- */
  const SIZE_KEY = 'hanin.size';
  function setSize(v) {
    document.documentElement.setAttribute('data-size', v);
    LS.set(SIZE_KEY, v);
    $$('#set-size .seg-btn').forEach((b) => b.classList.toggle('is-on', b.dataset.size === v));
  }
  setSize(LS.get(SIZE_KEY, 'm'));
  $$('#set-size .seg-btn').forEach((b) => b.addEventListener('click', () => setSize(b.dataset.size)));

  const soundSwitch = $('#set-sound');
  function paintSound() {
    if (!soundSwitch) return;
    soundSwitch.setAttribute('aria-pressed', muted ? 'false' : 'true');
    soundSwitch.classList.toggle('is-on', !muted);
  }
  paintSound();
  if (soundSwitch) {
    soundSwitch.addEventListener('click', () => {
      muteBtn.click();
      paintSound();
    });
  }

  const nightSwitch = $('#set-night');
  if (nightSwitch) nightSwitch.addEventListener('click', () => setNight(LS.get('hanin.night', false) !== true));
  const calmSwitch = $('#set-calm');
  if (calmSwitch) calmSwitch.addEventListener('click', () => setCalm(LS.get('hanin.calm', false) !== true));

  const OFFLINE_LIST = (function () {
    const out = ['index.html', 'manifest.webmanifest', 'assets/css/app.css', 'assets/fonts/fonts.css',
      'assets/js/data.js', 'assets/js/stories.js', 'assets/js/app.js'];
    HANIN.photos.forEach((p) => out.push(p.src));
    ['rain', 'birds', 'countryside', 'train', 'market', 'kettle', 'cassette', 'static',
      'track-1', 'track-2', 'track-3', 'track-4', 'track-5', 'track-6'].forEach((n) => out.push('assets/audio/' + n + '.mp3'));
    HANIN.stories.forEach((st) => out.push(st.voice));
    out.push(HANIN.sabah.voice);
    return out;
  })();

  async function downloadAll() {
    const btn = $('#set-offline');
    const st = $('#set-offline-state');
    if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) {
      toast('افتحي التطبيق من الرابط الأول، وبعدها نزّلي');
      return;
    }
    if (btn) btn.disabled = true;
    let done = 0, failed = 0;
    for (let i = 0; i < OFFLINE_LIST.length; i++) {
      try {
        const r = await fetch(OFFLINE_LIST[i], { cache: 'reload' });
        if (r && r.ok) done++; else failed++;
      } catch (e) { failed++; }
      if (st) st.textContent = 'بننزّل… ' + ar(Math.round(((done + failed) / OFFLINE_LIST.length) * 100)) + '٪';
    }
    if (btn) btn.disabled = false;
    LS.set('hanin.offline', { at: Date.now(), done: done });
    if (st) {
      st.textContent = failed
        ? 'اتنزّل ' + ar(done) + ' ملف. فيه ' + ar(failed) + ' ملف صوت لسه مش موجود في التطبيق.'
        : 'اتنزّل ' + ar(done) + ' ملف. التطبيق شغال من غير نت.';
    }
    toast('خلصنا التنزيل');
  }
  const offBtn = $('#set-offline');
  if (offBtn) offBtn.addEventListener('click', downloadAll);
  const offState = $('#set-offline-state');
  if (offState) {
    const prev = LS.get('hanin.offline', null);
    if (prev && prev.at) offState.textContent = 'آخر تنزيل: ' + ar(prev.done) + ' ملف. تقدري تنزّلي تاني.';
  }

  const resetProg = $('#set-reset-progress');
  if (resetProg) resetProg.addEventListener('click', () => {
    Object.keys(prog).forEach((k) => { delete prog[k]; });
    LS.set('hanin.progress', prog);
    renderShelf();
    toast('تقدّم الحكاوي اتصفّر');
  });
  const clearFavs = $('#set-clear-favs');
  if (clearFavs) clearFavs.addEventListener('click', () => {
    favs = [];
    LS.set('hanin.favs', favs);
    renderFav();
    renderShelf();
    paintFavBtn($('#rd-fav'), false);
    toast('المفضلة اتمسحت');
  });
  const aboutBtn = $('#set-about');
  if (aboutBtn) aboutBtn.addEventListener('click', () => {
    const sh = $('#sheet');
    if (sh) { sh.hidden = false; document.body.style.overflow = 'hidden'; }
  });

  /* ---------------- التنقل العام والمحفوظات ---------------- */
  document.addEventListener('click', (e) => {
    if (!e.target || !e.target.closest) return;
    const playBtn = e.target.closest('[data-story-play]');
    if (playBtn) {
      e.preventDefault();
      e.stopPropagation();
      openStory(playBtn.dataset.storyPlay, true);
      return;
    }
    const goBtn = e.target.closest('[data-go]');
    if (goBtn) { go(goBtn.dataset.go); return; }
    const del = e.target.closest('[data-fav-del]');
    if (del) {
      const parts = del.dataset.favDel.split(':');
      toggleFav(parts[0], parts[1], null);
      return;
    }
    const open = e.target.closest('[data-fav-open]');
    if (open) {
      const parts = open.dataset.favOpen.split(':');
      if (parts[0] === 'story') openStory(parts[1]);
      else {
        const i = HANIN.photos.findIndex((x) => x.id === parts[1]);
        if (i > -1) { go('photos'); openLB(i); }
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (reader && !reader.hidden) { closeStory(); return; }
    if (searchSheet && !searchSheet.hidden) closeSearch();
  });

  renderFav();
  renderShelf();
  renderLive();
  window.__hanin.openStory = openStory;
  window.__hanin.setNight = setNight;
  window.__hanin.toggleFav = toggleFav;
  window.__hanin.search = renderSearch;

  /* ------------------------------------------------ روابط الأقسام */
  const HASH_OK = ['home', 'photos', 'radio', 'sounds', 'tape', 'time', 'memory', 'stories', 'sabah', 'ad', 'fav', 'settings'];
  const startView = (location.hash || '').replace('#', '');
  if (HASH_OK.indexOf(startView) > -1) go(startView);
  window.addEventListener('hashchange', () => {
    const v = (location.hash || '').replace('#', '');
    if (HASH_OK.indexOf(v) > -1) go(v);
  });
})();
