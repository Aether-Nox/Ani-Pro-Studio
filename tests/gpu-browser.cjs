// Measure the release workers inside a loopback-only origin with the default
// GPU policy. This doesn't need access to a signed-in profile or any keys.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const clean=s=>[...s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')];
function errors(a,b){
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(const x of a){
    const next=[row[0]+1];
    for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(x===b[j-1]?0:1));
    row=next;
  }
  return row.at(-1);
}
const apps={brave:'BraveSoftware/Brave-Browser/Application/brave.exe',chrome:'Google/Chrome/Application/chrome.exe'};
const staticFiles=/^\/(?:dist\/[\w.-]+|vendor\/(?:gpu18|ai18)\/(?:[\w-]+\/)*[\w.-]+)$/;
async function run(){
  const server=http.createServer((req,res)=>{
    if(req.url==='/favicon.ico')return res.writeHead(204).end();
    if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>GPU fixture</title>');
    if(!staticFiles.test(req.url)||req.url.includes('..')||!fs.existsSync('.'+req.url))return res.writeHead(404).end();
    const file='.'+req.url;
    const type=/\.m?js$/.test(file)?'text/javascript':file.endsWith('.wasm')?'application/wasm':file.endsWith('.json')?'application/json':'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Length':fs.statSync(file).size});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  try{
    const addr='http://127.0.0.1:'+server.address().port+'/';
    for(const name of process.argv.slice(2)){
      const browser=await chromium.launch({executablePath:'C:/Program Files/'+apps[name],headless:true,args:process.env.GPU_HIGH?['--force-high-performance-gpu']:[]});
      try{
        const p=await browser.newPage();
        p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300));});
        await p.goto(addr);
        await p.evaluate(()=>{
          globalThis.ww=new Worker('/dist/ai18.mjs',{type:'module'});
          globalThis.invoke=task=>new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('Timeout')),80000);
            ww.onerror=e=>reject(Error(e.message));
            ww.onmessage=({data})=>{clearTimeout(timer);data.error?reject(Error(data.error)):resolve(data.value);};
            ww.postMessage({id:1,task});
          });
        });
        const call=task=>p.evaluate(task=>globalThis.invoke(task),task);
        console.log(name,await call({kind:'gpuSpeech',probe:true}));
        if(process.env.GPU_PROBE)continue;
        const samples=JSON.parse(fs.readFileSync('node_modules/mp18runtime/fleurs.json','utf8'));
        if(process.env.GPU_VOICES){
          const inputs=samples.filter((_,i)=>i===1||i===3||i===6||i===8);
          const rows=[];
          const dot=(x,y)=>x.reduce((s,n,i)=>s+n*y[i],0);
          for(const input of inputs){
            const out=await call({kind:'voice',wav:input.wav});
            assert(out.rows.length && out.rows.every(w=>w.vector.length===256&&Math.abs(dot(w.vector,w.vector)-1)<.001));
            rows.push(out.rows);
            console.log('voice',input.file,out.ms,'ms',out.rows.map(w=>dot(out.rows[0].vector,w.vector).toFixed(3)));
          }
          const scores=rows.map(row=>rows.map(other=>dot(row[0].vector,other[0].vector).toFixed(3)));
          console.log('pairwise',scores);
          continue;
        }
        console.log('Load',await call({kind:'gpuSpeech',prime:true}));
        for(const language of ['Japanese','Korean']){
          const items=samples.filter(s=>s.language===language).slice(0,Number(process.env.GPU_LIMIT||5));
          const times=[];
          let err=0,len=0;
          for(const {wav,reference} of items){
            const result=await call({kind:'gpuSpeech',wav,language});
            const hypo=clean(result.cues.map(c=>c.text).join(''));
            if(process.env.GPU_DETAIL)console.log('sample',hypo.slice(0,18).join(''),result.ms);
            const ref=clean(reference);
            assert.equal(result.backend,'webgpu');
            err+=errors(ref,hypo);
            len+=ref.length;
            times.push(result.ms);
          }
          console.log(language,err,len,Math.round(1000*err/len)/10+'%',times.join(','));
        }
      }finally{await browser.close();}
    }
  }finally{server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
