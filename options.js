'use strict';
function parseKeysConfig(rawText){
  const keys=[];let section='',invalid=0,duplicates=0;
  for(const raw of rawText.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const line=raw.trim();if(!line||line.startsWith('#')||line.startsWith('//'))continue;
    const header=line.match(/^\[([^\]]+)\]$/);if(header){section=header[1].toLowerCase();continue;}
    if(section&&!/gemini|google/.test(section))continue;
    // Accept bare keys, quoted keys and comma/whitespace-separated values. Do not import other providers.
    for(const token of line.split(/[\s,;]+/)){
      const key=token.replace(/^['"]|['"]$/g,'');
      if(MangaCore.validGeminiKey(key)&&((key.startsWith('AIza')&&key.length>=24)||key.startsWith('AQ.')||(/gemini|google/.test(section)&&!key.includes('.'))))keys.push(key);else invalid++;
    }
  }
  const unique=[...new Set(keys)];duplicates=keys.length-unique.length;return {gemini:unique.slice(0,1000),nvidia:[],openrouter:[],report:{candidates:keys.length+invalid,validFormat:unique.length,duplicates,invalid,overLimit:Math.max(0,unique.length-1000)}};
}
const $=id=>document.getElementById(id);
async function send(message){const res=await chrome.runtime.sendMessage(message);if(!res?.success)throw new Error(res?.error||'Operation failed');return res;}
async function refresh(){
  try{const d=await send({action:'listGeminiKeys'});$('key-count').textContent=`${d.count} unique imported Gemini key(s)${d.formatCounts?` · ${d.formatCounts.legacy} AIza / ${d.formatCounts.auth} AQ / ${d.formatCounts.other} other`:''}${d.sessionActive?' · session key active':''}`;
    const v=await send({action:'vaultStatus'});$('vault-state').textContent=v.enabled?(v.unlocked?'Vault enabled · unlocked':'Vault enabled · locked'):'Vault disabled · saved keys are not encrypted';$('vault-enable').disabled=v.enabled;$('vault-unlock').disabled=!v.enabled;$('vault-lock').disabled=!v.enabled;const c=await send({action:'getCacheStats'});$('cache').textContent=`${c.panels} completed panel records · ${c.checkpoints} unfinished-panel/slice checkpoints`;
  }catch(e){$('status').textContent=e.message;}
}
async function perform(fn){try{$('status').textContent='';await fn();await refresh();await keyDiagnostics();}catch(e){$('status').textContent=e.message;}}
$('save').onclick=()=>perform(async()=>{const key=$('key').value.trim();if(!key)return;await send({action:'setCustomKey',key});$('key').value='';$('status').textContent='Temporary fallback key saved. Saved credentials take priority.';});
$('clear').onclick=()=>perform(async()=>{await send({action:'setCustomKey',key:''});$('status').textContent='Temporary key cleared.';});
$('import').onclick=()=>perform(async()=>{const f=$('file').files[0];if(!f||f.size>262144)throw new Error('Select a text file under 256 KiB.');const keys=parseKeysConfig(await f.text());const r=keys.report;if(r.overLimit)throw new Error('Over 1,000 unique keys. Previous list retained.');$('import-report').textContent=`${r.validFormat} unique format-valid · ${r.duplicates} duplicates · ${r.invalid} rejected tokens · ${r.overLimit} over limit. Use Test imported keys to verify access.`;if(!keys.gemini.length)throw new Error('No Gemini keys found. Use one AIza or AQ. key per line or a [gemini] section.');const worker=await send({action:'listGeminiKeys'});if(worker.credentialProtocol!==3)throw new Error('Credential worker is outdated. Reload Manga Pro in chrome://extensions, close this settings tab and reopen it before importing. No keys changed.');const v=await send({action:'vaultStatus'});const expectedCount=keys.gemini.length;const result=await send(v.enabled?{action:'vaultReplace',keys,expectedCount,password:$('vault-password').value}:{action:'saveImportedKeys',keys,expectedCount});const readback=await send({action:'listGeminiKeys'});if(result.count!==expectedCount||readback.count!==expectedCount)throw new Error(`Import count mismatch: parsed ${expectedCount}, saved ${result.count}, worker reports ${readback.count}. Reload and retry; no API test was performed.`);$('vault-password').value='';$('file').value='';$('status').textContent=`Imported ${result.count} unique keys. Previous imported list replaced.`;});
$('remove').onclick=()=>perform(async()=>{const v=await send({action:'vaultStatus'});await send(v.enabled?{action:'vaultReplace',keys:{gemini:[]},password:$('vault-password').value}:{action:'saveImportedKeys',keys:{gemini:[]}});$('vault-password').value='';$('status').textContent='Saved keys removed.';});
$('refresh').onclick=refresh;
$('backup').onclick=()=>perform(async()=>{const data=await MangaCore.exportCacheBackup();const blob=new Blob([JSON.stringify(data)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='manga-pro-cache-backup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);$('status').textContent='Cache backup generated.';});
$('restore-backup').onclick=()=>perform(async()=>{const f=$('backup-file').files[0];if(!f||f.size>24*1024*1024)throw new Error('Select a cache backup under 24 MiB.');const data=JSON.parse(await f.text());const result=await MangaCore.importCacheBackup(data);$('backup-file').value='';$('status').textContent=`Merged ${result.imported} records; ${result.skipped} existing or capacity-limited records skipped.`;});
$('grant').onclick=async()=>{try{$('status').textContent=await chrome.permissions.request({origins:['http://*/*','https://*/*']})?'Website access granted.':'Permission not granted.';}catch(e){$('status').textContent=e.message;}};
$('revoke').onclick=()=>perform(async()=>{await send({action:'disableResumePolicy'});$('status').textContent=await chrome.permissions.remove({origins:['http://*/*','https://*/*']})?'Optional access removed; auto-resume disabled.':'Automatic resume disabled.';});
refresh();
