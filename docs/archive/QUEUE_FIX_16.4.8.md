# Manga Pro 16.4.8 — queue ordering and operation isolation

- Full-chapter Start and explicit cache restore now use discovered document order, not viewport priority. Full-chapter Start skips completed panels and respects Resume from panel. Partial slices remain reusable; partial-first ordering is now reserved for viewport/auto-scroll mode when priority is enabled.
- Viewport runs retain numbering relative to all currently discovered eligible chapter images, not just the visible subset. Dynamic readers that insert/remove images can still change numbering between scans.
- Each run identifies its mode and source in logs. Stop logs a manual cancellation and disables auto-scroll. Restore, viewport, reset, clear-cache and several generation settings are locked during an active queue. Cache deletion locks new starts until completion.
- Auto-refresh policy no longer starts over a newer operation or resumes generation after a cancelled restore. A normal automatic continuation uses preflight.
- Cache restore no longer reports that no matching translations exist when already-mounted complete panels are present.
- No credential, quota policy, storage schema, Rust, cache-key or translation engine changes.

Installation: overlay on V16.4.7, run `npm run build` and `npm test`, reload extension and refresh the reader tab. No Rust rebuild necessary if installed binary is current. Do not clear cache for an update.

Verification: 76 Node tests, including nine new mocked DOM/operation regression tests. TypeScript build, JS syntax and runtime ZIP packaging checked. No live browser profile or Gemini calls tested. The log alone does not identify the source of the unexpected separate cache-only operation.
