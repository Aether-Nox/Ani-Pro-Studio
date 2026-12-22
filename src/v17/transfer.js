// Keep transfer bytes identical. Modern browsers have native codecs. Older
// Chromium builds still have the original, bounded data URL and btoa paths.
async function blobBase64(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(typeof bytes.toBase64==='function')return bytes.toBase64();
  let binary='';
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}
async function acquireBlob(imageUrl,preLoadedBase64,job,readerSender){
  if(!preLoadedBase64)return fetchImageBlobResilient(imageUrl,22000,job?.signal,readerSender);
  if(preLoadedBase64.length>MAX_BASE64_LENGTH||!/^[A-Za-z0-9+/]+={0,2}$/.test(preLoadedBase64))
    throw Error('Invalid image encoding.');
  if(typeof Uint8Array.fromBase64==='function'){
    const bytes=Uint8Array.fromBase64(preLoadedBase64);
    return new Blob([bytes],{type:'image/png'});
  }
  return (await fetch('data:image/png;base64,'+preLoadedBase64)).blob();
}

// Bound prefetch across all v17 panels and tabs. The shared API, encoder,
// decoded-pixel and key limits still own their respective resources.
const preparedSlices=createSemaphore(1);
function runSlice(fn,priority){
  preparedSlices.setLimit(Math.min(8,apiLimiter.getLimit()+2));
  return preparedSlices.run(fn,priority);
}
