---
type: Example
title: Build a commit by hand
---

Writing a blob takes one command:

```text
$ echo 'test content' | git hash-object -w --stdin
d670460b4b4aece5915caf5c68d12f560a9fe3e4
$ git cat-file -t d670460b
blob
$ git cat-file -p d670460b
test content
```

The blob exists, but no tree names it. Put the hash in the index under a path, then write the index as a tree:

```text
$ git update-index --add --cacheinfo 100644,d670460b4b4aece5915caf5c68d12f560a9fe3e4,test.txt
$ git write-tree
5b2f8e0c3d4a6f1b9e7c2d8a0f4b6c1e3d5a7f90
```

Create a commit for that tree and attach a branch to it:

```text
$ git commit-tree 5b2f8e0 -m "Add test content"
f4c2a9d1e8b7c6a5d4e3f2a1b0c9d8e7f6a5b4c3
$ git update-ref refs/heads/main f4c2a9d
$ git cat-file -p HEAD
tree 5b2f8e0c3d4a6f1b9e7c2d8a0f4b6c1e3d5a7f90
author Ada Lovelace <ada@example.com> 1727356800 +0000
committer Ada Lovelace <ada@example.com> 1727356800 +0000

Add test content
```

There is no `parent` line because this is the first commit on the branch. `git commit` performs the same sequence: it writes a blob for each changed file, writes new trees for the directories on the path to those files, writes one commit, and updates the current branch. Doing each step by hand shows that none of them needs a working tree, and that only the last step makes the result visible as history.
