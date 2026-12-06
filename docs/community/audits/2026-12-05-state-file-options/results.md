# Raw outputs (2026-12-05, copies of the owner's profiles)

## rbench (Rust, prod copies)

| file | form | MB | read ms (median) | write ms (median) |
| --- | --- | ---: | --- | --- |
| ledger | JSON (today) | 19.06 | parse 70 | write 38 (re-serialized 24.01 MB) |
| ledger | JSON + zstd-3 | 1.49 | unzip 12 + parse 70 | zip 21 + write 38 |
| ledger | postcard | 6.94 | 47 | 16 |
| ledger | postcard + zstd-3 | 1.30 | unzip 6 + 47 | zip 17 + 16 |
| overlay | JSON (today) | 4.02 | parse 13 | write 9 (re-serialized 4.02 MB) |
| overlay | JSON + zstd-3 | 0.35 | unzip 2 + parse 13 | zip 5 + write 9 |
| overlay | postcard | 2.09 | 7 | 3 |
| overlay | postcard + zstd-3 | 0.31 | unzip 2 + 7 | zip 4 + 3 |
sqlite (rusqlite bundled, WAL): ledger table + key index 17.71 MB, load 233 ms, read all 61123 rows 74 ms

## replay-cost.mts (dev copies)

resist-ledger.json: first record restated 2514394 bytes; the same as a diff 2279 bytes
| resist-ledger.json | file alone | 89 ms | no journal |
| resist-ledger.json | real journal (first record restated + 21 min) | 139 ms | 18 records, clean |
| resist-ledger.json | diff-first journal + the same 21 min | 107 ms | 18 records, clean |
| resist-ledger.json | diff-first journal, ~0.2 MB | 115 ms | 358 records, clean |
| resist-ledger.json | diff-first journal, ~2 MB | 143 ms | 3894 records, clean |
| resist-ledger.json | journal at the fold-in line (half the file, 9.6 MB) | 237 ms | 13805 records, clean |
message-overlay.json: first record restated 534297 bytes; the same as a diff 16857 bytes
| message-overlay.json | file alone | 26 ms | no journal |
| message-overlay.json | real journal (first record restated + 21 min) | 41 ms | 19 records, clean |
| message-overlay.json | diff-first journal + the same 21 min | 30 ms | 19 records, clean |
| message-overlay.json | diff-first journal, ~0.2 MB | 27 ms | 37 records, clean |
| message-overlay.json | diff-first journal, ~2 MB | 64 ms | 271 records, clean |
| message-overlay.json | journal at the fold-in line (half the file, 2.1 MB) | 65 ms | 199 records, clean |
fingerprint of the 19 MB ledger: 63 ms
