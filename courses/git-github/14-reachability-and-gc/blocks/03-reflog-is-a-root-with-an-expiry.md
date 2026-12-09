---
type: Explain
title: The reflog is a root with an expiry date
---

Every change to a ref or to HEAD appends a line to a log under `.git/logs/`: the old hash, the new hash, who made the change, when, and a short reason. The line for HEAD is in `.git/logs/HEAD`, and each branch has its own under `.git/logs/refs/heads/`.

Those lines are what make a moved branch recoverable. After `git reset --hard HEAD~3` or a rebase, the previous tip is still named by a reflog entry, so Git treats it as reachable and refuses to prune it. The same is true after a branch is deleted: the log file remains for a while.

The protection is temporary. Git expires reflog entries by age, using `gc.reflogExpire` for entries that are also reachable another way and `gc.reflogExpireUnreachable` for entries that are not. The defaults are 90 days and 30 days. Once an entry is gone, the commit it named loses its last root and becomes a prune candidate.

Reflogs are local. They are not pushed, not cloned, and not shared, so a commit that your reflog still remembers may be unknown to everyone else.
