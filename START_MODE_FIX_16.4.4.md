# 16.4.4 — Explicit Start and Restore

Apply over 16.4.3 in the existing installed directory. Do not uninstall or clear storage. Run npm run build and npm test, reload the extension and refresh the chapter.

Start now stops before panel discovery if the selected project has a known hard quota restriction or no eligible credentials. It displays the reason and does not automatically switch to cache-only mode. The auto-scroll watcher is disabled on such a stop. Explicit Restore still checks compatible profiles but stops early if the entire cache and checkpoint stores are empty. A generation guard prevents stale preflight work after cancellation. The backend quota policy, credential storage, database and Rust interfaces are unchanged. A hard quota is not reset by clearing translations or applying this patch.

54 Node tests passed, including 5 new mocked preflight tests. Live Chrome and Gemini behavior not verified in this release. The browser fixture was updated for the new expected behavior, but was not run here.
