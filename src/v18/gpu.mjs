import * as ort from '../vendor/ai18/ort.webgpu.min.mjs';
const base=new URL('../vendor/gpu18/',import.meta.url).href;
let adapter,speechModel;
export async function probe(){
  if(!adapter)adapter=await self.navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(!adapter||adapter.isFallbackAdapter||adapter.info?.isFallbackAdapter)throw Error('Hardware WebGPU is unavailable');
  const {vendor,architecture,description}=adapter.info||{};
  const name=[vendor,architecture,description].filter(Boolean).join(' ')||'Hardware adapter';
  return {name,fp16:adapter.features.has('shader-f16'),nvidia:vendor==='nvidia'};
}
async function loadSmall(){
  const info=await probe();
  if(adapter.limits.maxStorageBufferBindingSize<161000000)throw Error('Insufficient storage buffer size');
  if(!speechModel){
    const {pipeline,env}=await import('../vendor/ai18/transformers.mjs');
    env.allowRemoteModels=false;
    env.allowLocalModels=true;
    env.localModelPath=base;
    env.useBrowserCache=false;
    env.backends.onnx.wasm.wasmPaths=new URL('../vendor/ai18/',import.meta.url).href;
    env.backends.onnx.wasm.numThreads=1;
    ort.env.webgpu.adapter=adapter;
    speechModel=await pipeline('automatic-speech-recognition','whisper-small',{
      device:'webgpu',dtype:'fp32',local_files_only:true
    });
  }
  return info;
}

export async function gpuSpeech(task,pcm,transcribe){
  if(task.probe)return probe();
  const info=await loadSmall();
  if(task.prime)return {...info,backend:'webgpu'};
  const result=await transcribe(pcm,task.language,speechModel);
  return {...info,...result,backend:'webgpu'};
}
