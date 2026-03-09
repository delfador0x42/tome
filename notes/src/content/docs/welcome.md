---
title: Welcome
description: What this is, how to use it, and where to start.
---

This is a compression function. Take the entirety of what an expert knows about computers — hardware, systems, security, networking, performance — and compress it into the minimum set of explanations that, when read in order, build the complete mental model. Not a reference manual. Not a textbook. A shortest path through the knowledge graph.

## How to use this

The sidebar is the path. Read top-down. Each page assumes you've read everything above it.

Ten phases, each building on the last:

| Phase | What you learn | What you can do after |
|-------|---------------|-----------------------|
| **I. The Machine** | Transistors, gates, CPU, memory, caches | Explain what happens when `int x = 5 + 3` executes, down to the transistors |
| **II. C Programming** | Types, pointers, memory, compilation | Write code that talks directly to the machine. Read what the compiler produces. |
| **III. Operating Systems** | Virtual memory, processes, concurrency, syscalls | Understand every layer between your code and hardware |
| **IV. Networking** | Internet protocols, DNS, TCP, TLS, HTTP | Trace a packet from your keyboard to Google and back |
| **V. Algorithms** | Data structures, sorting, searching, graphs | Organize information and reason about efficiency |
| **VI. Security** | Assembly, exploitation, reverse engineering, crypto | Break software, understand why it breaks, and build it stronger |
| **VII. Engineering** | Python, testing, CI/CD, project management | Ship production software professionally |
| **VIII. Infrastructure** | Containers, databases, distributed systems | Run systems at scale |
| **IX. Embedded** | MCUs, firmware, RTOS, FPGA | Program the physical world |
| **X. Data Science** | Statistics, ML, deep learning, NLP | Extract knowledge from data |

If something doesn't click, go back to the phase above it and fill the gap. Every confusion is a missing prerequisite.

## Depth levels

Not everything needs the same depth:

| Level | Meaning | Used for |
|-------|---------|----------|
| **Surface** | "This exists, here's how to use it" | Glue code, tooling |
| **Mechanical** | "How it works internally, edge cases, failure modes" | Most topics |
| **Foundational** | "What you'd build if this didn't exist" | Core concepts |
| **Bedrock** | "What the RFC/kernel/hardware actually does" | The machine, security, performance |

For core topics, we go to Foundational or Bedrock. For tooling, Surface is fine.

## The integration test

There's one page that ties everything together: **[What Happens When You Search google.com](/networking/google/)**. It traces a single web request through every layer — hardware, OS, network stack, encryption, rendering. On day one, it's a wall of acronyms. After working through the path, it's a complete mental model. That delta is the measure of your progress.

## Start

[From Transistors to Programs →](/foundations/hardware/)
