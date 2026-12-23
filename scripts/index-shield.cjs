const fs=require('node:fs'),path=require('node:path');
function compile(root='shield'){
 const input=name=>fs.readFileSync(path.join(root,'pro',name),'utf8').replaceAll('\r','');
 const {byDomain,styles}=JSON.parse(input('cosmetics.json')),proc=JSON.parse(input('procedural.json'));
 const domains=JSON.parse(input('../domains.json')).domains;
 const regional=Object.fromEntries(['jp','kr','cn'].map(s=>[s,domains.filter(d=>d.endsWith('.'+s)).sort()]));
 fs.writeFileSync(path.join(root,'regional.js'),'globalThis.ShieldRegions='+JSON.stringify(regional)+';\n');
 const fort=input('../fortress.js').replace('    const flow =', `    if(element && (!visibleControl || Number(getComputedStyle(element).opacity)<0.05 || getComputedStyle(element).visibility==='hidden')){
      click=null;opened=null;return;
    }
    const flow =`).replace('t - opened.t < 5000','t - opened.t < 8000').replace('t - click.at < 5000','t - click.at < 8000')
 ;
 fs.writeFileSync(path.join(root,'fortress31.js'),fort);
 fs.writeFileSync(path.join(root,'navigation.js'),fort.replace('    const dest = url(raw', '    return Reflect.apply(baseOpen,this || window,arguments);\n    const dest = url(raw'));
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
