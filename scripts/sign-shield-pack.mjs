// Usage: node scripts/sign-shield-pack.mjs domains.json /outside/project/signing-key.pem pack.json
import {readFileSync,writeFileSync} from 'node:fs';
import {sign,createPublicKey,createHash} from 'node:crypto';
const [input,path,out]=process.argv.slice(2),pem=readFileSync(path),body=readFileSync(input);
const key=createPublicKey(pem).export({format:'der',type:'spki'});
const sig=sign('sha256',body,{key:pem,dsaEncoding:'ieee-p1363'});
writeFileSync(out,JSON.stringify(Object.fromEntries(Object.entries({body,sig,key}).map(([k,v])=>[k,v.toString('base64')]))));
console.log('Signing fingerprint',createHash('sha256').update(key).digest('hex'));