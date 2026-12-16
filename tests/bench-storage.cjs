const fs=require('node:fs');
module.exports=async(page,brave)=>{
  const report=[];
  for(const count of [1000,10000,100000]){
    const row=await page.evaluate(async n=>{
      const source={db:'manga-pro-v18',store:'cache',count:n};
      await MangaCore.cacheStats();
      const db=await inkStorage.connect(source.db);
      await inkStorage.transaction(db,'cache',true,s=>inkStorage.request(s.clear()));
      for(let i=0;i<n;i+=1000)await inkStorage.transaction(db,'cache',true,s=>{
        for(let j=i;j<i+1000;j++)s.put({__pageUrl:'https://books.example/chapter/'+(j>>5),translations:[
          {original_text:'夜の駅で会いましょう · 오늘 밤 '+j,translated:'Meet at the station '+j+(j===n-1?' 終点종점':'')}
        ]},String(j).padStart(6,'0'));
      });
      db.close();
      const worker=new Worker(chrome.runtime.getURL('dist/storage-worker.js'));
      const call=data=>new Promise((ok,no)=>{
        worker.onmessage=({data})=>data.error?no(Error(data.error)):ok(data.result);
        worker.onerror=e=>no(Error(e.message));
        worker.postMessage(data);
      });
      const start=performance.now();
      const stats=await call({action:'build',sources:[source],budget:192});
      const build=performance.now()-start;
      const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
      const legacy=[],indexed=[],visible=[],first=[];
      const signal=new AbortController().signal;
      for(let i=0;i<3;i++){
        let t=performance.now();
        await inkStorage.page([source],{index:0},'',signal);
        first.push(performance.now()-t);
        t=performance.now();
        const hits=await inkStorage.page([source],{index:0},'終点종점',signal);
        legacy.push(performance.now()-t);
        if(hits.hits.length!==1)throw Error('Unexpected baseline');
      }
      for(let i=0;i<21;i++){
        const t=performance.now(),result=await call({action:'find',query:'終点종점'});
        indexed.push(performance.now()-t);
        if(result.hits.length!==1||Number(result.hits[0].key)!==n-1)throw Error('Index mismatch');
        await inkStorage.load(result.hits[0]);
        visible.push(performance.now()-t);
      }
      worker.terminate();
      return {count:n,firstPageMs:median(first),scanMs:median(legacy),buildMs:build,warmMs:median(indexed),withReadMs:median(visible),indexBudgetMiB:stats.budgetUsed/1048576,wasmMiB:stats.wasm/1048576};
    },count);
    console.log(row);report.push(row);
  }
  fs.writeFileSync('release/benchmarks/storage-benchmark-'+(brave?'brave':'chrome')+'.json',JSON.stringify(report,null,2)+'\n');
};
