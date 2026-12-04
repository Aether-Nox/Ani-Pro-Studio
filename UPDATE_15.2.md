# Manga Pro 15.2 — Artwork-first reader update

## Install over V15.1
Stop jobs, export important manual corrections, then extract the **contents** of the update ZIP into the existing Manga-Pro-15 folder (the folder with manifest.json). Overwrite matching files. The patch intentionally leaves your existing dist/manga_core.wasm and dist/wasm-config.js alone. Reload the extension in chrome://extensions and refresh the reader tab. To enable the additional Rust function, rebuild in PowerShell:

```powershell
$env:Path += ";$env:USERPROFILE\.cargo\bin"
cargo test --manifest-path rust-core/Cargo.toml
npm run build:rust
npm run build
npm test
```

Existing Rust WASM works with the new code; its missing color classifier uses the TypeScript fallback. The new binary exports flat_surface in addition to previous exports. Rust is not required for the immediate rendering fixes. No Rust binary is provided by this patch. If your project is missing earlier V15 files, install V15 and V15.1 first.

## Reading controls
- **Smart** (default): apply a background sampled from the actual artwork only if the perimeter of the detected original glyph region looks sufficiently uniform. Otherwise use a small dark caption. No default bounding-box expansion.
- **Opaque**: explicit white/dark cover, with adjustable opacity (0–100%) and padding (0–8%).
- **Transparent**: outlined text with no opaque fill; original glyphs remain visible. **Compact caption**: translate in a small caption at the bottom of the region. **Original only**: hide translations.
- Separate sound-effect mode: outline (default), caption, keep original, or explicit opaque cover. The default outline is compact and has white text with dark edging.
- Regular-weight dialogue, adjustable font scaling, bounded text layout, image clipping. Edit bubbles enables the controls; ordinary reading mode is click-through. The circle button in edit mode cycles local rendering styles. Manual drag/resize determines the final region. Original-text peek is completely transparent.
- Alt+Shift+T toggles all translations for the current document. Alt+Shift+M or clicking the browser extension icon toggles the HUD. The minus button hides controls without stopping jobs. X stops jobs, disables auto-scroll, and hides the HUD. There is no floating launcher; reopen from the browser toolbar or keyboard shortcut after injection. Chrome itself controls pinned toolbar icons; unpin through the Extensions menu if desired. Custom extension icons replace the default grey letter.
- Reader appearance and worker count are saved in trusted extension storage. Defaults: Smart, outlined SFX, 75% font scale, 100% cover opacity, 0% extra padding, three parallel panels. Context still uses one worker. Export follows the chosen rendering mode, with approximate browser/canvas typography parity.
- Model prompt now requires complete original glyph bounds including standalone laughter and punctuation, and excludes speech bubble outlines and blank areas. The pixel classifier is local, not an OCR model. It cannot infer omitted original text or guarantee that a region contains no artwork; manually adjust or use transparent/caption mode when unsure. It is not inpainting or polygon segmentation.

## Testing, security, and limitations
15 Node tests passed, including color classification, geometry, per-region styles, concurrency, cancellation and cache/manual-edit handling. Synthetic Chromium DOM test (mocked Chrome APIs) passed for background selection, transparent SFX, regular font, hide/reopen HUD and original-art toggle. No live Gemini requests, full extension integration, production-site verification, or new Rust compilation were possible here. No measured speed or RAM claims. No post-quantum crypto added: API traffic uses browser HTTPS/TLS, and custom cryptography would not secure a key from malicious local software. No new host permissions requested. Persistent API keys are still unencrypted at rest, and existing website DOM isolation limitations remain. The v152 cache namespace invalidates older results, so prior manual corrections need export/re-entry; old records are not automatically migrated. Existing cache LRU still applies.
