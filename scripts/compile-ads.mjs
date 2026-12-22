// Offline, reproducible domain-only transformation. No rule code is executed.
import {readFileSync,writeFileSync} from 'node:fs';
const lines=readFileSync(process.argv[2],'utf8').split(/\r?\n/);
if(!lines.includes('! Title: EasyList'))throw Error('Expected EasyList');
const domains=new Set(),exceptions=new Set();
for(const line of lines){
  const match=/^\|\|([a-z0-9.-]+\.[a-z]{2,})\^(?:\$third-party)?$/.exec(line);
  if(match&&match[1].split('.').every(l=>l&&l.length<64&&!l.startsWith('-')&&!l.endsWith('-')))domains.add(match[1]);
  const exception=/^@@\|\|([a-z0-9.-]+)(?:\^|\/)/.exec(line);
  if(exception)exceptions.add(exception[1]);
}
// Drop any domain that could blanket a more specific exception.
for(const name of exceptions){
  const labels=name.split('.');
  while(labels.length>1){domains.delete(labels.join('.'));labels.shift();}
}
if(domains.size<20000)throw Error('Incomplete filter input');
const version=lines.find(l=>l.startsWith('! Version: ')).split(' ').at(-1);
if(!/^\d+$/.test(version))throw Error('Missing version');
writeFileSync(process.env.SHIELD_STAGING === '1' ? 'node_modules/.cache/shield-stage/domains.json' : 'shield/domains.json',JSON.stringify({version,domains:[...domains].sort()})+'\n');
console.log(version,domains.size);
