---
type: Explain
title: Reachability starts at roots
---

Garbage collection needs a definition of alive. Git uses reachability: an object is alive if some root points at it, directly or through other objects.

The roots are the refs, HEAD, the index, and the reflogs. From each root, Git follows every link it can. A ref points at a commit, the commit points at a tree and at its parents, the tree points at subtrees and blobs, and each parent starts the walk again. Anything the walk touches is reachable and must stay. Git also treats a few temporary refs the same way while an operation is in progress, such as `MERGE_HEAD` during a merge and the refs used by `git bisect` and `git stash`.

An object that the walk never touches is unreachable. Unreachable does not mean deleted: the object still sits in `.git/objects` or in a pack, and it can be read by hash, named in a new branch, or listed by `git fsck`. It is only a candidate for removal.

The model explains a common surprise. Deleting a branch removes a root, but the commits it pointed at may still be reachable from a tag, another branch, or a reflog entry. Deleting a branch also deletes that branch's own log file, so recovery after a deletion may depend on HEAD's log instead. Either way, the commits disappear only when every root has let go and a prune runs.
