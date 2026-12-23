// Input from https://publicsuffix.org/list/public_suffix_list.dat (MPL 2.0).
import {readFileSync,writeFileSync} from 'node:fs';
import {domainToASCII} from 'node:url';
const file=readFileSync(process.argv[2],'utf8');
const suffixes=file.split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('//')&&(l.includes('.')||l.startsWith('!')))
  .map(l=>l.replace(/^(!|\*\.)?(.+)$/,(_,prefix,name)=>(prefix||'')+domainToASCII(name))).sort();
if(suffixes.length<7000||suffixes.some(s=>!/^(!|\*\.)?[a-z0-9.-]+$/.test(s)))throw Error('Invalid public suffix input');
function siteOf(host){
  host=host.toLowerCase().replace(/\.$/,'');
  if(host.includes(':')||/^[\d.]+$/.test(host))return host;
  const parts=host.split('.');
  const has=key=>suffixData.includes('\n'+key+'\n');
  for(let i=0;i<parts.length-1;i++){
    const suffix=parts.slice(i).join('.');
    if(has('!'+suffix))return suffix;
    if(has(suffix)||has('*.'+parts.slice(i+1).join('.')))return parts.slice(Math.max(0,i-1)).join('.');
  }
  return parts.slice(-2).join('.');
}
writeFileSync('shield/sites.js','// Public Suffix List · MPL-2.0 · '+file.match(/VERSION: ([\w-]+)/)[1]+'\n(()=>{const suffixData='+
 JSON.stringify('\n'+suffixes.join('\n')+'\n')+';\nwindow.__inkSiteOf='+siteOf.toString()+';})();\n');
