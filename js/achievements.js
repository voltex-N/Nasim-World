/* =========================================================
   achievements.js — سیستم دستاوردها
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa } = NW.ui;

  const ALL = [
    { id: 'gift', icon: '🎁', title: 'هدیه باز شد', desc: 'جعبه هدیه NASIM WORLD رو باز کردی.' },
    { id: 'first_letter', icon: '💌', title: 'اولین نامه', desc: 'اولین نامه مخفی رو پیدا کردی.' },
    { id: 'five_letters', icon: '📮', title: 'کارآگاه عشق', desc: '۵ تا نامه مخفی پیدا کردی.' },
    { id: 'all_letters', icon: '💝', title: 'همه نامه‌ها', desc: 'تمام نامه‌های مخفی رو پیدا کردی!' },
    { id: 'final_letter', icon: '💜', title: 'نامه‌ی اصلی', desc: 'نامه‌ی اصلی امیر رو خوندی.' },
    { id: 'first_game', icon: '🎮', title: 'اولین بازی', desc: 'اولین بازی‌ات رو انجام دادی.' },
    { id: 'five_games', icon: '🕹️', title: 'گیمر قشنگ', desc: '۵ بازی مختلف رو با موفقیت تموم کردی.' },
    { id: 'all_games', icon: '🏆', title: 'قهرمان دنیای نسیم', desc: 'همه ۱۲ بازی رو با موفقیت تموم کردی!' },
    { id: 'first_memory', icon: '📸', title: 'اولین خاطره', desc: 'اولین خاطره به گالری اضافه شد.' },
    { id: 'first_diary', icon: '📔', title: 'نویسنده کوچولو', desc: 'اولین صفحه دفتر خاطرات نوشته شد.' },
    { id: 'first_event', icon: '🗓️', title: 'قصه ادامه داره', desc: 'یه اتفاق جدید به تایم‌لاین اضافه شد.' },
    { id: 'engine', icon: '🚗', title: 'استارت چلنجر', desc: 'موتور Dodge Challenger رو روشن کردی.' },
    { id: 'first_song', icon: '🎵', title: 'دی‌جی نسیم', desc: 'اولین آهنگ رو به اتاق موسیقی اضافه کردی.' },
    { id: 'lab', icon: '💻', title: 'دانشمند کوچولو', desc: 'وارد آزمایشگاه برنامه‌نویسی شدی.' },
    { id: 'first_run', icon: '🐍', title: 'Hello, Python!', desc: 'اولین کد پایتونت رو اجرا کردی.' },
    { id: 'explorer', icon: '🧭', title: 'کاشف دنیای نسیم', desc: 'همه بخش‌های سایت رو دیدی.' }
  ];
  const LIST = ALL.filter(x => x.id !== 'lab' || NW.LAB_READY);
  const SECTIONS = ['home', 'music', 'memories', 'games', 'timeline', 'diary', ...(NW.LAB_READY ? ['lab'] : []), 'achievements', 'letters'];

  const state = () => NW.local.get('achievements', {});
  const ach = {
    LIST, SECTIONS,
    isUnlocked: id => !!state()[id],
    count: () => Object.keys(state()).filter(k => LIST.some(a => a.id === k)).length,
    total: () => LIST.length,
    unlock(id) {
      const s = state();
      if (s[id]) return false;
      const a = LIST.find(x => x.id === id); if (!a) return false;
      s[id] = Date.now(); NW.local.set('achievements', s);
      show(a);
      document.dispatchEvent(new CustomEvent('nw:stats'));
      return true;
    },
    markVisit(view) {
      if (!SECTIONS.includes(view)) return;
      const v = NW.local.get('visited', []);
      if (!v.includes(view)) { v.push(view); NW.local.set('visited', v); }
      if (view === 'lab') ach.unlock('lab');
      if (SECTIONS.every(s => v.includes(s))) ach.unlock('explorer');
    },
    visitedCount: () => NW.local.get('visited', []).length
  };

  /* صف نمایش تا چند دستاورد هم‌زمان روی هم نیفتند */
  const queue = []; let showing = false;
  function show(a) { queue.push(a); if (!showing) next(); }
  function next() {
    const a = queue.shift(); if (!a) { showing = false; return; }
    showing = true;
    const b = el('div', { class: 'ach-pop' },
      el('div', { class: 'ach-pop-ic' }, a.icon),
      el('div', null, el('small', null, '🏅 دستاورد جدید باز شد!'), el('strong', null, a.title), el('p', null, a.desc)));
    document.body.appendChild(b);
    requestAnimationFrame(() => b.classList.add('show'));
    setTimeout(() => { b.classList.remove('show'); setTimeout(() => { b.remove(); next(); }, 500); }, 3600);
  }

  /* صفحه دستاوردها */
  NW.views = NW.views || {};
  NW.views.achievements = {
    title: 'دستاوردها',
    render(root) {
      const s = state();
      root.appendChild(NW.ui.pageHead('🏅', 'دستاوردها', `${fa(ach.count())} از ${fa(LIST.length)} دستاورد باز شده`));
      const pct = Math.round(ach.count() / LIST.length * 100);
      root.appendChild(el('div', { class: 'card progress-card' },
        el('div', { class: 'progress' }, el('div', { class: 'progress-bar', style: { width: pct + '%' } })),
        el('p', { class: 'muted center' }, `${fa(pct)}٪ از دنیای نسیم رو فتح کردی 💪`)));
      const grid = el('div', { class: 'ach-grid' });
      LIST.forEach((a, i) => {
        const open = !!s[a.id];
        grid.appendChild(el('div', { class: `ach-card ${open ? 'open' : 'locked'} reveal`, style: { animationDelay: i * 40 + 'ms' } },
          el('div', { class: 'ach-ic' }, open ? a.icon : '🔒'),
          el('h3', null, a.title),
          el('p', null, a.desc),
          el('span', { class: 'chip' }, open ? '✓ ' + window.Jalali.pretty(window.Jalali.str(...Object.values(window.Jalali.toJalali(new Date(s[a.id]))))) : 'قفل')));
      });
      root.appendChild(grid);
    }
  };
  NW.ach = ach;
})();
