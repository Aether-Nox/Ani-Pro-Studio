'use strict';
// The offscreen document only receives a single-use tab stream ID.
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || request.action !== 'captureForCaptions') return;
  capture(request).then(()=>reply({success:true}),()=>reply({success:false}));
  return true;
});

async function capture({streamId, id}) {
  const port = chrome.runtime.connect({name:'audio:'+id});
  let context, media, closed = false;
  function close() {
    if (closed) return;
    closed = true;
    media?.getTracks().forEach(track=>track.stop());
    void context?.close();
    port.disconnect();
  }
  port.onDisconnect.addListener(close);
  try {
    media = await navigator.mediaDevices.getUserMedia({
      audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:streamId}},
      video:false
    });
    if (closed) {
      media.getTracks().forEach(track=>track.stop());
      return;
    }
    media.getAudioTracks()[0].onended = close;
    context = new AudioContext();
    const audio = context.createMediaStreamSource(media);
    audio.connect(context.destination);
    await context.resume();
    await context.audioWorklet.addModule('dist/pcm.js');
    if (closed) return;
    const sampler = new AudioWorkletNode(context,'caption-pcm',{numberOfOutputs:0});
    sampler.onprocessorerror = close;
    sampler.port.onmessage = ({data}) => {
      if (!closed) port.postMessage(btoa(String.fromCharCode(...new Uint8Array(data))));
    };
    audio.connect(sampler);
  } catch(e) {
    close();
    throw e;
  }
}
