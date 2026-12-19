/* =========================================================
   admin.js — پنل مدیریت اختصاصی NASIM WORLD
   ورود مخفی: ۵ بار پشت‌سرهم روی لوگو بزن، یا Ctrl+Shift+A، یا آدرس ‎#/admin
   ⚠️ این رمز فقط یک «قفل در» ساده است، نه امنیت واقعی؛ چون سایت Backend ندارد.
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa, toast } = NW.ui;
  const J = window.Jalali;

  /* ---------------- احراز هویت ساده ---------------- */
  async function hash(text) {
    const salted = 'nasim-world::' + text;
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      // محیط غیر امن (http معمولی): هش ساده جایگزین
      let h = 2166136261;
      for (let i = 0; i < salted.length; i++) { h ^= salted.charCodeAt(i); h = Math.imul(h, 16777619); }
      return 'f' + (h >>> 0).toString(16);
    }
  }
  const auth = {
    hasPassword: () => !!NW.local.get('admin_hash', null),
    isIn: () => { try { return sessionStorage.getItem('nw_admin') === '1'; } catch (e) { return false; } },
    setIn(v) { try { v ? sessionStorage.setItem('nw_admin', '1') : sessionStorage.removeItem('nw_admin'); } catch (e) { /* */ } },
    async check(p) { return (await hash(p)) === NW.local.get('admin_hash', null); },
    async set(p) { NW.local.set('admin_hash', await hash(p)); }
  };

  const TABS = [
    ['overview', '📊', 'نمای کلی'], ['memories', '📸', 'عکس‌ها و خاطرات'], ['timeline', '🗓️', 'تایم‌لاین'], ['diary', '📔', 'دفتر خاطرات'],
    ['letters', '💌', 'نامه‌های مخفی'], ['messages', '💬', 'پیام‌های روزانه'], ['quiz', '💘', 'سؤال‌های کوییز'], ['music', '🎵', 'موسیقی'],
    ['settings', '⚙️', 'تنظیمات'], ['backup', '💾', 'پشتیبان و انتقال']
  ];

  NW.views = NW.views || {};
  NW.views.admin = {
    title: 'پنل مدیریت',
    async render(root, params) {
      root.classList.add('admin-root');
      if (!auth.isIn()) return loginScreen(root);
      const tab = TABS.some(t => t[0] === params[0]) ? params[0] : 'overview';
      const side = el('nav', { class: 'admin-side' },
        TABS.map(([id, ic, t]) => el('a', { href: '#/admin/' + id, class: `admin-tab ${id === tab ? 'on' : ''}` }, el('span', null, ic), el('span', null, t))));
      const content = el('section', { class: 'admin-content' });
      root.appendChild(el('div', { class: 'admin' },
        el('header', { class: 'admin-head' },
          el('div', null, el('h1', null, '🛠️ پنل مدیریت ', el('span', { class: 'brand-inline' }, 'NASIM WORLD')), el('p', { class: 'muted' }, 'همه محتوای سایت رو از اینجا مدیریت کن؛ بدون دست زدن به کد.')),
          el('div', { class: 'row' },
            el('a', { class: 'btn btn-ghost btn-sm', href: '#/home' }, '👀 دیدن سایت'),
            el('button', { class: 'btn btn-soft btn-sm', onclick: () => { auth.setIn(false); toast('از پنل خارج شدی 👋'); NW.router.go('#/home'); } }, '🚪 خروج'))),
        el('div', { class: 'admin-body' }, side, content)));
      await SECTIONS[tab](content);
    }
  };

  function loginScreen(root) {
    const first = !auth.hasPassword();
    const p1 = el('input', { class: 'input', type: 'password', placeholder: first ? 'یه رمز جدید انتخاب کن' : 'رمز عبور', autocomplete: first ? 'new-password' : 'current-password' });
    const p2 = el('input', { class: 'input', type: 'password', placeholder: 'تکرار رمز', autocomplete: 'new-password' });
    const form = el('form', { class: 'card admin-login' },
      el('div', { class: 'admin-lock' }, '🔐'),
      el('h2', null, first ? 'ساخت رمز پنل مدیریت' : 'ورود به پنل مدیریت'),
      el('p', { class: 'muted' }, first ? 'اولین باره که وارد پنل می‌شی. یه رمز بساز تا دفعه‌های بعد ازت پرسیده بشه.' : 'رمز پنل رو وارد کن.'),
      el('div', { class: 'field' }, p1),
      first ? el('div', { class: 'field' }, p2) : null,
      el('button', { class: 'btn btn-primary btn-lg', style: { width: '100%' } }, first ? 'ساخت رمز و ورود' : 'ورود'),
      el('p', { class: 'small-note' }, '⚠️ چون سایت سرور ندارد، این رمز فقط جلوی دید عادی را می‌گیرد و امنیت واقعی ایجاد نمی‌کند. اطلاعات شخصی حساس را اینجا نگذار.'),
      el('a', { class: 'btn btn-ghost btn-sm', href: '#/home' }, '→ برگشت به سایت'));
    form.onsubmit = async e => {
      e.preventDefault();
      if (first) {
        if (p1.value.length < 4) return toast('رمز حداقل ۴ کاراکتر باشه', 'warn');
        if (p1.value !== p2.value) return toast('تکرار رمز یکی نیست', 'warn');
        await auth.set(p1.value);
      } else if (!await auth.check(p1.value)) {
        form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
        p1.value = ''; return toast('رمز اشتباهه 🙈', 'error');
      }
      auth.setIn(true);
      toast('خوش اومدی به پنل مدیریت ✨', 'success');
      NW.router.refresh();
    };
    root.appendChild(el('div', { class: 'admin-login-wrap' }, form));
  }

  /* ---------------- ابزارهای مشترک ---------------- */
  const sectionHead = (title, sub, ...actions) => el('div', { class: 'admin-sec-head' },
    el('div', null, el('h2', null, title), sub ? el('p', { class: 'muted' }, sub) : null),
    actions.length ? el('div', { class: 'row' }, ...actions) : null);
  const iconBtn = (t, title, fn, cls = '') => el('button', { class: `mini ${cls}`, title, 'aria-label': title, onclick: fn }, t);
  const thumb = blob => blob ? el('img', { class: 'adm-thumb', src: NW.ui.blobURL(blob), alt: '', loading: 'lazy' }) : el('div', { class: 'adm-thumb ph' }, '🖼️');
  const jdateOf = d => { const t = J.toJalali(d); return J.str(t.jy, t.jm, t.jd); };
  const stats = () => document.dispatchEvent(new CustomEvent('nw:stats'));
  function fmtSize(b) { if (!b) return '۰'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return fa(b.toFixed(i ? 1 : 0)) + ' ' + u[i]; }

  /* ---------------- بخش‌ها ---------------- */
  const SECTIONS = {
    /* ===== نمای کلی ===== */
    async overview(c) {
      const [mem, tl, di, songs] = await Promise.all(['memories', 'timeline', 'diary', 'songs'].map(s => NW.db.all(s)));
      const tile = (ic, n, t, href) => el('a', { class: 'stat', href }, el('div', { class: 'stat-ic' }, ic), el('div', { class: 'stat-val' }, fa(n)), el('div', { class: 'stat-label' }, t));
      c.append(sectionHead('📊 نمای کلی', `امروز ${J.pretty(J.todayStr())} — ${fa(J.daysSince(NW.settings.startDate))} روز از شروع رابطه`),
        el('div', { class: 'stats' },
          tile('📸', mem.length, 'عکس و خاطره', '#/admin/memories'), tile('🗓️', tl.length, 'رویداد تایم‌لاین', '#/admin/timeline'),
          tile('📔', di.length, 'صفحه دفتر', '#/admin/diary'), tile('💌', NW.letters.total(), 'نامه مخفی', '#/admin/letters'),
          tile('💬', NW.messages.data.length, 'پیام روزانه', '#/admin/messages'), tile('🎵', songs.length, 'آهنگ', '#/admin/music')));
      const est = await (navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(() => null) : null);
      c.append(el('div', { class: 'card adm-quick' },
        el('h3', null, '⚡ دسترسی سریع'),
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn btn-primary', onclick: async () => { if (await NW.memories.editor()) NW.router.refresh(); } }, '➕ عکس / خاطره جدید'),
          el('button', { class: 'btn btn-soft', onclick: async () => { if (await NW.timeline.editor()) NW.router.refresh(); } }, '🗓️ رویداد جدید'),
          el('button', { class: 'btn btn-soft', onclick: async () => { if (await NW.diary.editor()) NW.router.refresh(); } }, '✍️ صفحه دفتر جدید'),
          el('a', { class: 'btn btn-lilac', href: '#/admin/backup' }, '💾 پشتیبان‌گیری / انتقال به دستگاه نسیم')),
        est ? el('p', { class: 'muted small-note' }, `💽 فضای مصرف‌شده در این مرورگر: ${fmtSize(est.usage)} از حدود ${fmtSize(est.quota)}`) : null));
      c.append(el('div', { class: 'card adm-guide' },
        el('h3', null, '🧭 چطور عکس‌ها روی گوشی نسیم هم دیده بشن؟'),
        el('ol', null,
          el('li', null, 'عکس‌ها، خاطرات، نامه‌ها و… رو همین‌جا اضافه کن.'),
          el('li', null, 'برو به «پشتیبان و انتقال» و «ساخت فایل content.json» رو بزن.'),
          el('li', null, 'فایل دانلودشده رو تو مخزن GitHub، داخل پوشه ', el('code', null, 'assets/data/'), ' بذار (Upload files → Commit).'),
          el('li', null, 'چند دقیقه بعد، هر بار نسیم سایت رو باز کنه، محتوای تازه خودکار براش اضافه می‌شه ✨')),
        el('p', { class: 'muted' }, 'راه دوم: فایل پشتیبان رو برای نسیم بفرست تا از همین پنل «بازیابی» کنه.')));
    },

    /* ===== عکس‌ها و خاطرات ===== */
    async memories(c) {
      const state = { q: '', cat: '', sort: 'custom' };
      const list = el('div', { class: 'adm-list' });
      const search = el('input', { class: 'input', type: 'search', placeholder: 'جست‌وجو در عنوان، توضیح، دسته…' });
      const catSel = el('select', { class: 'input' });
      const sortSel = el('select', { class: 'input' }, el('option', { value: 'custom' }, 'ترتیب نمایش در گالری'), el('option', { value: 'new' }, 'جدیدترین'), el('option', { value: 'old' }, 'قدیمی‌ترین'), el('option', { value: 'title' }, 'عنوان'));
      const multi = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
      c.append(sectionHead('📸 عکس‌ها و خاطرات', 'افزودن، ویرایش، حذف و تعیین ترتیب نمایش در گالری',
        el('button', { class: 'btn btn-primary', onclick: async () => { if (await NW.memories.editor()) refresh(); } }, '➕ خاطره جدید'),
        el('button', { class: 'btn btn-soft', onclick: () => multi.click() }, '📥 آپلود چند عکس با هم')),
        el('div', { class: 'toolbar' }, el('div', { class: 'search' }, search), catSel, sortSel), multi, list);
      multi.onchange = async () => {
        const files = [...multi.files]; multi.value = '';
        if (!files.length) return;
        const close = toast(`در حال افزودن ${fa(files.length)} عکس…`, 'info', 60000);
        let base = Date.now();
        for (const f of files) {
          const img = await NW.ui.compressImage(f);
          await NW.db.put('memories', { id: NW.uid(), title: f.name.replace(/\.[^.]+$/, '').slice(0, 80), desc: '', date: jdateOf(new Date(f.lastModified || Date.now())), category: 'روزمره', image: img, createdAt: Date.now(), order: base++ });
        }
        close(); NW.ach.unlock('first_memory'); stats();
        toast(`${fa(files.length)} عکس اضافه شد؛ حالا عنوان و توضیح هر کدوم رو ویرایش کن ✏️`, 'success', 5000);
        refresh();
      };
      let all = [];
      async function refresh() {
        all = await NW.db.all('memories');
        const cats = [...new Set(all.map(m => m.category).filter(Boolean))];
        const cur = catSel.value;
        catSel.innerHTML = ''; catSel.append(el('option', { value: '' }, 'همه دسته‌ها'), ...cats.map(x => el('option', { value: x }, x)));
        catSel.value = cats.includes(cur) ? cur : '';
        draw();
      }
      function draw() {
        const q = search.value.trim().toLowerCase();
        const items = NW.memories.sort(all, sortSel.value).filter(m => (!catSel.value || m.category === catSel.value) && (!q || `${m.title} ${m.desc} ${m.category} ${J.pretty(m.date)}`.toLowerCase().includes(q)));
        const canMove = sortSel.value === 'custom' && !q && !catSel.value;
        list.innerHTML = '';
        if (!all.length) return list.append(NW.ui.empty('📷', 'هنوز عکسی اضافه نشده', 'با دکمه «خاطره جدید» اولین عکس رو اضافه کن.'));
        if (!items.length) return list.append(NW.ui.empty('🔍', 'چیزی پیدا نشد'));
        if (!canMove) list.append(el('p', { class: 'small-note' }, 'برای جابه‌جایی ترتیب، مرتب‌سازی رو روی «ترتیب نمایش در گالری» بذار و جست‌وجو/فیلتر رو خالی کن.'));
        items.forEach((m, i) => list.append(el('div', { class: 'adm-row' },
          thumb(m.image),
          el('div', { class: 'adm-info' }, el('strong', null, m.title), el('small', null, `${J.pretty(m.date)} · `, el('span', { class: 'chip' }, m.category || '—')), m.desc ? el('p', null, m.desc) : null),
          el('div', { class: 'adm-acts' },
            canMove ? iconBtn('▲', 'بالاتر', () => move(m, -1)) : null,
            canMove ? iconBtn('▼', 'پایین‌تر', () => move(m, 1)) : null,
            iconBtn('✏️', 'ویرایش', async () => { if (await NW.memories.editor(m)) refresh(); }),
            iconBtn('🗑', 'حذف', async () => { if (await NW.memories.remove(m, () => { refresh(); stats(); })) stats(); }, 'danger')))));
      }
      async function move(m, dir) {
        const items = NW.memories.sort(all, 'custom');
        const i = items.findIndex(x => x.id === m.id), j = i + dir;
        if (j < 0 || j >= items.length) return;
        [items[i], items[j]] = [items[j], items[i]];
        for (let k = 0; k < items.length; k++) { items[k].order = k; await NW.db.put('memories', items[k]); }
        NW.local.set('mem_sort', 'custom');
        refresh();
      }
      search.oninput = NW.ui.debounce(draw, 200); catSel.onchange = draw; sortSel.onchange = draw;
      await refresh();
    },

    /* ===== تایم‌لاین ===== */
    async timeline(c) {
      const list = el('div', { class: 'adm-list' });
      c.append(sectionHead('🗓️ تایم‌لاین', 'رویدادهای رابطه از ۲۰ شهریور ۱۴۰۴ تا امروز',
        el('button', { class: 'btn btn-primary', onclick: async () => { if (await NW.timeline.editor()) refresh(); } }, '➕ رویداد جدید'),
        el('button', { class: 'btn btn-soft', onclick: async () => { await NW.timeline.autoSort(); toast('بر اساس تاریخ مرتب شد', 'success'); refresh(); } }, '📅 مرتب‌سازی بر اساس تاریخ')), list);
      async function refresh() {
        const items = await NW.timeline.sorted();
        const manual = await NW.db.kvGet('tl_manual', false);
        list.innerHTML = '';
        list.append(el('p', { class: 'small-note' }, manual ? '🔧 ترتیب دستی فعاله (رویدادهای جدید آخر لیست قرار می‌گیرن).' : '📅 ترتیب خودکار بر اساس تاریخه. با ▲▼ می‌تونی دستی جابه‌جا کنی.'));
        if (!items.length) return list.append(NW.ui.empty('🗓️', 'رویدادی ثبت نشده'));
        items.forEach(t => list.append(el('div', { class: 'adm-row' },
          thumb(t.photo),
          el('div', { class: 'adm-info' }, el('strong', null, t.title), el('small', null, J.pretty(t.date)), t.desc ? el('p', null, t.desc) : null),
          el('div', { class: 'adm-acts' },
            iconBtn('▲', 'بالاتر', async () => { await NW.timeline.move(t.id, -1); refresh(); }),
            iconBtn('▼', 'پایین‌تر', async () => { await NW.timeline.move(t.id, 1); refresh(); }),
            iconBtn('✏️', 'ویرایش', async () => { if (await NW.timeline.editor(t)) refresh(); }),
            iconBtn('🗑', 'حذف', () => NW.timeline.remove(t, refresh), 'danger')))));
      }
      await refresh();
    },

    /* ===== دفتر خاطرات ===== */
    async diary(c) {
      const list = el('div', { class: 'adm-list' });
      const search = el('input', { class: 'input', type: 'search', placeholder: 'جست‌وجو در دفتر…' });
      c.append(sectionHead('📔 دفتر خاطرات', 'افزودن، ویرایش، حذف، عکس و تغییر تاریخ صفحه‌ها',
        el('button', { class: 'btn btn-primary', onclick: async () => { if (await NW.diary.editor()) refresh(); } }, '✍️ صفحه جدید')),
        el('div', { class: 'toolbar' }, el('div', { class: 'search' }, search)), list);
      async function refresh() {
        const q = search.value.trim().toLowerCase();
        const all = await NW.diary.sorted();
        const items = all.filter(d => !q || `${d.title} ${d.text} ${d.author} ${J.pretty(d.date)}`.toLowerCase().includes(q));
        list.innerHTML = '';
        if (!all.length) return list.append(NW.ui.empty('📔', 'دفتر هنوز خالیه'));
        if (!items.length) return list.append(NW.ui.empty('🔍', 'چیزی پیدا نشد'));
        items.forEach(d => list.append(el('div', { class: 'adm-row' },
          thumb(d.photo),
          el('div', { class: 'adm-info' }, el('strong', null, d.title || 'بدون عنوان'), el('small', null, `صفحه ${fa(all.indexOf(d) + 1)} · ${J.pretty(d.date)} · ✍️ ${d.author || ''}`), el('p', null, (d.text || '').slice(0, 140) + ((d.text || '').length > 140 ? '…' : ''))),
          el('div', { class: 'adm-acts' },
            iconBtn('✏️', 'ویرایش', async () => { if (await NW.diary.editor(d)) refresh(); }),
            iconBtn('🗑', 'حذف', () => NW.diary.remove(d, refresh), 'danger')))));
      }
      search.oninput = NW.ui.debounce(refresh, 200);
      await refresh();
    },

    /* ===== نامه‌های مخفی ===== */
    async letters(c) {
      const list = el('div', { class: 'adm-list' });
      const found = NW.letters.found();
      c.append(sectionHead('💌 نامه‌های مخفی', `${fa(NW.letters.total())} نامه — روی این دستگاه ${fa(NW.letters.foundCount())} تا پیدا شده`,
        el('button', { class: 'btn btn-primary', onclick: () => edit(null) }, '➕ نامه جدید'),
        el('button', { class: 'btn btn-soft', onclick: async () => {
          if (!await NW.ui.confirm('وضعیت «پیدا شده» همه نامه‌ها روی این دستگاه پاک شود؟ (برای اینکه دوباره قایم بشن)')) return;
          NW.local.set('letters_found', []); NW.local.remove('final_seen'); stats(); toast('همه نامه‌ها دوباره قایم شدن 🙈', 'success'); NW.router.refresh();
        } }, '🙈 قایم کردن دوباره همه')), list);
      function draw() {
        list.innerHTML = '';
        if (!NW.letters.data.length) list.append(NW.ui.empty('💌', 'نامه‌ای وجود نداره'));
        NW.letters.data.forEach((l, i) => list.append(el('div', { class: 'adm-row' },
          el('div', { class: 'adm-num' }, fa(i + 1)),
          el('div', { class: 'adm-info' }, el('strong', { class: 'letter-txt' }, l.text),
            el('small', null, `📍 ${NW.DEFAULTS.letterViews[l.view] || l.view} — ${NW.DEFAULTS.letterPositions[l.pos] || l.pos} · `, found.includes(l.id) ? el('span', { class: 'chip' }, '✓ پیدا شده') : el('span', { class: 'chip lilac' }, 'قایم'))),
          el('div', { class: 'adm-acts' },
            iconBtn('👁', 'پیش‌نمایش', () => NW.letters.open(l)),
            iconBtn('✏️', 'ویرایش', () => edit(l)),
            iconBtn('🗑', 'حذف', async () => {
              if (!await NW.ui.confirm(`نامه شماره ${fa(i + 1)} حذف شود؟`, { danger: true, okText: 'حذف' })) return;
              const before = NW.letters.data.slice();
              await NW.letters.save(NW.letters.data.filter(x => x.id !== l.id)); draw();
              toast('نامه حذف شد', 'info', 7000, { label: 'بازگردانی ↩', fn: async () => { await NW.letters.save(before); draw(); } });
            }, 'danger')))));
      }
      function edit(l) {
        const isNew = !l;
        const item = l ? { ...l } : { id: 'l' + NW.uid(), text: '', view: 'home', pos: 'br' };
        const text = el('textarea', { class: 'textarea', rows: 4, placeholder: 'متن نامه…' }, item.text);
        const view = el('select', { class: 'input' }, Object.entries(NW.DEFAULTS.letterViews).map(([k, v]) => el('option', { value: k }, v)));
        const pos = el('select', { class: 'input' }, Object.entries(NW.DEFAULTS.letterPositions).map(([k, v]) => el('option', { value: k }, v)));
        view.value = item.view; pos.value = item.pos;
        const form = el('form', null,
          el('div', { class: 'field' }, el('label', null, 'متن نامه (دقیقاً همون‌طور که می‌نویسی نمایش داده می‌شه)'), text),
          el('div', { class: 'row' }, el('div', { class: 'field grow' }, el('label', null, 'صفحه'), view), el('div', { class: 'field grow' }, el('label', null, 'گوشه صفحه'), pos)),
          el('div', { class: 'row-end' }, el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close() }, 'انصراف'), el('button', { class: 'btn btn-primary' }, 'ذخیره 💌')));
        form.onsubmit = async e => {
          e.preventDefault();
          if (!text.value.trim()) return toast('متن نامه خالیه', 'warn');
          Object.assign(item, { text: text.value, view: view.value, pos: pos.value });
          const listNew = NW.letters.data.slice();
          if (isNew) listNew.push(item); else listNew[listNew.findIndex(x => x.id === item.id)] = item;
          await NW.letters.save(listNew);
          toast('نامه ذخیره شد ✨', 'success'); m.close(); draw();
        };
        const m = NW.ui.modal(form, { title: isNew ? '💌 نامه جدید' : '✏️ ویرایش نامه' });
      }
      draw();
      const fta = el('textarea', { class: 'textarea', rows: 9 }, NW.letters.finalText());
      c.append(el('div', { class: 'card' }, el('h3', null, '💜 نامه‌ی اصلی'),
        el('p', { class: 'muted' }, 'بعد از پیدا کردن هر ۱۰ نامه، این نامه باز می‌شه. هر خط یک سطر جدا نمایش داده می‌شه؛ اگه آخرین خط با «-» شروع بشه، به‌عنوان امضا نمایش داده می‌شه.'),
        fta,
        el('div', { class: 'row-end', style: { marginTop: '.6rem' } },
          el('button', { class: 'btn btn-ghost', onclick: () => NW.letters.openFinal(true) }, '👁 پیش‌نمایش'),
          el('button', { class: 'btn btn-soft', onclick: async () => {
            if (!await NW.ui.confirm('متن نامه‌ی اصلی به متن اولیه برگرده؟')) return;
            await NW.letters.saveFinal(null); fta.value = NW.letters.finalText(); toast('متن اولیه برگشت', 'success');
          } }, 'بازگردانی متن اولیه'),
          el('button', { class: 'btn btn-primary', onclick: async () => { await NW.letters.saveFinal(fta.value); toast('نامه‌ی اصلی ذخیره شد 💜', 'success'); } }, 'ذخیره'))));
      c.append(el('div', { class: 'card small-note' }, '🔁 ', el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => {
        if (!await NW.ui.confirm('۱۰ نامه اولیه (با همان متن‌های اصلی) جایگزین نامه‌های فعلی شوند؟', { danger: true })) return;
        await NW.letters.save(NW.DEFAULTS.letters.map(x => ({ ...x }))); draw(); toast('نامه‌های اولیه برگشتن', 'success');
      } }, 'بازگردانی ۱۰ نامه اولیه')));
    },

    /* ===== پیام‌های روزانه ===== */
    async messages(c) {
      const list = el('div', { class: 'adm-list' });
      const input = el('input', { class: 'input grow', placeholder: 'یه پیام قشنگ جدید… 💜', maxlength: 300 });
      const add = el('form', { class: 'row adm-add' }, input, el('button', { class: 'btn btn-primary' }, '➕ افزودن'));
      add.onsubmit = async e => {
        e.preventDefault(); const v = input.value.trim(); if (!v) return;
        await NW.messages.save([...NW.messages.data, v]); input.value = ''; draw(); toast('پیام اضافه شد', 'success');
      };
      c.append(sectionHead('💬 پیام‌های روزانه', 'هر بار که نسیم وارد سایت می‌شه، یکی از این‌ها تصادفی نشون داده می‌شه'), add, list);
      function draw() {
        list.innerHTML = '';
        if (!NW.messages.data.length) list.append(NW.ui.empty('💬', 'پیامی نیست', 'تا وقتی پیامی اضافه نکنی، «دوستت دارم 💜» نشون داده می‌شه.'));
        NW.messages.data.forEach((msg, i) => {
          const ta = el('input', { class: 'input', value: msg, maxlength: 300 });
          const saveBtn = iconBtn('💾', 'ذخیره', async () => { const arr = NW.messages.data.slice(); arr[i] = ta.value.trim() || msg; await NW.messages.save(arr); toast('ذخیره شد', 'success', 1500); draw(); });
          saveBtn.hidden = true;
          ta.oninput = () => { saveBtn.hidden = ta.value === msg; };
          ta.onkeydown = e => { if (e.key === 'Enter') saveBtn.click(); };
          list.append(el('div', { class: 'adm-row compact' }, el('div', { class: 'adm-num' }, fa(i + 1)), el('div', { class: 'adm-info' }, ta),
            el('div', { class: 'adm-acts' }, saveBtn, iconBtn('🗑', 'حذف', async () => {
              const before = NW.messages.data.slice();
              await NW.messages.save(NW.messages.data.filter((_, k) => k !== i)); draw();
              toast('پیام حذف شد', 'info', 6000, { label: 'بازگردانی ↩', fn: async () => { await NW.messages.save(before); draw(); } });
            }, 'danger'))));
        });
      }
      draw();
    },

    /* ===== سؤال‌های Love Quiz ===== */
    async quiz(c) {
      let bank = await NW.db.kvGet('quiz', null) || NW.DEFAULTS.quiz.map(q => ({ ...q, options: q.options.slice() }));
      const list = el('div', { class: 'adm-list' });
      const save = async () => { await NW.db.kvSet('quiz', bank); draw(); };
      c.append(sectionHead('💘 سؤال‌های Love Quiz', 'سؤال‌هایی درباره خودتون بنویس تا بازی شخصی‌تر بشه (حداقل ۴ سؤال)',
        el('button', { class: 'btn btn-primary', onclick: () => edit(null) }, '➕ سؤال جدید')), list);
      function draw() {
        list.innerHTML = '';
        bank.forEach((q, i) => list.append(el('div', { class: 'adm-row' }, el('div', { class: 'adm-num' }, fa(i + 1)),
          el('div', { class: 'adm-info' }, el('strong', null, q.q), el('small', null, q.options.map((o, k) => (k === q.answer ? '✅ ' : '▫️ ') + o).join('   '))),
          el('div', { class: 'adm-acts' },
            iconBtn('✏️', 'ویرایش', () => edit(i)),
            iconBtn('🗑', 'حذف', async () => {
              if (bank.length <= 4) return toast('حداقل ۴ سؤال لازمه', 'warn');
              if (!await NW.ui.confirm('این سؤال حذف شود؟', { danger: true, okText: 'حذف' })) return;
              bank.splice(i, 1); save();
            }, 'danger')))));
      }
      function edit(i) {
        const q = i == null ? { q: '', options: ['', '', '', ''], answer: 0 } : { ...bank[i], options: bank[i].options.slice() };
        const qi = el('input', { class: 'input', value: q.q, placeholder: 'مثلاً: اولین فیلمی که با هم دیدیم چی بود؟' });
        const opts = q.options.map((o, k) => el('input', { class: 'input', value: o, placeholder: `گزینه ${fa(k + 1)}` }));
        const radios = q.options.map((_, k) => el('input', { type: 'radio', name: 'ans', value: k, checked: k === q.answer }));
        const form = el('form', null, el('div', { class: 'field' }, el('label', null, 'سؤال'), qi),
          el('label', { class: 'muted' }, 'گزینه‌ها (جواب درست رو تیک بزن)'),
          ...opts.map((o, k) => el('div', { class: 'row adm-opt' }, radios[k], o)),
          el('div', { class: 'row-end' }, el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close() }, 'انصراف'), el('button', { class: 'btn btn-primary' }, 'ذخیره')));
        form.onsubmit = async e => {
          e.preventDefault();
          const o = opts.map(x => x.value.trim());
          if (!qi.value.trim() || o.some(x => !x)) return toast('سؤال و هر ۴ گزینه رو کامل کن', 'warn');
          const item = { q: qi.value.trim(), options: o, answer: +radios.find(r => r.checked).value };
          if (i == null) bank.push(item); else bank[i] = item;
          await save(); m.close(); toast('سؤال ذخیره شد', 'success');
        };
        const m = NW.ui.modal(form, { title: i == null ? '💘 سؤال جدید' : '✏️ ویرایش سؤال' });
      }
      draw();
    },

    /* ===== موسیقی ===== */
    async music(c) {
      const list = el('div', { class: 'adm-list' });
      c.append(sectionHead('🎵 موسیقی', 'آهنگ‌ها از داخل اتاق موسیقی اضافه می‌شن؛ اینجا می‌تونی ببینی و حذفشون کنی',
        el('a', { class: 'btn btn-primary', href: '#/music' }, '🚗 رفتن به اتاق موسیقی')), list);
      async function draw() {
        const songs = (await NW.db.all('songs')).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        list.innerHTML = '';
        if (!songs.length) return list.append(NW.ui.empty('🎵', 'هنوز آهنگی اضافه نشده', 'تو اتاق موسیقی دکمه «افزودن آهنگ» رو بزن.'));
        const total = songs.reduce((s, x) => s + (x.size || 0), 0);
        list.append(el('p', { class: 'small-note' }, `${fa(songs.length)} آهنگ — مجموعاً ${fmtSize(total)}. نکته: آهنگ‌ها حجیمن؛ فقط وقتی تیک «شامل موسیقی» رو بزنی وارد فایل پشتیبان می‌شن.`));
        songs.forEach(s => list.append(el('div', { class: 'adm-row compact' },
          thumb(s.cover),
          el('div', { class: 'adm-info' }, el('strong', null, s.name), el('small', null, `${s.artist ? s.artist + ' · ' : ''}${NW.ui.fmtTime(s.duration)} · ${fmtSize(s.size)}`)),
          el('div', { class: 'adm-acts' }, iconBtn('🗑', 'حذف', async () => {
            if (!await NW.ui.confirm(`آهنگ «${s.name}» حذف شود؟`, { danger: true, okText: 'حذف' })) return;
            if (NW.player && NW.player.current && NW.player.current.id === s.id) { NW.player.audio.pause(); }
            await NW.ui.undoDelete('songs', s, s.name, draw);
          }, 'danger')))));
      }
      await draw();
    },

    /* ===== تنظیمات ===== */
    async settings(c) {
      const s = NW.settings;
      const start = NW.ui.jdateInput(s.startDate);
      const her = el('input', { class: 'input', value: s.herName });
      const me = el('input', { class: 'input', value: s.myName });
      const f1 = el('form', { class: 'card' }, el('h3', null, '💜 اطلاعات رابطه'),
        el('div', { class: 'field' }, el('label', null, 'تاریخ شروع رابطه'), start),
        el('div', { class: 'row' }, el('div', { class: 'field grow' }, el('label', null, 'اسم نسیم (نمایش در سایت)'), her), el('div', { class: 'field grow' }, el('label', null, 'اسم تو (نویسنده دفتر)'), me)),
        el('div', { class: 'row-end' }, el('button', { class: 'btn btn-primary' }, 'ذخیره')));
      f1.onsubmit = async e => { e.preventDefault(); await NW.saveSettings({ startDate: start.getValue(), herName: her.value.trim() || 'نسیم', myName: me.value.trim() || 'من' }); stats(); toast('تنظیمات ذخیره شد ✨', 'success'); };

      const old = el('input', { class: 'input', type: 'password', placeholder: 'رمز فعلی', autocomplete: 'current-password' });
      const p1 = el('input', { class: 'input', type: 'password', placeholder: 'رمز جدید', autocomplete: 'new-password' });
      const p2 = el('input', { class: 'input', type: 'password', placeholder: 'تکرار رمز جدید', autocomplete: 'new-password' });
      const f2 = el('form', { class: 'card' }, el('h3', null, '🔐 تغییر رمز پنل'), el('div', { class: 'field' }, old), el('div', { class: 'row' }, el('div', { class: 'field grow' }, p1), el('div', { class: 'field grow' }, p2)),
        el('div', { class: 'row-end' }, el('button', { class: 'btn btn-primary' }, 'تغییر رمز')));
      f2.onsubmit = async e => {
        e.preventDefault();
        if (!await auth.check(old.value)) return toast('رمز فعلی اشتباهه', 'error');
        if (p1.value.length < 4) return toast('رمز جدید حداقل ۴ کاراکتر', 'warn');
        if (p1.value !== p2.value) return toast('تکرار رمز یکی نیست', 'warn');
        await auth.set(p1.value); f2.reset(); toast('رمز عوض شد 🔐', 'success');
      };

      const f3 = el('div', { class: 'card danger-zone' }, el('h3', null, '🧹 بازنشانی'),
        el('p', { class: 'muted' }, 'اگه روی دستگاه خودت سایت رو تست کردی، می‌تونی پیشرفت (دستاوردها، رکورد بازی‌ها، نامه‌های پیدا شده، بخش‌های دیده شده) رو صفر کنی. محتوا (عکس‌ها، خاطرات و…) دست نمی‌خوره.'),
        el('div', { class: 'row wrap' },
          el('button', { class: 'btn btn-soft', onclick: async () => {
            if (!await NW.ui.confirm('همه پیشرفت‌ها روی این دستگاه صفر شود؟', { danger: true, okText: 'صفر کن' })) return;
            ['achievements', 'games', 'visited', 'letters_found', 'final_seen', 'gift_opened'].forEach(k => NW.local.remove(k)); stats(); toast('پیشرفت‌ها صفر شد', 'success');
          } }, '🔄 صفر کردن پیشرفت'),
          el('button', { class: 'btn btn-danger', onclick: async () => {
            if (!await NW.ui.confirm('⚠️ همه‌چیز (عکس‌ها، آهنگ‌ها، خاطرات، دفتر، تنظیمات و رمز) از این مرورگر پاک شود؟ این کار برگشت‌پذیر نیست؛ اول پشتیبان بگیر!', { danger: true, okText: 'پاک کردن همه‌چیز', title: 'پاک کردن کامل' })) return;
            if (!await NW.ui.confirm('واقعاً مطمئنی؟ آخرین فرصته 🥺', { danger: true, okText: 'بله، پاک کن' })) return;
            for (const st of NW.db.STORES) await NW.db.clear(st);
            NW.local.keys().forEach(k => NW.local.remove(k));
            auth.setIn(false);
            location.hash = '#/home'; location.reload();
          } }, '🗑 پاک کردن کامل اطلاعات')));
      c.append(sectionHead('⚙️ تنظیمات'), f1, f2, f3);
    },

    /* ===== پشتیبان‌گیری و انتقال ===== */
    async backup(c) {
      const date = J.todayStr().replace(/\//g, '-');
      const incMusic1 = el('input', { type: 'checkbox' });
      const incMusic2 = el('input', { type: 'checkbox' });
      const prog = el('div', { class: 'progress', hidden: true }, el('div', { class: 'progress-bar', style: { width: '0%' } }));
      const setProg = v => { prog.hidden = v == null; prog.firstChild.style.width = Math.round((v || 0) * 100) + '%'; };
      async function doExport(opts, name, btn) {
        btn.disabled = true; setProg(0);
        try {
          const data = await NW.backup.exportAll(opts, setProg);
          const size = NW.backup.download(data, name);
          toast(`فایل «${name}» (${fmtSize(size)}) دانلود شد ✨`, 'success', 5000);
          NW.local.set('last_backup', Date.now());
        } catch (e) { toast('ساخت فایل ممکن نشد: ' + e.message, 'error', 6000); }
        btn.disabled = false; setProg(null);
      }
      const b1 = el('button', { class: 'btn btn-primary' }, '⬇️ دانلود پشتیبان کامل');
      b1.onclick = () => doExport({ includeMusic: incMusic1.checked }, `nasim-world-backup-${date}.json`, b1);
      const b2 = el('button', { class: 'btn btn-lilac' }, '⬇️ ساخت فایل content.json');
      b2.onclick = () => doExport({ contentOnly: true, includeMusic: incMusic2.checked }, 'content.json', b2);

      const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
      const mode = el('select', { class: 'input' }, el('option', { value: 'merge' }, 'ادغام (اطلاعات فعلی می‌مونه و موارد فایل اضافه/به‌روز می‌شن)'), el('option', { value: 'replace' }, 'جایگزینی کامل (اطلاعات فعلی پاک می‌شه)'));
      const b3 = el('button', { class: 'btn btn-soft' }, '📂 انتخاب فایل پشتیبان و بازیابی');
      b3.onclick = () => file.click();
      file.onchange = async () => {
        const f = file.files[0]; file.value = ''; if (!f) return;
        let data;
        try { data = JSON.parse(await f.text()); } catch (e) { return toast('این فایل JSON معتبر نیست', 'error'); }
        if (!data || data.app !== 'NASIM WORLD') return toast('این فایل، پشتیبان NASIM WORLD نیست', 'error');
        const counts = Object.entries(data.stores || {}).map(([k, v]) => `${k}: ${fa(Array.isArray(v) ? v.length : 0)}`).join('، ');
        const ok = await NW.ui.confirm(`فایل ساخته‌شده در ${data.createdAt ? J.pretty(jdateOf(new Date(data.createdAt))) : '؟'}\n(${counts})\n\nحالت: ${mode.value === 'replace' ? 'جایگزینی کامل ⚠️' : 'ادغام'}\nادامه بدم؟`, { danger: mode.value === 'replace', okText: 'بازیابی' });
        if (!ok) return;
        b3.disabled = true;
        const close = toast('در حال بازیابی…', 'info', 120000);
        try {
          await NW.backup.importAll(data, mode.value);
          close(); toast('بازیابی کامل شد 🎉 صفحه دوباره بارگذاری می‌شه…', 'success');
          setTimeout(() => location.reload(), 1400);
        } catch (e) { close(); toast('بازیابی ناموفق: ' + e.message, 'error', 7000); b3.disabled = false; }
      };
      const last = NW.local.get('last_backup', null);
      c.append(sectionHead('💾 پشتیبان‌گیری و انتقال', last ? `آخرین پشتیبان: ${J.pretty(jdateOf(new Date(last)))}` : 'هنوز پشتیبانی نگرفتی — پیشنهاد می‌کنم همین الان یکی بگیری 🙂'),
        el('div', { class: 'card adm-warn' }, el('strong', null, '⚠️ نکته مهم: '), 'اطلاعات این سایت داخل خود مرورگر (IndexedDB) ذخیره می‌شه. یعنی عکس‌هایی که اینجا اضافه می‌کنی فقط روی همین مرورگر و همین دستگاه هستن و خودکار روی گوشی نسیم نمیان. برای انتقال از یکی از روش‌های زیر استفاده کن.'),
        prog,
        el('div', { class: 'adm-cards' },
          el('div', { class: 'card' }, el('h3', null, '🌍 روش ۱: انتشار روی سایت (پیشنهادی)'),
            el('p', null, 'یه فایل content.json می‌سازه که شامل عکس‌ها، خاطرات، تایم‌لاین، دفتر، نامه‌ها، پیام‌ها و سؤال‌هاست (بدون رمز و پیشرفت تو).'),
            el('ol', { class: 'small-note' },
              el('li', null, 'فایل رو بساز و دانلود کن.'),
              el('li', null, 'تو GitHub برو داخل پوشه assets/data مخزنت → Add file → Upload files → فایل content.json → Commit changes.'),
              el('li', null, 'بعد از ۱ تا ۲ دقیقه، هر کسی سایت رو باز کنه محتوای جدید رو خودکار دریافت می‌کنه.')),
            el('label', { class: 'check' }, incMusic2, ' شامل آهنگ‌ها هم باشه (فایل خیلی حجیم می‌شه؛ GitHub فایل‌های بالای ۱۰۰ مگابایت رو قبول نمی‌کنه)'),
            b2),
          el('div', { class: 'card' }, el('h3', null, '📦 روش ۲: فایل پشتیبان کامل'),
            el('p', null, 'برای نگهداری امن از همه‌چیز، یا فرستادن برای نسیم تا از همین پنل بازیابی کنه (مثلاً با تلگرام یا ایمیل).'),
            el('label', { class: 'check' }, incMusic1, ' شامل آهنگ‌ها'),
            b1),
          el('div', { class: 'card' }, el('h3', null, '♻️ بازیابی از فایل'),
            el('p', null, 'فایل پشتیبان (یا content.json) رو انتخاب کن.'),
            el('div', { class: 'field' }, el('label', null, 'روش بازیابی'), mode),
            b3, file)));
    }
  };

  NW.admin = { auth };
})();
