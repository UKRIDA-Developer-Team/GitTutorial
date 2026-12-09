---
type: Commands
title: Measure and repack
---

| Command | What it does |
| --- | --- |
| `git count-objects -v` | Count loose objects, packs, and disk use in KiB |
| `git verify-pack -v <idx>` | List each packed object with type, size, offset, and delta depth |
| `git gc` | Repack, prune unreachable objects, and expire reflogs |
| `git repack -ad` | Repack all objects into one pack and delete redundant packs and loose copies |
| `git gc --auto` | Run gc only if the configured thresholds are exceeded |
| `git cat-file --batch-all-objects --batch-check` | List every object with its type and size |

`count-objects -v` is the quick check: `count` is loose objects, `in-pack` is packed ones, and the size fields are in KiB. `verify-pack -v` takes the `.idx` path, and the last two columns of a delta line are its depth and base hash. `gc` and `repack` are the write side, while `gc --auto` is what Git runs by itself after commands that create many objects.
