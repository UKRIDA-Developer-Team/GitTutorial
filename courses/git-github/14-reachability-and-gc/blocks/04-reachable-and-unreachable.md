---
type: Diagram
title: Reachable and unreachable objects
---

![Roots on one side: refs/heads/main, HEAD, the index, and the reflog. An arrow from main and HEAD reaches the newest commit, which reaches its parent and a tree of blobs. The reflog reaches an older commit that no branch names. A separate commit with no root at all is marked unreachable.](../media/blocks/reachable-and-unreachable/reachable-and-unreachable.svg)

The reachable commits and their trees stay because a root still points at them. The older commit kept by the reflog survives until its entry expires, and the commit with no root at all is what `git fsck --unreachable` reports and what a prune deletes.
