import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const target = join(tmpdir(),'manga-pro-17-scan');
const result = spawnSync('cargo',['build','--manifest-path','rust-v17/Cargo.toml',
  '--offline','--target-dir',target,'--release','--target','wasm32-unknown-unknown'],{
    stdio:'inherit',env:{...process.env,RUSTFLAGS:'-C target-feature=+simd128'}
  });
if(result.status!==0)throw Error('Could not compile the v17 scanner');
const binary=join(target,'wasm32-unknown-unknown','release','strip_scan.wasm');
const {exports:scan}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(binary)));
if(scan.capacity()!==262144 || scan.solid_pixels(32,false)!==32)throw Error('Invalid scan kernel');
mkdirSync('dist',{recursive:true});
copyFileSync(binary,'dist/strip_scan.wasm');
console.log('Built independent v17 Rust SIMD scanner.');
