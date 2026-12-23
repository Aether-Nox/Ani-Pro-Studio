// Keep one Blob alive while the user chooses a destination. Transfer small slices on demand.
(() => {
  let file,token=0;
  document.addEventListener('click',async e=>{
    const link=e.target.closest('a[download]');
    if(!link||!link.href.startsWith('blob:'+location.origin+'/'))return;
    e.preventDefault();
    if(file)return alert('Finish saving your current export first.');
    try{
      const blob=await (await fetch(link.href)).blob();
      if(!blob.size||blob.size>128*1048576)throw Error();
      file=blob;
      inkAndroid.send({action:'export',token:++token,name:link.download,size:file.size});
    }catch{alert('Could not prepare this export. Try a smaller chapter.')}
  },true);
  addEventListener('inkData',async e=>{
    const m=e.detail;
    if(m.token!==token)return;
    if(m.action==='exportDone')file=null;
    if(m.action==='exportRead'){
      let data='';
      try{
        const bytes=new Uint8Array(await file.slice(m.offset,m.offset+m.size).arrayBuffer());
        let part='';
        for(let i=0;i<bytes.length;i+=8192)part+=String.fromCharCode(...bytes.subarray(i,i+8192));
        data=btoa(part);
      }catch{}
      inkAndroid.send({action:'result',id:m.id,result:{data}});
    }
  });
})();
