/* =========================================================
   music.js — Music Room (فضای داخلی Dodge Challenger)
   پخش واقعی فایل‌ها + ذخیره در IndexedDB + Playlist
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa, fmtTime, toast } = NW.ui;

  /* ---------------- خواندن تگ ID3 (نام، خواننده، کاور) ---------------- */
  async function readID3(file) {
    const out = {};
    try {
      const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
      if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return out; // "ID3"
      const ver = head[3];
      const size = (head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9];
      const buf = new Uint8Array(await file.slice(10, 10 + Math.min(size, 8 * 1024 * 1024)).arrayBuffer());
      let p = 0;
      const decode = (bytes, enc) => {
        try {
          if (enc === 0) return new TextDecoder('latin1').decode(bytes);
          if (enc === 1) return new TextDecoder('utf-16').decode(bytes);
          if (enc === 2) return new TextDecoder('utf-16be').decode(bytes);
          return new TextDecoder('utf-8').decode(bytes);
        } catch (e) { return ''; }
      };
      const clean = s => s.replace(/\u0000/g, '').trim();
      while (p + 10 < buf.length) {
        const id = String.fromCharCode(buf[p], buf[p + 1], buf[p + 2], buf[p + 3]);
        if (!/^[A-Z0-9]{4}$/.test(id)) break;
        const fs = ver === 4 ? (buf[p + 4] << 21) | (buf[p + 5] << 14) | (buf[p + 6] << 7) | buf[p + 7]
          : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
        const data = buf.subarray(p + 10, p + 10 + fs);
        if (id === 'TIT2') out.title = clean(decode(data.subarray(1), data[0]));
        else if (id === 'TPE1') out.artist = clean(decode(data.subarray(1), data[0]));
        else if (id === 'APIC' && !out.cover) {
          const enc = data[0]; let i = 1;
          let mime = ''; while (i < data.length && data[i] !== 0) mime += String.fromCharCode(data[i++]); i++;
          i++; // نوع تصویر
          if (enc === 1 || enc === 2) { while (i + 1 < data.length && !(data[i] === 0 && data[i + 1] === 0)) i += 2; i += 2; }
          else { while (i < data.length && data[i] !== 0) i++; i++; }
          const img = data.subarray(i);
          if (img.length > 100) out.cover = await NW.blobToDataURL(new Blob([img], { type: mime || 'image/jpeg' }));
        }
        if (fs <= 0) break;
        p += 10 + fs;
      }
    } catch (e) { console.warn('ID3', e); }
    return out;
  }
  function getDuration(blob) {
    return new Promise(res => {
      const a = new Audio(); const u = URL.createObjectURL(blob);
      const done = d => { URL.revokeObjectURL(u); res(isFinite(d) ? d : 0); };
      a.preload = 'metadata'; a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(0);
      setTimeout(() => done(0), 8000);
      a.src = u;
    });
  }

  /* ---------------- پخش‌کننده (Singleton؛ با رفتن به صفحات دیگر قطع نمی‌شود) ---------------- */
  const saved = NW.local.get('music_state', {});
  const player = {
    audio: new Audio(),
    queue: [], index: -1, listId: saved.listId || 'all',
    shuffle: !!saved.shuffle, repeat: saved.repeat || 'off', volume: saved.volume ?? 0.8,
    history: [], url: null, ctx: null, analyser: null,
    get current() { return this.queue[this.index] || null; },
    emit() { document.dispatchEvent(new CustomEvent('nw:player')); },
    persist() { NW.local.set('music_state', { listId: this.listId, shuffle: this.shuffle, repeat: this.repeat, volume: this.volume }); },
    async songsOf(listId) {
      const songs = (await NW.db.all('songs')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      if (listId === 'all') return songs;
      const pl = await NW.db.get('playlists', listId);
      if (!pl) return songs;
      const map = new Map(songs.map(s => [s.id, s]));
      return pl.songIds.map(id => map.get(id)).filter(Boolean);
    },
    async reload(keepCurrent = true) {
      const curId = this.current && this.current.id;
      this.queue = await this.songsOf(this.listId);
      if (keepCurrent && curId) this.index = this.queue.findIndex(s => s.id === curId);
      if (this.index >= this.queue.length) this.index = this.queue.length - 1;
      this.emit();
    },
    initAudioGraph() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        const src = this.ctx.createMediaElementSource(this.audio);
        this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 128; this.analyser.smoothingTimeConstant = .8;
        src.connect(this.analyser); this.analyser.connect(this.ctx.destination);
      } catch (e) { console.warn('WebAudio not available', e); }
    },
    async play(i) {
      if (!this.queue.length) return;
      if (i === undefined) i = this.index < 0 ? 0 : this.index;
      const song = this.queue[i]; if (!song) return;
      this.initAudioGraph();
      if (this.index !== i || !this.audio.src) {
        if (this.index >= 0 && this.index !== i) this.history.push(this.index);
        this.index = i;
        if (this.url) URL.revokeObjectURL(this.url);
        this.url = URL.createObjectURL(song.blob);
        this.audio.src = this.url;
      }
      this.audio.volume = this.volume;
      try { await this.audio.play(); } catch (e) {
        if (e.name !== 'AbortError') toast('این فایل پخش نشد؛ شاید فرمتش توسط مرورگر پشتیبانی نمی‌شود.', 'error');
      }
      this.mediaSession();
      this.emit();
    },
    pause() { this.audio.pause(); this.emit(); },
    toggle() { if (this.audio.paused) this.play(); else this.pause(); },
    next(auto = false) {
      if (!this.queue.length) return;
      if (auto && this.repeat === 'one') { this.audio.currentTime = 0; this.play(this.index); return; }
      let n;
      if (this.shuffle && this.queue.length > 1) { do { n = Math.floor(Math.random() * this.queue.length); } while (n === this.index); }
      else n = this.index + 1;
      if (n >= this.queue.length) {
        if (auto && this.repeat === 'off') { this.audio.currentTime = 0; this.pause(); return; }
        n = 0;
      }
      this.play(n);
    },
    prev() {
      if (!this.queue.length) return;
      if (this.audio.currentTime > 3) { this.audio.currentTime = 0; return; }
      let n = this.shuffle && this.history.length ? this.history.pop() : this.index - 1;
      if (n < 0) n = this.queue.length - 1;
      this.index = -1; // تا در تاریخچه دوباره ثبت نشود
      this.play(n);
    },
    seek(t) { if (isFinite(t)) this.audio.currentTime = t; },
    setVolume(v) { this.volume = v; this.audio.volume = v; this.persist(); this.emit(); },
    stop() { this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.index = -1; this.emit(); },
    mediaSession() {
      if (!('mediaSession' in navigator) || !this.current) return;
      const s = this.current;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: s.artist || 'NASIM FM', album: 'NASIM WORLD', artwork: s.cover ? [{ src: s.cover, sizes: '512x512' }] : [] });
        navigator.mediaSession.setActionHandler('play', () => this.play());
        navigator.mediaSession.setActionHandler('pause', () => this.pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
        navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
      } catch (e) { /* */ }
    }
  };
  player.audio.preload = 'auto';
  player.audio.addEventListener('ended', () => player.next(true));
  ['play', 'pause'].forEach(ev => player.audio.addEventListener(ev, () => player.emit()));
  player.audio.addEventListener('error', () => { if (player.audio.getAttribute('src')) toast('خطا در پخش آهنگ 💔', 'error'); });
  NW.player = player;

  /* ---------------- مینی‌پلیر (وقتی خارج از اتاق موسیقی هستی) ---------------- */
  const mini = el('div', { class: 'mini-player', hidden: true },
    el('button', { class: 'mini-btn', 'aria-label': 'پخش/توقف', onclick: () => player.toggle() }, '▶'),
    el('a', { href: '#/music', class: 'mini-name' }, ''),
    el('button', { class: 'mini-btn', 'aria-label': 'بعدی', onclick: () => player.next() }, '⏭'));
  document.body.appendChild(mini);
  function updateMini() {
    const show = player.current && !player.audio.paused && document.body.dataset.view !== 'music';
    const showPaused = player.current && player.audio.paused && player.audio.currentTime > 0 && document.body.dataset.view !== 'music';
    mini.hidden = !(show || showPaused);
    mini.querySelector('.mini-btn').textContent = player.audio.paused ? '▶' : '⏸';
    mini.querySelector('.mini-name').textContent = player.current ? '🎵 ' + player.current.name : '';
  }
  document.addEventListener('nw:player', updateMini);
  addEventListener('hashchange', () => setTimeout(updateMini, 50));

  /* ---------------- افزودن آهنگ ---------------- */
  async function addFiles(files, onProgress) {
    let added = 0;
    const existing = await NW.db.all('songs');
    let order = existing.reduce((m, s) => Math.max(m, s.order ?? 0), 0);
    for (const f of files) {
      if (!f.type.startsWith('audio/') && !/\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|webm)$/i.test(f.name)) { toast(`«${f.name}» فایل صوتی نیست`, 'warn'); continue; }
      onProgress && onProgress(`در حال افزودن «${f.name}»…`);
      const tag = await readID3(f);
      const duration = await getDuration(f);
      const song = {
        id: NW.uid(), name: tag.title || f.name.replace(/\.[^.]+$/, ''), artist: tag.artist || '', cover: tag.cover || null,
        blob: f, type: f.type, size: f.size, duration, addedAt: Date.now(), order: ++order
      };
      try { await NW.db.put('songs', song); added++; } catch (e) { toast('ذخیره «' + f.name + '» ممکن نشد (فضای مرورگر؟)', 'error'); }
    }
    if (added) { NW.ach.unlock('first_song'); }
    return added;
  }

  /* ---------------- صفحه اتاق موسیقی: Night Drive ---------------- */
  let cleanup = [];
  const PRESETS = 6;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, ...kids) {
    const n = document.createElementNS(SVGNS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    kids.forEach(k => k && n.appendChild(k));
    return n;
  }
  /** گیج آنالوگ با SVG (مثل گیج‌های دوقلوی چلنجر) */
  function makeGauge(label, max, step, redFrom, unit) {
    const g = svg('svg', { viewBox: '0 0 200 200', class: 'gsvg', 'aria-hidden': 'true' });
    const A0 = -225, A1 = 45; // درجه
    const pt = (deg, r) => { const a = deg * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
    const arc = (d0, d1, r) => { const [x0, y0] = pt(d0, r), [x1, y1] = pt(d1, r); return `M${x0} ${y0} A${r} ${r} 0 ${d1 - d0 > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
    g.appendChild(svg('circle', { cx: 100, cy: 100, r: 96, class: 'g-bezel' }));
    g.appendChild(svg('circle', { cx: 100, cy: 100, r: 88, class: 'g-face' }));
    g.appendChild(svg('path', { d: arc(A0, A1, 78), class: 'g-track' }));
    if (redFrom != null) g.appendChild(svg('path', { d: arc(A0 + (A1 - A0) * redFrom / max, A1, 78), class: 'g-red' }));
    const glow = svg('path', { d: arc(A0, A1, 78), class: 'g-glow', pathLength: 100 });
    g.appendChild(glow);
    for (let v = 0; v <= max; v += step / 2) {
      const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
      const d = A0 + (A1 - A0) * v / max;
      const [x0, y0] = pt(d, major ? 66 : 70), [x1, y1] = pt(d, 76);
      g.appendChild(svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: major ? 'g-tick major' : 'g-tick' }));
      if (major) { const [tx, ty] = pt(d, 54); const t = svg('text', { x: tx, y: ty + 4, class: 'g-num' }); t.textContent = v; g.appendChild(t); }
    }
    const lt = svg('text', { x: 100, y: 138, class: 'g-label' }); lt.textContent = label; g.appendChild(lt);
    const ut = svg('text', { x: 100, y: 152, class: 'g-unit' }); ut.textContent = unit; g.appendChild(ut);
    const needle = svg('g', { class: 'g-needle' },
      svg('path', { d: 'M97 104 L100 30 L103 104 Z', class: 'g-needle-p' }));
    g.appendChild(needle);
    g.appendChild(svg('circle', { cx: 100, cy: 100, r: 9, class: 'g-cap' }));
    return {
      node: el('div', { class: 'gauge2' }, g),
      set(v) { // v بین ۰ و ۱
        v = Math.max(0, Math.min(1, v));
        needle.setAttribute('transform', `rotate(${(A1 - A0) * v - 135} 100 100)`);
        glow.style.strokeDashoffset = String(100 - v * 100);
      }
    };
  }

  NW.views = NW.views || {};
  NW.views.music = {
    title: 'اتاق موسیقی',
    async render(root) {
      await player.reload();
      let engineOn = sessionStorage.getItem('nw_engine') === '1';

      /* ---- شیشه جلو: جاده نئونی شب ---- */
      const scene = el('canvas', { class: 'drive-scene', 'aria-hidden': 'true' });
      const clockEl = el('span', { class: 'hud-clock' }, '--:--');
      const modeEl = el('span', { class: 'hud-mode' }, '');
      const hud = el('div', { class: 'hud' },
        el('span', { class: 'hud-st' }, el('b', null, 'NASIM FM'), el('i', { class: 'en' }, '101.4')), modeEl, clockEl);

      /* ---- گیج‌ها ---- */
      const tach = makeGauge('RPM', 8, 1, 6.5, 'x1000');
      const speedo = makeGauge('MPH', 160, 20, null, '');

      /* ---- صفحه مولتی‌مدیا ---- */
      const art = el('div', { class: 'hu-art' });
      const titleEl = el('div', { class: 'hu-title' }, '—');
      const artistEl = el('div', { class: 'hu-artist' }, '');
      const countEl = el('div', { class: 'hu-count' }, '');
      const timeCur = el('span', null, '0:00'), timeDur = el('span', null, '0:00');
      const seek = el('input', { type: 'range', class: 'seek', min: 0, max: 100, step: 0.1, value: 0, 'aria-label': 'نوار پیشرفت' });
      seek.oninput = () => { if (player.audio.duration) player.seek(seek.value / 100 * player.audio.duration); };
      const spec = el('canvas', { class: 'hu-spec', 'aria-hidden': 'true' });
      const playBtn = el('button', { class: 'hb hb-play', 'aria-label': 'پخش / توقف', onclick: () => { if (!engineOn) startEngine(); if (!player.queue.length) { picker.click(); return; } player.toggle(); } }, '▶');
      const shuffleBtn = el('button', { class: 'hb hb-s', title: 'Shuffle', 'aria-label': 'پخش تصادفی', onclick: () => { player.shuffle = !player.shuffle; player.persist(); player.emit(); } }, '🔀');
      const repeatBtn = el('button', { class: 'hb hb-s', title: 'Repeat', 'aria-label': 'تکرار', onclick: () => { player.repeat = { off: 'all', all: 'one', one: 'off' }[player.repeat]; player.persist(); player.emit(); } }, '🔁');
      const presets = el('div', { class: 'presets' });
      for (let i = 0; i < PRESETS; i++) {
        presets.appendChild(el('button', { class: 'preset', 'aria-label': 'ایستگاه ' + (i + 1), onclick: () => { if (player.queue[i]) { if (!engineOn) startEngine(); player.play(i); } } },
          el('b', { class: 'en' }, String(i + 1)), el('small', null, '')));
      }
      const headUnit = el('div', { class: 'head-unit' },
        el('div', { class: 'hu-boot' }, el('span', { class: 'hu-logo en' }, 'CHALLENGER'), el('span', { class: 'hu-sub en' }, 'NASIM EDITION 💜')),
        el('div', { class: 'hu-ui' },
          el('div', { class: 'hu-main' }, art,
            el('div', { class: 'hu-info' }, countEl, titleEl, artistEl,
              el('div', { class: 'hu-time en' }, timeCur, seek, timeDur))),
          spec,
          el('div', { class: 'hu-ctrls' }, shuffleBtn,
            el('button', { class: 'hb', 'aria-label': 'آهنگ قبلی', onclick: () => player.prev() }, '⏮'),
            playBtn,
            el('button', { class: 'hb', 'aria-label': 'آهنگ بعدی', onclick: () => player.next() }, '⏭'),
            repeatBtn),
          presets));

      /* ---- ولوم چرخشی ---- */
      const knobCap = el('div', { class: 'knob-cap' }, el('i'));
      const volTxt = el('span', { class: 'knob-val en' }, '');
      const knob = el('div', { class: 'knob', role: 'slider', tabindex: 0, 'aria-label': 'صدا', 'aria-valuemin': 0, 'aria-valuemax': 100 }, knobCap);
      function setVol(v) {
        v = Math.max(0, Math.min(1, Math.round(v * 100) / 100));
        player.setVolume(v);
        knobCap.style.transform = `rotate(${-135 + v * 270}deg)`;
        knob.setAttribute('aria-valuenow', Math.round(v * 100));
        volTxt.textContent = 'VOL ' + Math.round(v * 100);
      }
      setVol(player.volume);
      let dragY = null, dragV = 0;
      knob.addEventListener('pointerdown', e => { dragY = e.clientY; dragV = player.volume; knob.setPointerCapture(e.pointerId); });
      knob.addEventListener('pointermove', e => { if (dragY !== null) setVol(dragV + (dragY - e.clientY) / 160); });
      knob.addEventListener('pointerup', () => { dragY = null; });
      knob.addEventListener('wheel', e => { e.preventDefault(); setVol(player.volume - Math.sign(e.deltaY) * 0.05); }, { passive: false });
      knob.addEventListener('keydown', e => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setVol(player.volume + 0.05); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setVol(player.volume - 0.05); }
      });

      const engineBtn = el('button', { class: 'engine2', 'aria-label': 'روشن / خاموش کردن موتور', onclick: () => engineOn ? stopEngine() : startEngine() },
        el('span', { class: 'en' }, 'ENGINE'), el('strong', { class: 'en' }, 'START'), el('span', { class: 'en' }, 'STOP'));

      const ambient = el('div', { class: 'ambient2', 'aria-hidden': 'true' });
      const drive = el('section', { class: 'drive' + (engineOn ? ' on' : '') },
        el('div', { class: 'windshield2' }, scene, hud),
        el('div', { class: 'dash2' },
          ambient,
          el('div', { class: 'dash-lip' }),
          el('div', { class: 'dash-grid' },
            el('div', { class: 'cluster2' }, tach.node, el('div', { class: 'cluster-mid en' }, el('b', null, 'SRT'), el('small', null, 'HELLCAT')), speedo.node),
            headUnit,
            el('div', { class: 'dash-side' },
              el('div', { class: 'knob-wrap' }, knob, volTxt),
              engineBtn))));

      /* ---- پنل Playlist ---- */
      const picker = el('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.ogg,.wav,.flac,.aac,.opus', multiple: true, hidden: true });
      const status = el('div', { class: 'muted pl-status' });
      picker.onchange = async () => {
        if (!picker.files.length) return;
        const files = Array.from(picker.files); picker.value = '';
        const n = await addFiles(files, t => status.textContent = t);
        status.textContent = '';
        if (n) {
          if (player.listId !== 'all') {
            const pl = await NW.db.get('playlists', player.listId);
            const all = await NW.db.all('songs');
            const newOnes = all.sort((a, b) => b.addedAt - a.addedAt).slice(0, n).map(s => s.id);
            if (pl) { pl.songIds.push(...newOnes.reverse()); await NW.db.put('playlists', pl); }
          }
          toast(`${fa(n)} آهنگ اضافه شد 🎶`, 'success');
          await player.reload(); renderList();
        }
      };
      const listSel = el('select', { class: 'input pl-select', 'aria-label': 'انتخاب Playlist' });
      const listBox = el('ol', { class: 'pl-list' });
      const sortSel = el('select', { class: 'input pl-sort', 'aria-label': 'مرتب‌سازی' },
        el('option', { value: '' }, 'مرتب‌سازی…'), el('option', { value: 'name' }, 'بر اساس نام'), el('option', { value: 'new' }, 'جدیدترین'), el('option', { value: 'old' }, 'قدیمی‌ترین'), el('option', { value: 'dur' }, 'مدت‌زمان'));
      sortSel.onchange = async () => {
        const k = sortSel.value; sortSel.value = ''; if (!k) return;
        const cmp = { name: (a, b) => a.name.localeCompare(b.name, 'fa'), new: (a, b) => b.addedAt - a.addedAt, old: (a, b) => a.addedAt - b.addedAt, dur: (a, b) => a.duration - b.duration }[k];
        await saveOrder(player.queue.slice().sort(cmp));
      };
      async function saveOrder(arr) {
        if (player.listId === 'all') { for (let i = 0; i < arr.length; i++) { arr[i].order = i + 1; await NW.db.put('songs', arr[i]); } }
        else { const pl = await NW.db.get('playlists', player.listId); pl.songIds = arr.map(s => s.id); await NW.db.put('playlists', pl); }
        await player.reload(); renderList();
      }
      async function fillLists() {
        const pls = await NW.db.all('playlists');
        listSel.innerHTML = '';
        listSel.appendChild(el('option', { value: 'all' }, '🎵 همه آهنگ‌ها'));
        pls.sort((a, b) => a.createdAt - b.createdAt).forEach(p => listSel.appendChild(el('option', { value: p.id }, '💿 ' + p.name)));
        if (![...listSel.options].some(o => o.value === player.listId)) player.listId = 'all';
        listSel.value = player.listId;
        plActions.hidden = player.listId === 'all';
      }
      listSel.onchange = async () => { player.listId = listSel.value; player.persist(); player.index = -1; await player.reload(false); plActions.hidden = player.listId === 'all'; renderList(); };

      const plActions = el('div', { class: 'row' },
        el('button', { class: 'btn btn-ghost btn-sm', onclick: renamePl }, '✏️ تغییر نام'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: deletePl }, '🗑️ حذف Playlist'));
      async function newPl() {
        const name = await ask('اسم Playlist جدید', 'مثلاً: آهنگ‌های جاده 🚗');
        if (!name) return;
        const pl = { id: NW.uid(), name, songIds: [], createdAt: Date.now() };
        await NW.db.put('playlists', pl);
        player.listId = pl.id; player.persist(); await player.reload(false); await fillLists(); renderList();
        toast('Playlist ساخته شد. حالا از «همه آهنگ‌ها» با دکمه ➕ آهنگ اضافه کن.', 'success', 5000);
      }
      async function renamePl() {
        const pl = await NW.db.get('playlists', player.listId); if (!pl) return;
        const name = await ask('اسم جدید Playlist', '', pl.name); if (!name) return;
        pl.name = name; await NW.db.put('playlists', pl); await fillLists();
      }
      async function deletePl() {
        const pl = await NW.db.get('playlists', player.listId); if (!pl) return;
        if (!await NW.ui.confirm(`Playlist «${pl.name}» حذف شود؟ (خود آهنگ‌ها حذف نمی‌شوند)`, { danger: true, okText: 'حذف' })) return;
        await NW.db.del('playlists', pl.id); player.listId = 'all'; player.persist(); await player.reload(false); await fillLists(); renderList();
      }
      function ask(title, placeholder, value = '') {
        return new Promise(res => {
          const inp = el('input', { class: 'input', placeholder, value, maxlength: 60 });
          const f = el('form', { onsubmit: e => { e.preventDefault(); m.close(inp.value.trim()); } }, inp,
            el('div', { class: 'row-end' }, el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close('') }, 'انصراف'), el('button', { class: 'btn btn-primary' }, 'ذخیره')));
          const m = NW.ui.modal(f, { title, class: 'modal-sm', onClose: v => res(v || '') });
        });
      }
      async function addToPlaylist(song) {
        const pls = await NW.db.all('playlists');
        if (!pls.length) { toast('اول یه Playlist بساز 💿', 'warn'); return; }
        const box = el('div', { class: 'pl-pick' });
        pls.forEach(p => box.appendChild(el('button', {
          class: 'btn btn-soft', onclick: async () => {
            if (!p.songIds.includes(song.id)) { p.songIds.push(song.id); await NW.db.put('playlists', p); toast(`به «${p.name}» اضافه شد`, 'success'); }
            else toast('این آهنگ از قبل تو این Playlist هست', 'info');
            m.close();
          }
        }, '💿 ' + p.name)));
        const m = NW.ui.modal(box, { title: 'افزودن به Playlist', class: 'modal-sm' });
      }

      let dragFrom = null;
      function renderList() {
        listBox.innerHTML = '';
        if (!player.queue.length) {
          listBox.appendChild(el('li', { class: 'pl-empty' }, player.listId === 'all' ? 'هنوز آهنگی اضافه نشده. دکمه «افزودن آهنگ» رو بزن 🎶' : 'این Playlist خالیه. از «همه آهنگ‌ها» با ➕ آهنگ اضافه کن.'));
          return;
        }
        player.queue.forEach((s, i) => {
          const active = player.index === i;
          const li = el('li', { class: `pl-item ${active ? 'active' : ''}`, draggable: 'true', dataset: { i } },
            el('span', { class: 'pl-drag', title: 'بکش برای جابه‌جایی' }, '⋮⋮'),
            s.cover ? el('img', { class: 'pl-cover', src: s.cover, alt: '' }) : el('span', { class: 'pl-cover ph' }, active && !player.audio.paused ? '🔊' : '🎵'),
            el('button', { class: 'pl-name', onclick: () => player.play(i) }, el('strong', null, s.name), s.artist ? el('small', null, s.artist) : null),
            el('span', { class: 'pl-dur' }, fmtTime(s.duration)),
            el('span', { class: 'pl-acts' },
              el('button', { class: 'mini', title: 'بالا', 'aria-label': 'انتقال به بالا', onclick: () => move(i, -1) }, '▲'),
              el('button', { class: 'mini', title: 'پایین', 'aria-label': 'انتقال به پایین', onclick: () => move(i, 1) }, '▼'),
              player.listId === 'all' ? el('button', { class: 'mini', title: 'افزودن به Playlist', onclick: () => addToPlaylist(s) }, '➕') : null,
              el('button', { class: 'mini danger', title: player.listId === 'all' ? 'حذف آهنگ' : 'حذف از Playlist', onclick: () => removeSong(s, i) }, '✕')));
          li.addEventListener('dragstart', e => { dragFrom = i; li.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(i)); } catch (x) { /* */ } });
          li.addEventListener('dragend', () => li.classList.remove('dragging'));
          li.addEventListener('dragover', e => { e.preventDefault(); li.classList.add('over'); });
          li.addEventListener('dragleave', () => li.classList.remove('over'));
          li.addEventListener('drop', e => { e.preventDefault(); li.classList.remove('over'); if (dragFrom !== null && dragFrom !== i) reorder(dragFrom, i); dragFrom = null; });
          listBox.appendChild(li);
        });
      }
      async function reorder(from, to) {
        const arr = player.queue.slice(); const [x] = arr.splice(from, 1); arr.splice(to, 0, x);
        await saveOrder(arr);
      }
      function move(i, d) { const j = i + d; if (j < 0 || j >= player.queue.length) return; reorder(i, j); }
      async function removeSong(s, i) {
        if (player.listId === 'all') {
          if (!await NW.ui.confirm(`آهنگ «${s.name}» برای همیشه حذف شود؟`, { danger: true, okText: 'حذف' })) return;
          if (player.index === i) player.stop();
          await NW.db.del('songs', s.id);
          for (const p of await NW.db.all('playlists')) { if (p.songIds.includes(s.id)) { p.songIds = p.songIds.filter(x => x !== s.id); await NW.db.put('playlists', p); } }
        } else {
          const pl = await NW.db.get('playlists', player.listId);
          pl.songIds = pl.songIds.filter(x => x !== s.id); await NW.db.put('playlists', pl);
        }
        await player.reload(); renderList();
        toast('حذف شد', 'info');
      }

      const panel = el('aside', { class: 'pl-panel' },
        el('div', { class: 'pl-head' }, el('h2', null, '🎶 Playlist'),
          el('button', { class: 'btn btn-primary btn-sm', onclick: () => picker.click() }, '➕ افزودن آهنگ'),
          el('button', { class: 'btn btn-lilac btn-sm', onclick: newPl }, '💿 Playlist جدید')),
        el('div', { class: 'row' }, listSel, sortSel), plActions, status, listBox, picker,
        el('p', { class: 'small-note' }, 'آهنگ‌ها در حافظه همین مرورگر ذخیره می‌شوند و بعد از Refresh هم می‌مانند. شش آهنگ اول، دکمه‌های حافظه رادیو (۱ تا ۶) هستند.'));

      root.appendChild(el('div', { class: 'music-head' },
        el('h1', null, '🚗 اتاق موسیقی'),
        el('p', null, 'سوار چلنجر شو، استارت بزن و بزن بریم 💜')));
      root.appendChild(el('div', { class: 'music-layout2' }, drive, panel));

      await fillLists(); renderList();

      /* ---- موتور ---- */
      let sweepT = 0;
      function startEngine() {
        if (engineOn) return;
        engineOn = true; drive.classList.add('on'); drive.classList.remove('starting'); void drive.offsetWidth; drive.classList.add('starting');
        sessionStorage.setItem('nw_engine', '1');
        NW.ach.unlock('engine');
        engineSound();
        sweepT = performance.now();
        resize(); loopStart();
      }
      function stopEngine() {
        engineOn = false; drive.classList.remove('on', 'starting');
        sessionStorage.removeItem('nw_engine'); player.pause();
        drawScene(0, 0); tach.set(0); speedo.set(0);
      }
      function engineSound() {
        try {
          player.initAudioGraph();
          const ctx = player.ctx; if (!ctx) return;
          const t = ctx.currentTime;
          const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
          o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 360;
          [o, o2].forEach((x, k) => { x.frequency.setValueAtTime(30 + k * 1.5, t); x.frequency.exponentialRampToValueAtTime(110, t + .55); x.frequency.exponentialRampToValueAtTime(42, t + 1.5); });
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + .12); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
          o.connect(f); o2.connect(f); f.connect(g); g.connect(ctx.destination);
          o.start(); o2.start(); o.stop(t + 1.9); o2.stop(t + 1.9);
        } catch (e) { /* */ }
      }

      /* ---- رسم صحنه جاده ---- */
      const sctx = scene.getContext('2d');
      const gctx = spec.getContext('2d');
      let SW = 0, SH = 0, GW = 0, GH = 0, bg = null, hood = null, roadOff = 0, dpr = 1;
      function resize() {
        dpr = Math.min(1.5, devicePixelRatio || 1);
        const r = scene.getBoundingClientRect();
        SW = scene.width = Math.max(1, Math.round(r.width * dpr)); SH = scene.height = Math.max(1, Math.round(r.height * dpr));
        const r2 = spec.getBoundingClientRect();
        GW = spec.width = Math.max(1, Math.round(r2.width * dpr)); GH = spec.height = Math.max(1, Math.round(r2.height * dpr));
        bg = buildBackground(); hood = buildHood();
        if (!engineOn) drawScene(0, 0);
      }
      const horizon = () => SH * 0.52;
      function buildBackground() {
        const c = document.createElement('canvas'); c.width = SW; c.height = SH;
        const x = c.getContext('2d'); const H0 = horizon();
        const sky = x.createLinearGradient(0, 0, 0, H0);
        sky.addColorStop(0, '#07061a'); sky.addColorStop(.55, '#1b1550'); sky.addColorStop(1, '#4a2f8f');
        x.fillStyle = sky; x.fillRect(0, 0, SW, H0);
        // ستاره‌ها
        let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
        x.fillStyle = '#fff';
        for (let i = 0; i < 90; i++) { x.globalAlpha = .3 + rnd() * .7; const s = (rnd() < .1 ? 2 : 1) * dpr; x.fillRect(rnd() * SW, rnd() * H0 * .8, s, s); }
        x.globalAlpha = 1;
        // خورشید نئونی راه‌راه
        const R = Math.min(SW, SH) * 0.24, cx = SW / 2, cy = H0 - R * 0.15;
        const sun = x.createLinearGradient(0, cy - R, 0, cy + R);
        sun.addColorStop(0, '#9fd0ff'); sun.addColorStop(.5, '#8a7dff'); sun.addColorStop(1, '#5b3fd6');
        x.save(); x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.clip();
        x.fillStyle = sun; x.fillRect(cx - R, cy - R, R * 2, R * 2);
        x.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 7; i++) { const yy = cy + R * (0.05 + i * 0.14); x.fillRect(cx - R, yy, R * 2, (2 + i * 1.6) * dpr); }
        x.restore();
        const halo = x.createRadialGradient(cx, cy, R * .8, cx, cy, R * 2.2);
        halo.addColorStop(0, 'rgba(138,125,255,.35)'); halo.addColorStop(1, 'rgba(138,125,255,0)');
        x.fillStyle = halo; x.fillRect(0, 0, SW, H0);
        // کوه‌ها و شهر
        x.fillStyle = '#140f38';
        x.beginPath(); x.moveTo(0, H0);
        for (let i = 0; i <= 12; i++) x.lineTo(SW * i / 12, H0 - (Math.sin(i * 1.7) * .5 + .7) * SH * .07);
        x.lineTo(SW, H0); x.fill();
        x.fillStyle = '#0c0a26';
        for (let bx = 0; bx < SW; bx += (14 + rnd() * 22) * dpr) {
          const bw = (10 + rnd() * 18) * dpr, bh = (8 + rnd() * 40) * dpr * (Math.abs(bx - cx) > R * 1.2 ? 1 : .35);
          x.fillRect(bx, H0 - bh, bw, bh);
          x.fillStyle = 'rgba(158,197,255,.5)';
          for (let k = 0; k < 3; k++) if (rnd() < .5) x.fillRect(bx + rnd() * bw, H0 - rnd() * bh, 1.5 * dpr, 1.5 * dpr);
          x.fillStyle = '#0c0a26';
        }
        // زمین
        const fl = x.createLinearGradient(0, H0, 0, SH);
        fl.addColorStop(0, '#1d1450'); fl.addColorStop(1, '#090718');
        x.fillStyle = fl; x.fillRect(0, H0, SW, SH - H0);
        x.fillStyle = 'rgba(140,160,255,.9)'; x.fillRect(0, H0 - 1 * dpr, SW, 1.5 * dpr);
        return c;
      }
      function buildHood() {
        // کاپوت چلنجر با دو خط مسابقه‌ای
        const c = document.createElement('canvas'); c.width = SW; c.height = SH;
        const x = c.getContext('2d');
        const top = SH * 0.8;
        x.fillStyle = '#05040d';
        x.beginPath(); x.moveTo(-10, SH + 5); x.lineTo(-10, top + SH * .08);
        x.quadraticCurveTo(SW / 2, top - SH * .06, SW + 10, top + SH * .08); x.lineTo(SW + 10, SH + 5); x.fill();
        const shine = x.createLinearGradient(0, top - SH * .05, 0, SH);
        shine.addColorStop(0, 'rgba(120,130,255,.28)'); shine.addColorStop(.25, 'rgba(120,130,255,0)');
        x.fillStyle = shine; x.fill();
        x.fillStyle = 'rgba(160,140,255,.35)';
        [-1, 1].forEach(sg => {
          x.beginPath();
          x.moveTo(SW / 2 + sg * SW * .02, top - SH * .005); x.lineTo(SW / 2 + sg * SW * .07, top + SH * .005);
          x.lineTo(SW / 2 + sg * SW * .12, SH + 5); x.lineTo(SW / 2 + sg * SW * .035, SH + 5); x.fill();
        });
        // اسکوپ کاپوت
        x.fillStyle = '#0d0b1f'; x.beginPath(); x.ellipse(SW / 2, top + SH * .075, SW * .06, SH * .025, 0, 0, Math.PI * 2); x.fill();
        return c;
      }
      function drawScene(speed, energy) {
        if (!bg) return;
        const H0 = horizon();
        sctx.drawImage(bg, 0, 0);
        if (!engineOn) { sctx.drawImage(hood, 0, 0); sctx.fillStyle = 'rgba(5,4,14,.55)'; sctx.fillRect(0, 0, SW, SH); return; }
        roadOff = (roadOff + speed) % 1;
        // شبکه نئونی کف
        sctx.strokeStyle = `rgba(150,140,255,${0.35 + energy * 0.5})`; sctx.lineWidth = 1 * dpr;
        sctx.beginPath();
        for (let i = 0; i < 14; i++) {
          const z = (i + roadOff) / 14, y = H0 + (SH - H0) * z * z;
          sctx.moveTo(0, y); sctx.lineTo(SW, y);
        }
        for (let i = -10; i <= 10; i++) { sctx.moveTo(SW / 2 + i * SW * .012, H0); sctx.lineTo(SW / 2 + i * SW * .16, SH); }
        sctx.stroke();
        // جاده و خط وسط
        sctx.fillStyle = 'rgba(8,6,22,.85)';
        sctx.beginPath(); sctx.moveTo(SW / 2 - SW * .01, H0); sctx.lineTo(SW / 2 + SW * .01, H0); sctx.lineTo(SW / 2 + SW * .42, SH); sctx.lineTo(SW / 2 - SW * .42, SH); sctx.fill();
        sctx.fillStyle = '#c9d6ff';
        for (let i = 0; i < 8; i++) {
          const z0 = ((i + roadOff * 2) % 8) / 8, z1 = z0 + 0.045;
          const y0 = H0 + (SH - H0) * z0 * z0, y1 = H0 + (SH - H0) * z1 * z1;
          const w0 = SW * .002 + SW * .012 * z0, w1 = SW * .002 + SW * .012 * z1;
          sctx.beginPath(); sctx.moveTo(SW / 2 - w0, y0); sctx.lineTo(SW / 2 + w0, y0); sctx.lineTo(SW / 2 + w1, y1); sctx.lineTo(SW / 2 - w1, y1); sctx.fill();
        }
        sctx.drawImage(hood, 0, 0);
      }

      /* ---- اکولایزر صفحه ---- */
      let peaks = new Float32Array(40);
      function drawSpec(data) {
        gctx.clearRect(0, 0, GW, GH);
        const n = 40, bw = GW / n, mid = GH / 2;
        const grad = gctx.createLinearGradient(0, 0, GW, 0);
        grad.addColorStop(0, '#5f86ff'); grad.addColorStop(.5, '#a77bff'); grad.addColorStop(1, '#5f86ff');
        gctx.fillStyle = grad;
        const t = performance.now() / 600;
        for (let i = 0; i < n; i++) {
          const k = Math.abs(i - n / 2) / (n / 2); // تقارن از وسط
          let v;
          if (data) v = data[Math.floor(k * 40) + 1] / 255;
          else v = engineOn ? 0.05 + 0.04 * Math.abs(Math.sin(t + i * .45)) : 0.02;
          peaks[i] = Math.max(v, peaks[i] - 0.012);
          const h = Math.max(1.5 * dpr, v * mid * 0.95);
          gctx.globalAlpha = 1;
          gctx.fillRect(i * bw + bw * .18, mid - h, bw * .64, h * 2);
          gctx.globalAlpha = .7;
          gctx.fillRect(i * bw + bw * .18, mid - peaks[i] * mid * .95 - 3 * dpr, bw * .64, 1.5 * dpr);
        }
        gctx.globalAlpha = 1;
      }

      /* ---- حلقه اصلی (فقط وقتی موتور روشنه) ---- */
      let raf = 0, energy = 0, bass = 0, freq = null;
      function loopStart() { if (!raf) raf = requestAnimationFrame(frame); }
      function frame(now) {
        raf = 0;
        if (!engineOn) return;
        let data = null;
        if (player.analyser && !player.audio.paused) {
          freq = freq || new Uint8Array(player.analyser.frequencyBinCount);
          player.analyser.getByteFrequencyData(freq); data = freq;
          let b = 0; for (let i = 1; i < 6; i++) b += freq[i]; b /= 5 * 255;
          let e = 0; for (let i = 0; i < freq.length; i++) e += freq[i]; e /= freq.length * 255;
          bass += (b - bass) * 0.35; energy += (e - energy) * 0.08;
        } else { bass *= 0.9; energy *= 0.96; }
        const playing = !player.audio.paused;
        // جاروی عقربه‌ها هنگام استارت
        const st = (now - sweepT) / 1600;
        let rpm, spd;
        if (st < 1) { const s = Math.sin(st * Math.PI); rpm = s; spd = s; }
        else { rpm = 0.1 + bass * 0.75 + Math.random() * 0.008; spd = playing ? 0.25 + energy * 1.2 : 0; }
        tach.set(rpm); speedo.set(spd);
        ambient.style.opacity = (0.35 + bass * 0.65).toFixed(3);
        drawScene((playing ? 0.012 + energy * 0.05 : 0.004), bass);
        drawSpec(data);
        raf = requestAnimationFrame(frame);
      }

      /* ---- به‌روزرسانی UI ---- */
      function updateUI() {
        const s = player.current;
        titleEl.textContent = s ? s.name : (player.queue.length ? 'یه آهنگ انتخاب کن' : 'هنوز آهنگی اضافه نشده');
        artistEl.textContent = s ? (s.artist || 'NASIM FM') : (player.queue.length ? '' : 'از پنل Playlist آهنگ اضافه کن 🎶');
        countEl.textContent = player.queue.length ? `${fa(Math.max(0, player.index) + (s ? 1 : 0))} / ${fa(player.queue.length)}` : '';
        art.innerHTML = '';
        if (s && s.cover) art.appendChild(el('img', { src: s.cover, alt: 'کاور' }));
        else art.appendChild(el('div', { class: 'vinyl' }, el('span', null, '💜')));
        art.classList.toggle('spin', !player.audio.paused);
        playBtn.textContent = player.audio.paused ? '▶' : '⏸';
        shuffleBtn.classList.toggle('on', player.shuffle);
        repeatBtn.classList.toggle('on', player.repeat !== 'off');
        repeatBtn.textContent = player.repeat === 'one' ? '🔂' : '🔁';
        modeEl.textContent = [player.shuffle ? 'SHUFFLE' : '', { off: '', all: 'REPEAT', one: 'REPEAT 1' }[player.repeat]].filter(Boolean).join(' · ');
        drive.classList.toggle('playing', !player.audio.paused);
        NW.ui.$$('.preset', presets).forEach((b, i) => {
          const song = player.queue[i];
          b.disabled = !song; b.classList.toggle('active', i === player.index);
          b.querySelector('small').textContent = song ? song.name : '—';
          b.title = song ? song.name : 'خالی';
        });
        NW.ui.$$('.pl-item', listBox).forEach((li, i) => {
          li.classList.toggle('active', i === player.index);
          const ph = li.querySelector('.pl-cover.ph'); if (ph) ph.textContent = i === player.index && !player.audio.paused ? '🔊' : '🎵';
        });
        if (engineOn) loopStart();
      }
      function updateTime() {
        const a = player.audio;
        timeCur.textContent = fmtTime(a.currentTime);
        timeDur.textContent = fmtTime(a.duration || (player.current && player.current.duration) || 0);
        if (a.duration && document.activeElement !== seek) seek.value = a.currentTime / a.duration * 100;
        seek.style.setProperty('--p', (a.duration ? a.currentTime / a.duration * 100 : 0) + '%');
      }
      const tickClock = () => { const d = new Date(); clockEl.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      tickClock(); const clockT = setInterval(tickClock, 15000);
      const onPlayer = () => { updateUI(); updateTime(); };
      document.addEventListener('nw:player', onPlayer);
      player.audio.addEventListener('timeupdate', updateTime);
      player.audio.addEventListener('loadedmetadata', updateTime);
      const ro = 'ResizeObserver' in window ? new ResizeObserver(() => resize()) : null;
      ro ? ro.observe(scene) : addEventListener('resize', resize);
      requestAnimationFrame(() => { resize(); onPlayer(); if (engineOn) { sweepT = -1e9; loopStart(); } else drawSpec(null); });

      const keys = e => {
        if (/input|textarea|select/i.test(document.activeElement.tagName)) return;
        if (e.code === 'Space') { e.preventDefault(); if (!engineOn) startEngine(); player.toggle(); }
      };
      document.addEventListener('keydown', keys);
      cleanup = [() => { cancelAnimationFrame(raf); raf = 0; engineOn = false; }, () => clearInterval(clockT),
        () => document.removeEventListener('nw:player', onPlayer),
        () => player.audio.removeEventListener('timeupdate', updateTime), () => player.audio.removeEventListener('loadedmetadata', updateTime),
        () => document.removeEventListener('keydown', keys), () => ro ? ro.disconnect() : removeEventListener('resize', resize)];
    },
    destroy() { cleanup.forEach(f => f()); cleanup = []; updateMini(); }
  };
})();
