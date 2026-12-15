// A DOM measurement after every font write forces layout per bubble. Apply a
// candidate size to the whole group, then read all measurements together.
function fitGroup(items){
  function fits({span,textBubble,pad}){
    return span.scrollHeight<=Math.max(0,textBubble.clientHeight-2*pad)+1 &&
      span.scrollWidth<=Math.max(0,textBubble.clientWidth-2*pad)+1;
  }
  const set=(item,size)=>{item.textBubble.style.fontSize=size+'px';};
  for(const b of items)set(b,b.hi);
  const smaller=items.filter(b=>!fits(b));
  for(let i=0;i<9 && smaller.length;i++){
    for(const b of smaller)set(b,(b.lo+b.hi)/2);
    for(const b of smaller){
      if(fits(b))b.lo=(b.hi+b.lo)/2;
      else b.hi=(b.hi+b.lo)/2;
    }
  }
  for(const b of smaller)set(b,b.lo);
  const overflow=new Set(smaller.filter(b=>!fits(b)));
  for(const b of items){
    b.textBubble.style.overflow=overflow.has(b)&&editMode?'auto':'hidden';
    b.textBubble.style.alignItems=overflow.has(b)?'flex-start':'center';
  }
}

function refitAllBubblesInOverlay(overlayContainer,imgW,imgH){
  const batch=[];
  for(const box of overlayContainer.querySelectorAll('.gemini-bounding-box')){
    const bubble=box.querySelector('.gemini-text-bubble');
    if(bubble)fitBubbleElement(box,bubble,imgW,imgH,batch);
  }
  fitGroup(batch);
}
