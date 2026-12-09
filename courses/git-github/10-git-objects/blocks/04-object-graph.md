---
type: Diagram
title: The object graph
---

![A commit points to one root tree. The tree lists two blobs, test.txt and notes.txt. A second commit's tree points at the same test.txt blob, showing that identical content is one object.](../media/blocks/object-graph/object-graph.svg)

Every arrow points from the object that refers to the object it needs: commit to tree, tree to subtree or blob. A name lives in the tree entry, not in the blob, so one blob can appear under different names in different trees. The same graph also shows the consequence: two snapshots that both contain `test.txt` with the same bytes share that blob instead of storing it twice.
