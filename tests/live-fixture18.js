// Appended only to the offscreen script of a temporary test copy.
// Use a generated audio stream. This test never opens a capture device.
navigator.mediaDevices.getUserMedia=async options=>{
  if(options.audio?.mandatory?.chromeMediaSourceId!=='synthetic-v18')throw Error('Invalid test stream');
  const context=new AudioContext();
  const data=await (await fetch(chrome.runtime.getURL('speech-test.wav'))).arrayBuffer();
  const buffer=await context.decodeAudioData(data);
  const target=context.createMediaStreamDestination();
  const speaker=context.createBufferSource();
  speaker.buffer=buffer;
  speaker.connect(target);
  await context.resume();
  speaker.start(context.currentTime+.5);
  const timer=setInterval(()=>{
    if(!target.stream.active){
      clearInterval(timer);
      void context.close();
    }
  },100);
  return target.stream;
};
