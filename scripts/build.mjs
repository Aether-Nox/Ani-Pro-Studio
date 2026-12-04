import {spawnSync} from 'node:child_process';
import {mkdirSync,copyFileSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
mkdirSync('dist',{recursive:true});const local='node_modules/typescript/bin/tsc';const r=existsSync(local)?spawnSync(process.execPath,[local,'-p','tsconfig.json'],{stdio:'inherit'}):spawnSync('tsc',['-p','tsconfig.json'],{stdio:'inherit'});if(r.status!==0)process.exit(1);
for(const f of ['background','advanced_renderer'])copyFileSync(`src/${f}.js`,`dist/${f}.js`);
writeFileSync('dist/content.js',`(()=>{if(globalThis.__mangaPro15Injected)return;globalThis.__mangaPro15Injected=true;\n${readFileSync('src/content.js','utf8')}\n})();`);

writeFileSync("dist/wasm-config.js",`globalThis.MANGA_WASM_ENABLED=${existsSync("dist/manga_core.wasm")};\n`);
