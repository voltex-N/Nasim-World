/* =========================================================
   main.js — راه‌اندازی NASIM WORLD
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { $, el } = NW.ui;

  async function loadSettings() {
    const saved = await NW.db.kvGet('settings', {});
    NW.settings = Object.assign({}, NW.DEFAULTS.settings, saved || {});
  }
  NW.saveSettings = async (patch) => {
    NW.settings = Object.assign({}, NW.settings, patch);
    await NW.db.kvSet('settings', NW.settings);
  };

  /** دادهٔ اولیه فقط بار اول */
  async function seed() {
    const seeded = await NW.db.kvGet('seeded', false);
    if (seeded) return;
    for (const t of NW.DEFAULTS.timeline) await NW.db.put('timeline', { ...t, createdAt: Date.now() });
    for (const f of NW.DEFAULTS.labFiles) await NW.db.put('labfiles', { ...f, updatedAt: Date.now() });
    await NW.db.kvSet('seeded', true);
  }

  /** پس‌زمینه قلب و ستاره‌های شناور (سبک و بدون جاوااسکریپت سنگین) */
  /** پس‌زمینه ثابت (برای سبک بودن سایت، المان شناور نداریم) */
  function sky() { /* intentionally empty */ }

  function showApp() {
    const app = $('#app');
    app.hidden = false;
    requestAnimationFrame(() => app.classList.add('show'));
    NW.router.start();
  }

  async function boot() {
    sky();
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* */ }
    await NW.db.open();
    await loadSettings();
    await seed();
    const synced = await NW.backup.syncContentPack();
    if (synced) await loadSettings();
    await Promise.all([NW.letters.load(), NW.messages.load()]);

    const goingAdmin = /^#\/admin/.test(location.hash);
    if (goingAdmin) {
      $('#gift-screen').remove();
      showApp();
      return;
    }
    // جعبه هدیه فقط بار اول باز می‌شود؛ دفعات بعد مستقیم خوش‌آمدگویی
    if (NW.local.get('gift_opened', false)) {
      $('#gift-screen').remove();
      showApp();
      setTimeout(() => {
        NW.ui.toast('خوش اومدی نسیم 💜', 'success', 3500);
        NW.messages.showWelcome();
      }, 600);
      if (synced) setTimeout(() => NW.ui.toast('محتوای تازه به دنیای نسیم اضافه شد ✨', 'success'), 1200);
      return;
    }
    NW.gift.run(() => {
      NW.local.set('gift_opened', true);
      showApp();
      NW.ach.unlock('gift');
      setTimeout(() => NW.messages.showWelcome(), 700);
      if (synced) NW.ui.toast('محتوای تازه به دنیای نسیم اضافه شد ✨', 'success');
    });
  }

  window.addEventListener('error', e => console.error('NW error:', e.message));
  window.addEventListener('unhandledrejection', e => console.error('NW promise:', e.reason));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
