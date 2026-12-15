// Run with node tests/bench-scan.cjs. Includes the copy into WASM memory.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('src/v17/scan.js','utf8');
const bytes=fs.readFileSync('dist/strip_scan.wasm');
const scanner=vm.runInThisContext('(()=>{'+source+';return {solidPixels,initScan17}})()');
const input=new Uint32Array(768*128).fill(0xff00ffff);
function sample(){
  const start=performance.now();
  let total=0;
  for(let i=0;i<300;i++)total+=scanner.solidPixels(input,i%2===0);
  assert.equal(total,300*input.length);
  return performance.now()-start;
}
function median(){
  sample();
  return Array.from({length:7},sample).sort((a,b)=>a-b)[3].toFixed(2);
}
(async()=>{
  console.log('JS 300 × 768 × 128 solid RGBA',median(),'ms');
  assert(await scanner.initScan17('data:application/wasm;base64,'+bytes.toString('base64')));
  console.log('Rust SIMD with transfer',median(),'ms');
})();
