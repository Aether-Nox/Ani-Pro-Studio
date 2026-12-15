// Timeline data stays in memory until the user opts into a local timed-video cache.
let lastTimeline=null;
function combineRanges(ranges){
  const out=[];
  for(const [a,b] of [...ranges].sort((l,r)=>l[0]-r[0])){
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a)continue;
    const prev=out.at(-1);
    if(prev&&a<=prev[1]+.001)prev[1]=Math.max(prev[1],b);
    else out.push([a,b]);
  }
  return out.slice(-256);
}
function exportSubtitles(rows,format){
  const parts=(time,units)=>{
    const n=Math.max(0,Math.round(time*units));
    return [Math.floor(n/(3600*units)),Math.floor(n/(60*units))%60,Math.floor(n/units)%60,n%units];
  };
  const pad=(n,w=2)=>String(n).padStart(w,'0');
  const stamp=(time,ass=false)=>{
    const [h,m,s,f]=parts(time,ass?100:1000);
    return (ass?h:pad(h))+':'+pad(m)+':'+pad(s)+(ass?'.'+pad(f):(format==='vtt'?'.':',')+pad(f,3));
  };
  let data=format==='vtt'?'WEBVTT\n\n':'';
  if(format==='ass')data='[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,30,30,36,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  let i=0;
  for(const c of [...rows].sort((a,b)=>a.start-b.start)){
    if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start||!c.text?.trim())continue;
    const text=c.text.trim().replace(/\r/g,'').replace(/\n+/g,'\n');
    if(format==='ass'){
      const safe=text.replace(/[{}\\]/g,ch=>({'{':'｛','}':'｝','\\':'＼'})[ch]).replace(/\n/g,'\\N');
      data+='Dialogue: 0,'+stamp(c.start,true)+','+stamp(Math.max(c.end,c.start+.01),true)+',Default,,0,0,0,,'+safe+'\n';
    }else{
      const safe=text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      data+=++i+'\n'+stamp(c.start)+' --> '+stamp(Math.max(c.end,c.start+.001))+'\n'+safe+'\n\n';
    }
  }
  return data;
}
function createTimeline(hud,mode,source,language,series){
  const local=mode!=='live'&&hud.querySelector('#mp17-cache').checked;
  const line=hud.querySelector('#mp17-count');
  const timeline=lastTimeline={rows:[],ranges:[],key:'',local,mode,language,series,source};
  let failure='';
  const status=()=>{
    if(lastTimeline!==timeline)return;
    line.textContent=timeline.rows.length+' lines'+(failure?' · '+failure:timeline.key?' · local cache':' · this session');
    hud.querySelector('#mp17-export').disabled=!timeline.rows.length;
  };
  status();
  timeline.load=async(video,track)=>{
    if(!local||!Number.isFinite(video.duration)||!video.currentSrc)return;
    try{
      const memory=series?await send17({action:'readMemory',series,language}):{};
      if(memory.error)throw Error();
      // Match the exact source, language, track, series and manual term revision.
      const data=[mode,language,source,series,memory.revision,video.currentSrc,video.duration,
        track?.language,track?.label,track?[...track.cues].map(c=>[c.startTime,c.endTime,c.text]):null];
      timeline.key=await MangaCore.digest(new Blob([JSON.stringify(data)]));
      const res=await send17({action:'readCues',key:timeline.key});
      if(!res?.success)throw Error();
      timeline.rows=res.rows;
      timeline.ranges=combineRanges(res.ranges);
      status();
    }catch{failure='Cache unavailable';timeline.key='';status();}
  };
  timeline.commit=(rows,start,end)=>{
    // Replace overlapping cached windows on replay. A failed API call never commits.
    const keep=timeline.rows.filter(c=>c.end<=start||c.start>=end);
    const merged=new Map();
    for(const c of [...keep,...rows])merged.set(JSON.stringify([c.start,c.end,c.text]),c);
    timeline.rows=[...merged.values()].sort((a,b)=>a.start-b.start);
    timeline.ranges=combineRanges([...timeline.ranges,[start,end]]);
    status();
    if(timeline.key)send17({action:'writeCues',key:timeline.key,rows:timeline.rows,ranges:timeline.ranges})
      .then(r=>{if(!r?.success)throw Error();}).catch(()=>{failure='Cache write failed';status();});
  };
  timeline.live=(text,time,finished)=>{
    if(text){
      const last=timeline.rows.at(-1);
      if(!timeline.open||!last||time>last.end+1){
        if(last&&last.end>time)last.end=Math.max(last.start+.01,time);
        timeline.rows.push({start:time,end:time+2,text});
      }else{last.text+=text;last.end=time+2;}
      timeline.open=true;
      status();
    }
    if(finished)timeline.open=false;
  };
  return timeline;
}
function download17(hud){
  if(!lastTimeline?.rows.length)return;
  const format=hud.querySelector('#mp17-format').value;
  const offset=lastTimeline.mode==='live'?0:Number(hud.querySelector('#mp-shift').value);
  const rows=lastTimeline.rows.map(c=>({...c,start:Math.max(0,c.start+offset),end:c.end+offset}));
  const url=URL.createObjectURL(new Blob([exportSubtitles(rows,format)],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download='Manga-Pro-'+lastTimeline.language+'.'+format;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
