const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async function(ctx,worker){
  const p=await ctx.newPage();
  p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,300));});
  p.on('pageerror',e=>console.log(e.message));
  await p.goto(new URL('../inference18.html',worker.url()).href);
  const wav=fs.readFileSync(path.resolve('fixtures/speech18.wav'));
  const sound=wav.subarray(wav.indexOf('data')+8);
  const results=await p.evaluate(async samples=>{
    const c=document.createElement('canvas'); c.width=512;c.height=512;
    const g=c.getContext('2d',{willReadFrequently:true});
    const grad=g.createLinearGradient(0,0,512,512);
    grad.addColorStop(0,'#ffefaf');grad.addColorStop(1,'#cbdcff');
    g.fillStyle=grad;g.fillRect(0,0,512,512);
    const pristine=g.getImageData(90,210,332,90).data;
    const test=async task=>{
      try{return await infer18(task);}catch(e){return {error:e.message};}
    };
    const source=()=>c.toDataURL().split(',')[1];
    const blank=await test({kind:'detect',image:source(),cpu:true});
    g.fillStyle='#222';g.font='bold 42px Arial';g.fillText('Hello there!',135,264);
    const before=g.getImageData(90,210,332,90).data;
    const image=source();
    const det=await test({kind:'detect',image,cpu:true});
    const restore=await test({kind:'paint',image,mask:[210,90,300,422].map(x=>x/512),cpu:true});
    const error=data=>data.reduce((s,x,i)=>s+Math.abs(x-pristine[i]),0)/data.length;
    if(restore.png){
      const p=new Image();
      p.src='data:image/png;base64,'+restore.png;
      await p.decode();g.drawImage(p,90,210);
      restore.before=error(before);restore.after=error(g.getImageData(90,210,332,90).data);
      delete restore.png;
    }
    const silence=await test({kind:'speech',language:'Korean',wav:btoa('x'.repeat(44)+'\0'.repeat(32000))});
    const audio=await test({kind:'speech',language:'English',wav:samples});
    const warm=await test({kind:'speech',language:'English',wav:samples});
    return {blank,det,restore,silence,audio,warm};
  },Buffer.concat([Buffer.alloc(44),sound]).toString('base64'));
  console.log(JSON.stringify(results));
  assert.deepEqual(results.silence.cues,[]);
  assert.equal(results.blank.regions?.length,0);
  assert(results.det.regions?.some(({box:[y,x,b,r]})=>x<450&&r>340&&y<510&&b>455));
  assert(results.restore.after<results.restore.before);
  for(const sample of [results.audio,results.warm])assert.match(sample.cues?.map(c=>c.text).join(' ')||'',/train.+station/i);
  await p.close();
};
