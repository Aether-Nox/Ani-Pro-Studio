'use strict';
const buttons=[document.getElementById('stable'),document.getElementById('next'),document.getElementById('local'),document.getElementById('gpu')];
const notice=document.getElementById('notice');
const inkHome=document.querySelector('#ink-home'),oldHome=document.querySelector('#old-home');
const statusLine=document.querySelector('#ink-status');
const versions=[16,17,18,'18.gpu'];
const choices=[
  ['v16','Original reader','archive','options.html'],
  ['v17.1','Series memory','layers','options17.html'],
  ['v18','Gemini','spark','options18.html'],
  ['v18.gpu','Whisper Small','chip','gpu.html']
];
const switcher=document.querySelector('#family'),arcLaunch=document.querySelector('#arc-launch'),arcStart=document.querySelector('#arc-start');
let family='mana',ui='original',workspace='comics',currentVersion=0;
const settings=document.querySelector('#quick-settings'),reader=document.querySelector('#quick-reader');
function shortcut(el,icon){el.prepend(inkIcon(icon));el.append(inkIcon('out'));}
shortcut(reader,'book');shortcut(settings,'settings');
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
let removeAppearance;
function reflect(){
  inkHome.hidden=ui!=='ink';oldHome.hidden=!inkHome.hidden;
  document.body.classList.toggle('ink',!inkHome.hidden);
  if(ui==='ink')removeAppearance??=inkAppearance(document.body,inkHome.querySelector('.mast'));
  else if(removeAppearance){removeAppearance();removeAppearance=null;}
  for(const btn of document.querySelectorAll('[data-ui]'))btn.setAttribute('aria-pressed',btn.dataset.ui===ui);
  for(const btn of document.querySelectorAll('[data-work]'))btn.setAttribute('aria-pressed',btn.dataset.work===workspace);
  const arc=family!=='mana',v3=family==='arc3';
  arcStart.firstChild.nodeValue=v3?'Open ARC 3.0 ':'Open ARC 2.0 ';
  arcLaunch.querySelector('strong').textContent=v3?'Synchronized subtitles · Parallel repairs':'Parallel panels · Direct Live';
  arcLaunch.querySelector('p').textContent=v3?'Sync prepares captions before playback. Use Live for streams. ARC 2.0 stays available.':'Translate comics and video with Gemini. Uses your v18 settings and series memory.';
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
    button.parentElement.classList.toggle('selected',i===(active<0?2:active));
    button.querySelector('span').textContent=choices[i][1]+(active===i?' · Open':'');
  });
}
function busy(value){for(const button of [...buttons,...inkButtons,arcStart])button.disabled=value;}
function message(text){notice.textContent=statusLine.textContent=text;}
const preference=chrome.storage.local.get(['mpInterface','mpWorkspace','mpEngine']).then(data=>{
  family=['arc','arc3'].includes(data.mpEngine)?data.mpEngine:'mana';
  ui=data.mpInterface==='original'?'original':'ink';
  workspace=data.mpWorkspace==='subtitles'?'subtitles':'comics';
  reflect();
  if(!data.mpInterface)return chrome.storage.local.set({mpInterface:ui});
});
for(const btn of document.querySelectorAll('[data-ui]'))btn.onclick=async()=>{
  await preference;
  ui=btn.dataset.ui;
  reflect();
  await chrome.storage.local.set({mpInterface:ui});
  if(currentVersion){
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(tab?.id)await chrome.runtime.sendMessage({action:'setInterface',tabId:tab.id});
  }
};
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
  const request=async version=>{
    const r=await chrome.runtime.sendMessage({action:'chooseEngine',tabId:tab.id,version});
    if(r?.error || !r?.success)throw Error(r?.error||'Could not start this version.');
    return r;
  };
  const {current}=await request(0);
  currentVersion=current;reflect();
  notice.textContent=current?(current==='arc3'?'ARC 3.0':current==='arc'?'ARC 2.0':'MANA v'+current)+' is open. Switching reloads the tab and stops current work. Save edits and exports first.':'Shared keys. v18 and v18.gpu share series and settings.';
  statusLine.textContent=current?notice.textContent:'Opens on this tab. You choose when to translate.';
  const open=choice=>async()=>{
    busy(true);

    message(current && current!==choice?'Reloading and switching…':'Opening Manga Pro…');
    try{await chrome.storage.local.set({mpInterface:ui,mpWorkspace:workspace,mpEngine:family});await request(choice);window.close();}
    catch(e){message(e.message);busy(false);}
  };
  buttons.forEach((button,i)=>inkButtons[i].onclick=button.onclick=open(versions[i]));
  arcStart.onclick=()=>open(family)();
  busy(false);
}
run().catch(e=>{message(e.message);});
