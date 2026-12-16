# Manga Pro 16.4.2 — AQ authentication key compatibility

Apply to 16.4.1 (install the cache-recovery patch first if still on 16.4). Copy the archive contents into the existing extension directory. Reload the extension; reopen its Control Center and reimport the complete keys.txt file. Import replaces the old saved list. Unlock the vault and supply its passphrase for an encrypted replacement if enabled.

Both legacy AIza and new AQ. keys are recognized in unsectioned or Gemini-section files. The background sanitizer, temporary credential validation and vault encryption/decryption all accept AQ. followed by a bounded URL-safe token. Format checks are not proof of API access. The existing x-goog-api-key header is unchanged. Test imported keys when the project is eligible; quota restrictions are retained.

No cache database, quota algorithm, cryptographic format, Rust code, icons or WASM configuration changes. No real credentials were used for testing; live authentication remains unverified. npm test passes 48 tests using TypeScript 5.8.3 and Node 22.16.0.
