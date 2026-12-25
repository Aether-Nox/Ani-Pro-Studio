// Shared between the extension worker, controller and private Ink document.
globalThis.ShieldPolicy=(()=>{
 const names=['cosmetic','procedural','scriptlets','brave','popup','navigation','player'];
 const valid=h=>typeof h==='string'&&h.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h);
 function domains(rows,max){
   if(!Array.isArray(rows)||rows.length>max||!rows.every(valid))throw Error('Invalid or excessive domains. Use one hostname per line.');
   return [...new Set(rows)].sort();
 }
 function parse(raw=''){
   if(typeof raw!=='string'||raw.length>20000)throw Error('Custom list is too large.');
   const rows=raw.toLowerCase().split(/\r?\n/).map(h=>h.trim()).filter(h=>h&&!h.startsWith('#'));
   return {allow:domains(rows.filter(h=>h.startsWith('@@')).map(h=>h.slice(2)),250),block:domains(rows.filter(h=>!h.startsWith('@@')),250)};
 }
 function normalize(x={}){
   const p={legacy:x.legacy===true,classic:x.classic===true,memory:['eco','performance'].includes(x.memory)?x.memory:'balanced',sites:{},custom:x.custom||'',region:['jp','kr','cn'].includes(x.region)?x.region:'',native:x.native!==false,feed:x.feed||'',pin:x.pin||'',auto:!!x.auto};
   if(p.feed||p.pin){
     const u=new URL(p.feed);
     if(u.protocol!=='https:'||!valid(u.hostname)||u.username||u.password||u.hash||u.search||p.feed.length>450||!/^[a-f0-9]{64}$/.test(p.pin))throw Error('Use a public HTTPS pack URL and its 64-character signing-key fingerprint.');
   }
   parse(p.custom);
   const sites=Object.entries(x.sites||{});
   if(sites.length>100)throw Error('Maximum 100 site profiles.');
   for(const [h,s] of sites){
     if(!valid(h))throw Error('Invalid site hostname.');
     const disabled=names.filter(k=>s.disabled?.includes(k));
     if(disabled.length)p.sites[h]={disabled};
   }
   return p;
 }
 const empty=()=>({version:0,hosts:[]});
 function lists(p,pack,region=[]){
   const {allow,block}=parse(p.custom);
   const hosts=domains([...block,...region,...domains(pack.hosts,5000)],12000).filter(h=>!allow.some(a=>h===a||h.endsWith('.'+a)));
   return {hosts,allow};
 }
 function exclusions(p,k){return p.legacy?[]:Object.keys(p.sites).filter(h=>p.sites[h].disabled.includes(k))}
 const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 async function verify(raw,p,last){
   if(raw.length>420000)throw Error('Oversized update.');
   const {key,body,sig}=JSON.parse(raw),pub=b64(key),bytes=b64(body);
   const hex=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pub)),v=>v.toString(16).padStart(2,'0')).join('');
   if(hex!==p.pin)throw Error('Untrusted signing key.');
   const k=await crypto.subtle.importKey('spki',pub,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
   if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,b64(sig),bytes))throw Error('Invalid signature.');
   const data=JSON.parse(new TextDecoder().decode(bytes));
   if(!Number.isSafeInteger(data.version)||data.version<=last.version||data.base!==undefined&&data.base!==last.version)throw Error('Stale or incompatible filter pack.');
   const hosts=new Set(data.base===undefined?[]:last.hosts);
   for(const h of domains(data.remove||[],5000))hosts.delete(h);
   for(const h of domains(data.add,5000))hosts.add(h);
   if(!hosts.size)throw Error('Empty update.');
   return {version:data.version,hosts:domains([...hosts],5000)};
 }
 return {normalize,lists,empty,verify,names,exclusions,valid};
})();