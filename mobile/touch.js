function mobileReader(hud){
  const mode=hud.querySelector('#mp-mode');
  if(mode){
    mode.querySelector('[value=live]')?.remove();
    mode.value='track';mode.dispatchEvent(new Event('change'));
    for(const id of ['mp18-local','mp18-voices','mp18-deep']){
      const el=hud.querySelector('#'+id);
      if(el){el.checked=false;el.disabled=true;el.closest('label').hidden=true;}
    }
    const review=hud.querySelector('#mp18-deep')?.closest('details');
    if(review){
      review.querySelector('summary').textContent='Image processing';
      review.querySelectorAll('p').forEach(p=>p.remove());
    }
  }
  const workers=hud.querySelector('#panel-workers');
  if(workers)for(const o of workers.options)if(Number(o.value)>2)o.disabled=true;
  const header=hud.querySelector('#hud-header');
  let y=null;
  header.addEventListener('pointerdown',e=>{
    if(e.target.closest('button,input,select,a,[role=button]')||!e.isPrimary)return;
    y=e.clientY;header.setPointerCapture(e.pointerId);
  });
  header.addEventListener('pointercancel',()=>y=null);
  header.addEventListener('pointerup',e=>{
    if(y===null)return;
    const dy=e.clientY-y;y=null;
    if(dy<-28)hud.dataset.tall='1';
    if(dy>28){
      if(hud.dataset.tall)delete hud.dataset.tall;
      else hideReaderHUD();
    }
  });
  const dock=document.createElement('button');
  dock.id='mp-touch-dock';dock.textContent='MP';dock.type='button';dock.hidden=true;
  dock.setAttribute('aria-label','Open Manga Pro');
  dock.onclick=e=>{if(e.isTrusted){hud.hidden=false;dock.hidden=true;}};
  document.body.append(dock);
  const show=()=>{dock.hidden=!hud.hidden||hud.dataset.dismissed==='yes';};
  new MutationObserver(show).observe(hud,{attributes:true,attributeFilter:['hidden']});
  hud.querySelector('#hud-close-btn').addEventListener('click',()=>hud.dataset.dismissed='yes',true);
  hud.querySelector('#hud-minimize-btn').addEventListener('click',()=>delete hud.dataset.dismissed,true);
}
