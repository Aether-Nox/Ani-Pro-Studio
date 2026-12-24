// Debug-only, run through android-player-webview.ps1. All fixture documents are intercepted locally.
const assert=require('node:assert/strict');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const root='http://127.0.0.1:'+Number(process.argv[2]);
const timer=setTimeout(()=>{console.error('WebView timeout');process.exit(1)},30000);
(async()=>{
 const targets=await (await fetch(root+'/json/list')).json();
 const view=targets.find(t=>t.type==='page'&&t.url.startsWith('https://example.com'));
 assert.ok(view,'Missing example.com debug target');
 const ws=new WebSocket(view.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let id=0; const pending=new Map();
 function send(method,params={}){
   return new Promise((resolve,reject)=>{
     pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
   });
 }
 const frame=`<meta name="viewport" content="width=device-width"><style>body{margin:0}video{background:black;width:300px;height:200px}button,a{position:absolute;left:5px;top:12px;width:100px;height:60px}a{inset:0;width:300px;height:200px;opacity:0}</style>
 <video muted></video><button>Play</button><a href="/adclick" target="_blank"><span>Play</span></a><div class="ad-overlay" style="position:absolute;top:5px;left:10px;background:white;width:105px;height:80px"><a href="/offer">Offer</a>Sponsored</div><script>
 const video=document.querySelector('video'),canvas=document.createElement("canvas");
 const check=async()=>{
 const start=performance.now();
 const r=await fetch('/vast.xml');
 const xml=await r.text();
 parent.postMessage({marker:window.__mpPlayerShield===true,status:r.status,xml,ms:Math.round(performance.now()-start),covered:document.elementFromPoint(40,40).tagName},'*')};
 document.querySelector("button").onclick=()=>{video.srcObject??=canvas.captureStream(5);if(video.paused){video.play();canvas.getContext('2d').fillRect(0,0,5,5)}else video.pause();
 const blocked=window.open('/adclick')===null;
 setTimeout(()=>parent.postMessage({paused:video.paused,blocked},'*'),120)};
 setTimeout(check,500);
 </script>`;
 const top=`<meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{border:0}</style><script>window.qa=[];onmessage=e=>qa.push(e.data)</script><iframe width="310" height="220" src="https://player.example.org/embed"></iframe><aside class="ad-banner" style="position:absolute;top:5px;left:10px;background:white;width:105px;height:80px"><a href="/promo">Sponsored</a></aside>`;
 ws.onmessage=e=>{
   const {id,method,params,error,result}=JSON.parse(e.data);
   if(id){const p=pending.get(id);pending.delete(id);error?p.reject(error):p.resolve(result)}
   if(method==='Fetch.requestPaused'){
     const body=params.request.url.endsWith('/embed')?frame:top;
     send('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html'}],body:Buffer.from(body).toString('base64')});
   }
 };
 await send('Fetch.enable',{patterns:[{resourceType:'Document',urlPattern:'https://*'}]});
 await send('Page.navigate',{url:'https://example.com/test-player'});
 const rows=async()=> (await send('Runtime.evaluate',{expression:'window.qa||[]',returnByValue:true})).result.value;
 for(let i=0;i<30&&!(await rows()).length;i++)await wait(250);
 const [first]=await rows();assert.ok(first,'Missing iframe result');console.log(first);
 assert.equal(first.marker,true);assert.equal(first.covered,'BUTTON');assert.equal(first.status,200);assert.match(first.xml,/<VAST version="3.0"\/>/);
 assert.equal((await send('Runtime.evaluate',{expression:"document.elementFromPoint(40,40).tagName",returnByValue:true})).result.value,'IFRAME');
 for(const paused of [false,true]){
   await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:40,y:40}]});
   await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await wait(900);
   assert.deepEqual((await rows()).at(-1),{paused,blocked:true});
 }
 console.log('PASS WebView cross-origin guard, VAST, touch play/pause and popup suppression');
 ws.close();clearTimeout(timer);
})().catch(e=>{console.error(e);process.exit(1)});
