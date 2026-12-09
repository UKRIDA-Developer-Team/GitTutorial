---
type: Explain
title: Only the executable bit travels
---

Git stores a mode with every tree and index entry, and only a few values are legal:

| Mode | Meaning |
| --- | --- |
| `100644` | Regular file, not executable |
| `100755` | Regular file, executable |
| `120000` | Symbolic link; the blob holds the target path |
| `160000` | Gitlink: a commit recorded for a submodule |

Read and write permission bits are not stored. `chmod 600 notes.txt` and `chmod 644 notes.txt` produce the same entry, so those changes never appear in a commit.

The executable bit is stored, but Git only notices it when `core.fileMode` is true. On Windows, and on filesystems that do not report permissions, Git sets `core.fileMode=false` and a `chmod +x` is invisible; a mode change made on another machine then shows up as a difference in `git diff`.

A symlink is a blob whose content is the path it points at. Replacing a symlink with a regular file changes the mode from `120000` to `100644` and shows as a type change, not as a text edit.
