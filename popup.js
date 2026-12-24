'use strict';
const buttons=[document.getElementById('stable'),document.getElementById('next'),document.getElementById('local'),document.getElementById('gpu')];
const notice=document.getElementById('notice');
const inkHome=document.querySelector('#ink-home'),oldHome=document.querySelector('#old-home');
const statusLine=document.querySelector('#ink-status');
const versions=[16,17,18,'18.gpu'];
const choices=[
  ['v16','Stable','archive','options.html'],
  ['v17.1','Series memory','layers','options17.html'],
  ['v18','Gemini','spark','options18.html'],
  ['v18.gpu','Whisper Small','chip','gpu.html']
];
const switcher=document.querySelector('#family'),arcLaunch=document.querySelector('#arc-launch'),arcStart=document.querySelector('#arc-start');
let family='mana',ui='ink',workspace='comics',currentVersion=0;
const settings=document.querySelector('#quick-settings'),reader=document.querySelector('#quick-reader');
function shortcut(el,icon){el.prepend(inkIcon(icon));el.append(inkIcon('out'));}
document.querySelector('.shortcuts a[href="browser.html"]').prepend(inkIcon('clock'));
document.querySelector('#quick-tour').prepend(inkIcon('play'));
shortcut(reader,'book');shortcut(settings,'settings');
const domain=document.querySelector('#ink-domain'),currentLabel=document.querySelector('#ink-active');
domain.before(inkIcon('globe'));
const arcNote=arcLaunch.querySelector('.arc-note');
const emblem=inkIcon('layers');
emblem.classList.add('arc-emblem');arcNote.prepend(emblem);
const inkButtons=[];
for(const i of [2,3,1,0]){
  const [title,subtitle,icon,url]=choices[i];
  const row=document.createElement('div'),action=document.createElement('button'),link=document.createElement('a');
  row.className='engine';
  action.type='button';action.disabled=true;action.dataset.index=i;
  action.innerHTML='<b>'+title+'</b><span>'+subtitle+'</span>';
  action.prepend(inkIcon(icon));action.append(inkIcon('right'));
  link.href=url;link.title=title+' settings';link.target='_blank';link.setAttribute('aria-label',link.title);
  link.append(inkIcon('settings'));
  row.append(action,link);document.querySelector('#ink-engines').append(row);
  inkButtons[i]=action;
}
const launcher=document.getElementById('launch-now');
let selected=2;
for(const [key,cls] of [['engine','show-engines'],['shield','show-shield']]){
  const b=document.getElementById(key+'-options');
  b.onclick=()=>b.setAttribute('aria-expanded',String(inkHome.classList.toggle(cls)));
}
function launchText(){
  const name=family==='mana'?'MANA '+choices[selected][0]:family==='arc3'?'ARC 3.0':'ARC 2.0';
  launcher.textContent=(workspace==='subtitles'?'Open subtitles':'Open reader')+'   ·   '+name;
}
let removeAppearance;
function reflect(){
  launchText();
  document.querySelector('#direct').hidden=workspace!=='comics'||!domain.title;
  inkHome.hidden=ui!=='ink';oldHome.hidden=!inkHome.hidden;
  document.body.classList.toggle('ink',!inkHome.hidden);
  if(ui==='ink'&&!removeAppearance){
    const mast=inkHome.querySelector('.mast');
    const clear=inkAppearance(document.body,mast);
    const palette=inkCommands(document.body,mast,()=>[
      ...[...document.querySelectorAll('[data-work]')].map(el=>['book',el.textContent,'workspace',()=>el.click()]),
      ...[...switcher.children].map(el=>['layers','Select '+el.textContent,'engine',()=>el.click()]),
      ...[reader,settings,document.querySelector('#quick-tour')].map(el=>['out',el.textContent,'open',()=>el.click()])
    ]);
    const help=inkAssist(statusLine.parentElement,statusLine);
    removeAppearance=()=>{help();palette();clear();};
  }
  else if(ui!=='ink'&&removeAppearance){removeAppearance();removeAppearance=null;}
  for(const btn of document.querySelectorAll('[data-work]'))btn.setAttribute('aria-pressed',btn.dataset.work===workspace);
  const arc=family!=='mana',v3=family==='arc3';
  arcStart.firstChild.nodeValue=v3?'Open ARC 3.0 ':'Open ARC 2.0 ';
  arcLaunch.querySelector('strong').textContent=v3?'Synchronized subtitles · Parallel repairs':'Parallel panels · Direct Live';
  arcLaunch.querySelector('p').textContent=v3?'Sync prepares captions before playback. Use Live for streams. ARC 2.0 stays available.':'Translate comics and video with Gemini. Uses your v18 settings and series memory.';
  if(ui==='ink'){
    const video=workspace==='subtitles';
    arcLaunch.querySelector('strong').textContent=video?
      (v3?'Live & synchronized captions':'Live & timed captions'):
      (v3?'Parallel translation & repair':'Parallel chapter translation');
    arcLaunch.querySelector('p').textContent=video?
      (v3?'Use Sync for recorded video or Live for streams.':'Translate tab audio or a timed subtitle track.'):
      (v3?'Translate panels together and retry missing bubbles individually.':'Translate several panels at once and resume saved chapters.');
    emblem.replaceChildren(...inkIcon(video?'cc':'layers').childNodes);
  }
  currentLabel.textContent=currentVersion?(currentVersion==='arc3'?'ARC 3.0':currentVersion==='arc'?'ARC 2.0':'v'+currentVersion)+' open':'';
  document.body.classList.toggle('is-arc',arc);
  arcLaunch.hidden=!arc;
  if(ui==='ink')document.querySelector('#ink-engines').before(switcher,arcLaunch);
  else oldHome.querySelector('header').after(switcher,arcLaunch);
  for(const btn of switcher.children)btn.setAttribute('aria-pressed',btn.dataset.family===family);
  const active=versions.indexOf(currentVersion);
  const n=arc||active<0?2:active;
  reader.href=['reader.html','reader17.html','reader18.html','reader18.html'][n];
  settings.href=choices[n===3?2:n][3];
  inkButtons.forEach((button,i)=>{
    button.parentElement.classList.toggle('selected',active===i);
    button.querySelector('span').textContent=choices[i][1]+(active===i?' · Open':'');
  });
}
function busy(value){for(const b of document.querySelectorAll('#direct button'))b.disabled=value;launcher.disabled=value;for(const button of [...buttons,...inkButtons,arcStart])button.disabled=value;}
function message(text,error=true){notice.textContent=statusLine.textContent=text;statusLine.classList.toggle('issue',error);}
let sessionChanged=false;
function switchLayout(reverted){
  ui=reverted===true?'original':'ink';
  reflect();
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='session'||!changes.inkExperiment)return;
  sessionChanged=true;switchLayout(changes.inkExperiment.newValue);
});
document.querySelector('#restore-ink').onclick=()=>chrome.storage.session.remove('inkExperiment');
const preference=Promise.all([
  chrome.storage.local.get(['mpWorkspace','mpEngine','mpWelcomePending','inkLastMana']).catch(()=>({})),
  chrome.storage.session.get('inkExperiment').catch(()=>({}))
]).then(([data,session])=>{
  if(data.mpWelcomePending===true){
    chrome.tabs.create({url:chrome.runtime.getURL('welcome.html')})
      .then(()=>chrome.storage.local.remove('mpWelcomePending')).catch(()=>{});
  }
  if(Number.isInteger(data.inkLastMana)&&choices[data.inkLastMana])selected=data.inkLastMana;
  family=['arc','arc3'].includes(data.mpEngine)?data.mpEngine:'mana';
  workspace=data.mpWorkspace==='subtitles'?'subtitles':'comics';
  switchLayout(sessionChanged?ui==='original':session.inkExperiment);
});
for(const btn of document.querySelectorAll('[data-work]')){
  btn.prepend(inkIcon(btn.dataset.work==='comics'?'book':'cc'));
  btn.onclick=async()=>{workspace=btn.dataset.work;reflect();await chrome.storage.local.set({mpWorkspace:workspace});};
}
for(const btn of switcher.children)btn.onclick=async()=>{
  await preference;
  family=btn.dataset.family;
  reflect();
  await chrome.storage.local.set({mpEngine:family});
};
async function run(){
  await preference;
  if(await inkNeedsPack()){choices[3][1]='Install GPU pack';reflect();}
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id || !/^https?:/.test(tab.url||''))throw Error('Open a web page with a comic or video first.');
  domain.textContent=new URL(tab.url).hostname;
  domain.title=domain.textContent;
  const title=tab.title||domain.textContent,chapter=title.match(/(?:chapter|ch\.?|ep(?:isode)?\.?|#|第)\s*\d+(?:\.\d+)?[話章화]?/i);
  document.querySelector('#book-meta').hidden=false;
  document.querySelector('#book-name').textContent=title.replace(chapter?.[0]||'','').replace(/^[\s|:\-\[\]]+|[\s|:\-\[\]]+$/g,'')||title;
  document.querySelector('#book-chapter').textContent=chapter?.[0]||'';
  const language=document.querySelector('#quick-lang');
  for(const name of 'English Spanish French Portuguese Indonesian German Italian Hindi Korean Chinese Japanese'.split(' '))language.add(new Option(name,name));
  language.value=(await chrome.storage.local.get('inkTarget')).inkTarget||'';
  language.onchange=()=>chrome.storage.local.set({inkTarget:language.value});
  const request=async version=>{
    const r=await chrome.runtime.sendMessage({action:'chooseEngine',tabId:tab.id,version});
    if(r?.error || !r?.success)throw Error(r?.error||'Could not start this version.');
    return r;
  };
  const {current}=await request(0);
  currentVersion=current;reflect();
  notice.textContent=current?(current==='arc3'?'ARC 3.0':current==='arc'?'ARC 2.0':'MANA v'+current)+' is open. Switching reloads the tab and stops current work. Save edits and exports first.':'Shared keys. v18 and v18.gpu share series and settings.';
  statusLine.textContent=current?'Switching engines reloads this tab. Save your edits first.':'Confirm in the reader to send artwork to Gemini. Charges may apply.';
  const open=(choice,target)=>async()=>{
    busy(true);

    message(current && current!==choice?'Reloading and switching…':'Opening Manga Pro…',false);
    try{await chrome.storage.local.set({mpWorkspace:workspace,mpEngine:family});if(versions.includes(choice))await chrome.storage.local.set({inkLastMana:versions.indexOf(choice)});await request(choice);
      if(target){
        const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},args:[target,language.value],func:(id,lang)=>{
          const root=document.getElementById('gemini-manga-hud'),button=root?.querySelector('#'+id);
          if(!button||button.disabled)return false;
          const select=root.querySelector('#target-lang-selector');
          if(lang&&select&&Array.from(select.options).some(o=>o.value===lang)){
            select.value=lang;select.dispatchEvent(new Event('change',{bubbles:true}));
          }
          for(let e=button.parentElement;e&&e!==root;e=e.parentElement)if(e.tagName==='DETAILS')e.open=true;
          button.scrollIntoView({block:'nearest'});button.focus({preventScroll:true});
          if(!matchMedia('(prefers-reduced-motion: reduce)').matches)button.animate([{outline:'3px solid #ee7952'},{outline:'3px solid transparent'}],{duration:950,iterations:2});
          return true;
        }});
        if(!result)throw Error('Open the reader and finish any active translation first.');
      }
      await InkLibrary.remember(tab).catch(()=>{});window.close();}
    catch(e){message(e.message);busy(false);}
  };
  buttons.forEach((button,i)=>inkButtons[i].onclick=button.onclick=open(versions[i]));
  arcStart.onclick=()=>open(family)();
  for(const [id,target] of [["chapter-go","ctrl-start-btn"],["area-go","ctrl-viewport-btn"]])document.getElementById(id).onclick=()=>open(family==="mana"?versions[selected]:family,target)();
  launcher.onclick=()=>open(family==='mana'?versions[selected]:family)();
  busy(false);
}
run().catch(e=>{message(e.message);});
