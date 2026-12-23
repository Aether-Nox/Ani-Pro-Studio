const fs=require('node:fs'),path=require('node:path');
function compile(root='shield'){
 const input=name=>fs.readFileSync(path.join(root,'pro',name),'utf8').replaceAll('\r','');
 const {byDomain,styles}=JSON.parse(input('cosmetics.json')),proc=JSON.parse(input('procedural.json'));
 const domains=JSON.parse(input('../domains.json')).domains;
 const regionalHosts=new Set(domains),excluded=new Set();
 for(const name of ['easylist','easyprivacy','ublock','annoyances_mobile']){
  for(const {action,condition:c} of JSON.parse(input('rulesets/'+name+'.json'))){
    const h=/^\|\|([a-z0-9.-]+\.(?:jp|cn|kr))\^$/i.exec(c.urlFilter||'')?.[1]?.toLowerCase();
    if(!h)continue;
    if(action.type.startsWith('allow'))excluded.add(h);
    if(action.type==='block' && c.domainType!=='firstParty' && Object.keys(c).every(k=>['urlFilter','domainType'].includes(k)))regionalHosts.add(h);
  }
 }
 const regional=Object.fromEntries(['jp','kr','cn'].map(s=>[s,[...regionalHosts].filter(d=>d.endsWith('.'+s)&&!excluded.has(d)).sort()]));
 fs.writeFileSync(path.join(root,'regional.js'),'globalThis.ShieldRegions='+JSON.stringify(regional)+';\n');
 const fort=input('../fortress.js')
 .replace('    const flow =', `    if(element && (!visibleControl || Number(getComputedStyle(element).opacity)<0.05 || getComputedStyle(element).visibility==='hidden')){
      click=null;opened=null;return;
    }
    const flow =`)
 .replace('t - opened.t < 5000','t - opened.t < 8000').replace('t - click.at < 5000','t - click.at < 8000')
 .replace('  let click =', '  let temporary=false, lastBlocked=-Infinity;\n  let click =')
 .replace('    if (!e.isTrusted || e.defaultPrevented)', '    if (temporary || !e.isTrusted || e.defaultPrevented)')
 .replace('    stats.popups++;', '    if(perfNow()-lastBlocked>=200){stats.popups++;lastBlocked=perfNow()}')
 .replace('    const dest = url(raw', '    if(temporary)return Reflect.apply(baseOpen,this||window,arguments);\n    const dest = url(raw')
 .replace('    if (!e.isTrusted || !e.cancelable', '    if (temporary || !e.isTrusted || !e.cancelable')
 .replace('        window.addEventListener(key,stop', "        window.addEventListener(key+'-allow',e=>{temporary=e.detail===true;click=null;opened=null},opts);\n        window.addEventListener(key,stop")
 .replace('    if (!blank && !isHttp(dest))',`    if(blank && click.flow && click.element && !click.used){
      // Delay opening until the site supplies an eligible destination.
      const intent=click, until=t+8000;
      let closed=false,child=null;
      const go=href=>{
        if(closed||child||temporary||intent!==click||perfNow()>until)return;
        const next=url(href);
        if(!isHttp(next)||(!safeFlow(next)&&!same(intent.dest,next))||trap(next)){
          closed=true;blockClick();return;
        }
        opened={dest:next,t:perfNow(),blocked:false};
        child=Reflect.apply(baseOpen,window,[next.href,target,features]);
        closed=!child;
      };
      click.used=true;
      const locationProxy={assign:go,replace:go,set href(href){go(href)}};
      return {get closed(){return closed||!!child?.closed},close(){closed=true;child?.close()},focus(){child?.focus()},
        get location(){return locationProxy},set location(href){go(href)},document:{write(){},close(){}}};
    }
    if (!blank && !isHttp(dest))`);
 fs.writeFileSync(path.join(root,'fortress31.js'),fort);
 const nav=fort.replace('    if(temporary)return Reflect.apply(baseOpen,this||window,arguments);',`    if(!temporary && click && perfNow()-click.at<750){
      opened={dest:url(raw||'about:blank'),t:perfNow(),blocked:false};
    }
    return Reflect.apply(baseOpen,this||window,arguments);`);
 fs.writeFileSync(path.join(root,'navigation.js'),nav);
 const rows=Array.from({length:64},()=>[]);
 for(const host of [...new Set([...Object.keys(byDomain),...Object.keys(styles),...Object.keys(proc)])].sort()){
   if(!/^[a-z0-9.-]+$/.test(host))continue;
   let hash=0;for(const c of host)hash=hash*31+c.charCodeAt(0)&63;
   rows[hash].push(host+'\t'+JSON.stringify([byDomain[host]||[],styles[host]||[],proc[host]||[]]));
 }
 fs.mkdirSync(path.join(root,'idx'),{recursive:true});
 rows.forEach((r,i)=>fs.writeFileSync(path.join(root,'idx',i+'.dat'),r.join('\n')+'\n'));
 // Static code remains bundled. Parse arguments for matching sites only.
 const src=input('scriptlets.js'),line=/  const MAP = (\{[^\n]+\});\n/.exec(src);
 const table=JSON.parse(line[1]);
 const sorted=Object.keys(table).sort().map(h=>h+'\t'+JSON.stringify(table[h])).join('\n');
 const lookup=function(host){
   let lo=0,hi=rows.length;
   while(lo<hi){
     const i=rows.lastIndexOf('\n',((lo+hi)>>1)-1)+1;
     const tab=rows.indexOf('\t',i),key=rows.slice(i,tab);
     const end=rows.indexOf('\n',tab);
     if(key===host)return JSON.parse(rows.slice(tab+1,end<0?undefined:end));
     if(key<host)lo=end<0?hi:end+1;else hi=i;
   }
 };
 fs.writeFileSync(path.join(root,'indexed.js'),src.replace(line[0],()=> '  const rows='+JSON.stringify(sorted)+';\n  const lookup='+lookup.toString()+';\n').replace("MAP[parts.slice(i).join('.')]","lookup(parts.slice(i).join('.'))"));
}
module.exports=compile;
if(require.main===module)compile(process.argv[2]);
