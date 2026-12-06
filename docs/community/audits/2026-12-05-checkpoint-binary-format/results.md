# Raw benchmark output (2026-12-05)

Printed by `binfmt-bench` (source beside this file, `bench-*.txt`). Release build, toolchain 1.100.1, medians of 3 runs unless noted. The PC was busy: the game running, other sessions compiling. Times move by about +-30 ms between runs at scale 1. MB = 1,048,576 bytes.

## Scale 1 (the 99 MB log): `binfmt-bench bench 1.0 3`

    state: scale 1, 2723 fights, 78.3 MB on the heap, built in 190 ms
    json (serde_json): raw 37.98 MB
    postcard 1.2: raw 12.54 MB
    bincode 2.0.1 serde: raw 13.23 MB
    messagepack (rmp-serde): raw 13.54 MB
    cbor (ciborium): raw 25.50 MB
    bitcode 0.6 serde: raw 10.41 MB
    bitcode 0.6 derive: raw 10.46 MB
    rkyv 0.8 (checked): raw 33.51 MB

| format | compressor | file MB | encode ms | write+fsync ms | read ms | decode ms | save total ms | load total ms | save peak MB | load transient MB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| json (serde_json) | - | 37.98 | 97 | 30 | 18 | 266 | 127 | 284 | 64.0 | 38.0 |
| json (serde_json) | lz4_flex | 10.08 | 163 | 8 | 12 | 248 | 171 | 260 | 105.8 | 38.0 |
| json (serde_json) | zstd -1 | 5.98 | 188 | 5 | 8 | 303 | 194 | 311 | 102.1 | 64.0 |
| json (serde_json) | zstd -3 | 6.06 | 200 | 37 | 7 | 310 | 237 | 317 | 102.1 | 64.0 |
| json (serde_json) | zstd -9 | 4.93 | 789 | 32 | 8 | 303 | 821 | 311 | 102.1 | 64.0 |
| json (serde_json) | ruzstd fastest | 9.40 | 426 | 55 | 9 | 374 | 481 | 384 | 83.4 | 64.0 |
| json (serde_json) | gzip -1 (miniz) | 9.98 | 248 | 42 | 10 | 475 | 290 | 485 | 83.3 | 64.0 |
| json (serde_json) | gzip -6 (miniz) | 5.65 | 1346 | 31 | 10 | 382 | 1377 | 392 | 73.8 | 64.0 |
| postcard 1.2 | - | 12.54 | 61 | 38 | 11 | 110 | 99 | 121 | 17.5 | 12.5 |
| postcard 1.2 | lz4_flex | 6.26 | 83 | 13 | 10 | 122 | 96 | 131 | 31.3 | 12.5 |
| postcard 1.2 | zstd -1 | 5.07 | 106 | 10 | 9 | 138 | 116 | 147 | 30.1 | 16.0 |
| postcard 1.2 | zstd -3 | 4.33 | 138 | 8 | 8 | 120 | 146 | 128 | 30.1 | 16.0 |
| postcard 1.2 | zstd -9 | 3.97 | 418 | 9 | 8 | 141 | 427 | 149 | 30.1 | 16.0 |
| postcard 1.2 | ruzstd fastest | 5.65 | 323 | 11 | 10 | 146 | 334 | 156 | 28.0 | 16.0 |
| postcard 1.2 | gzip -1 (miniz) | 5.24 | 125 | 10 | 7 | 139 | 135 | 146 | 24.1 | 16.0 |
| postcard 1.2 | gzip -6 (miniz) | 4.28 | 544 | 8 | 7 | 120 | 551 | 127 | 24.1 | 16.0 |
| bincode 2.0.1 serde | - | 13.23 | 38 | 23 | 12 | 79 | 61 | 91 | 17.5 | 13.2 |
| bincode 2.0.1 serde | lz4_flex | 6.51 | 61 | 12 | 7 | 95 | 73 | 103 | 32.1 | 13.2 |
| bincode 2.0.1 serde | zstd -1 | 5.08 | 84 | 10 | 8 | 135 | 94 | 143 | 30.8 | 16.0 |
| bincode 2.0.1 serde | zstd -3 | 4.41 | 106 | 8 | 6 | 99 | 114 | 104 | 30.8 | 16.0 |
| bincode 2.0.1 serde | zstd -9 | 4.03 | 358 | 8 | 7 | 113 | 367 | 120 | 30.8 | 16.0 |
| bincode 2.0.1 serde | ruzstd fastest | 5.90 | 194 | 11 | 7 | 127 | 205 | 134 | 27.8 | 16.0 |
| bincode 2.0.1 serde | gzip -1 (miniz) | 5.57 | 103 | 10 | 8 | 122 | 113 | 130 | 24.5 | 16.0 |
| bincode 2.0.1 serde | gzip -6 (miniz) | 4.37 | 560 | 8 | 8 | 118 | 568 | 126 | 24.5 | 16.0 |
| messagepack (rmp-serde) | - | 13.54 | 77 | 25 | 14 | 130 | 101 | 143 | 18.3 | 13.5 |
| messagepack (rmp-serde) | lz4_flex | 6.50 | 141 | 16 | 12 | 176 | 157 | 188 | 33.2 | 13.5 |
| messagepack (rmp-serde) | zstd -1 | 5.12 | 148 | 11 | 9 | 164 | 159 | 172 | 31.8 | 16.0 |
| messagepack (rmp-serde) | zstd -3 | 4.60 | 163 | 9 | 9 | 160 | 172 | 169 | 31.8 | 16.0 |
| messagepack (rmp-serde) | zstd -9 | 4.05 | 494 | 9 | 8 | 160 | 503 | 169 | 31.8 | 16.0 |
| messagepack (rmp-serde) | ruzstd fastest | 6.05 | 374 | 12 | 10 | 223 | 386 | 234 | 28.8 | 16.0 |
| messagepack (rmp-serde) | gzip -1 (miniz) | 5.64 | 166 | 11 | 10 | 166 | 177 | 176 | 25.4 | 16.0 |
| messagepack (rmp-serde) | gzip -6 (miniz) | 4.57 | 751 | 9 | 10 | 205 | 760 | 216 | 25.4 | 16.0 |
| cbor (ciborium) | - | 25.50 | 113 | 49 | 21 | 320 | 162 | 342 | 32.0 | 25.5 |
| cbor (ciborium) | lz4_flex | 8.71 | 139 | 16 | 10 | 327 | 155 | 338 | 60.1 | 25.5 |
| cbor (ciborium) | zstd -1 | 5.97 | 169 | 12 | 10 | 335 | 180 | 345 | 57.6 | 32.0 |
| cbor (ciborium) | zstd -3 | 5.51 | 180 | 10 | 8 | 317 | 190 | 325 | 57.6 | 32.0 |
| cbor (ciborium) | zstd -9 | 4.71 | 624 | 9 | 8 | 338 | 633 | 346 | 57.6 | 32.0 |
| cbor (ciborium) | ruzstd fastest | 8.03 | 469 | 17 | 9 | 388 | 486 | 397 | 45.6 | 32.0 |
| cbor (ciborium) | gzip -1 (miniz) | 7.93 | 194 | 14 | 8 | 350 | 208 | 358 | 45.1 | 32.0 |
| cbor (ciborium) | gzip -6 (miniz) | 5.46 | 790 | 10 | 9 | 293 | 800 | 303 | 38.7 | 32.0 |
| bitcode 0.6 serde | - | 10.41 | 42 | 18 | 9 | 66 | 59 | 75 | 48.9 | 29.0 |
| bitcode 0.6 serde | lz4_flex | 5.64 | 55 | 11 | 10 | 81 | 66 | 91 | 48.9 | 29.0 |
| bitcode 0.6 serde | zstd -1 | 3.91 | 63 | 7 | 6 | 75 | 70 | 82 | 48.9 | 34.6 |
| bitcode 0.6 serde | zstd -3 | 3.57 | 82 | 7 | 7 | 82 | 89 | 89 | 48.9 | 34.6 |
| bitcode 0.6 serde | zstd -9 | 3.35 | 230 | 7 | 7 | 93 | 236 | 100 | 48.9 | 34.6 |
| bitcode 0.6 serde | ruzstd fastest | 5.26 | 159 | 10 | 8 | 91 | 169 | 98 | 48.9 | 34.6 |
| bitcode 0.6 serde | gzip -1 (miniz) | 4.39 | 89 | 8 | 8 | 90 | 97 | 99 | 48.9 | 34.6 |
| bitcode 0.6 serde | gzip -6 (miniz) | 3.70 | 501 | 7 | 6 | 88 | 508 | 94 | 48.9 | 34.6 |
| bitcode 0.6 derive | - | 10.46 | 31 | 18 | 9 | 55 | 48 | 64 | 48.6 | 29.0 |
| bitcode 0.6 derive | lz4_flex | 5.69 | 44 | 10 | 7 | 59 | 54 | 66 | 48.6 | 29.0 |
| bitcode 0.6 derive | zstd -1 | 3.92 | 53 | 9 | 7 | 68 | 61 | 75 | 48.6 | 34.5 |
| bitcode 0.6 derive | zstd -3 | 3.58 | 62 | 7 | 7 | 71 | 69 | 77 | 48.6 | 34.5 |
| bitcode 0.6 derive | zstd -9 | 3.36 | 186 | 7 | 7 | 71 | 193 | 78 | 48.6 | 34.5 |
| bitcode 0.6 derive | ruzstd fastest | 5.28 | 175 | 10 | 8 | 93 | 185 | 101 | 48.6 | 34.5 |
| bitcode 0.6 derive | gzip -1 (miniz) | 4.40 | 78 | 9 | 6 | 80 | 87 | 87 | 48.6 | 34.5 |
| bitcode 0.6 derive | gzip -6 (miniz) | 3.72 | 457 | 7 | 7 | 85 | 464 | 92 | 48.6 | 34.5 |
| rkyv 0.8 (checked) | - | 33.51 | 54 | 56 | 14 | 65 | 110 | 79 | 97.5 | 67.0 |
| rkyv 0.8 (checked) | lz4_flex | 12.52 | 111 | 21 | 8 | 88 | 131 | 97 | 97.5 | 67.0 |
| rkyv 0.8 (checked) | zstd -1 | 7.73 | 133 | 14 | 8 | 116 | 147 | 124 | 97.5 | 97.5 |
| rkyv 0.8 (checked) | zstd -3 | 7.31 | 166 | 13 | 8 | 139 | 179 | 147 | 97.5 | 97.5 |
| rkyv 0.8 (checked) | zstd -9 | 6.64 | 720 | 13 | 8 | 112 | 733 | 119 | 97.5 | 97.5 |
| rkyv 0.8 (checked) | ruzstd fastest | 11.91 | 392 | 21 | 9 | 194 | 413 | 203 | 97.5 | 97.5 |
| rkyv 0.8 (checked) | gzip -1 (miniz) | 9.74 | 242 | 19 | 9 | 208 | 261 | 218 | 97.5 | 97.5 |
| rkyv 0.8 (checked) | gzip -6 (miniz) | 7.51 | 1385 | 14 | 8 | 161 | 1399 | 169 | 97.5 | 97.5 |

## Scale 5 (about a 480 MB log): `binfmt-bench bench 5.0 3 "json,postcard,bitcode 0.6 serde,bitcode 0.6 derive" "-,lz4_flex,zstd -3,gzip -1 (miniz)"`

    state: scale 5, 13615 fights, 336.7 MB on the heap, built in 737 ms
    json (serde_json): raw 161.67 MB
    postcard 1.2: raw 53.93 MB
    bitcode 0.6 serde: raw 45.14 MB
    bitcode 0.6 derive: raw 45.37 MB

| format | compressor | file MB | encode ms | write+fsync ms | read ms | decode ms | save total ms | load total ms | save peak MB | load transient MB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| json (serde_json) | - | 161.67 | 531 | 306 | 73 | 1355 | 836 | 1428 | 256.0 | 161.7 |
| json (serde_json) | lz4_flex | 43.64 | 848 | 91 | 28 | 1469 | 939 | 1497 | 433.9 | 161.7 |
| json (serde_json) | zstd -3 | 26.07 | 901 | 50 | 15 | 1366 | 951 | 1381 | 418.3 | 256.0 |
| json (serde_json) | gzip -1 (miniz) | 43.68 | 997 | 83 | 19 | 1371 | 1080 | 1391 | 337.2 | 256.0 |
| postcard 1.2 | - | 53.93 | 192 | 53 | 24 | 475 | 245 | 499 | 70.0 | 53.9 |
| postcard 1.2 | lz4_flex | 26.81 | 490 | 20 | 14 | 361 | 510 | 376 | 129.3 | 53.9 |
| postcard 1.2 | zstd -3 | 18.48 | 408 | 13 | 11 | 444 | 421 | 455 | 124.1 | 64.0 |
| postcard 1.2 | gzip -1 (miniz) | 22.40 | 532 | 19 | 13 | 662 | 551 | 675 | 97.3 | 64.0 |
| bitcode 0.6 serde | - | 45.14 | 266 | 36 | 20 | 394 | 302 | 414 | 233.0 | 123.2 |
| bitcode 0.6 serde | lz4_flex | 24.65 | 263 | 17 | 12 | 352 | 281 | 364 | 233.0 | 123.2 |
| bitcode 0.6 serde | zstd -3 | 15.14 | 406 | 11 | 12 | 409 | 417 | 421 | 233.0 | 142.0 |
| bitcode 0.6 serde | gzip -1 (miniz) | 18.18 | 461 | 14 | 11 | 511 | 475 | 522 | 233.0 | 142.0 |
| bitcode 0.6 derive | - | 45.37 | 223 | 40 | 26 | 380 | 262 | 406 | 231.9 | 123.3 |
| bitcode 0.6 derive | lz4_flex | 24.81 | 306 | 21 | 16 | 386 | 326 | 402 | 231.9 | 123.3 |
| bitcode 0.6 derive | zstd -3 | 15.20 | 428 | 13 | 17 | 497 | 441 | 514 | 231.9 | 141.9 |
| bitcode 0.6 derive | gzip -1 (miniz) | 18.25 | 414 | 16 | 10 | 511 | 429 | 521 | 231.9 | 141.9 |

## Streaming, scale 1: `binfmt-bench stream 1.0` (one run)

    state: scale 1, 2723 fights, 78.3 MB on the heap, built in 176 ms
| pipeline | file MB | save ms | load ms | save peak MB | load transient MB |
| --- | ---: | ---: | ---: | ---: | ---: |
| json -> BufWriter | 37.98 | 185 | 436 | 1.0 | 1.0 |
| postcard -> zstd-3 stream | 4.37 | 171 | 163 | 1.1 | 16.1 |
| bincode2 -> zstd-3 stream | 4.44 | 160 | 182 | 1.1 | 0.2 |
| msgpack -> zstd-3 stream | 4.64 | 194 | 237 | 1.1 | 0.2 |
| postcard -> gzip-1 stream (miniz) | 5.24 | 152 | 191 | 1.4 | 16.1 |
| json -> zstd-3 stream | 6.12 | 312 | 538 | 1.1 | 0.2 |
| json -> gzip-1 stream (miniz) | 9.97 | 273 | 568 | 1.4 | 0.1 |

## Streaming, scale 5: `binfmt-bench stream 5.0` (one run)

    state: scale 5, 13615 fights, 336.7 MB on the heap, built in 824 ms
| pipeline | file MB | save ms | load ms | save peak MB | load transient MB |
| --- | ---: | ---: | ---: | ---: | ---: |
| json -> BufWriter | 161.67 | 1007 | 1929 | 1.0 | 1.0 |
| postcard -> zstd-3 stream | 18.61 | 887 | 711 | 1.1 | 64.1 |
| bincode2 -> zstd-3 stream | 18.91 | 815 | 811 | 1.1 | 0.2 |
| msgpack -> zstd-3 stream | 19.88 | 987 | 1095 | 1.1 | 0.2 |
| postcard -> gzip-1 stream (miniz) | 22.40 | 707 | 903 | 1.4 | 64.1 |
| json -> zstd-3 stream | 26.34 | 1407 | 2318 | 1.1 | 0.2 |
| json -> gzip-1 stream (miniz) | 43.68 | 1183 | 2358 | 1.4 | 0.1 |

## Damaged input, scale 0.1: `binfmt-bench corrupt 0.1`

    state: scale 0.1, 272 fights, 14.0 MB on the heap, built in 19 ms
| format | trials | error | decoded but different | decoded equal | panic | worst transient MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| json (serde_json) | 300 | 296 | 4 | 0 | 0 | 14.5 |
| postcard 1.2 | 300 | 264 | 36 | 0 | 0 | 9.9 |
| bincode 2.0.1 serde | 300 | 269 | 31 | 0 | 0 | 3432.3 |
| messagepack (rmp-serde) | 300 | 268 | 32 | 0 | 0 | 9.9 |
| cbor (ciborium) | 300 | 288 | 12 | 0 | 0 | 10.2 |
| bitcode 0.6 serde | 300 | 200 | 100 | 0 | 0 | 12.9 |
| bitcode 0.6 derive | 300 | 204 | 96 | 0 | 0 | 12.8 |
| rkyv 0.8 (checked) | 300 | 196 | 93 | 11 | 0 | 15.6 |

| compressor | trials | error | wrong bytes out | same bytes | panic | worst transient MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| lz4_flex | 300 | 114 | 186 | 0 | 0 | 4095.9 |
| zstd -3 | 300 | 272 | 28 | 0 | 0 | 4.1 |
| ruzstd fastest | 300 | 181 | 119 | 0 | 0 | 4.7 |
| gzip -6 (miniz) | 300 | 300 | 0 | 0 | 0 | 4.1 |

## A struct that changed: `binfmt-bench evolve`

| format | old file, new struct (field added) | new file, old struct (field removed) |
| --- | --- | --- |
| json | Ok V2 { a: 7, items: [Inner2 { x: 0, name: "n0", y: 0 }, Inner2 { x: 1, name: "n1", y: 0 }, Inner2 { x: 2, nam | Ok V1 { a: 7, items: [Inner1 { x: 0, name: "n0" }, Inner1 { x: 1, name: "n1" }, Inner1 { x: 2, name: "n2" }],  |
| postcard | Err Hit the end of buffer, expected more data | Err Hit the end of buffer, expected more data |
| bincode2 | Err UnexpectedEnd { additional: 101 } | Err UnexpectedEnd { additional: 189 } |
| messagepack (structs as arrays) | Ok V2 { a: 7, items: [Inner2 { x: 0, name: "n0", y: 0 }, Inner2 { x: 1, name: "n1", y: 0 }, Inner2 { x: 2, nam | Err array had incorrect length, expected 2 |
| cbor | Ok V2 { a: 7, items: [Inner2 { x: 0, name: "n0", y: 0 }, Inner2 { x: 1, name: "n1", y: 0 }, Inner2 { x: 2, nam | Ok V1 { a: 7, items: [Inner1 { x: 0, name: "n0" }, Inner1 { x: 1, name: "n1" }, Inner1 { x: 2, name: "n2" }],  |
| bitcode serde | Err bitcode error | Err bitcode error |
| bitcode derive | Err bitcode error | Err bitcode error |
| rkyv | Err failed without error information; enable debug assertions and the `alloc` feature in rancor for error info | Ok V1 { a: 7, items: [Inner1 { x: 0, name: "n0" }, Inner1 { x: 99, name: "\u{1}\0\0\0\0\0\0\0" }, Inner1 { x:  |

## Real snapshot: `binfmt-bench real <parity --snapshots output>` (the owner's 99 MB log folded by the trunk's release `parity` of 2026-12-05; the snapshot file was deleted after)

    real snapshot: 36.89 MB JSON, parsed to Value in 467 ms
| body | compressor | MB | ratio | compress ms | decompress ms |
| --- | --- | ---: | ---: | ---: | ---: |
| json | - | 36.89 | 1.0 | 6 | 6 |
| json | lz4_flex | 7.97 | 4.6 | 54 | 18 |
| json | zstd -1 | 4.20 | 8.8 | 70 | 38 |
| json | zstd -3 | 4.07 | 9.1 | 70 | 37 |
| json | zstd -9 | 3.03 | 12.2 | 437 | 30 |
| json | ruzstd fastest | 7.32 | 5.0 | 270 | 87 |
| json | gzip -1 (miniz) | 8.13 | 4.5 | 127 | 92 |
| json | gzip -6 (miniz) | 4.08 | 9.0 | 641 | 51 |
| messagepack (from Value) | - | 28.28 | 1.0 | 4 | 4 |
| messagepack (from Value) | lz4_flex | 6.37 | 4.4 | 42 | 13 |
| messagepack (from Value) | zstd -1 | 3.62 | 7.8 | 39 | 20 |
| messagepack (from Value) | zstd -3 | 3.35 | 8.4 | 58 | 34 |
| messagepack (from Value) | zstd -9 | 2.66 | 10.6 | 395 | 26 |
| messagepack (from Value) | ruzstd fastest | 6.29 | 4.5 | 312 | 85 |
| messagepack (from Value) | gzip -1 (miniz) | 6.22 | 4.5 | 95 | 70 |
| messagepack (from Value) | gzip -6 (miniz) | 3.82 | 7.4 | 586 | 46 |
| cbor (from Value) | - | 27.00 | 1.0 | 4 | 5 |
| cbor (from Value) | lz4_flex | 6.22 | 4.3 | 43 | 15 |
| cbor (from Value) | zstd -1 | 3.86 | 7.0 | 59 | 32 |
| cbor (from Value) | zstd -3 | 3.52 | 7.7 | 72 | 32 |
| cbor (from Value) | zstd -9 | 2.73 | 9.9 | 372 | 21 |
| cbor (from Value) | ruzstd fastest | 6.15 | 4.4 | 276 | 73 |
| cbor (from Value) | gzip -1 (miniz) | 6.38 | 4.2 | 97 | 69 |
| cbor (from Value) | gzip -6 (miniz) | 3.79 | 7.1 | 477 | 36 |

## Executable size: `sizeprobe` (one binary per codec, release profile = the engine's: opt-level 3, no LTO)

| probe | exe bytes | added over `none` |
| --- | ---: | ---: |
| none | 245248 | 0 |
| json | 963072 | 717824 |
| postcard | 533504 | 288256 |
| bincode2 | 549888 | 304640 |
| rmp | 1864704 | 1619456 |
| cbor | 1016320 | 771072 |
| bitcode_serde | 580608 | 335360 |
| bitcode_native | 838144 | 592896 |
| rkyv | 484352 | 239104 |
| zstd | 704512 | 459264 |
| zstd_stream | 711680 | 466432 |
| lz4 | 255488 | 10240 |
| ruzstd | 436224 | 190976 |
| flate2 | 344064 | 98816 |
