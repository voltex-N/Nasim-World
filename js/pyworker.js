/* =========================================================
   pyworker.js — اجرای واقعی Python با Pyodide داخل Web Worker

   این فایل به‌صورت یک تابع تعریف می‌شود و laboratory.js از روی آن یک
   Blob Worker می‌سازد. به این ترتیب حتی وقتی سایت مستقیم از فایل
   (file://) باز شود هم Worker ساخته می‌شود.
   چون کد در Worker اجرا می‌شود، حلقه‌های بی‌نهایت صفحه را قفل نمی‌کنند
   و صفحه اصلی می‌تواند با terminate() اجرا را متوقف کند.
   ========================================================= */
window.NW_PYWORKER = function () {
  /* global loadPyodide, importScripts */
  const LAB_DIR = '/home/pyodide/lab';
  let pyodide = null;
  let readyResolve;
  const ready = new Promise(r => { readyResolve = r; });

  /** چند آدرس را به ترتیب امتحان می‌کند (نسخه محلی، چند CDN) */
  async function boot(candidates) {
    const errors = [];
    for (const base of candidates) {
      try {
        postMessage({ type: 'status', text: 'در حال دانلود Python از ' + new URL(base).host + '…' });
        self.loadPyodide = undefined;
        importScripts(base + 'pyodide.js');
        if (typeof loadPyodide !== 'function') throw new Error('pyodide.js ناقص بود');
        pyodide = await Promise.race([
          loadPyodide({ indexURL: base }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('زمان دانلود تمام شد (۹۰ ثانیه)')), 90000))
        ]);
        break;
      } catch (err) {
        errors.push((new URL(base).host || 'local') + ': ' + String(err && err.message || err).slice(0, 160));
        pyodide = null;
      }
    }
    if (!pyodide) {
      postMessage({ type: 'fatal', text: errors.join('\n') });
      readyResolve(false);
      return;
    }
    try {
      pyodide.FS.mkdirTree(LAB_DIR);
      pyodide.runPython(`
import sys, os, traceback, runpy
LAB = ${JSON.stringify(LAB_DIR)}
if LAB not in sys.path:
    sys.path.insert(0, LAB)

def __nw_run(main_path, user_modules):
    for m in user_modules:
        sys.modules.pop(m, None)
    os.chdir(LAB)
    try:
        runpy.run_path(main_path, run_name="__main__")
    except SystemExit:
        pass
    except BaseException as e:
        te = traceback.TracebackException.from_exception(e)
        frames = [f for f in te.stack if f.filename.startswith(LAB)]
        te.stack = traceback.StackSummary.from_list(frames)
        sys.stderr.write("".join(te.format()).replace(LAB + "/", ""))
`);
      postMessage({ type: 'ready', py: pyodide.runPython('import sys; sys.version.split()[0]') });
      readyResolve(true);
    } catch (err) {
      postMessage({ type: 'fatal', text: String(err && err.message || err) });
      readyResolve(false);
    }
  }

  async function run(msg) {
    if (!(await ready) || !pyodide) return;
    const t0 = performance.now();
    try {
      for (const f of pyodide.FS.readdir(LAB_DIR)) {
        if (f.endsWith('.py')) try { pyodide.FS.unlink(LAB_DIR + '/' + f); } catch (_) { /* */ }
      }
      for (const f of msg.files) pyodide.FS.writeFile(LAB_DIR + '/' + f.name, f.content);

      pyodide.setStdout({ batched: (s) => postMessage({ type: 'out', text: s + '\n' }) });
      pyodide.setStderr({ batched: (s) => postMessage({ type: 'err', text: s + '\n' }) });
      const lines = (msg.stdin || '').split('\n');
      if (lines.length && lines[lines.length - 1] === '') lines.pop();
      pyodide.setStdin({ stdin: () => (lines.length ? lines.shift() + '\n' : undefined), autoEOF: true });

      const allCode = msg.files.map(f => f.content).join('\n');
      try {
        await pyodide.loadPackagesFromImports(allCode, {
          messageCallback: (m) => postMessage({ type: 'info', text: m + '\n' }),
          errorCallback: (m) => postMessage({ type: 'info', text: m + '\n' })
        });
      } catch (_) { /* بسته‌ای که پیدا نشود، هنگام اجرا ImportError می‌دهد */ }

      const userModules = msg.files.map(f => f.name.replace(/\.py$/, ''));
      const fn = pyodide.globals.get('__nw_run');
      const mods = pyodide.toPy(userModules);
      try { fn(LAB_DIR + '/' + msg.main, mods); } finally { mods.destroy(); fn.destroy(); }
      postMessage({ type: 'done', ms: Math.round(performance.now() - t0) });
    } catch (err) {
      postMessage({ type: 'err', text: String(err && err.message || err) + '\n' });
      postMessage({ type: 'done', ms: Math.round(performance.now() - t0), failed: true });
    }
  }

  onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'init') boot(msg.candidates);
    else if (msg.type === 'run') run(msg);
  };
};
