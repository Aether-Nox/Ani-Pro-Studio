(() => {
  const panel = document.getElementById('shield');
  const toggle = document.getElementById('shield-toggle');
  const pause = document.getElementById('shield-pause');
  const modeButtons = [...panel.querySelectorAll('[data-shield-mode]')];
  const message = panel.querySelector('output');
  const info = panel.querySelector('small');
  let tab, host = '', on = false, mode = 'standard';

  const request = async data => {
    const response = await chrome.runtime.sendMessage({ action: 'inkShield', ...data });
    if (!response?.state) throw Error(response?.error || 'Filtering unavailable.');
    const { state } = response;
    on = state.on;
    mode = state.mode || 'standard';
    const paused = host && state.paused.some(h => host === h || host.endsWith('.' + h));
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? 'On' : 'Off';
    pause.hidden = !on || !host;
    pause.textContent = paused ? 'Resume & reload' : 'Pause & reload';
    for (const btn of modeButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.shieldMode === mode));
      if (btn.dataset.shieldMode === 'pro') btn.disabled = !state.proReady;
    }
    const label = mode === 'pro'
      ? state.count.toLocaleString() + ' rules · Pro (EasyList + Privacy + uAssets)'
      : state.count.toLocaleString() + ' ad domains · Standard';
    info.textContent = on ? (paused ? 'Paused on ' + host : label) : (state.proReady ? 'Optional · Standard or Pro' : 'Optional · all websites');
    pause.title = (paused ? 'Resume' : 'Pause') + ' blocking on ' + host + ' and its subdomains. Reloads this tab.';
  };

  function busy(v) {
    toggle.disabled = pause.disabled = v;
    for (const btn of modeButtons) btn.disabled = v;
  }
  function error(e) { message.textContent = e.message; }

  toggle.onclick = async () => {
    busy(true);
    try {
      if (!on && !await chrome.permissions.request({ origins: ['http://*/*', 'https://*/*'] })) {
        throw Error('Website access was not granted.');
      }
      await request({ op: 'toggle', on: !on });
      message.textContent = on ? 'Reload open pages for full network filtering.' : 'Filtering off. Website permissions are shared with image access.';
    } catch (e) { error(e); } finally { busy(false); }
  };

  for (const btn of modeButtons) {
    btn.onclick = async () => {
      const next = btn.dataset.shieldMode;
      if (next === mode && on) return;
      busy(true);
      try {
        if (!on && !await chrome.permissions.request({ origins: ['http://*/*', 'https://*/*'] })) {
          throw Error('Website access was not granted.');
        }
        await request({ op: 'mode', mode: next, enable: true });
        message.textContent = next === 'pro'
          ? 'Pro engine active. Reload tabs for static rulesets & scriptlets.'
          : 'Standard engine active. Reload tabs to refresh filtering.';
      } catch (e) { error(e); } finally { busy(false); }
    };
  }

  pause.onclick = async () => {
    busy(true);
    try {
      await request({ op: 'pause', host, tabId: tab.id });
      await chrome.tabs.reload(tab.id);
      window.close();
    } catch (e) { error(e); } finally { busy(false); }
  };

  busy(true);
  chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => {
    tab = t;
    if (/^https?:\/\//.test(t?.url || '')) host = new URL(t.url).hostname;
    return request({ op: 'status' });
  }).then(() => busy(false), error);
})();