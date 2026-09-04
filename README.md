# Google Interview Prep Tracker

A single-file DSA study tracker aimed at Google L3+ interviews, written for a Kotlin/Java background.

**Live:** https://ganeshshetty951.github.io/interview-prep/

## What's in it

- **18 topics**, ordered easiest → hardest, from Arrays & Strings to Advanced Graph Algorithms
- **180 LeetCode problems** — exactly 10 per topic (5 Easy / 3 Medium / 2 Hard)
- **112 prerequisites** — a "Things to Know Before" checklist gating each topic
- Kotlin-specific guidance per topic (`IntArray` vs `Array<Int>`, `ArrayDeque`, `PriorityQueue`, `ushr` vs `shr`, …)
- Per-problem and per-prerequisite checkboxes with completion timestamps
- Per-topic and global progress bars, sticky dashboard, collapsible sections
- Cross-device sync through a secret GitHub gist, plus manual JSON export / import

Every problem slug and difficulty was verified against LeetCode's GraphQL API — no dead links, no premium-only problems, no stale difficulty labels.

## Progress and storage

Progress lives in your browser's `localStorage`, which is scoped to **one origin, one browser, one device** — so a phone or a second laptop starts empty, and a local `file://` copy is a separate bucket from the hosted page.

**Sync** closes that gap. Create a [classic token with only the `gist` scope](https://github.com/settings/tokens/new?scopes=gist&description=Interview%20prep%20tracker), open the *Sync* panel and connect. The first device creates a secret gist; every other device connects with the same token and gist ID. From then on it pulls, merges and pushes on page load and a couple of seconds after each change.

The token is kept under its own storage key, so *Export* and *Reset all progress* never touch it, and it is never written into the gist. A secret gist is *unlisted*, not private — anyone with its URL can read it, so treat the contents as public.

### Why merging is safe

Completion is monotonic: a solved problem never becomes unsolved. So merging two replicas is a set union with a deterministic tie-break (earliest timestamp wins), which is commutative, associative and idempotent — a join-semilattice, i.e. a state-based CRDT. Syncing twice, or A-then-B versus B-then-A, converges on the same state, and there is no conflict resolution to get wrong. Import and gist sync share the same merge and the same file format, so a gist can be downloaded and imported by hand.

Because the gist API offers no compare-and-swap, a sync is a plain read-modify-write. If a second device writes in between, that push is clobbered — but that device still holds the data locally and re-pushes on its next sync, so the system self-heals rather than losing data.

### The deletion caveat

A union cannot express removal. Unchecking a box or resetting a topic is a deletion, so the next sync becomes **push-only** (local wins) instead of pulling the item straight back. A second device that still holds the deleted item and has not synced since can push it back; sync both devices after a reset and it settles. Carrying tombstones (an LWW-element-set) would fix this properly and is deliberately not implemented.

## Tests

`google-interview-prep.test.mjs` drives two simulated devices in jsdom against a fake gist API — convergence, idempotence, deletion without resurrection, credential rollback, malformed gist JSON, and a check that the token never reaches the export payload.

```
npm install jsdom
node google-interview-prep.test.mjs
```

## Running locally

No build step, no dependencies, no server:

```
open index.html
```

## Licence

MIT
