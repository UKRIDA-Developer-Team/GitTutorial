---
type: Diagram
title: Refs and HEAD as files
---

![Files under .git. HEAD contains the line ref: refs/heads/main. refs/heads/main contains the newest commit hash, refs/remotes/origin/main contains an older hash, and refs/tags/v1.0 contains an oldest hash. Each ref file points at the commit it names.](../media/blocks/refs-on-disk/refs-on-disk.svg)

The file name is the ref name and the file content is the hash. HEAD is the exception: its content is another ref name, and Git follows that name before reading a hash. The last commit is therefore named by two files, HEAD and `refs/heads/main`, but only the second one contains the hash.
