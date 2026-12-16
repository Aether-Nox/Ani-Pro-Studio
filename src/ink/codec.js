// One instance per worker. No database keys or browser APIs cross the WASM boundary.
async function storageCodec(capacity=0){
  const url=new URL('/dist/storage.wasm',location.href);
  const {instance}=await WebAssembly.instantiate(await (await fetch(url)).arrayBuffer());
  const w=instance.exports,base=Number(w.__heap_base.value),words=Math.ceil(capacity/32);
  const matches=base+4096*words,scratch=matches+words*4,input=scratch+262144;
  const utf=new TextEncoder();
  function space(n){
    const missing=input+n-w.memory.buffer.byteLength;
    if(missing>0)w.memory.grow(Math.ceil(missing/65536));
    return new Uint8Array(w.memory.buffer,input,n);
  }
  space(0);
  function text(s,offset=0){
    const bytes=utf.encode(s);
    space(offset+bytes.length).set(bytes,offset);
    return bytes.length;
  }
  return {
    add(id,value){
      if(id>=capacity)throw Error('The library changed while indexing. Refresh storage.');
      w.index_add(base,words,id,input,text(value));
    },
    lookup(query){
      w.lookup(base,words,matches,input,text(query));
      return new Uint32Array(w.memory.buffer,matches,words).slice();
    },
    near(value,query){
      const n=text(value),m=text(query,n);
      return !!w.near(input,n,input+n,m);
    },
    encode(bytes){
      const n=bytes.byteLength;
      if(n>8388608)throw Error('Block too large');
      const area=space(n*3+8);area.set(bytes);
      const length=w.encode(input,n,input+n,scratch);
      return area.slice(n,n+length);
    },
    decode(bytes,size){
      if(!Number.isSafeInteger(size)||size<0||size>8388608||bytes.length>16777224)throw Error('Invalid block size');
      const area=space(bytes.length+size);area.set(bytes);
      if(!w.decode(input,bytes.length,input+bytes.length,size))throw Error('Invalid compressed block');
      return area.slice(bytes.length);
    },
    get allocated(){return w.memory.buffer.byteLength;}
  };
}
// Binary blocks in portable backups, with raw fallback for incompressible bytes.
async function storagePack(codec,bytes){
  const packed=codec.encode(bytes),compressed=packed.length<bytes.length;
  const data=compressed?packed:bytes;
  const out=new Uint8Array(5+data.length);out[0]=Number(compressed);
  new DataView(out.buffer).setUint32(1,bytes.length);out.set(data,5);return out;
}
function storageUnpack(codec,block){
  const size=new DataView(block.buffer,block.byteOffset,block.byteLength).getUint32(1);
  if(block[0]===1)return codec.decode(block.subarray(5),size);
  if(block[0]||size!==block.length-5)throw Error('Invalid raw block');
  return block.slice(5);
}
