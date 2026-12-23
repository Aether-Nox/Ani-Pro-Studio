import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
const rust=(...args)=>execFileSync('rustc',args,{encoding:'utf8'}).trim();
const host=rust('-vV').match(/host: (.+)/)[1].trim();
const win=process.platform==='win32';
const bin=join(rust('--print','sysroot'),'lib','rustlib',host,'bin');
const linker=join(bin,'gcc-ld',win?'ld.lld.exe':'ld.lld');
const src='tools/shield-index/lib.rs';
for(const [target,abi] of Object.entries({'aarch64-linux-android':'arm64-v8a','armv7-linux-androideabi':'armeabi-v7a','i686-linux-android':'x86','x86_64-linux-android':'x86_64','wasm32-unknown-unknown':''})){
  const dir=abi?'android-app/app/src/main/jniLibs/'+abi:'shield';
  mkdirSync(dir,{recursive:true});
  const cfg=['--crate-type=cdylib','-Cpanic=abort','-Copt-level=s','-Cstrip=symbols','--target',target];
  if(abi){cfg[0]='--crate-type=staticlib';cfg.push('-Clto=fat','-Crelocation-model=pic')}
  if(!abi)cfg.push('-Clink-arg=--export=__heap_base');
  const obj='node_modules/shield-'+target+'.a';
  rust(src,...cfg,'-o',abi?obj:dir+'/index.wasm');
  if(abi)execFileSync(linker,['-shared','--gc-sections','-u','Java_com_mangapro_mobile_ShieldIndex_lookup','--no-undefined','-z','max-page-size=16384','-z','noexecstack','-soname','libshieldindex.so',obj,'-o',dir+'/libshieldindex.so'],{stdio:'inherit'});
}
