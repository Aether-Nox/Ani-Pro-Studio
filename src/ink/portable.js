// Encrypted portable snapshot. Secret settings and API credentials are never
// exported. Each part authenticates its ordinal and total count. A terminal
// encrypted catalog maps records to content-addressed blocks.
const inkPortable=(()=>{
  const magic='MPS2',utf=new TextEncoder(),decoder=new TextDecoder();
  const u32=n=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n);return b;};
  const read=b=>new DataView(b).getUint32(0);
  const options=i=>({name:'AES-GCM',iv:new Uint8Array([...utf.encode('mpstore2'),...u32(i)]),additionalData:utf.encode(magic)});
  async function key(password,salt){
    // Domain separate the backup KDF from the individual record archive.
    return inkStorage.derive(password,new Uint8Array([...utf.encode('mp-portable-v2'),...salt]));
  }
  async function backup(password,onProgress=()=>{}){
    const codec=await storageCodec(),salt=crypto.getRandomValues(new Uint8Array(16));
    const secret=await key(password,salt),blocks=[],index=new Map(),catalog=[];
    let saved=0,raw=0;
    async function block(data){
      raw+=data.length;
      const digest=String(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
      if(index.has(digest)){saved+=data.length;return index.get(digest);}
      const i=blocks.length;
      const packed=await storagePack(codec,data);
      const sealed=await crypto.subtle.encrypt(options(i),secret,packed);
      blocks.push(new Blob([u32(sealed.byteLength),sealed]));index.set(digest,i);
      return i;
    }
    const sources=(await inkStorage.inventory()).filter(r=>inkStorage.canProtect(r)||r.store==='sealed');
    for(const source of sources){
      const db=await inkStorage.connect(source.db);
      let after;
      try{
        while(true){
          const range=after===undefined?undefined:IDBKeyRange.lowerBound(after,true);
          const [keys,values]=await inkStorage.transaction(db,source.store,false,s=>Promise.all([
            inkStorage.request(s.getAllKeys(range,32)),inkStorage.request(s.getAll(range,32))
          ]));
          for(let i=0;i<keys.length;i++){
            const r={db:source.db,store:source.store,key:keys[i]},v=values[i];
            const files=[];
            const header=JSON.stringify(v,(_,x)=>{
              if(x instanceof Blob){
                const id=files.push(x)-1;
                return {filePart:id,name:x.name,type:x.type,lastModified:x.lastModified};
              }
              if(x instanceof Uint8Array)return {binaryPart:[...x]};
              return x;
            });
            const body=new Blob([header]);
            const refs=[];
            for(const f of [body,...files]){
              const chunks=[];
              for(let j=0;j<f.size;j+=4194304)chunks.push(await block(new Uint8Array(await f.slice(j,j+4194304).arrayBuffer())));
              refs.push(chunks);
            }
            catalog.push([r,refs]);
          }
          onProgress(catalog.length);
          if(keys.length<32)break;
          after=keys.at(-1);
        }
      }finally{db.close();}
    }
    if(!catalog.length)throw Error('No reader data to back up.');
    const encoded=utf.encode(JSON.stringify({count:blocks.length,catalog}));
    if(encoded.length>67108864)throw Error('Backup catalog exceeds 64 MiB.');
    const footer=await crypto.subtle.encrypt(options(0xffffffff),secret,encoded);
    return {file:new Blob([magic,salt,...blocks,footer,u32(footer.byteLength)]),saved,raw,count:catalog.length};
  }
  async function restore(file,password,onProgress=()=>{}){
    if(!file||file.size<40||await file.slice(0,4).text()!==magic)throw Error('Choose a Storage 2.0 backup.');
    const bytes=(a,b)=>file.slice(a,b).arrayBuffer();
    const length=read(await bytes(file.size-4,file.size));
    const end=file.size-length-4;
    if(end<20||length>67108880)throw Error('Damaged backup.');
    const secret=await key(password,new Uint8Array(await bytes(4,20)));
    const footer=await crypto.subtle.decrypt(options(0xffffffff),secret,await bytes(end,end+length));
    const {catalog,count}=JSON.parse(decoder.decode(footer));
    const offsets=[],codec=await storageCodec();
    let pos=20;
    for(let i=0;i<count;i++){
      const len=read(await bytes(pos,pos+4));
      if(len<21||len>4194400||pos+4+len>end)throw Error('Invalid backup block.');
      offsets.push([pos+4,pos+4+len]);pos+=4+len;
    }
    if(pos!==end)throw Error('Invalid backup length.');
    async function unpack(i){
      const block=await crypto.subtle.decrypt(options(i),secret,await bytes(...offsets[i]));
      return storageUnpack(codec,new Uint8Array(block));
    }
    // Authenticate every block before any writes, even skipped duplicates.
    for(let i=0;i<count;i++)await unpack(i);
    let restored=0,skipped=0;
    for(const [r,refs] of catalog){
      if(!inkStorage.canProtect(r)&&!(r.db==='manga-pro-ink-archive'&&r.store==='sealed'))throw Error('Invalid destination.');
      const blobs=[];
      for(const parts of refs){
        const decoded=[];
        for(const part of parts)decoded.push(await unpack(part));
        blobs.push(new Blob(decoded));
      }
      const value=JSON.parse(await blobs.shift().text(),(_,x)=>{
        if(x&&Object.hasOwn(x,'filePart')){
          const blob=blobs[x.filePart];
          return x.name===undefined?blob.slice(0,blob.size,x.type):new File([blob],x.name,x);
        }
        return x&&Object.hasOwn(x,'binaryPart')?new Uint8Array(x.binaryPart):x;
      });
      // Cross-profile imports may precede opening the corresponding reader.
      if(inkStorage.canProtect(r)&&!(await indexedDB.databases()).some(d=>d.name===r.db)){
        const open=indexedDB.open(r.db,4);
        open.onupgradeneeded=()=>{
          const target=open.result;
          if(target.objectStoreNames.length){open.transaction.abort();return;}
          const stores=['cache','checkpoints','library','stats','fingerprints','offline','glossary','resume'];
          if(r.db!=='manga-pro-v15')stores.push('series','captions');
          for(const name of stores){
            const s=target.createObjectStore(name);
            if(name==='cache'||name==='checkpoints'){s.createIndex('page','__pageUrl');s.createIndex('access','__lastAccessed');}
          }
        };
        (await inkStorage.request(open)).close();
      }
      await inkStorage.access(r,true,async s=>{
        if(await inkStorage.request(s.count(r.key))||
          (r.store!=='sealed'&&await inkStorage.request(s.count())>=1000)){skipped++;return;}
        await inkStorage.request(s.add(value,r.key));restored++;
      });
      onProgress(restored+skipped);
    }
    return {restored,skipped};
  }
  return {backup,restore};
})();
