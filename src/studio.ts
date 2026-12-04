/* Shared, bounded studio utilities. All themes and crypto run locally. */
namespace MangaCore {
  export const themes = [
    ['Sakura Chibi','#fff0f6','#fff','#a93c68','#71334e','✿','20px','system-ui'],
    ['Midnight Anime','#111322','#22263d','#b6a9ff','#f1edff','☾','13px','system-ui'],
    ['Cyberpunk','#101822','#182a36','#38ebd0','#c9fff4','⌬','2px','monospace'],
    ['Manga Monochrome','#eeeeee','#fff','#252525','#111','▤','2px','serif'],
    ['Glassmorphism','#dce8f5','#f6fbff','#385ca8','#243e62','◇','18px','system-ui'],
    ['OLED Black','#000','#121212','#adf04c','#eee','◉','8px','system-ui'],
    ['Japanese Zen','#eae6da','#faf8ef','#506344','#394536','葉','7px','serif'],
    ['Pastel Kawaii','#f2eaff','#fffaff','#7954b5','#54396d','♡','24px','system-ui'],
    ['Terminal Hacker','#05100a','#0c1b10','#65ef8b','#a5fbc0','>_','0px','monospace'],
    ['Manhwa Royal','#21192d','#332747','#e2c37e','#f7e9d0','♛','10px','serif'],
    ['Nord Frost','#2e3440','#3b4252','#a0d8e8','#eceff4','❄','8px','system-ui'],
    ['Retro Arcade','#211d3b','#382c55','#ffd08a','#fff4d7','★','2px','monospace'],
    ['Minimal Studio','#f1f4f8','#fff','#2456a5','#263447','M','8px','system-ui'],
    ['Cat Café','#f4e8dc','#fffaf3','#995b37','#634230','ฅ','22px','system-ui'],
    ['Aurora','#132038','#263650','#84e0c3','#e7f4ff','✧','16px','system-ui'],
    ['E-Ink Reader','#e9e6de','#faf8f1','#575750','#252421','▧','3px','serif']
  ] as const;
  export const layouts=['Floating HUD','Compact bar','Side dock','Command palette','Developer console','Distraction-free'] as const;
  export function studioPrefs(v:any){return {theme:Math.max(0,Math.min(15,Number.isInteger(v?.theme)?v.theme:0)),layout:Math.max(0,Math.min(5,Number.isInteger(v?.layout)?v.layout:0)),batch:v?.batch===true,priority:v?.priority!==false,mask:v?.mask===true,reducedMotion:v?.reducedMotion!==false};}
  export function applyTheme(el:HTMLElement,input:unknown){const p=studioPrefs(input),t=themes[p.theme];for(const [i,k] of ['--mp-bg','--mp-panel','--mp-accent','--mp-ink','--mp-symbol','--mp-radius','--mp-font'].entries())el.style.setProperty(k,t[i+1]);el.dataset.studioLayout=String(p.layout);el.dataset.studioTheme=String(p.theme);el.dataset.studioReduced=String(p.reducedMotion);}
  export type Vault={version:1;iterations:number;salt:number[];iv:number[];cipher:number[]};
  const byteArray=(v:unknown,n:number,max=n):v is number[]=>Array.isArray(v)&&v.length>=n&&v.length<=max&&v.every(x=>Number.isInteger(x)&&x>=0&&x<=255);
  async function vaultKey(password:string,salt:Uint8Array,iterations:number){if(typeof password!=='string'||password.length<12||password.length>1024)throw new Error('Use a passphrase of at least 12 characters.');const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(salt).buffer,iterations},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
  export async function sealKeys(keys:string[],password:string):Promise<Vault>{if(!Array.isArray(keys)||keys.length>1000||keys.some(k=>typeof k!=='string'||!/^[A-Za-z0-9_-]{20,512}$/.test(k)))throw new Error('Invalid credential list');const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),iterations=600000,key=await vaultKey(password,salt,iterations);const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('Manga Pro vault v1')},key,new TextEncoder().encode(JSON.stringify(keys)));return {version:1,iterations,salt:Array.from(salt),iv:Array.from(iv),cipher:Array.from(new Uint8Array(bytes))};}
  export async function openKeys(v:Vault,password:string):Promise<string[]>{if(!v||v.version!==1||v.iterations!==600000||!byteArray(v.salt,16)||!byteArray(v.iv,12)||!byteArray(v.cipher,16,550000))throw new Error('Invalid vault format');const key=await vaultKey(password,new Uint8Array(v.salt),v.iterations);let keys:any;try{keys=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(v.iv),additionalData:new TextEncoder().encode('Manga Pro vault v1')},key,new Uint8Array(v.cipher))));}catch{throw new Error('Incorrect passphrase or damaged vault.');}if(!Array.isArray(keys)||keys.length>1000||keys.some(k=>typeof k!=='string'||!/^[A-Za-z0-9_-]{20,512}$/.test(k)))throw new Error('Invalid vault contents');return keys;}
  // 64-bit difference hash: candidate search only, never an authorization to reuse translations.
  export function differenceHash(data:Uint8ClampedArray):string {if(data.length!==9*8*4)return '';let result='';for(let y=0;y<8;y++){let b=0;for(let x=0;x<8;x++){const i=(y*9+x)*4,j=i+4;const l=(p:number)=>data[p]*299+data[p+1]*587+data[p+2]*114;b=(b<<1)|Number(l(i)>l(j));}result+=b.toString(16).padStart(2,'0');}return result;}
  export function hashDistance(a:string,b:string):number{if(!/^[0-9a-f]{16}$/.test(a)||! /^[0-9a-f]{16}$/.test(b))return 65;let count=0;for(let i=0;i<16;i++){let x=parseInt(a[i],16)^parseInt(b[i],16);while(x){count++;x&=x-1;}}return count;}
  export function validMask(m:unknown):m is number[]{return Array.isArray(m)&&m.length===16&&m.every(v=>Number.isInteger(v)&&v>=0&&v<=65535)&&m.some(Boolean)&&m.reduce((n,v)=>n+popcount(v),0)<=100;}
  function popcount(v:number){let n=0;while(v){n++;v&=v-1;}return n;}
  // 16x16 glyph occupancy, conservative: interior high-contrast pixels only, one cell dilation.
  export function glyphMask(data:Uint8ClampedArray,w:number,h:number,surface:number):number[]{if(w!==64||h!==64||data.length!==w*h*4||!validSurface(surface))return [];const rgb=[surface>>16&255,surface>>8&255,surface&255],rows=Array(16).fill(0);for(let y=2;y<14;y++)for(let x=2;x<14;x++){let n=0;for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++){const i=((y*4+dy)*w+x*4+dx)*4;if(data[i+3]>=250&&rgb.some((v,c)=>Math.abs(v-data[i+c])>55))n++;}if(n>=2)rows[y]|=1<<x;}const out=rows.map((r,y)=>{if(!y||y===15)return 0;const n=r|rows[y-1]|rows[y+1];return (n|n<<1|n>>1)&0x7ffe;});return validMask(out)?out:[];}
  export function bubbleBoundary(data:Uint8ClampedArray,surface:number):number[]{if(data.length!==16384||!validSurface(surface))return [];const rgb=[surface>>16&255,surface>>8&255,surface&255];const good=(p:number)=>data[p*4+3]>=250&&rgb.every((v,c)=>Math.abs(v-data[p*4+c])<=25);let seed=-1,d=Infinity;for(let p=0;p<4096;p++)if(good(p)){const n=Math.abs(p%64-32)+Math.abs(Math.floor(p/64)-32);if(n<d){d=n;seed=p;}}if(seed<0)return [];const seen=new Uint8Array(4096),q=[seed];seen[seed]=1;for(let i=0;i<q.length;i++){const p=q[i],x=p%64,y=Math.floor(p/64);for(const n of [x>0?p-1:-1,x<63?p+1:-1,y>0?p-64:-1,y<63?p+64:-1])if(n>=0&&!seen[n]&&good(n)){seen[n]=1;q.push(n);}}if(q.length<2048)return [];const out=Array(16).fill(0);for(let y=0;y<16;y++){let min=16,max=0;for(let x=0;x<16;x++){let n=0;for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)n+=seen[(y*4+dy)*64+x*4+dx];if(n>=8){min=Math.min(min,x);max=Math.max(max,x);}}for(let x=min;x<=max;x++)out[y]|=1<<x;}return out;}
  export function polygonMask(m:unknown):string{if(!validMask(m))return '';const paths:string[]=[];for(let y=0;y<16;y++)for(let x=0;x<16;x++)if(m[y]&(1<<x))paths.push(`M${x/16} ${y/16}h.0625v.0625h-.0625Z`);return paths.join('');}
  export function batchResults(raw:any,ids:string[]):Map<string,any>{if(!raw||!Array.isArray(raw.panels)||raw.panels.length!==ids.length)throw new Error('Invalid batch size');const map=new Map();for(const p of raw.panels){if(!p||!ids.includes(p.id)||map.has(p.id)||typeof p.detectedLanguage!=='string'||!Array.isArray(p.translations)||p.translations.length>120)throw new Error('Invalid batch mapping');map.set(p.id,p);}return map;}
}
