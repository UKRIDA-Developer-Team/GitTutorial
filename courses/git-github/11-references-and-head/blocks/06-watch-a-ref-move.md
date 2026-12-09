---
type: Example
title: Watch a ref move
---

Read the two files that decide which commit is current:

```text
$ git rev-parse --abbrev-ref HEAD
main
$ cat .git/HEAD
ref: refs/heads/main
$ cat .git/refs/heads/main
9f3a1c0d8e4b7f6a2c5d9e1b0a3f8c7d6e2b4a19
```

On Windows, `type` prints the same files. Edit a tracked file, stage it, and commit once, then read them again:

```text
$ git commit -q -m "Add notes"
$ cat .git/HEAD
ref: refs/heads/main
$ cat .git/refs/heads/main
4d7e2b9a6c1f8e3d0b5a7c9e2f4d6b8a0c1e3f57
```

HEAD is unchanged. Only the ref file that HEAD names was rewritten, and that is what "the branch moved" means.

Create a branch and the same split appears from the other side:

```text
$ git switch -c experiment
$ cat .git/refs/heads/experiment
4d7e2b9a6c1f8e3d0b5a7c9e2f4d6b8a0c1e3f57
$ cat .git/HEAD
ref: refs/heads/experiment
```

If a ref has been packed, its loose file is gone and `.git/packed-refs` holds the line instead. `git show-ref` reads both forms, which is why it is the more reliable way to look.
