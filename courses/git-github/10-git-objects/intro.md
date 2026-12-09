These chapters look inside `.git`. Work in a scratch repository so you can delete and rebuild it freely:

```bash
git init -b main objects-lab
cd objects-lab
```

Set your name and email first if you have not already; `git commit-tree` reads the same identity configuration as `git commit`. The commands here are plumbing: they print raw objects and refs, and most of them change nothing. Read the output slowly rather than skimming it.
