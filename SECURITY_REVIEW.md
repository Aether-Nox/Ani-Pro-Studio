# Security review and publishing checklist (developer review, not independent audit)

## Implemented controls
- MV3 on-demand injection, no audio capture, optional broad host permission; existing activeTab/scripting/storage and fixed Gemini host. Trusted-context storage access, options-only credential and analytics messages, runtime sender ID validation. Browser extension pages are the trust boundary; content scripts still interact with untrusted site DOM.
- Vault uses native Web Crypto, AES-GCM authentication, random salt and nonce and bounded KDF inputs. Plaintext local imported list replaced on explicit successful encryption. Browser-session plaintext is necessary while unlocked. Do not compile secrets into WASM.
- Batch uses same credential, owner, model and language, and existing shared quota and retry gate. No automatic rotation on quota exhaustion. Image text treated as untrusted instructions; model output validated and displayed using textContent or Canvas.
- Image limits, pixel reservations, bounded local archive extraction, no extraction to disk, cache import checks, bounded search results. Heuristic image header checks and CSS/UI isolation are not comprehensive decoder or adversarial website defenses. JSZip's metadata can be malformed; actual extracted byte counts also limited. 
- No runtime remote executable code. External custom fonts are existing opt-in data loads; default third-party font import removed. Build allowlist excludes source/test/toolchain/keys/local cache. SHA-256 manifest verifies file integrity only, not authenticity; use store signing and independently signed releases where needed.

## Residual risks
- Client code and WASM can be inspected/decompiled. A private backend is required for genuine proprietary algorithm secrecy; none is deployed here. No post-quantum custom cryptography.
- Local history/cache/backups and saved images are not encrypted. Vault protects imported API credentials only; session keys are exposed to compromised trusted runtime or system malware. No secure erase guarantee. Users must manage backup privacy.
- Arbitrary web image acquisition is permission-gated, credentials omitted and redirects restricted. Hostname validation does not guarantee DNS rebinding protection. Full SSRF threat modeling and cross-frame authorization testing required before publication.
- Browser extension must remain transparent to review, with a single well-described purpose; verify current Chrome Web Store requirements, third-party licenses, privacy disclosures, API terms, dependency CVEs and full integration testing before submission. No independent audit, no live provider test, no actual store submission.
