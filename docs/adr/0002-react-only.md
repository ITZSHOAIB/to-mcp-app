# React only, with no framework abstraction

> **Superseded** by [ADR 0017](0017-svelte-5-through-a-framework-free-core.md): Svelte 5 is the second framework.

v1 supports React (18.3+ and 19) and nothing else, and the code has no adapter layer for other frameworks. The target user has existing React components; an abstraction with one implementation is speculative weight. If a second framework is ever wanted, it becomes a sibling package, and the core's small interface is what keeps that port possible.
