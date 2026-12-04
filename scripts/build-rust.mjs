import {spawnSync} from 'node:child_process';import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs';
const r=spawnSync('cargo',['build','--manifest-path','rust-core/Cargo.toml','--release','--target','wasm32-unknown-unknown'],{stdio:'inherit'});if(r.status!==0){console.error('Install Rust and run rustup target add wasm32-unknown-unknown');process.exit(1);}mkdirSync('dist',{recursive:true});copyFileSync('rust-core/target/wasm32-unknown-unknown/release/manga_core.wasm','dist/manga_core.wasm');

writeFileSync("dist/wasm-config.js","globalThis.MANGA_WASM_ENABLED=true;\n");
