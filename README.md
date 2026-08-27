# Google Interview Prep Tracker

A single-file, offline-capable DSA study tracker aimed at Google L3+ interviews, written for a Kotlin/Java background.

**Live:** https://ganeshshetty951.github.io/interview-prep/

## What's in it

- **18 topics**, ordered easiest → hardest, from Arrays & Strings to Advanced Graph Algorithms
- **180 LeetCode problems** — exactly 10 per topic (5 Easy / 3 Medium / 2 Hard)
- **112 prerequisites** — a "Things to Know Before" checklist gating each topic
- Kotlin-specific guidance per topic (`IntArray` vs `Array<Int>`, `ArrayDeque`, `PriorityQueue`, `ushr` vs `shr`, …)
- Per-problem and per-prerequisite checkboxes with completion timestamps
- Per-topic and global progress bars, sticky dashboard, collapsible sections
- Export / Import progress as JSON

Every problem slug and difficulty was verified against LeetCode's GraphQL API — no dead links, no premium-only problems, no stale difficulty labels.

## Progress and storage

Progress lives in your browser's `localStorage`. That is scoped to **one origin, one browser, one device**, so:

- the hosted page and a local `file://` copy keep *separate* progress
- a phone or second laptop starts empty

Use **Export** to download a JSON file and **Import** to load it elsewhere. Import **merges** rather than overwrites — completion is monotonic, so a set union is the safe operation, and on conflict the earliest timestamp wins. That makes import idempotent: importing the same file twice changes nothing. Use *Reset all progress* first if you want replace semantics.

## Running locally

No build step, no dependencies, no server:

```
open index.html
```

## Licence

MIT
