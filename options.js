'use strict';
function parseKeysConfig(rawText){
  const keys=[];let section='';
  for(const raw of rawText.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const line=raw.trim();if(!line||line.startsWith('#')||line.startsWith('//'))continue;
    const header=line.match(/^\[([^\]]+)\]$/);if(header){section=header[1].toLowerCase();continue;}
    if(section&&!/gemini|google/.test(section))continue;
    // Accept bare keys, quoted keys and comma/whitespace-separated values. Do not import other providers.
    for(const token of line.split(/[\s,;]+/)){
      const key=token.replace(/^['"]|['"]$/g,'');
      if(/^AIza[A-Za-z0-9_-]{20,508}$/.test(key)||(/gemini|google/.test(section)&&/^[A-Za-z0-9_-]{20,512}$/.test(key)))keys.push(key);
    }
  }
  return {gemini:[...new Set(keys)].slice(0,1000),nvidia:[],openrouter:[]};
}
const $=id=>document.getElementById(id);
async function send(message){const res=await chrome.runtime.sendMessage(message);if(!res?.success)throw new Error(res?.error||'Operation failed');return res;}
async function refresh(){
  try{const d=await send({action:'listGeminiKeys'});$('key-count').textContent=`${d.count} unique imported Gemini key(s)${d.session?' · temporary session key active':''}`;
    $('selected').replaceChildren(new Option('Automatic — use all saved keys', '-1'));
    for(let i=0;i<d.count;i++)$('selected').add(new Option(`Gemini key #${i+1}`,String(i)));
    $('selected').value=String(d.selected);$('selected').disabled=!d.count;
    $('quota').textContent=d.retryAt>Date.now()?`Shared API cooldown (${d.quotaKind||'rate limit'}) until ${new Date(d.retryAt).toLocaleString()}. Cache restore remains available.`:'No active shared cooldown.';
    const v=await send({action:'vaultStatus'});$('vault-state').textContent=v.enabled?(v.unlocked?'Vault enabled · unlocked':'Vault enabled · locked'):'Vault disabled · saved keys are not encrypted';$('vault-enable').disabled=v.enabled;$('vault-unlock').disabled=!v.enabled;$('vault-lock').disabled=!v.enabled;const c=await send({action:'getCacheStats'});$('cache').textContent=`${c.panels} completed panel records · ${c.checkpoints} unfinished-panel/slice checkpoints`;
  }catch(e){$('status').textContent=e.message;}
}
async function perform(fn){try{$('status').textContent='';await fn();await refresh();}catch(e){$('status').textContent=e.message;}}
$('save').onclick=()=>perform(async()=>{const key=$('key').value.trim();if(!key)return;await send({action:'setCustomKey',key});$('key').value='';$('status').textContent='Temporary key saved.';});
$('clear').onclick=()=>perform(async()=>{await send({action:'setCustomKey',key:''});$('status').textContent='Temporary key cleared.';});
$('import').onclick=()=>perform(async()=>{const f=$('file').files[0];if(!f||f.size>262144)throw new Error('Select a text file under 256 KiB.');const keys=parseKeysConfig(await f.text());if(!keys.gemini.length)throw new Error('No Gemini keys found. Use one AIza key per line or a [gemini] section.');const v=await send({action:'vaultStatus'});const result=await send(v.enabled?{action:'vaultReplace',keys,password:$('vault-password').value}:{action:'saveImportedKeys',keys});$('vault-password').value='';await send({action:'setCustomKey',key:''});$('file').value='';$('status').textContent=`Imported ${result.count} unique keys. Previous imported list replaced.`;});
$('remove').onclick=()=>perform(async()=>{const v=await send({action:'vaultStatus'});await send(v.enabled?{action:'vaultReplace',keys:{gemini:[]},password:$('vault-password').value}:{action:'saveImportedKeys',keys:{gemini:[]}});$('vault-password').value='';$('status').textContent='Saved keys removed.';});
$('selected').onchange=()=>perform(async()=>{await send({action:'selectGeminiKey',index:Number($('selected').value)});$('status').textContent='Credential selection saved.';});
$('refresh').onclick=refresh;
$('backup').onclick=()=>perform(async()=>{const data=await MangaCore.exportCacheBackup();const blob=new Blob([JSON.stringify(data)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='manga-pro-cache-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);$('status').textContent='Cache backup generated.';});
$('restore-backup').onclick=()=>perform(async()=>{const f=$('backup-file').files[0];if(!f||f.size>24*1024*1024)throw new Error('Select a cache backup under 24 MiB.');const data=JSON.parse(await f.text());const result=await MangaCore.importCacheBackup(data);$('backup-file').value='';$('status').textContent=`Merged ${result.imported} records; ${result.skipped} existing or capacity-limited records skipped.`;});
$('grant').onclick=async()=>{try{$('status').textContent=await chrome.permissions.request({origins:['http://*/*','https://*/*']})?'Website access granted.':'Permission not granted.';}catch(e){$('status').textContent=e.message;}};
$('revoke').onclick=async()=>{$('status').textContent=await chrome.permissions.remove({origins:['http://*/*','https://*/*']})?'Optional access removed.':'No optional access removed.';};
refresh();
