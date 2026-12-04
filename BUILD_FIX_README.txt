Manga Pro 16.3 build compatibility patch

Extract these files over the same relative paths in your existing Manga-Pro-15 project.
No icons, credentials, caches, manifest, Rust code or compiled WASM are replaced.

PowerShell:
  $env:Path += ";$env:USERPROFILE\.cargo\bin"
  npm install
  npm run build:rust
  npm run build
  npm test
  npm run package

Stop if any command fails. Tests and packaging now run a fresh TypeScript build automatically.
The packager verifies that a present WASM file is valid and exports all seven V16.3 functions and memory.
The old outFile/module:none configuration is replaced by per-file script emit and ordered concatenation.
PBKDF2 gets an owned ArrayBuffer copy of the salt; no cryptographic parameters or vault formats changed.
Verified locally: TypeScript 5.8.3, Node 22.16.0, 38/38 tests, fallback production packaging, obsolete WASM rejection.
Not verified here: Rust-enabled production packaging with the new compiled Rust binary, TypeScript 5.9/6, Windows/Node 26.
