// 2x or 4x playback without pitch correction. Each 1600 samples span
// 100 ms of original speech. Send the same 16 kHz WAV format in both modes.
class AdaptivePCM extends AudioWorkletProcessor {
  constructor(options){
    super();
    this.rate=options.processorOptions.speed*16000;
    this.frame=new Int16Array(1600);
    this.index=this.phase=this.sum=this.count=0;
    this.port.onmessage=({data})=>{
      if(data.speed===2||data.speed===4)this.rate=data.speed*16000;
      if(data.reset)this.index=this.phase=this.sum=this.count=0;
    };
  }
  process([channels]){
    if(!channels.length)return true;
    for(let i=0;i<channels[0].length;i++){
      for(const channel of channels)this.sum+=channel[i];
      this.count+=channels.length;
      this.phase+=this.rate;
      if(this.phase<sampleRate)continue;
      this.phase-=sampleRate;
      this.frame[this.index++]=Math.round(Math.max(-1,Math.min(1,this.sum/this.count))*32767);
      this.sum=this.count=0;
      if(this.index===1600){
        this.port.postMessage(this.frame.buffer,[this.frame.buffer]);
        this.frame=new Int16Array(1600);this.index=0;
      }
    }
    return true;
  }
}
registerProcessor('adaptive-pcm',AdaptivePCM);
