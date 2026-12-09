---
type: Commands
title: Inspect the index
---

| Command | What it does |
| --- | --- |
| `git ls-files --stage` | List every entry with its mode, hash, stage, and path |
| `git ls-files --debug` | Show the cached stat data and flags for each entry |
| `git ls-files -u` | List only unmerged entries: stages 1, 2, and 3 |
| `git diff --cached` | Compare the index with HEAD |
| `git write-tree` | Write the index as a tree object and print its hash |
| `git ls-files --others --exclude-standard` | List files on disk that the index does not mention |

`--stage`, also written `-s`, prints one line per entry as `<mode> <hash> <stage>` followed by a tab and the path, which shows the whole model at once. `--debug` adds the stat cache, which explains why Git can trust some files without reading them. `git write-tree` is the bridge back to objects: it turns the index into exactly the tree a commit would record, without creating a commit.
