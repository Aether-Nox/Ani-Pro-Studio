const fs=require('node:fs');
const assert=require('node:assert/strict');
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
module.exports=async function(ctx,worker){
  const p=await ctx.newPage();
  await p.goto(new URL('../inference18.html',worker.url()).href);
  const samples=JSON.parse(fs.readFileSync('node_modules/mp18runtime/fleurs.json','utf8'));
  for(const language of ['Japanese','Korean']){
    let err=0,count=0,ms=0,duration=0,missed=0;
    const inputs=samples.filter(s=>s.language===language);
    assert.equal(inputs.length,5);
    for(const {wav,file,reference} of inputs){
      const result=await p.evaluate(task=>infer18(task),{kind:'speech',language,wav});
      const expected=clean(reference),actual=clean(result.cues.map(c=>c.text).join(''));
      if(!actual.length)missed++;
      err+=errors(expected,actual);
      count+=expected.length;
      ms+=result.ms;
      duration+=(Buffer.from(wav,'base64').length-44)/32;
      console.log(file,errors(expected,actual),expected.length,result.ms);
    }
    console.log({language,err,count,characterErrorRate:err/count,missed,ms,duration});
  }
  await p.close();
};
