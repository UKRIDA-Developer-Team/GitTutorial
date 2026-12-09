---
type: Explain
title: HEAD names a branch
---

`.git/HEAD` is a one-line file with two possible kinds of content. Attached, it holds `ref: refs/heads/main`. Detached, it holds a raw commit hash.

With an attached HEAD, `git commit` reads HEAD to learn which ref to update, then rewrites `refs/heads/main`. HEAD itself does not change, which is why it stays a few bytes long while the branch moves with every commit. HEAD points at a ref, not directly at a commit, even though commands such as `git rev-parse HEAD` resolve it all the way down to a hash.

A new repository has HEAD naming the default branch, such as `refs/heads/main`, before that file exists. This is an unborn branch: `git status` reports that there are no commits yet, `git rev-parse HEAD` fails, and the first commit creates the ref. `git switch --orphan` produces the same state on purpose.

A detached HEAD holds a hash instead of a ref name, so a new commit has no branch to advance. `git symbolic-ref HEAD` fails in that state, while `git rev-parse HEAD` still prints the commit.
