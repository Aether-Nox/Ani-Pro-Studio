  if(['readCues','writeCues','forgetCues'].includes(request.action)){
    captionStorage(request,sender).then(sendResponse,e=>sendResponse({error:e.message}));
    return true;
  }
  if(['readMemory','writeMemory'].includes(request.action)){
    (async()=>{
      if(!sender.tab?.id)throw Error('Open a reader first.');
      const id=seriesKey(request.series,request.language);
      if(request.action==='writeMemory')await changeMemory(id,request.terms);
      const m=await getMemory(request.series,request.language);
      return {success:true,terms:sanitizeTerms([...m.pinned,...m.learned]),revision:m.revision};
    })().then(sendResponse,e=>sendResponse({error:e.message}));
    return true;
  }

