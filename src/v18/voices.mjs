// WeSpeaker ResNet34-LM. Compute the Kaldi 80-channel log filterbank locally.
// Retain the model only. Voice centroids live in one subtitle session.
import * as ort from '../vendor/ai18/ort.webgpu.min.mjs';
const url=new URL('../vendor/gpu18/speaker/onnx/model.onnx',import.meta.url).href;
const N=512,BINS=80;
const hamming=Float32Array.from({length:400},(_,i)=>.54-.46*Math.cos(i*2*Math.PI/399));
const reverse=Uint16Array.from({length:N},(_,x)=>{
  let r=0;
  for(let i=0;i<9;i++){r=r*2+(x&1);x>>=1;}
  return r;
});
const cos=Float32Array.from({length:256},(_,i)=>Math.cos(2*Math.PI*i/N));
const sin=Float32Array.from({length:256},(_,i)=>-Math.sin(2*Math.PI*i/N));
const mel=f=>1127*Math.log1p(f/700);
const filters=Array.from({length:256},(_,i)=>{
  const pos=(mel(i*16000/N)-mel(20))*81/(mel(8000)-mel(20))-1;
  const left=Math.floor(pos);
  return [left,pos-left];
});
export function fbank(pcm){
  const frames=1+Math.floor((pcm.length-400)/160);
  if(frames<9)throw Error('Short speaker sample');
  const data=new Float32Array(frames*BINS),means=new Float64Array(BINS);
  const real=new Float32Array(N),imag=new Float32Array(N);
  for(let f=0;f<frames;f++){
    real.fill(0);imag.fill(0);
    let avg=0;
    const offset=f*160;
    for(let i=0;i<400;i++)avg+=pcm[offset+i];
    avg/=400;
    let previous=pcm[offset]-avg;
    for(let i=0;i<400;i++){
      const x=pcm[offset+i]-avg;
      real[reverse[i]]=32768*hamming[i]*(x-.97*previous);
      previous=x;
    }
    for(let step=1;step<N;step*=2){
      const scale=N/(2*step);
      for(let j=0;j<N;j+=2*step)for(let t=0;t<step;t++){
        const a=j+t,b=a+step,k=t*scale;
        const x=cos[k]*real[b]-sin[k]*imag[b],y=sin[k]*real[b]+cos[k]*imag[b];
        real[b]=real[a]-x;imag[b]=imag[a]-y;
        real[a]+=x;imag[a]+=y;
      }
    }
    const at=f*BINS;
    for(let i=1;i<N/2;i++){
      const power=real[i]*real[i]+imag[i]*imag[i];
      const [b,w]=filters[i];
      if(b>=0&&b<BINS)data[at+b]+=power*(1-w);
      if(b>=-1&&b+1<BINS)data[at+b+1]+=power*w;
    }
    for(let j=0;j<BINS;j++){
      const v=Math.log(Math.max(1.1920928955078125e-7,data[at+j]));
      data[at+j]=v;means[j]+=v;
    }
  }
  for(let i=0;i<data.length;i++)data[i]-=means[i%BINS]/frames;
  return data;
}
let net;
export async function prepareVoices(){
  // Keep this lightweight network on a separate CPU worker so it can run
  // while the GPU decodes speech.
  if(!net)net=await ort.InferenceSession.create(url,{executionProviders:['wasm']});
  return {ready:true};
}
async function embed(pcm){
  await prepareVoices();
  const features=fbank(pcm);
  const out=await net.run({input_features:new ort.Tensor('float32',features,[1,features.length/BINS,BINS])});
  const v=out.last_hidden_state.data;
  const norm=Math.hypot(...v);
  if(!Number.isFinite(norm)||norm<1e-5||v.length!==256)throw Error('No voice embedding');
  return Array.from(v,x=>x/norm);
}
export async function voiceWindows(pcm){
  const rows=[];
  // Adjacent short windows preserve time alignment. Do not enroll silence.
  const n=Math.max(1,Math.round(pcm.length/(2.8*16000)));
  for(let i=0;i<n;i++){
    const a=Math.floor(i*pcm.length/n),b=Math.floor((i+1)*pcm.length/n);
    const slice=pcm.subarray(a,b);
    if(slice.length<19200)continue;
    let speech=0;
    for(let j=0;j<slice.length;j+=320){
      let max=0;
      for(let k=j;k<Math.min(j+320,slice.length);k++)max=Math.max(max,Math.abs(slice[k]));
      if(max>.003)speech++;
    }
    if(speech<35)continue;
    rows.push({start:a/16000,end:b/16000,vector:await embed(slice)});
  }
  return {rows};
}
