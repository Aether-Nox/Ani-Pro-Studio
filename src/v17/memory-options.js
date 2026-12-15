for(const [store,label] of [['captions','saved subtitle timelines'],['series','series dictionaries']]){
  document.getElementById('clear-'+store).onclick=()=>run(async()=>{
    if(!confirm('Permanently delete all v17 '+label+' on this device?'))return;
    const items=await MangaCore.studioList(store);
    for(const {key} of items)await MangaCore.studioDelete(store,key);
    document.getElementById('status').textContent='Removed '+items.length+' '+label+'.';
  });
}
