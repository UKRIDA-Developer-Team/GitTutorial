---
type: Commands
title: Read and write objects
---

| Command | What it does |
| --- | --- |
| `git cat-file -t <object>` | Print the object's type: `blob`, `tree`, `commit`, or `tag` |
| `git cat-file -p <object>` | Pretty-print the object's content |
| `git cat-file -s <object>` | Print the stored size in bytes |
| `git hash-object -w <file>` | Store the file's content as a blob and print its hash |
| `git ls-tree HEAD` | List the entries in the tree that a commit points at |
| `git rev-parse HEAD^{tree}` | Resolve a revision expression to the object it names |

`git cat-file` is the reading side and `git hash-object` is the writing side. Without `-w`, `git hash-object` only computes the hash a file would receive, which is the quickest way to watch the name change when the content changes. None of these commands stage a file, create a commit, or move a branch; they talk to the object database directly, and that is what makes them useful for checking the model against reality.
