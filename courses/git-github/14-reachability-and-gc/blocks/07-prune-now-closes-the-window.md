---
type: Warning
title: Prune now closes the recovery window
---

The two commands that end recovery are `git reflog expire --expire=now --all` and `git gc --prune=now`. The first throws away the entries that were keeping old tips alive; the second deletes unreachable objects without waiting for their age. Run together, they remove commits that a reflog could have restored minutes earlier.

- `git gc --prune=now` skips the default two-week delay for loose objects, so a mistake made this morning can be gone this afternoon.
- `git reflog expire --expire=now --all` also drops the older entries of `refs/stash`, which removes the commits behind dropped stash entries.
- `git fsck --unreachable` is a list of candidates, not a list of junk. Some of those objects are exactly what you would restore.
- A prune is not reversible. The objects are unlinked; nothing in Git keeps a second copy.

Use the defaults unless you have a specific reason not to. They exist so that a wrong reset, a bad rebase, or a deleted branch stays recoverable for weeks rather than seconds. If disk space is urgent, delete a date you can justify, such as `--prune=2.weeks.ago`, rather than `now`.
