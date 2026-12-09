---
type: Explain
title: Three namespaces
---

Ref names are grouped by prefix, and the prefix decides who writes them:

- `refs/heads/` holds local branches. A commit moves the current one.
- `refs/remotes/<remote>/` holds the last known position of a branch on a remote. `git fetch` updates these; committing does not.
- `refs/tags/` holds tags. A commit never moves one.

The same short name can exist in more than one namespace, so `release` can be both a tag and a branch. A bare name resolves by search order: first a file directly under `.git` such as `FETCH_HEAD`, then `refs/<name>`, then `refs/tags/<name>`, then `refs/heads/<name>`, then `refs/remotes/<name>`, then `refs/remotes/<name>/HEAD`. A tag therefore wins over a branch with the same name, and Git warns when the name is ambiguous:

```text
$ git tag release HEAD~1
$ git branch release
$ git rev-parse release
warning: refname 'release' is ambiguous.
3c9e1a7...
$ git rev-parse refs/heads/release
4d7e2b9...
```

Writing the full ref name removes the guess. The same order applies to `git log release`, `git show release`, and any other command that takes a revision, so ambiguity is a property of the name, not of one command.
