# 16.4.3 credential count consistency

V16.4.2 accepts AQ and AIza in the supplied parser and worker. A mismatch between parsed and stored counts may indicate stale/mixed extension scripts or a failed import, not necessarily a format problem. The exact cause on the installed browser is unverified.

The patch shares the credential format validator, rejects invalid/mismatched import counts before replacing the list, checks the worker protocol before import, checks storage readback, and displays stored counts by format. It does not validate live API access or alter quota policies.

Extract over existing extension root, run npm run build and npm test, reload the extension, close and reopen Control Center, then reimport. If using the vault, supply its passphrase. Keep existing extension ID and data. Do not send full keys to anyone. No Rust rebuild required.
