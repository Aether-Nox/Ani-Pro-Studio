const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createHash,generateKeyPairSync,sign}=require('node:crypto');
require('../shield/policy.js');
const policy=ShieldPolicy;
test('Shield 3.1 signed full and delta updates fail closed on malformed, stale, empty or substituted data',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const key=publicKey.export({type:'spki',format:'der'});
 const p=policy.normalize({pin:createHash('sha256').update(key).digest('hex'),feed:'https://updates.example.org/list'});
 const pack=x=>{
   const body=Buffer.from(JSON.stringify(x));
   const sig=sign('sha256',body,{key:privateKey,dsaEncoding:'ieee-p1363'});
   return JSON.stringify({body:body.toString('base64'),key:key.toString('base64'),sig:sig.toString('base64')});
 };
 const first=pack({version:1,add:['ad.example','ad.example']});
 const v1=await policy.verify(first,p,policy.empty());
 assert.deepEqual(v1.hosts,['ad.example']);
 const delta=pack({version:2,base:1,remove:['ad.example'],add:['b.example']});
 assert.deepEqual((await policy.verify(delta,p,v1)).hosts,['b.example']);
 await assert.rejects(policy.verify(delta,{pin:'0'.repeat(64)},v1));
 for(const data of [first,'{}',pack({version:2,add:['bad domain']}),pack({version:2,add:[]}),pack({version:3,base:4,add:['x.example']}),delta.replace('"body":"','"body":"abcd'),'x'.repeat(420001)]){
   await assert.rejects(policy.verify(data,p,v1));
 }
 assert.deepEqual(v1.hosts,['ad.example']);
});
test('Shield 3.1 policy limits and exception precedence',()=>{
 const p=policy.normalize({memory:'eco',custom:'@@ok.example\nads.ok.example\nblank.example\nblank.example',sites:{'test.example':{disabled:['popup','scriptlets']}}});
 assert.deepEqual(policy.lists(p,policy.empty()),{hosts:['blank.example'],allow:['ok.example']});
 assert.deepEqual(policy.exclusions(p,'popup'),['test.example']);
 assert.deepEqual(policy.exclusions({...p,legacy:true},'popup'),[]);
 for(const custom of ['https://x.test','*.com','__proto__','toString','a'.repeat(30000)])assert.throws(()=>policy.normalize({custom}));
 assert.throws(()=>policy.normalize({feed:'http://unsafe.test/',pin:'a'.repeat(64)}));
});
test('Rust WASM agrees with every compiled cosmetic, style and procedural record',async()=>{
 const {instance:{exports:w}}=await WebAssembly.instantiate(fs.readFileSync('shield/index.wasm'));
 const {styles,byDomain}=require('../shield/pro/cosmetics.json'),proc=require('../shield/pro/procedural.json');
 const hosts=new Set([...Object.keys(styles),...Object.keys(byDomain),...Object.keys(proc)].filter(h=>/^[a-z0-9.-]+$/.test(h)));
 for(let i=0;i<64;i++){
   const bytes=fs.readFileSync('shield/idx/'+i+'.dat'),start=Number(w.__heap_base.value),end=start+bytes.length;
   if(w.memory.buffer.byteLength<end+256)w.memory.grow(Math.ceil((end+256-w.memory.buffer.byteLength)/65536));
   const b=new Uint8Array(w.memory.buffer);
   b.set(bytes,start);
   for(const line of bytes.toString().trim().split('\n')){
     const [host,json]=line.split('\t');
     assert(hosts.delete(host));
     b.set(Buffer.from(host),end);
     const pos=w.search(start,bytes.length,end,host.length);
     assert(pos>=0,host);
     assert.equal(bytes.toString('utf8',pos,bytes.indexOf(10,pos)),line);
     assert.deepEqual(JSON.parse(json),[byDomain[host]||[],styles[host]||[],proc[host]||[]]);
   }
   b.set(Buffer.from('absent.invalid'),end);
   assert.equal(w.search(start,bytes.length,end,14),-1);
 }
 assert.equal(hosts.size,0);
});
test('Rust index remains bounded across 1000 distinct hosts and resets cleanly',async()=>{
 const ctx=vm.createContext({chrome:{runtime:{getURL:s=>s}},fetch:async f=>new Response(fs.readFileSync(f)),TextDecoder,TextEncoder,WebAssembly});
 vm.runInContext(fs.readFileSync('shield/runtime.js','utf8'),ctx);
 const r=ctx.Shield31;
 for(let i=0;i<1000;i++)await r.read(i+'.example.org','eco');
 assert.equal(r.info().buckets,2);
 r.reset('balanced');
 assert.equal(r.info().buckets,0);
});
test('APK and desktop share dashboard controls and all site flags',()=>{
  for(const file of ['shield/control.html','android-app/app/src/main/assets/ink/index.html']){
    const html=fs.readFileSync(file,'utf8');
    for(const id of [...ShieldPolicy.names.map(k=>'setting-'+k),'temp31','report31','legacy31','save31','memory31','custom31','auto31','rollback31']){
      assert.equal(html.split('id="'+id+'"').length,2,id);
    }
  }
});
