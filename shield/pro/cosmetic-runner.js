// shield/pro/cosmetic-runner.js — injects domain CSS & executes compiled procedural filters
(() => {
  if (globalThis.__inkProCosmetics) return;
  globalThis.__inkProCosmetics = true;

  let style = null;
  let observer = null;
  let timer = 0;
  const cancel = new AbortController();


  function runProcedural(rules) {
    if (!document.documentElement) return;
    for (const [base, ops] of rules) {
      let nodes;
      try { nodes = document.querySelectorAll(base); } catch { continue; }
      for (const startNode of nodes) {
        if (startNode.closest?.('#gemini-manga-hud,.gemini-translation-overlay')) continue;
        let el = startNode;
        let matched = true;
        let action = 'hide';
        let actionArg = '';

        for (const op of ops) {
          if (!el || el === document.body || el === document.documentElement) { matched = false; break; }
          const [type, a, b] = op;
          if (type === 'text') {
            if (!(el.textContent || '').toLowerCase().includes(a)) { matched = false; break; }
          } else if (type === 'textRe') {
            let re = op._re;
            if (!re) { try { re = op._re = new RegExp(a, b); } catch { matched = false; break; } }
            if (!re.test(el.textContent || '')) { matched = false; break; }
          } else if (type === 'upN') {
            for (let k = 0; k < a && el; k++) el = el.parentElement;
          } else if (type === 'upSel') {
            try { el = el.closest(a); } catch { matched = false; break; }
          } else if (type === 'remove' || type === 'rmAttr' || type === 'rmClass') {
            action = type;
            actionArg = a || '';
          }
        }

        if (!matched || !el || el === document.body || el === document.documentElement) continue;
        if (el.closest?.('#gemini-manga-hud,.gemini-translation-overlay')) continue;

        if (action === 'remove') {
          el.remove();
        } else if (action === 'rmAttr' && actionArg) {
          el.removeAttribute(actionArg);
        } else if (action === 'rmClass' && actionArg) {
          el.classList.remove(actionArg);
        } else if (!el.hasAttribute('data-ink-proc-hide')) {
          el.setAttribute('data-ink-proc-hide', '');

        }
      }
    }
  }

  const host = (location.hostname || '').toLowerCase();
  if (host) {
    chrome.runtime.sendMessage({ action: 'inkProCosmetics', host }).then((res) => {
      if (cancel.signal.aborted || !res) return;
      const cssParts = [];
      if (res.css) cssParts.push(res.css);
      if (res.procedural?.length) cssParts.push('[data-ink-proc-hide]{display:none!important;pointer-events:none!important}');
      if (cssParts.length) {
        style = document.createElement('style');
        style.setAttribute('data-ink-pro-css', '');
        style.textContent = cssParts.join('\n');
        (document.head || document.documentElement)?.append(style);
      }
      if (res.procedural?.length) {
        const schedule = () => {
          if (!timer && !document.hidden) {
            timer = setTimeout(() => { timer = 0; runProcedural(res.procedural); }, 180);
          }
        };
        document.addEventListener('visibilitychange', schedule, { signal: cancel.signal });
        runProcedural(res.procedural);
        observer = new MutationObserver((records) => {
          if (records.some(r => r.addedNodes.length)) schedule();
        });
        observer.observe(document, { childList: true, subtree: true });
      }
    }).catch(() => {});
  }

  function stop(m, sender) {
    if (m?.action !== 'inkShieldStop' || sender.id !== chrome.runtime.id) return;
    cancel.abort();
    observer?.disconnect();
    clearTimeout(timer);
    style?.remove();
    for (const el of document.querySelectorAll('[data-ink-proc-hide]')) el.removeAttribute('data-ink-proc-hide');
    chrome.runtime.onMessage.removeListener(stop);
    delete globalThis.__inkProCosmetics;
  }
  chrome.runtime.onMessage.addListener(stop);
})();