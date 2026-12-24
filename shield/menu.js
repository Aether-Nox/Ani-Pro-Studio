(() => {
  const panel = document.getElementById('shield');
  const toggle = document.getElementById('shield-toggle');
  const pause = document.getElementById('shield-pause');
  const modeButtons = [...panel.querySelectorAll('[data-shield-mode]')];
  const profile=panel.querySelector('#shield-profile'),restore=panel.querySelector('#shield-restore');
  const message = panel.querySelector('output');
  const info = panel.querySelector('small');
  let tab, host = '', on = false, mode = 'standard', ready = false, health = '';

  panel.querySelector('#shield-center').onclick=()=>chrome.runtime.sendMessage({action:'openShieldCenter',tabId:tab?.id});
  const request = async data => {
    const response = await chrome.runtime.sendMessage({ action: 'inkShield', tabId:tab?.id, ...data });
    if (!response?.state) throw Error(response?.error || 'Filtering unavailable.');
    const { state } = response;
    on = state.on;
    ready = state.proReady; health = state.health || '';
    const control=document.getElementById('shield-options');
    const version=state.prefs?.legacy?'3.0':state.prefs?.classic?'3.1':'3.2';
    panel.querySelector('strong').lastChild.nodeValue='Shield '+version;
    mode = state.mode || 'standard';
    const paused = host && state.paused.some(h => host === h || host.endsWith('.' + h));
    if(control)control.textContent='Shield '+version+'    ·    '+(on?(paused?'Paused':mode[0].toUpperCase()+mode.slice(1)):'Off')+'    ›';
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? 'On' : 'Off';
    pause.hidden = !on || !/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(host);
    pause.textContent = paused ? 'Resume site' : 'Pause site';
    for (const btn of modeButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.shieldMode === mode));
      if (btn.dataset.shieldMode !== 'standard') btn.disabled = !state.proReady;
    }
    const label = state.count.toLocaleString() + (mode !== 'standard' ? ' rules · ' + state.lists.length + '/4 lists' : ' domains');
    panel.dataset.enabled = on && !paused ? 'true' : 'false';
    info.textContent = on ? (paused ? 'Paused on ' + host : label) : 'Ad protection';
    const d=state.dashboard||{};
    if(control&&on&&!paused&&Number.isFinite(d.matches))control.textContent+='  ·  '+d.matches+' matches';
    panel.querySelector('#shield-details').hidden=!on||!!paused;
    panel.querySelector('#shield-stats').textContent=(mode==='fortress'? (d.compatible?'Pro compatibility on this site. ':'Strict navigation · '+(state.braveHosts||0).toLocaleString()+' Brave domains. '):'')+
      (d.popups==null?'Open the menu on a web page for details.':d.popups+' popups · '+d.overlays+' overlays · '+d.redirects+' redirects · '+d.recovered+' recoveries on this page')+
      (d.matches==null?' · Match count unavailable for this tab':' · '+d.matches+' recent rule matches in this tab');
    profile.hidden=pause.hidden||mode!=='fortress';
    profile.textContent=d.compatible?'Restore Fortress here':'Use Pro on this site';
    restore.hidden=!d.canRestore;
    if(d.canRestore)panel.querySelector('#shield-stats').textContent+=' · Suspicious tab change ('+d.hops+' external hops).';
    if(d.canRestore)panel.querySelector('#shield-details').open=true;
    info.title = on ? (health || 'Filter version ' + state.version) : 'Only enabled with your permission';
    if (on && health) message.textContent = health;
    pause.title = (paused ? 'Resume' : 'Pause') + ' blocking on ' + host + ' and its subdomains. Reloads this tab.';
  };

  function busy(v) {
    toggle.disabled = pause.disabled = profile.disabled = restore.disabled = v;
    for (const btn of modeButtons) btn.disabled = v || (btn.dataset.shieldMode !== 'standard' && !ready);
  }
  function error(e) { message.textContent = e.message; }

  toggle.onclick = async () => {
    busy(true);
    try {
      if (!on && !await chrome.permissions.request({ origins: ['http://*/*', 'https://*/*'] })) {
        throw Error('Website access was not granted.');
      }
      await request({ op: 'toggle', on: !on });
      message.textContent = on ? (health || 'Reload open pages for full network filtering.') : 'Off · Reload open websites to undo scriptlets and restore removed content.';
    } catch (e) { error(e); } finally { busy(false); }
  };

  for (const btn of modeButtons) {
    btn.onclick = async () => {
      const next = btn.dataset.shieldMode;
      if (next === mode && on && !health) return;
      busy(true);
      try {
        if (!on && !await chrome.permissions.request({ origins: ['http://*/*', 'https://*/*'] })) {
          throw Error('Website access was not granted.');
        }
        await request({ op: 'mode', mode: next, enable: true });
        message.textContent = health ? health + ' · Reload open websites.' : mode !== 'standard'
          ? (mode==='fortress'?'Fortress':'Pro')+' active. Reload tabs for full protection.'
          : 'Standard engine active. Reload tabs to refresh filtering.';
      } catch (e) { error(e); } finally { busy(false); }
    };
  }

  for(const [button,op] of [[profile,'profile'],[restore,'restore']])button.onclick=async()=>{
    busy(true);
    try{await request({op,host});if(op==='profile')await chrome.tabs.reload(tab.id);window.close()}
    catch(e){error(e)}finally{busy(false)}
  };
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