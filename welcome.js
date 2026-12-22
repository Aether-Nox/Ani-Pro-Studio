'use strict';
(() => {
  const q=selector=>document.querySelector(selector);
  const all=selector=>[...document.querySelectorAll(selector)];
  const root=document.body,sections=all('section'),dots=all('nav button');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const error=q('#error');
  let step=0,translated=false,loaded=false;
  // A single local print sequence. No theme writes or persistent render loop.
  let reel;
  function finishYear(){
    root.classList.remove('year');
    reel?.remove();reel=null;
  }
  function playYear(){
    if(still()||step!==0||root.hasAttribute('data-ink-quiet'))return;
    reel=document.createElement('div');reel.className='ink-year';
    for(const name of ['spring','summer','autumn','winter','night']){
      const print=document.createElement('div');print.className='print-'+name;
      reel.append(print);
      if(name==='night')continue;
      for(let i=0;i<7;i++){
        const flake=document.createElement('i');
        flake.style.setProperty('--x',(10+(i*31)%88)+'%');
        flake.style.setProperty('--lag',((i*17)%10)/10+'s');
        flake.style.setProperty('--size',(6+i%4*3)+'px');
        print.append(flake);
      }
    }
    reel.addEventListener('animationend',e=>{
      if(e.target===reel?.lastElementChild)finishYear();
    });
    q('#print').append(reel);
    root.classList.add('year');
  }

  // Use the same menu, saved theme, cursor and motion settings as the HUD.
  inkAppearance(root,q('.tools'));
  q('#motion').prepend(inkIcon('motion'));
  q('#next').append(inkIcon('next'));
  q('#back').append(inkIcon('next'));
  q('#compare').prepend(inkIcon('book'));
  const still=()=>reduced.matches||root.hasAttribute('data-ink-still');
  function preferences(){
    const toggle=q('#motion');
    toggle.disabled=reduced.matches;
    toggle.setAttribute('aria-pressed',String(!still()));
    toggle.querySelector('span').textContent=still()?'Motion off':'Motion on';
    toggle.title=reduced.matches?'Reduced motion is enabled on this device':
      (still()?'Enable Ink animations':'Reduce Ink animations');
    toggle.setAttribute('aria-label',toggle.title);
    for(const swatch of all('[data-theme]'))
      swatch.setAttribute('aria-pressed',String(swatch.dataset.theme===root.dataset.inkMode));
    if(still()){root.classList.remove('opening');pause();}
    if(reel)finishYear();
  }
  async function save(data){
    try{await chrome.storage.local.set(data);error.textContent='';}
    catch{error.textContent='Could not save your preference. Please try again.';}
  }
  q('#motion').onclick=()=>save({mpInkMotion:still()?'system':'reduced'});
  for(const swatch of all('[data-theme]')){
    swatch.prepend(inkIcon(swatch.dataset.theme));
    swatch.onclick=()=>save({mpInkTheme:swatch.dataset.theme});
  }
  new MutationObserver(preferences).observe(root,{attributes:true,attributeFilter:['data-ink-mode','data-ink-still','data-ink-quiet','data-ink-scheme']});
  reduced.addEventListener('change',preferences);
  function compare(){
    translated=!translated;
    const text=q('#bubble span');
    text.lang=translated?'en':'ja';
    text.textContent=translated?'I made it!':'間に合った！';
    q('#compare span').textContent=translated?'Show original':'Translate this bubble';
    if(!still())text.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:230});
  }
  q('#compare').onclick=compare;

  // Standalone silent caption track. No media permissions, network or engine.
  const cues=[['Hana','I made it!'],['Ren','Just in time.'],['Hana','Next stop, Tokyo!']];
  const slider=q('#demo input'),play=q('#play');
  let position=0,start=0,timer=0,lastCue=-1;
  function draw(ms){
    position=Math.max(0,Math.min(ms,9000));
    const index=Math.min(2,Math.floor(position/3000));
    if(index!==lastCue){
      lastCue=index;
      const [name,line]=cues[index];
      q('.subtitle b').textContent=name;
      q('.subtitle b').classList.toggle('other',index===1);
      q('.subtitle span').textContent=line;
    }
    slider.value=String(position);
    const time='0:0'+Math.floor(position/1000);
    if(q('#clock').textContent!==time+' / 0:09'){
      q('#clock').textContent=time+' / 0:09';
      slider.setAttribute('aria-valuetext',time+' of 0:09');
    }
  }
  function pause(){
    clearTimeout(timer);timer=0;
    play.replaceChildren(inkIcon('play'));
    play.title=position===9000?'Replay demo':'Play demo';
    play.setAttribute('aria-label',play.title);
  }
  // Match the scrubber's 100 ms resolution, even on high-refresh displays.
  function tick(){
    draw(performance.now()-start);
    if(position>=9000)pause();
    else timer=setTimeout(tick,100);
  }
  function run(){
    if(timer||step!==2)return;
    if(position===9000)draw(0);
    start=performance.now()-position;
    play.textContent='Ⅱ';play.title='Pause demo';play.setAttribute('aria-label',play.title);
    tick();
  }
  slider.oninput=()=>{pause();draw(+slider.value);};
  play.onclick=()=>timer?pause():run();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',pause);

  function show(n){
    if(n<0||n>=sections.length||n===step)return;
    pause();
    finishYear();root.classList.remove('opening');step=n;root.dataset.step=String(n);
    sections.forEach((section,i)=>{section.hidden=i!==n;});
    dots.forEach((dot,i)=>{
      if(i===n)dot.setAttribute('aria-current','step');
      else dot.removeAttribute('aria-current');
      dot.classList.toggle('past',i<n);
    });
    q('#number').textContent='0'+(n+1);
    q('#bubble').hidden=n!==1;q('#demo').hidden=n!==2;
    q('#back').hidden=n===0;q('#done').hidden=n!==3;q('#skip').hidden=n===3;
    q('#next span').textContent=['Start tour','Next','Next','Open API keys'][n];
    if(n===2){draw(0);if(!still()&&!document.hidden)run();}
    sections[n].querySelector('h1').focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }
  function finish(){
    window.close();
    // A directly navigated tab might not be script-closable.
    setTimeout(()=>location.replace('options18.html'),200);
  }
  dots.forEach((dot,i)=>{dot.onclick=()=>show(i);});
  q('#back').onclick=()=>show(step-1);
  q('#next').onclick=()=>step===3?location.assign('options18.html#credentials'):show(step+1);
  q('#skip').onclick=q('#done').onclick=finish;
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||event.repeat||event.target===slider)return;
    if(step===1&&event.altKey&&event.shiftKey&&event.code==='KeyT'){
      event.preventDefault();compare();return;
    }
    if(event.altKey||event.metaKey||event.ctrlKey||q(':popover-open'))return;
    if(event.key==='ArrowRight')show(step+1);
    if(event.key==='ArrowLeft')show(step-1);
    if(event.key==='Escape')finish();
  });
  preferences();
  // Start once the chosen paper is decoded, without blocking interaction.
  const enter=()=>{
    if(loaded)return;
    loaded=true;root.classList.add('printing');
    if(!still()&&step===0)root.classList.add('opening');
    root.classList.add('entered');playYear();
  };
  q('.panels').addEventListener('animationend',event=>{
    if(event.target===q('.panels').lastElementChild)root.classList.remove('opening');
  });
  chrome.storage.local.get(['mpWelcomePending']).then(prefs=>{
    if(prefs.mpWelcomePending)chrome.storage.local.remove('mpWelcomePending').catch(()=>{});
    root.classList.add('printing');
    const image=new Image();
    image.src=root.dataset.inkScheme==='dark'?'icons/ink-night.webp':'icons/ink-day.webp';
    return image.decode();
  }).catch(()=>{}).then(enter);
  setTimeout(enter,1200);
})();
