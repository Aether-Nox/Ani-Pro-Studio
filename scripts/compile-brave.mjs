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
// Supplemental host-only rules must never override a Pro exception.
const exceptions=new Set();
for(const name of ['easylist','easyprivacy','ublock','annoyances_mobile']){
  for(const {action,condition} of JSON.parse(readFileSync('shield/pro/rulesets/'+name+'.json'))){
    if(!action.type.startsWith('allow')) continue;
    const match=/^\|\|([a-z0-9.-]+\.[a-z]{2,})[/?^]/i.exec(condition.urlFilter||'');
    for(const h of [...condition.requestDomains||[],...match?[match[1]]:[]]){
      for(let host=h.toLowerCase();host.includes('.');host=host.slice(host.indexOf('.')+1)) exceptions.add(host);
    }
  }
}
const hosts=result.stdout.trim().split(/\r?\n/).filter(h=>!exceptions.has(h));
if(hosts.length<10000||hosts.some(h=>!/^[a-z0-9.-]+$/.test(h)))throw Error('Unsafe domain index');
writeFileSync('shield/brave.json',JSON.stringify({revision,lists,hosts})+'\n');
console.log(hosts.length,'supplemental hosts');
