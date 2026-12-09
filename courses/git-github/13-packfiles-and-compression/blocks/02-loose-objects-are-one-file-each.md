---
type: Explain
title: Loose objects are one file each
---

A new object is written as a loose object: one file under `.git/objects`, named by its hash. The first two characters of the hash form the directory and the remaining 38 form the file name, so the object `d670460b...` lives at `.git/objects/d6/70460b...`.

The file holds a zlib-deflated stream. Inflated, the stream begins with the type, a space, the size in decimal, a NUL byte, and then the content. Shown with `\0` for the NUL byte, a small blob looks like this:

```text
blob 13\0test content\n
```

The header lives inside the compressed file, not in the file name, and the file name is the hash of exactly those inflated bytes.

One file per object makes writes simple. Each object is created once, never rewritten, and a write cannot damage an unrelated object. The cost is scale: a repository with 200,000 objects has 200,000 files, most of them small, and each one spends filesystem block space and a directory lookup. That is the problem packs solve.
