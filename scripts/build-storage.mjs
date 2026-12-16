import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const result=spawnSync('rustc',['src/ink/storage.rs','--target','wasm32-unknown-unknown','--crate-type','cdylib','--edition','2021','-C','opt-level=3','-C','panic=abort','-C','strip=symbols','-C','link-arg=--export=__heap_base','-o','dist/storage.wasm'],{stdio:'inherit'});
if(result.status!==0)throw Error('Install rustc and the wasm32-unknown-unknown target to build Storage 2.0.');
const wasm=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/storage.wasm')));
if(!wasm.exports.index_add||!wasm.exports.__heap_base)throw Error('Invalid storage WASM');
