// Run after cargo build --locked --manifest-path tools/shield-brave/Cargo.toml
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const revision='2089b8aaa649b509cf661cb0e19787f216442902';
const lists=['brave-firstparty.txt','brave-firstparty-cname.txt','brave-specific.txt','brave-unbreak.txt'];
const text=[];
for (const name of lists){
  if(process.argv[2])text.push(readFileSync(process.argv[2]+'/'+name,'utf8'));
  else {
    const res=await fetch('https://raw.githubusercontent.com/brave/adblock-lists/'+revision+'/brave-lists/'+name);
    if(!res.ok)throw Error(name);
    text.push(await res.text());
  }
}
const exe=(process.env.CARGO_TARGET_DIR||'tools/shield-brave/target')+'/debug/shield-brave'+(process.platform==='win32'?'.exe':'');
const result=spawnSync(exe,[],{input:text.join('\n'),encoding:'utf8',maxBuffer:4000000});
if(result.status!==0)throw Error(result.stderr||String(result.error));
const hosts=result.stdout.trim().split(/\r?\n/);
if(hosts.length<10000||hosts.some(h=>!/^[a-z0-9.-]+$/.test(h)))throw Error('Unsafe domain index');
writeFileSync('shield/brave.json',JSON.stringify({revision,lists,hosts})+'\n');
console.log(hosts.length,'supplemental hosts');
