// Runs only inside the extension offscreen document. No PCM crosses a runtime port.
(()=>{
  const endpoint='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
  chrome.runtime.onMessage.addListener((m,from,reply)=>{
    if(m?.action!=='arcListen'||from.id!==chrome.runtime.id||from.tab)return;
    capture(m).then(()=>reply({success:true}),()=>reply({success:false}));
    return true;
  });
  async function capture({id,streamId,voices,v3}){
    const port=chrome.runtime.connect({name:'arcStream:'+id});
    let media,ctx,node,ws,timeout,heartbeat,epoch=0,attempt=0,closed=false,ready=false;
    let capturing=false,reported=false;
    let pending=[],frames=[],quiet=0,matching=false,firstSound=0,lag=0;
    function post(m){if(!closed)port.postMessage({epoch,attempt,...m});}
    function detach(){
      clearTimeout(timeout);
      ready=false;
      const old=ws;ws=null;
      old?.close();
    }
    function close(){
      if(closed)return;
      closed=true;
      clearInterval(heartbeat);
      detach();
      node?.disconnect();
      media?.getTracks().forEach(t=>t.stop());
      void ctx?.close();
      pending=[];frames=[];
      port.disconnect();
    }
    function fail(){
      detach();
      post({failed:true});
    }
    function flush(){
      if(!ready||ws?.readyState!==WebSocket.OPEN)return;
      while(pending.length&&ws.bufferedAmount<24000){
        const frame=pending[0];
        if(performance.now()-frame.at<1200){
          const bytes=new Uint8Array(frame.pcm);
          const data=bytes.toBase64?.()??btoa(String.fromCharCode(...bytes));
          try{ws.send(JSON.stringify({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data}}}));}
          catch{return fail();}
        }
        pending.shift();
      }
    }
    port.onDisconnect.addListener(close);
    port.onMessage.addListener(m=>{
      if(closed||m.epoch<epoch)return;
      if(m.reset){
        detach();epoch=m.epoch;pending=[];frames=[];firstSound=lag=quiet=0;reported=false;
        return;
      }
      if(!m.token||m.attempt<=attempt||m.epoch!==epoch)return;
      detach();
      attempt=m.attempt;
      try{
        const socket=ws=new WebSocket(endpoint+encodeURIComponent(m.token));
        socket.binaryType='arraybuffer';
        const setup=JSON.stringify({setup:m.setup});
        timeout=setTimeout(fail,15000);
        socket.onopen=()=>{if(ws===socket)try{socket.send(setup);}catch{fail();}};
        socket.onclose=socket.onerror=()=>{if(ws===socket)fail();};
        socket.onmessage=({data})=>{
          if(ws!==socket)return;
          try{
            const r=JSON.parse(typeof data==='string'?data:new TextDecoder().decode(data));
            if(r.goAway){detach();post({renew:true});return;}
            if(r.error)return fail();
            if(r.setupComplete){clearTimeout(timeout);ready=true;if(capturing)post({ready:true});flush();}
            const content=r.serverContent,line=content?.outputTranscription;
            const finished=!!(content?.turnComplete||line?.finished);
            if(typeof line?.text==='string'||finished){
              const now=Date.now();
              if(!lag&&firstSound)lag=Math.max(150,Math.min(3500,now-firstSound));
              const text=String(line?.text||'').slice(0,2000);
              const firstDelay=v3&&!reported&&firstSound&&text.trim()?Math.max(0,now-firstSound):undefined;
              if(firstDelay!==undefined)reported=true;
              post({text,finished,phraseTime:now-(lag||1000),...(firstDelay===undefined?{}:{firstDelay})});
            }
          }catch{fail();}
        };
      }catch{fail();}
    });
    function sample(data){
      const pcm=new Int16Array(data);
      let energy=0;
      for(const x of pcm)energy+=x*x;
      const sound=energy>pcm.length*90*90;
      if(sound&&!firstSound)firstSound=Date.now();
      if(!voices||(!sound&&!frames.length))return;
      frames.push(data);
      quiet=sound?0:quiet+1;
      if(quiet<12&&frames.length<90)return;
      if(!matching&&frames.length>=60){
        const stamp=epoch,started=Date.now()-frames.length*20,ended=Date.now()-quiet*20;
        matching=true;
        void infer18({kind:'voice',wav:captionWav(frames)}).then(r=>{
          if(stamp===epoch&&r.rows?.length===1)post({voice:r.rows[0].vector,started,ended});
        }).catch(()=>{}).finally(()=>{matching=false;});
      }
      frames=quiet>=12?[]:frames.slice(-15);quiet=0;
    }
    try{
      // Prepare the worklet alongside the tab grant. Never wait to restore
      // tab sound on a slow worklet or start capture before confirmation.
      if(v3)ctx=new AudioContext({latencyHint:'interactive'});
      const prepared=v3?ctx.audioWorklet.addModule('dist/live18-pcm.js').then(()=>true,()=>false):null;
      media=await navigator.mediaDevices.getUserMedia({video:false,audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:streamId}}});
      if(closed){media.getTracks().forEach(t=>t.stop());return;}
      media.getAudioTracks()[0].onended=close;
      ctx??=new AudioContext();
      const source=ctx.createMediaStreamSource(media);
      source.connect(ctx.destination);
      const [,loaded]=await Promise.all([ctx.resume(),prepared||ctx.audioWorklet.addModule('dist/live18-pcm.js')]);
      if(loaded===false)throw Error('Audio processor failed');
      if(closed)return;
      node=new AudioWorkletNode(ctx,'caption-pcm',{numberOfOutputs:0});
      node.onprocessorerror=close;
      node.port.onmessage=({data})=>{
        if(closed||data.byteLength!==640)return;
        pending.push({pcm:data,at:performance.now()});
        if(pending.length>60)pending.shift();
        flush();
        if(voices||(v3&&!firstSound))sample(data);
      };
      source.connect(node);
      capturing=true;
      if(ready)post({ready:true});
      heartbeat=setInterval(()=>post({active:true}),10000);
    }catch(e){close();throw e;}
  }
})();
