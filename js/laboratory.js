/* =========================================================
   laboratory.js — آزمایشگاه پایتون (ظاهر VS Code)
   ویرایشگر: Monaco (از CDN) — اگر لود نشد، ویرایشگر ساده جایگزین می‌شود
   اجرا: Pyodide داخل Web Worker (js/pyworker.js) با محدودیت زمان و خروجی
   ========================================================= */
(function () {
  'use strict';
  const NW = window.NW;
  const { el, fa, toast } = NW.ui;

  const MONACO_VER = '0.52.2';
  // چند آینه (Mirror) برای وقتی که یکی از CDNها کند یا فیلتر باشد
  const MONACO_BASES = [
    `https://cdn.jsdelivr.net/npm/monaco-editor@${MONACO_VER}/min/`,
    `https://fastly.jsdelivr.net/npm/monaco-editor@${MONACO_VER}/min/`,
    `https://unpkg.com/monaco-editor@${MONACO_VER}/min/`
  ];
  const PYODIDE_VER = '0.27.2';
  function pyodideCandidates() {
    const list = [];
    // اگر پوشه assets/pyodide روی سایت باشد، اول از همان خوانده می‌شود (کاملاً آفلاین)
    if (/^https?:$/.test(location.protocol)) list.push(new URL('assets/pyodide/', location.href).href);
    list.push(`https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VER}/full/`,
      `https://fastly.jsdelivr.net/pyodide/v${PYODIDE_VER}/full/`,
      `https://unpkg.com/pyodide@${PYODIDE_VER}/`);
    return list;
  }
  const OUTPUT_LIMIT = 200000;       // حداکثر کاراکتر خروجی در هر اجرا
  const FILE_RE = /^[A-Za-z_][A-Za-z0-9_]*\.py$/;

  /* ---------------- Python runner (مشترک بین بازدیدها) ---------------- */
  const runner = {
    worker: null, ready: false, version: '', pending: null, timer: null, running: false, outChars: 0, listeners: new Set(),
    emit(ev) { runner.listeners.forEach(fn => fn(ev)); },
    ensure() {
      if (runner.worker) return;
      runner.ready = false;
      try {
        // Worker از روی Blob ساخته می‌شود تا روی file:// هم کار کند
        const src = '(' + window.NW_PYWORKER.toString() + ')();';
        const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        runner.worker = new Worker(url);
        runner.worker.postMessage({ type: 'init', candidates: pyodideCandidates() });
      } catch (e) {
        runner.emit({ type: 'fatal', text: 'Web Worker در این مرورگر ساخته نشد: ' + e.message });
        return;
      }
      runner.worker.onmessage = e => {
        const m = e.data;
        if (m.type === 'ready') {
          runner.ready = true; runner.version = m.py;
          if (runner.pending) { const p = runner.pending; runner.pending = null; runner.send(p); }
        }
        if (m.type === 'out' || m.type === 'err') {
          runner.outChars += m.text.length;
          if (runner.outChars > OUTPUT_LIMIT) { runner.kill(`خروجی بیش از حد طولانی شد (بیش از ${OUTPUT_LIMIT.toLocaleString()} کاراکتر)؛ اجرا متوقف شد.`); return; }
        }
        if (m.type === 'done') { clearTimeout(runner.timer); runner.running = false; }
        if (m.type === 'fatal') { runner.running = false; runner.pending = null; runner.worker.terminate(); runner.worker = null; }
        runner.emit(m);
      };
      runner.worker.onerror = e => { e.preventDefault(); runner.emit({ type: 'fatal', text: e.message || 'خطای Worker' }); };
    },
    run(payload) {
      runner.ensure();
      if (!runner.worker) return;
      runner.running = true; runner.outChars = 0;
      if (!runner.ready) { runner.pending = payload; runner.emit({ type: 'status', text: 'Python در حال آماده شدن است؛ بعد از آماده شدن، کد خودکار اجرا می‌شود…' }); return; }
      runner.send(payload);
    },
    send(payload) {
      runner.worker.postMessage({ type: 'run', ...payload });
      clearTimeout(runner.timer);
      runner.timer = setTimeout(() => runner.kill(`اجرا بیشتر از ${payload.timeout} ثانیه طول کشید و متوقف شد (احتمالاً حلقه بی‌نهایت؟).`), payload.timeout * 1000);
    },
    /** توقف اجرا: Worker کشته می‌شود و دفعه بعد دوباره ساخته می‌شود */
    kill(reason) {
      clearTimeout(runner.timer);
      if (runner.worker) runner.worker.terminate();
      runner.worker = null; runner.ready = false; runner.running = false; runner.pending = null;
      runner.emit({ type: 'killed', text: reason });
    }
  };

  /* ---------------- Monaco loader ---------------- */
  let monacoPromise = null;
  function tryMonaco(base) {
    return new Promise((resolve, reject) => {
      // Workerهای Monaco از دامنه دیگر لود می‌شوند؛ با یک Blob واسط مشکل CORS حل می‌شود
      window.MonacoEnvironment = {
        getWorkerUrl() {
          const code = `self.MonacoEnvironment={baseUrl:'${base}'};importScripts('${base}vs/base/worker/workerMain.js');`;
          return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        }
      };
      NW.ui.loadScript(base + 'vs/loader.js', 15000).then(() => {
        const req = window.require;
        req.config({ paths: { vs: base + 'vs' } });
        const t = setTimeout(() => reject(new Error('timeout')), 25000);
        req(['vs/editor/editor.main'], () => { clearTimeout(t); defineTheme(window.monaco); resolve(window.monaco); }, err => { clearTimeout(t); reject(err); });
      }).catch(reject);
    });
  }
  function loadMonaco() {
    if (window.monaco) return Promise.resolve(window.monaco);
    if (monacoPromise) return monacoPromise;
    monacoPromise = (async () => {
      let last;
      for (const base of MONACO_BASES) {
        try { return await tryMonaco(base); } catch (e) { last = e; window.require = undefined; window.define = undefined; }
      }
      throw last || new Error('monaco');
    })();
    monacoPromise.catch(() => { monacoPromise = null; });
    return monacoPromise;
  }
  function defineTheme(monaco) {
    monaco.editor.defineTheme('nasim-dark', {
      base: 'vs-dark', inherit: true,
      rules: [
        { token: 'comment', foreground: '8b7c9c', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'ff79c6' },
        { token: 'string', foreground: 'f1fa8c' },
        { token: 'number', foreground: 'bd93f9' },
        { token: 'identifier', foreground: 'f8f8f2' },
        { token: 'type', foreground: '8be9fd' }
      ],
      colors: {
        'editor.background': '#1e1b26', 'editor.lineHighlightBackground': '#2a2535', 'editorLineNumber.foreground': '#6b6080',
        'editorLineNumber.activeForeground': '#9cafff', 'editorCursor.foreground': '#6f8bff', 'editor.selectionBackground': '#ff6fae44',
        'editorIndentGuide.background1': '#2f2a3a'
      }
    });
  }

  /* ---------------- ویرایشگر ساده جایگزین ---------------- */
  function fallbackEditor(host, onChange, onRun, onSave) {
    const gutter = el('div', { class: 'fb-gutter', 'aria-hidden': 'true' });
    const ta = el('textarea', { class: 'fb-ta', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off' });
    const pos = { line: 1, col: 1 };
    const lines = () => { const n = ta.value.split('\n').length; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); };
    ta.addEventListener('input', () => { lines(); onChange(ta.value); });
    ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = ta.selectionStart;
        ta.setRangeText('    ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input'));
      } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        // حفظ تورفتگی خط قبل (و یک سطح بیشتر بعد از «:»)
        const s = ta.selectionStart, before = ta.value.slice(0, s);
        const cur = before.slice(before.lastIndexOf('\n') + 1);
        let ind = (cur.match(/^\s*/) || [''])[0];
        if (/:\s*$/.test(cur)) ind += '    ';
        e.preventDefault(); ta.setRangeText('\n' + ind, s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input'));
      }
    });
    const upd = () => { const b = ta.value.slice(0, ta.selectionStart).split('\n'); pos.line = b.length; pos.col = b[b.length - 1].length + 1; host.dispatchEvent(new CustomEvent('cursor', { detail: pos })); };
    ta.addEventListener('keyup', upd); ta.addEventListener('click', upd);
    host.append(el('div', { class: 'fb-editor' }, gutter, ta));
    return {
      setValue(v) { ta.value = v; lines(); ta.scrollTop = 0; },
      getValue: () => ta.value,
      focus: () => ta.focus(),
      dispose() { }
    };
  }

  /* ---------------- نمای آزمایشگاه ---------------- */
  let view = null;
  NW.views = NW.views || {};
  NW.views.lab = {
    title: 'آزمایشگاه پایتون',
    async render(root, params) {
      if (!NW.LAB_READY && !(params && params[0] === 'dev')) {
        root.appendChild(el('div', { class: 'coming-soon' },
          el('div', { class: 'cs-ic' }, '🔒'),
          el('h1', null, 'بزودی…'),
          el('p', null, 'آزمایشگاه پایتون هنوز آماده نیست. امیر داره آماده‌ش می‌کنه 💜'),
          el('a', { class: 'btn btn-primary', href: '#/home' }, 'برگشت به خانه')));
        return;
      }
      view = createLab(root);
      await view.init();
    },
    destroy() { if (view) view.destroy(); view = null; }
  };

  function createLab(root) {
    let files = [], openTabs = [], active = null, editor = null, isMonaco = false, models = new Map(), saveT, disposed = false;
    const timeout = () => +NW.local.get('lab_timeout', 10);

    /* --- ساختار --- */
    const runBtn = el('button', { class: 'lab-run', title: 'اجرا (Ctrl+Enter)' }, '▶ Run');
    const stopBtn = el('button', { class: 'lab-stop', title: 'توقف اجرا', disabled: true }, '■ Stop');
    const title = el('span', { class: 'lab-title' }, 'Nasim Lab');
    const fileList = el('ul', { class: 'lab-files' });
    const sidebar = el('aside', { class: 'lab-sidebar' },
      el('div', { class: 'lab-side-head' }, el('span', null, 'EXPLORER'),
        el('div', null,
          el('button', { class: 'lab-ic', title: 'فایل جدید', onclick: newFile }, '＋'),
          el('button', { class: 'lab-ic', title: 'بستن پنل', onclick: () => toggleSide(false) }, '‹'))),
      el('div', { class: 'lab-folder' }, '▾ NASIM-LAB'),
      fileList,
      el('div', { class: 'lab-side-tip' }, 'نکته: می‌تونی از فایل‌های دیگه import کنی؛ مثلاً ', el('code', null, 'from love_utils import days_together')));
    const tabs = el('div', { class: 'lab-tabs' });
    const editorHost = el('div', { class: 'lab-editor' }, el('div', { class: 'lab-editor-loading' }, 'در حال بارگذاری ویرایشگر…'));
    const term = el('pre', { class: 'lab-term', 'aria-live': 'polite' });
    const stdin = el('textarea', { class: 'lab-stdin', spellcheck: 'false', placeholder: 'ورودی برنامه (برای input())\nهر خط = یک بار input()\n\nمثلاً:\nNasim\n20' });
    stdin.value = NW.local.get('lab_stdin', '');
    stdin.oninput = NW.ui.debounce(() => NW.local.set('lab_stdin', stdin.value), 300);
    const panelTabs = el('div', { class: 'lab-panel-tabs' });
    const termTab = el('button', { class: 'on' }, 'TERMINAL'), inTab = el('button', null, 'INPUT (stdin)');
    termTab.onclick = () => showPanel('term'); inTab.onclick = () => showPanel('in');
    panelTabs.append(termTab, inTab, el('span', { class: 'grow' }),
      el('button', { class: 'lab-ic', title: 'پاک کردن ترمینال', onclick: () => { term.innerHTML = ''; } }, '🗑'));
    const panel = el('div', { class: 'lab-panel' }, panelTabs, term, stdin);
    stdin.hidden = true;
    const stPy = el('span', null, '🐍 Python: آماده نشده');
    const stPos = el('span', null, 'Ln 1, Col 1');
    const stSave = el('span', null, '✓ ذخیره شده');
    const tSel = el('select', { class: 'lab-timeout', title: 'حداکثر زمان اجرا' }, [5, 10, 20, 30, 60].map(s => el('option', { value: s }, `⏱ ${s}s`)));
    tSel.value = timeout(); tSel.onchange = () => NW.local.set('lab_timeout', +tSel.value);
    const lab = el('div', { class: 'lab', dir: 'ltr' },
      el('div', { class: 'lab-titlebar' },
        el('div', { class: 'lab-dots' }, el('i'), el('i'), el('i')),
        el('button', { class: 'lab-ic lab-menu', title: 'فایل‌ها', onclick: () => toggleSide() }, '☰'),
        title, el('span', { class: 'grow' }), runBtn, stopBtn),
      el('div', { class: 'lab-body' },
        el('nav', { class: 'lab-activity' },
          el('button', { class: 'lab-act on', title: 'Explorer', onclick: () => toggleSide() }, '📁'),
          el('button', { class: 'lab-act', title: 'اجرا', onclick: run }, '▶'),
          el('button', { class: 'lab-act', title: 'راهنما', onclick: help }, '❔'),
          el('span', { class: 'grow' }),
          el('a', { class: 'lab-act', title: 'برگشت به دنیای نسیم', href: '#/home' }, '💜')),
        sidebar,
        el('section', { class: 'lab-main' }, tabs, editorHost, panel)),
      el('div', { class: 'lab-status' }, stPy, el('span', { class: 'grow' }), stSave, stPos, el('span', null, 'UTF-8'), el('span', null, 'Python'), tSel));
    root.appendChild(lab);
    if (innerWidth < 760) lab.classList.add('side-closed');

    /* --- ترمینال --- */
    function print(text, cls) {
      const s = el('span', { class: cls || '' }, text);
      term.appendChild(s);
      while (term.childNodes.length > 3000) term.removeChild(term.firstChild);
      term.scrollTop = term.scrollHeight;
    }
    function showPanel(w) {
      termTab.classList.toggle('on', w === 'term'); inTab.classList.toggle('on', w === 'in');
      term.hidden = w !== 'term'; stdin.hidden = w !== 'in';
      if (w === 'in') stdin.focus();
    }
    const onRunner = ev => {
      if (disposed) return;
      if (ev.type === 'status') { stPy.textContent = '🐍 ' + ev.text; print('• ' + ev.text + '\n', 't-info'); }
      else if (ev.type === 'ready') { stPy.textContent = `🐍 Python ${ev.py} (Pyodide)`; print(`✓ Python ${ev.py} آماده‌ست\n`, 't-ok'); }
      else if (ev.type === 'out') print(ev.text);
      else if (ev.type === 'err') print(ev.text, 't-err');
      else if (ev.type === 'info') print(ev.text, 't-info');
      else if (ev.type === 'done') {
        print(`\n[${ev.failed ? 'خطا' : 'پایان'} — ${ev.ms} ms]\n`, ev.failed ? 't-err' : 't-dim');
        setRunning(false);
        NW.ach.unlock('first_run');
      } else if (ev.type === 'killed') { print('\n⛔ ' + ev.text + '\n', 't-err'); setRunning(false); stPy.textContent = '🐍 Python: متوقف شد (اجرای بعدی دوباره بارگذاری می‌شود)'; }
      else if (ev.type === 'fatal') {
        print('\n💔 Python بارگذاری نشد. همه‌ی منبع‌ها امتحان شدن:\n' + ev.text + '\n\nاگه اینترنت وصله، احتمالاً CDN فیلتر یا خیلی کنده. می‌تونی پایتون رو داخل خود سایت بذاری تا بدون CDN کار کنه (راهنما تو README، بخش «پایتون آفلاین»). بعد دوباره Run رو بزن.\n', 't-err');
        setRunning(false); stPy.textContent = '🐍 Python: در دسترس نیست';
      }
    };
    runner.listeners.add(onRunner);
    function setRunning(on) { runBtn.disabled = on; stopBtn.disabled = !on; lab.classList.toggle('running', on); }

    /* --- فایل‌ها --- */
    async function loadFiles() {
      files = (await NW.db.all('labfiles')).sort((a, b) => a.name.localeCompare(b.name));
      if (!files.length) {
        for (const f of NW.DEFAULTS.labFiles) await NW.db.put('labfiles', { ...f, updatedAt: Date.now() });
        files = (await NW.db.all('labfiles')).sort((a, b) => a.name.localeCompare(b.name));
      }
    }
    function renderFiles() {
      fileList.innerHTML = '';
      files.forEach(f => {
        fileList.appendChild(el('li', { class: f.id === (active && active.id) ? 'on' : '', onclick: () => openFile(f.id) },
          el('span', { class: 'py-ic' }, '🐍'), el('span', { class: 'fname' }, f.name),
          el('button', { class: 'lab-ic', title: 'تغییر نام', onclick: e => { e.stopPropagation(); renameFile(f); } }, '✎'),
          el('button', { class: 'lab-ic', title: 'حذف', onclick: e => { e.stopPropagation(); deleteFile(f); } }, '🗑')));
      });
    }
    function renderTabs() {
      tabs.innerHTML = '';
      openTabs.forEach(id => {
        const f = files.find(x => x.id === id); if (!f) return;
        tabs.appendChild(el('div', { class: `lab-tab ${active && active.id === id ? 'on' : ''}`, onclick: () => openFile(id) },
          el('span', { class: 'py-ic' }, '🐍'), f.name,
          el('button', { class: 'lab-x', title: 'بستن', onclick: e => { e.stopPropagation(); closeTab(id); } }, '×')));
      });
      title.textContent = active ? `${active.name} — Nasim Lab` : 'Nasim Lab';
    }
    function openFile(id) {
      const f = files.find(x => x.id === id); if (!f) return;
      if (active) flush();
      active = f;
      if (!openTabs.includes(id)) openTabs.push(id);
      if (isMonaco) {
        let model = models.get(id);
        if (!model) { model = window.monaco.editor.createModel(f.content, 'python'); models.set(id, model); }
        editor.setModel(model);
      } else editor.setValue(f.content);
      renderFiles(); renderTabs();
      NW.local.set('lab_active', id);
      if (innerWidth < 760) toggleSide(false);
      editor.focus();
    }
    function closeTab(id) {
      openTabs = openTabs.filter(x => x !== id);
      if (active && active.id === id) {
        flush();
        const next = openTabs[openTabs.length - 1] || (files[0] && files[0].id);
        active = null;
        if (next) openFile(next);
      }
      renderTabs();
    }
    function validName(name, except) {
      name = name.trim();
      if (!name.endsWith('.py')) name += '.py';
      if (!FILE_RE.test(name)) { toast('اسم فایل فقط حروف انگلیسی، عدد و _ (مثلاً my_game.py)', 'warn', 4500); return null; }
      if (files.some(f => f.name.toLowerCase() === name.toLowerCase() && f.id !== except)) { toast('فایلی با این اسم وجود داره', 'warn'); return null; }
      return name;
    }
    async function askName(def) {
      return new Promise(res => {
        const inp = el('input', { class: 'input en', value: def, dir: 'ltr' });
        const form = el('form', null, el('div', { class: 'field' }, el('label', null, 'اسم فایل'), inp),
          el('div', { class: 'row-end' }, el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => m.close(null) }, 'انصراف'), el('button', { class: 'btn btn-primary' }, 'تأیید')));
        form.onsubmit = e => { e.preventDefault(); m.close(inp.value); };
        const m = NW.ui.modal(form, { title: '🐍 فایل پایتون', class: 'modal-sm', onClose: v => res(v) });
        setTimeout(() => inp.select(), 150);
      });
    }
    async function newFile() {
      const raw = await askName('new_file.py'); if (raw == null) return;
      const name = validName(raw); if (!name) return newFile();
      const f = { id: NW.uid(), name, content: `# ${name}\n\nprint("Hello from ${name} 💜")\n`, updatedAt: Date.now() };
      await NW.db.put('labfiles', f);
      files.push(f); files.sort((a, b) => a.name.localeCompare(b.name));
      openFile(f.id);
    }
    async function renameFile(f) {
      const raw = await askName(f.name); if (raw == null) return;
      const name = validName(raw, f.id); if (!name) return;
      f.name = name; f.updatedAt = Date.now();
      await NW.db.put('labfiles', f);
      renderFiles(); renderTabs();
    }
    async function deleteFile(f) {
      if (files.length <= 1) { toast('حداقل یه فایل باید بمونه 🙂', 'warn'); return; }
      if (!await NW.ui.confirm(`فایل «${f.name}» حذف شود؟`, { danger: true, okText: 'حذف' })) return;
      if (active && active.id === f.id) flush();
      files = files.filter(x => x.id !== f.id);
      const m = models.get(f.id); if (m) { m.dispose(); models.delete(f.id); }
      openTabs = openTabs.filter(x => x !== f.id);
      if (active && active.id === f.id) { active = null; openFile(openTabs[0] || files[0].id); }
      await NW.ui.undoDelete('labfiles', f, f.name, async () => { await loadFiles(); renderFiles(); renderTabs(); });
      renderFiles(); renderTabs();
    }
    /* ذخیره خودکار */
    function current() { return isMonaco ? (models.get(active.id) || editor.getModel()).getValue() : editor.getValue(); }
    function changed() {
      if (!active) return;
      stSave.textContent = '● ذخیره نشده'; stSave.className = 'unsaved';
      clearTimeout(saveT); saveT = setTimeout(flush, 700);
    }
    function flush() {
      clearTimeout(saveT);
      if (!active || !editor) return;
      const v = current();
      if (v === active.content) { stSave.textContent = '✓ ذخیره شده'; stSave.className = ''; return; }
      active.content = v; active.updatedAt = Date.now();
      NW.db.put('labfiles', active).then(() => { if (!disposed) { stSave.textContent = '✓ ذخیره شده'; stSave.className = ''; } })
        .catch(e => toast('ذخیره نشد: ' + e.message, 'error'));
    }

    /* --- اجرا --- */
    function run() {
      if (!active || runner.running) return;
      flush();
      showPanel('term');
      term.innerHTML = '';
      print(`$ python ${active.name}\n`, 't-cmd');
      setRunning(true);
      runner.run({ files: files.map(f => ({ name: f.name, content: f.id === active.id ? current() : f.content })), main: active.name, stdin: stdin.value, timeout: timeout() });
    }
    runBtn.onclick = run;
    stopBtn.onclick = () => runner.kill('اجرا توسط تو متوقف شد.');

    function toggleSide(force) { lab.classList.toggle('side-closed', force === undefined ? undefined : !force); }
    function help() {
      NW.ui.modal(el('div', { class: 'lab-help' },
        el('p', null, '💻 این یه محیط واقعی پایتونه که داخل خود مرورگر اجرا می‌شه (با Pyodide).'),
        el('ul', null,
          el('li', null, '▶ Run یا Ctrl+Enter: اجرای فایل باز'),
          el('li', null, '■ Stop: توقف فوری (مثلاً برای حلقه بی‌نهایت)'),
          el('li', null, 'Ctrl+S: ذخیره (البته خودکار هم ذخیره می‌شه)'),
          el('li', null, 'تب INPUT: ورودی‌های input() رو اونجا بنویس؛ هر خط یه ورودی'),
          el('li', null, 'فایل‌ها می‌تونن همدیگه رو import کنن'),
          el('li', null, 'کتابخونه‌هایی مثل numpy خودکار دانلود می‌شن (نیاز به اینترنت)'),
          el('li', null, 'برای جلوگیری از هنگ کردن، هر اجرا محدودیت زمانی داره (از نوار پایین قابل تغییره)')),
        el('p', { class: 'muted' }, 'بار اول، دانلود Python چند ثانیه طول می‌کشه؛ بعدش مرورگر کشش می‌کنه.')), { title: '❔ راهنمای آزمایشگاه' });
    }
    const onKey = e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'Enter') { e.preventDefault(); run(); }
      else if (e.key === 's' || e.key === 'S') { e.preventDefault(); flush(); toast('ذخیره شد 💾', 'success', 1500); }
    };
    document.addEventListener('keydown', onKey);

    return {
      async init() {
        await loadFiles();
        const want = NW.local.get('lab_active', null);
        // ویرایشگر
        try {
          const monaco = await loadMonaco();
          if (disposed) return;
          editorHost.innerHTML = '';
          editor = monaco.editor.create(editorHost, {
            theme: 'nasim-dark', automaticLayout: true, fontSize: innerWidth < 600 ? 13 : 15, fontFamily: "'Fira Code', Consolas, monospace", fontLigatures: true,
            minimap: { enabled: innerWidth > 900 }, scrollBeyondLastLine: false, tabSize: 4, insertSpaces: true, renderWhitespace: 'selection',
            smoothScrolling: true, cursorBlinking: 'smooth', padding: { top: 10 }, wordWrap: 'off'
          });
          isMonaco = true;
          editor.onDidChangeModelContent(changed);
          editor.onDidChangeCursorPosition(e => { stPos.textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`; });
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, run);
          editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => { flush(); toast('ذخیره شد 💾', 'success', 1500); });
        } catch (e) {
          if (disposed) return;
          editorHost.innerHTML = '';
          editor = fallbackEditor(editorHost, changed, run, flush);
          editorHost.addEventListener('cursor', ev => { stPos.textContent = `Ln ${ev.detail.line}, Col ${ev.detail.col}`; });
          print('ℹ️ ویرایشگر Monaco (VS Code) از هیچ‌کدوم از CDNها لود نشد. ویرایشگر ساده فعاله و همه‌چیز ذخیره می‌شه.\n', 't-info');
        }
        openFile((files.find(f => f.id === want) || files.find(f => f.name === 'main.py') || files[0]).id);
        if (runner.ready) stPy.textContent = `🐍 Python ${runner.version} (Pyodide)`;
        else { print('سلام نسیم! 💜 کدت رو بنویس و ▶ Run رو بزن.\n', 't-dim'); runner.ensure(); }
      },
      destroy() {
        flush();
        disposed = true;
        runner.listeners.delete(onRunner);
        document.removeEventListener('keydown', onKey);
        if (isMonaco && editor) { editor.dispose(); models.forEach(m => m.dispose()); }
      }
    };
  }

  NW.lab = { runner };
})();
