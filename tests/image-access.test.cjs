const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('src/background.js','utf8');
function fixture(){
  const rules=new Map(),hits=[];
  const c={URL,chrome:{runtime:{id:'reader'},declarativeNetRequest:{
    getSessionRules:async()=>[],
    updateSessionRules:async({addRules=[],removeRuleIds=[]})=>{
      for(const id of removeRuleIds)rules.delete(id);
      for(const r of addRules)rules.set(r.id,r);
    }
  }},fetchBlobWithTimeout:async url=>{
    const rule=[...rules.values()].find(r=>r.condition.urlFilter==='|'+url+'|');
    const referer=rule?.action.requestHeaders[0].value;
    hits.push(referer);
    if(url.endsWith('/timeout'))throw Error('timeout');
    if(url.endsWith('/always-denied')||Boolean(referer)===url.endsWith('/plain'))
      throw Object.assign(Error('denied'),{status:403});
    return new Blob(['image']);
  }};
  vm.runInNewContext(source.slice(source.indexOf('const imageRules='),source.indexOf('async function fetchImageBlobResilient')),c);
  return {hits,rules,get:(file,documentId='a',host='art.test',signal)=>c.fetchReaderImage(
    'https://'+host+'/'+file,{parentSignal:signal},{documentId,url:'https://reader.test/secret?token=test'})};
}
test('Successful image retry is scoped to a reader document and CDN and can revert',async()=>{
  const {get,hits,rules}=fixture(),origin='https://reader.test/';
  await get('1');await get('2');await get('3','b');await get('4','a','new.test');
  assert.deepEqual(hits,[undefined,origin,origin,undefined,origin,undefined,origin]);
  hits.length=0;
  await get('plain');await get('plain');
  assert.deepEqual(hits,[origin,undefined,undefined]);
  assert.equal(rules.size,0);
});
test('Denied, aborted and timed out image jobs leave no rules or false successes',async()=>{
  const {get,hits,rules}=fixture();
  await assert.rejects(get('always-denied'),/denied/);
  await assert.rejects(get('timeout'),/timeout/);
  assert.equal(hits.at(-1),undefined);
  await get('ok');
  await assert.rejects(get('timeout'),/timeout/);
  await assert.rejects(get('cancel','a','art.test',AbortSignal.abort()),/cancelled/);
  assert.equal(rules.size,0);
});
