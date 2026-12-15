'use strict';
const buttons=[document.getElementById('stable'),document.getElementById('next'),document.getElementById('local'),document.getElementById('gpu')];
const notice=document.getElementById('notice');
function busy(value){for(const button of buttons)button.disabled=value;}
async function run(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id || !/^https?:/.test(tab.url||''))throw Error('Open a web page with a comic or video first.');
  const request=async version=>{
    const r=await chrome.runtime.sendMessage({action:'chooseEngine',tabId:tab.id,version});
    if(r?.error || !r?.success)throw Error(r?.error||'Could not start this version.');
    return r;
  };
  const {current}=await request(0);
  notice.textContent=current?'v'+current+' is open. Switching reloads the tab and stops current work. Save edits and exports first.':'Shared keys. v18 and v18.gpu share series and settings.';
  buttons.forEach((button,i)=>button.onclick=async()=>{
    busy(true);
    const choice=[16,17,18,'18.gpu'][i];
    notice.textContent=current && current!==choice?'Reloading and switching…':'Opening Manga Pro…';
    try{await request(choice);window.close();}
    catch(e){notice.textContent=e.message;busy(false);}
  });
  busy(false);
}
run().catch(e=>{notice.textContent=e.message;});
