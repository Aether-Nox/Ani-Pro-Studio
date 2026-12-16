'use strict';
let docs=[],kernel,stats;
const normalize=value=>String(value).normalize('NFKC').toLowerCase();
function site(v){
  try{return new URL(v?.__pageUrl||v?.url).hostname||'Local';}catch{return 'Local';}
}
async function build({sources,budget,password}){
  const limit=budget*1048576,total=sources.reduce((n,s)=>n+s.count,0);
  if(total*192>limit)throw Error('Index exceeds the memory budget. Raise it or use regular search.');
  kernel=await storageCodec(total);
  docs=[];
  stats={total:0,bytes:0,duplicates:0,invalid:0,orphaned:0,locked:0,bySite:{},byEngine:{},byStore:{},issues:[]};
  let estimated=kernel.allocated,prevSalt,secret;
  const seen=new Map(),cache=new Set(),prints=[];
  const size=new TextEncoder();
  const sum=(group,key,bytes)=>{
    if(!Object.hasOwn(group,key))Object.defineProperty(group,key,{value:{count:0,bytes:0},enumerable:true});
    group[key].count++;group[key].bytes+=bytes;
  };
  function issue(doc,reason){
    doc.issue=reason;
    if(stats.issues.length<12)stats.issues.push(reason+' · '+doc.engine+' · '+doc.store);
  }
  for(const source of sources){
    const db=await inkStorage.connect(source.db);
    try{
      let after;
      const limitRows=source.store==='offline'?1:source.store==='captions'?8:256;
      while(true){
        const range=after===undefined?undefined:IDBKeyRange.lowerBound(after,true);
        const [keys,values]=await inkStorage.transaction(db,source.store,false,store=>Promise.all([
          inkStorage.request(store.getAllKeys(range,limitRows)),inkStorage.request(store.getAll(range,limitRows))
        ]));
        for(let i=0;i<keys.length;i++){
          const key=keys[i],r={db:source.db,store:source.store,key};
          const doc={...r,engine:inkStorage.engine(r),text:''};
          let v=values[i],record=r;
          const encrypted=source.store==='sealed';
          if(encrypted){
            if(!v?.data||!v?.iv||!v?.salt){stats.invalid++;issue(doc,'Incomplete archive');}
            else if(password){
              try{
                const salt=String(v.salt);
                if(salt!==prevSalt){secret=await inkStorage.derive(password,v.salt);prevSalt=salt;}
                const result=await inkStorage.decrypt(key,v,secret);
                v=result.value;record=result.r;
              }catch{stats.locked++;}
            }else stats.locked++;
          }
          const json=inkStorage.stringify(v)??'null';
          const bytes=encrypted?((values[i]?.data?.size||0)+(values[i]?.previous?.data?.size||0)+(values[i]?.damaged?.data?.size||0)):size.encode(json).length+
            (Array.isArray(v?.pages)?v.pages.reduce((n,f)=>n+(f?.blob?.size||0),0):0);
          const meta=inkStorage.describe(r,values[i]);
          const title=meta.label+' '+meta.hint+' '+inkStorage.category(r)+' '+doc.engine;
          doc.text=normalize(title+' '+(encrypted&&record===r?'':String(record.key)+' '+json));
          if(!encrypted){
            if(!v||typeof v!=='object'||(r.store==='cache'&&!Array.isArray(v.translations))||
              (r.store==='captions'&&!Array.isArray(v.rows))||(r.store==='resume'&&!v.panels)||
              (r.store==='offline'&&(!Array.isArray(v.pages)||v.pages.some(p=>!(p.blob instanceof Blob))))){
              stats.invalid++;issue(doc,'Unexpected record format');
            }
            if(r.store==='cache')cache.add(r.db+'|'+key);
            if(r.store==='fingerprints')prints.push(doc);
            const content=v?.translations||v?.rows;
            if(Array.isArray(content)&&content.length){
              const body=JSON.stringify(content);
              if(seen.has(body)){stats.duplicates++;issue(doc,'Matching content');}
              else{seen.set(body,true);estimated+=body.length*2+80;}
            }
          }
          estimated+=doc.text.length*2+String(key).length*2+224;
          if(estimated>limit)throw Error('Index memory budget reached. Regular paged search is still available.');
          kernel.add(docs.length,doc.text);docs.push(doc);
          stats.total++;stats.bytes+=bytes;
          sum(stats.bySite,encrypted?'Encrypted':site(v),bytes);
          sum(stats.byStore,inkStorage.category(r),bytes);sum(stats.byEngine,doc.engine,bytes);
        }
        if(keys.length<limitRows)break;
        after=keys.at(-1);
      }
    }finally{db.close();}
  }
  for(const doc of prints)if(!cache.has(doc.db+'|'+doc.key)){stats.orphaned++;issue(doc,'Fingerprint without a panel');}
  stats.budgetUsed=estimated;stats.wasm=kernel.allocated;
  return stats;
}
function find({query='',version='',type='',start=0,fuzzy=false,issues=false,limit=25}){
  const needle=normalize(query.trim()),hits=[];
  if(fuzzy&&needle&&([...needle].length<3||[...needle].length>64))throw Error('Use 3–64 characters for fuzzy search.');
  const bits=fuzzy||!needle?null:kernel.lookup(needle);
  for(let i=start;i<docs.length;i++){
    if(bits&&!(bits[i>>>5]&(1<<(i&31))))continue;
    const doc=docs[i];
    if((issues&&!doc.issue)||(version&&doc.engine!==version)||(type&&doc.store!==type))continue;
    if(needle&&!doc.text.includes(needle)&&!(fuzzy&&kernel.near(doc.text,needle)))continue;
    if(hits.length===limit)return {hits,next:i};
    hits.push({...inkStorage.ref(doc),issue:doc.issue});
  }
  return {hits};
}
self.onmessage=async({data})=>{
  const {id,action}=data;
  try{
    const result=action==='build'?await build(data):find(data);
    self.postMessage({id,result});
  }catch(error){self.postMessage({id,error:error.message});}
};
