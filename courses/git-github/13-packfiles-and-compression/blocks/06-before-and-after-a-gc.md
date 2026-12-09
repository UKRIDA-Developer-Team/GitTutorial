---
type: Example
title: Before and after a gc
---

```text
$ git count-objects -v
count: 2489
size: 9420
in-pack: 0
packs: 0
size-pack: 0
prune-packable: 0
garbage: 0
size-garbage: 0
```

Every object is loose. Pack them:

```text
$ git gc
Enumerating objects: 2489, done.
Counting objects: 100% (2489/2489), done.
Delta compression using up to 8 threads
Compressing objects: 100% (1204/1204), done.
Writing objects: 100% (2489/2489), done.
Total 2489 (delta 1103), reused 0 (delta 0), pack-reused 0

$ git count-objects -v
count: 0
size: 0
in-pack: 2489
packs: 1
size-pack: 918
prune-packable: 0
garbage: 0
size-garbage: 0
```

`count` dropped to zero and `in-pack` holds every object, in one pack of 918 KiB against 9420 KiB of loose files. Part of the saving is compression; the rest is deltas.

`git verify-pack -v` shows the per-object view, including the delta depth and base:

```text
$ git verify-pack -v .git/objects/pack/pack-1f7c9a2e4b6d8c0a3f5e7b9d1c2a4e6f8b0d3c5a.idx
d670460b4b4aece5915caf5c68d12f560a9fe3e4 blob   13 21 12
8a1c0f2b6d4e8a0c2f6b9d1e3a5c7f0b2d4e6a88 blob 4096 812 33 1 d670460b4b4aece5915caf5c68d12f560a9fe3e4
...
non delta: 1386 objects
chain length = 1: 903 objects
chain length = 2: 200 objects
```

The first object is stored in full. The second is a delta of depth 1 against it: 4096 bytes of content packed into 812 bytes. The summary at the end adds up: 1386 full objects plus 903 and 200 deltas make 2489.
