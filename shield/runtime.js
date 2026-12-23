globalThis.Shield31=(()=>{
 const cache=new Map(),decoder=new TextDecoder(),encoder=new TextEncoder();
 let wasm,limit=6,hits=0,miss=0;
 function reset(memory){
   limit=({performance:16,eco:2})[memory]||6;
   cache.clear();wasm=null;
 }
 async function read(host,memory){
   let id=0;for(const c of host)id=id*31+c.charCodeAt(0)&63;
   limit=({performance:16,eco:2})[memory]||6;
   const url=f=>chrome.runtime.getURL('shield/'+f);
   let next=cache.get(id);
   if(next){hits++;cache.delete(id)}
   else{
     miss++;
     next=fetch(url('idx/'+id+'.dat')).then(r=>{if(!r.ok)throw Error('Missing index');return r.arrayBuffer()}).then(b=>new Uint8Array(b));
   }
   cache.set(id,next);
   while(cache.size>limit)cache.delete(cache.keys().next().value);
   wasm ||= fetch(url('index.wasm')).then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(x=>x.instance.exports);
   const [data,w]=await Promise.all([next,wasm]);
   const start=Number(w.__heap_base.value),key=encoder.encode(host),end=start+data.length;
   if(w.memory.buffer.byteLength<end+key.length)w.memory.grow(Math.ceil((end+key.length-w.memory.buffer.byteLength)/65536));
   const buf=new Uint8Array(w.memory.buffer);
   buf.set(data,start);buf.set(key,end);
   const pos=w.search(start,data.length,end,key.length);
   if(pos<0)return [[],[],[]];
   return JSON.parse(decoder.decode(data.subarray(pos+key.length+1,data.indexOf(10,pos))));
 }
 const info=()=>({hits,miss,buckets:cache.size,limit});
 async function update(p,old){
   const r=await fetch(p.feed,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error('Update unavailable.');
   const reader=r.body.getReader(),decode=new TextDecoder();
   let raw='';
   for(;;){const {value,done}=await reader.read();if(done)break;raw+=decode.decode(value,{stream:true});if(raw.length>420000){await reader.cancel();throw Error('Oversized update.')}}
   return ShieldPolicy.verify(raw,p,old);
 }
 return {reset,read,info,update};
})();
