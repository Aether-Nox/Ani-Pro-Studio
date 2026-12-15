// A narrow preview proposes cuts. Only a full-resolution comparison can
// certify a blank corridor. Keep the original overlap for every other cut.
let scan17=null;
async function initScan17(url){
  try{
    const response=await fetch(url);
    if(!response.ok)return false;
    const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
    const k=instance.exports;
    if(k.capacity()!==262144||k.solid_pixels(16,0)!==16)return false;
    scan17={k,buffer:new Uint32Array(k.memory.buffer,k.pixels_ptr(),k.capacity())};
    return true;
  }catch{return false;}
}
function solidPixels(pixels,reverse=false){
  const n=pixels.length,first=reverse?n-1:0,step=reverse?-1:1;
  const color=pixels[first];
  // Most artwork disagrees within a handful of pixels. Avoid the transfer.
  let i=0;
  for(;i<Math.min(32,n);i++)if(pixels[first+step*i]!==color)return i;
  if(scan17 && n>=4096 && n<=scan17.buffer.length){
    try{
      scan17.buffer.set(pixels);
      const run=scan17.k.solid_pixels(n,reverse);
      if(run>=0 && run<=n)return run;
    }catch{scan17=null;}
  }
  for(;i<n;i++)if(pixels[first+step*i]!==color)break;
  return i;
}

const GUTTER_PAD=64;
function gutterFinder(bitmap,width,height){
  const sampleWidth=32;
  const preview=new OffscreenCanvas(sampleWidth,height);
  const ctx=preview.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0,sampleWidth,height);
  const data=ctx.getImageData(0,0,sampleWidth,height).data;
  const pixels=new Uint32Array(data.buffer,data.byteOffset,sampleWidth*height);
  preview.height=preview.width=1;
  const band=new OffscreenCanvas(width,GUTTER_PAD*2);
  const full=band.getContext('2d',{willReadFrequently:true});
  return (low,high)=>{
    const end=Math.min(height,high+GUTTER_PAD);
    let remaining=0,last,attempts=0;
    for(let y=end-1;y>=low-GUTTER_PAD;y--){
      const i=y*sampleWidth,color=pixels[i];
      if(color!==last)remaining=0;
      last=color;
      let x=1;
      while(x<sampleWidth && pixels[i+x]===color)x++;
      if(x!==sampleWidth){remaining=0;continue;}
      if(++remaining<GUTTER_PAD*2)continue;
      // Check every original RGBA word, including the far edges of the strip.
      full.clearRect(0,0,width,band.height);
      full.drawImage(bitmap,0,y,width,band.height,0,0,width,band.height);
      const bytes=full.getImageData(0,0,width,band.height).data;
      const words=new Uint32Array(bytes.buffer,bytes.byteOffset,width*band.height);
      if(solidPixels(words)===words.length)return y+GUTTER_PAD;
      if(++attempts>=3)break;
      remaining=0;
    }
    return 0;
  };
}

function planStrip(width,height,original,find,bitmap){
  const limit=Math.min(2800,width*5);
  const normal=Math.max(width*3,Math.min(2600,Math.round(width*4.5)));
  const overlap=Math.round(width*0.6);
  const jobs=[];
  for(let y=0;y<height;){
    if(jobs.length>=Math.min(original.length,32))return original;
    let h=height-y,shared=0;
    if(h>limit){
      const cut=find(y+Math.floor(normal*.76),y+limit);
      if(cut)h=cut-y;
      else{
        const old=original.find(t=>t.sy===y);
        if(old)h=old.sh;
        else if(bitmap){
          const proposed=findCleanHorizontalCutY(bitmap,y+normal,Math.round(overlap*.45));
          h=Math.min(h,2800,Math.max(Math.round(normal*.65),proposed-y));
        }else return original;
        shared=overlap;
      }
    }
    if(h<1 || h>2800 || h<=shared || y+h>height)return original;
    jobs.push({index:jobs.length,sx:0,sy:y,sw:width,sh:h,relX:0,relY:y});
    if(y+h===height)break;
    y+=h-shared;
  }
  const work=grid=>grid.reduce((n,t)=>n+t.sh,0);
  return jobs.length<original.length || work(jobs)<work(original)?jobs:original;
}
function smartStrip(bitmap,original){
  const {width,height}=bitmap;
  if(width<480||width>1000||original.length<2)return original;
  try{
    const limit=Math.min(2800,width*5);
    return planStrip(width,height,original,height<=limit?null:gutterFinder(bitmap,width,height),bitmap);
  }catch{return original;}
}
