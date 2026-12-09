---
type: Diagram
title: Loose objects become a pack
---

![Three loose objects, each a separate compressed file under .git/objects. After git gc, one .pack file holds the same three objects, with the second stored as a delta against the first, and a .idx file maps their hashes to offsets.](../media/blocks/loose-to-packed/loose-to-packed.svg)

Before packing, every object costs one file and one directory entry. After packing, the `.idx` answers "where is this hash?" and the `.pack` holds the bytes; a delta entry stores only the difference from its base, and the base stays available inside the same pack.
