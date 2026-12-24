// Opt-in public chapter tests. Never persist panels, URLs with tokens or credentials.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,sites,open}=require('./android-hybrid-sites.cjs');
async function check(b,url){
  const p=await open(b,url);
  try{
    const title=await p.title();
    assert.match(title,/One Piece|Tower of God/);
    await p.evaluate(fs.readFileSync('android-app/app/src/main/assets/shield/reader-overlay.js','utf8'));
    const stats=await p.evaluate(async()=>{
      const r=window.__mpReader,root=document.querySelector('.zao-surface')||document.scrollingElement;
      const start=performance.now(),initial=root.scrollTop;
      const a={found:r.hybridBegin(),direct:0,crops:0,bad:0,changes:0,maxBytes:0,firstMs:0};
      let y=initial;
      const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
      try{
        for(let step=0;step<1400;step++){
          if(root.scrollTop!==y){y=root.scrollTop;a.changes++}
          const n=r.hybridNext(2);
          if(n<0){a.status=n;break}
          if(!n){await pause(155);continue}
          for(let j=0;j<n;j+=2)await Promise.all([j,j+1].filter(i=>i<n).map(async i=>{
            let v=r.hybridTile(i);
            for(let k=0;v==='wait'&&k<220;k++){await pause(35);v=r.hybridTile(i)}
            if(Array.isArray(v)&&r.cropMatches(i,v))a.crops++;
            else if(typeof v==='string'&&v.startsWith('/9j/')){
              a.direct++;
              a.maxBytes=Math.max(a.maxBytes,v.length*.75);
            }else{a.bad++;return}
            if(!a.firstMs)a.firstMs=Math.round(performance.now()-start);
            if(!r.render(i,[{translated:'Test',box_2d:[120,90,200,270]}]))a.bad++;
          }));
          if(a.direct+a.crops>500)break;
        }
      }finally{r.finish()}
      await pause(250);
      return {...a,elapsedMs:Math.round(performance.now()-start),initial,restored:root.scrollTop,
        pageCount:document.querySelector('[class*="Viewer-module_pageNumber"]')?.textContent,
        pageNodes:document.querySelectorAll('.zao-page').length,
        panels:document.querySelectorAll('.zao-image,#_viewer ._checkVisible').length,
        mounted:document.querySelectorAll('.mp-android-overlay').length};
    });
    console.log(JSON.stringify({title,...stats}));
    assert.equal(stats.status,-1);
    if(stats.pageCount)assert(stats.pageNodes>=Number(stats.pageCount.split('/')[1]),'Chapter counter mismatch');
    assert.equal(stats.bad,0);
    assert(stats.found>0&&stats.direct>0&&stats.direct+stats.crops>=stats.found);
    assert.equal(stats.restored,stats.initial);
    assert.equal(stats.direct,stats.panels,'Expected one direct JPEG for every public image in these fixtures');
    assert.equal(stats.crops,0,'Unexpected crop');
  }finally{await p.close()}
}
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  try{
    for(const url of sites){
      await check(b,url).catch(e=>{console.error(e.message.slice(0,140));process.exitCode=1});
    }
  }finally{await b.close()}
})();
