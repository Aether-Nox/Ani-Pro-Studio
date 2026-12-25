// Export only generated assets. Kotlin, project files and hand-written reader JS stay intact.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
const dir = 'android-app/app/src/main/assets/shield';
const json = p => JSON.parse(readFileSync('shield/' + p, 'utf8'));
const shared = new Set(['cloudfront.net','amazonaws.com','github.io','akamaihd.net','googleapis.com','googleusercontent.com','jsdelivr.net','azureedge.net','gstatic.com','cloudflare.com','google.com','youtube.com','googlevideo.com','ytimg.com']);
const standard = new Set(json('domains.json').domains);
const domains = new Set();
const exceptions = new Set();
const trackers = new Set();
const scoped = new Set();
const permitted = new Set(['urlFilter','resourceTypes','excludedResourceTypes','initiatorDomains','excludedInitiatorDomains','domainType','requestDomains','excludedRequestDomains']);
for (const name of ['easylist','easyprivacy','ublock','annoyances_mobile']) {
  for (const {action,condition:c} of json('pro/rulesets/'+name+'.json')) {
    // Never promote requestDomains, path or scoped conditions to blanket blocks.
    const match = /^\|\|([a-z0-9.-]+\.[a-z]{2,})([/?^].*)$/i.exec(c.urlFilter || '');
    if (action.type.startsWith('allow')) {
      if (match) exceptions.add(match[1].toLowerCase());
      for (const host of c.requestDomains || []) exceptions.add(host);
      continue;
    }
    if (!match || action.type !== 'block' || Object.keys(c).some(k => !permitted.has(k))) continue;
    const host = match[1].toLowerCase(), path = match[2].toLowerCase();
    if (name==='easyprivacy' && path==='^' && !shared.has(host)) trackers.add(host);
    if (shared.has(host) || c.domainType === 'firstParty' || /[\t\n\r|]/.test(path)) continue;
    if (path === '^' && Object.keys(c).every(k => k === 'urlFilter' || k === 'domainType')) {
      domains.add(host);
    } else if (path === '^' || /^\/[^*^]*\^?$/.test(path)) {
      scoped.add([host,path,...['resourceTypes','excludedResourceTypes','initiatorDomains','excludedInitiatorDomains','requestDomains','excludedRequestDomains'].map(k => (c[k]||[]).join(','))].join('\t'));
    }
  }
}
// WebView lacks exact request metadata. Prefer allowing a host with exceptions.
for (const host of [...exceptions,...shared]) {
  const parts = host.split('.');
  while (parts.length > 1) {
    const parent = parts.join('.');
    domains.delete(parent); standard.delete(parent);
    parts.shift();
  }
}
const lines = items => [...items].sort().join('\n') + '\n';
// Keep valid JSON, with one sorted record per line for the compact Android index.
const {byDomain,styles} = json('pro/cosmetics.json');
const cosmeticRows = [...new Set([...Object.keys(byDomain), ...Object.keys(styles)])]
  .filter(h => /^[a-z0-9.-]+$/.test(h)).sort()
  .map(h => JSON.stringify(h) + ':' + JSON.stringify([byDomain[h] || [], styles[h] || []]));
const procedures=json('pro/procedural.json');
const rows=Object.keys(procedures).sort().map(h=>JSON.stringify(h)+':'+JSON.stringify(procedures[h]));
const assets = {
  'procedural.json':'{\n'+rows.join(',\n')+'\n}',
  'suffixes.txt':JSON.parse(readFileSync('shield/sites.js','utf8').match(/const suffixData=("[^\n]+");/)[1]).trim()+'\n',
  'cosmetics.json':'{\n'+cosmeticRows.join(',\n')+'\n}',
  'brave.txt':lines(json('brave.json').hosts),
  'domains.txt':lines(domains),
  'trackers.txt':lines(trackers),
  'standard.txt':lines(standard),
  'scoped.tsv':lines([...scoped].filter(row => !exceptions.has(row.split('\t')[0]))),
  'hosts.txt':lines(json('pro/hosts.json')),
  'version.txt':json('pro/meta.json').version
};
if (domains.size < 50000 || standard.size < 20000) throw Error('Incomplete filter lists');
for (const file of ['player-shield.js','stubs/ima3.js','noop.js','sites.js','fortress31.js','navigation.js','fortress.js','BRAVE-LICENSE.txt','defuse.js','page.js','pro/scriptlets.js','NOTICE.txt']) {
  assets[file.split('/').pop()] = readFileSync('shield/'+file,'utf8').replaceAll('\r\n','\n');
}
// Package the unchanged functions separately from the per-host argument map.
const scriptlets=assets['scriptlets.js'];
const mapLine=/  const MAP = (\{[^\n]+\});\n/.exec(scriptlets);
const table=JSON.parse(mapLine[1]);
assets['scriptlet-args.json']='{\n'+Object.keys(table).sort().map(h=>JSON.stringify(h)+':'+JSON.stringify(table[h])).join(',\n')+'\n}';
assets['scriptlets.js']=scriptlets.replace(mapLine[0],'  const MAP = /*host-table*/{};\n');
// Keep the two canonical JSON inputs for auditing. Ship only independently compressed
// host buckets. Java String.hashCode and JS UTF-16 code units agree for all hosts.
for(const name of ['cosmetics','scriptlet-args']){
  const buckets=Array.from({length:32},()=>[]);
  for(const line of assets[name+'.json'].split('\n')){
    if(!line.startsWith('"'))continue;
    const host=line.slice(1,line.indexOf('"',1));
    let hash=0;
    for(let i=0;i<host.length;i++)hash=(Math.imul(31,hash)+host.charCodeAt(i))|0;
    buckets[hash&31].push(line.replace(/,$/,''));
  }
  buckets.forEach((rows,i)=>assets[name+'-'+i+'.idx']=rows.join('\n')+'\n');
}
mkdirSync(dir,{recursive:true});
for (const [name, data] of Object.entries(assets)) {
  const target = join(dir,name);
  if (process.argv.includes('--check')) {
    if (readFileSync(target,'utf8').replaceAll('\r\n','\n') !== data) throw Error('Stale Android asset: '+name);
  } else {
    writeFileSync(target+'.partial',data);
    renameSync(target+'.partial',target);
  }
}
console.log('Android Shield 3.2', {pro:domains.size, standard:standard.size, scoped:scoped.size});