---
type: Question
title: Does deleting a branch delete the commits?
---

Yesterday you forced the deletion of `experiment`, and today `git log --all` does not show its commits. Are they gone?

No. The label is gone, but the commits are still in the object database:

```text
$ git branch -D experiment
Deleted branch experiment (was 3c9e1a7).

$ git fsck --unreachable
unreachable commit 3c9e1a7...
unreachable tree 8f2e5c1...
unreachable blob 1d7a9b4...
```

`git fsck` reports them as unreachable because no ref, HEAD, or index reaches them. A branch deletion also deletes that branch's own reflog, so recovery after a deletion may depend on HEAD's log, or on `git fsck --lost-found`, which writes the objects it finds into `.git/lost-found/`. Put a branch back on the commit and the object is reachable again:

```bash
git branch rescue 3c9e1a7
```

The commits are deleted only when a prune runs and they are old enough, which by default means two weeks for loose objects. If a tag or another branch already pointed at them, they would not be unreachable in the first place.
