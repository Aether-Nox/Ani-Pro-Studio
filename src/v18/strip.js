// Compact layout for continuous art. Only use it when we can eliminate
// a slice without giving up the original overlap or downsampling any tile.
function balanceStrip(bitmap,current,findCut=findCleanHorizontalCutY,boost=false){
  const {width,height}=bitmap;
  if(width<480 || width>1000 || current.length<2)return current;
  const cap=boost?Math.min(3328,Math.floor(width*5.5)):Math.min(2800,width*5),overlap=Math.round(width*.60);
  const count=Math.ceil((height-overlap)/(cap-overlap));
  if(count>=current.length || count<2 || count>32)return current;
  // Never trade a verified empty gutter for a cut across artwork.
  if(current.some((t,i)=>i && current[i-1].sy+current[i-1].sh-t.sy<overlap))return current;
  let y=0;
  const tiles=[];
  for(let i=0;i<count;i++){
    const remaining=count-i,rest=height-y;
    let h=rest;
    if(remaining>1){
      const low=rest-(remaining-1)*(cap-overlap);
      const target=Math.ceil((rest+(remaining-1)*overlap)/remaining);
      const radius=Math.min(120,cap-target,target-low);
      // Keep the proposed boundary in the legal range even for noisy pages.
      const cut=radius>=10?findCut(bitmap,y+target,radius)-y:target;
      h=cut>=low&&cut<=cap?cut:target;
    }
    if(!Number.isInteger(h)||h<=overlap||h>cap||y+h>height)return current;
    tiles.push({index:i,sx:0,sy:y,sw:width,sh:h,relX:0,relY:y});
    if(remaining>1)y+=h-overlap;
  }
  return tiles;
}
