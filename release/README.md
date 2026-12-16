# Releases

[Project map](../PROJECT.md) · [Live comparison](../docs/results/ARC3.md) · [Installation](../README.md)

## Install one current build

| Package | Use |
| --- | --- |
| [Lite](latest/Manga-Pro-Lite.zip) | ARC 3.0, ARC 2.0, MANA, Gemini, default local speech and Ink. Recommended for most users. |
| [Full](latest/Manga-Pro-store.zip) | Includes the optional Whisper Small weights. |
| [Whisper Small](latest/Manga-Pro-Whisper-Small.zip) | Optional overlay for unpacked Lite. Extract into the same extension directory and reload. |

Keep the existing unpacked extension path and browser profile to retain local records. Save edits, reload the extension and refresh open readers. The manifest version remains 18.2.2. Select **ARC 3.0** in the picker and check for **ARC 3.0** in the activity log.

## Find files

| Folder | Purpose |
| --- | --- |
| [latest](latest/) | Current packages and [file hashes](latest/SHA256SUMS.txt) |
| [history](history/) | Original numbered releases and fingerprints used by regression tests |
| [backups/arc2](backups/arc2/) | Complete release set before ARC 3.0 |
| [backups/arc1](backups/arc1/) | Original full, Lite, GPU and hash files immediately before ARC 2.0 |
| [backups/legacy](backups/legacy/) | Ink, storage and pre-ARC snapshots |
| [previews](previews/) | Product screenshots |
| [benchmarks](benchmarks/) | Local benchmark records |
| [launchers](launchers/) | Optional Windows browser GPU launchers |

The original ZIPs take 11.61 GB. The three new packages add 2.29 GB. The new layout preserves all previous archives.

All 34 originals have a [SHA-256 inventory](original-files.sha256). Run **python scripts/catalog.py --verify** from the project root to confirm them. Rebuilding affects only latest. Run **npm run package**, **python scripts/split-models.py**, **python scripts/verify18.py** and **python scripts/catalog.py** in that order to refresh and verify the current release and map. The archives are local build artifacts excluded from Git.
