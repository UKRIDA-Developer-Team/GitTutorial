---
type: Explain
title: A commit points to a tree
---

A blob holds file content and nothing else. It has no file name, no directory, and no permissions. The bytes of `notes.txt` and the bytes of a file called `draft.txt` in another directory are the same blob when they are identical.

A tree holds one directory listing. Each entry stores a mode, a type, a hash, and a name, and the entry points at a blob or at another tree. The tree at the top of a commit is the whole project snapshot; a subdirectory appears as an entry with mode `040000` that points at another tree.

A commit holds a pointer to one root tree, zero or more parents, an author, a committer, and a message. File names and directory structure live in trees, never in blobs and never in commits.

That split is why history stays small. Two commits that differ in one file share every tree and blob that is not on the path to that file. A hundred commits that touch one file each store a hundred blobs and a hundred small trees, not a hundred copies of the project.
