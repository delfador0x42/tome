---
title: How to Learn
description: The mechanics of effective learning, from first principles.
sidebar:
  order: 1
---

Learning has a method. Most people learn badly — not because they lack intelligence, but because no one taught them the method. They read passively, skip terms they don't understand, and confuse recognition ("I've seen this") with comprehension ("I can build this").

This page is the method.

## The single most important rule

When you encounter a term you don't understand, **stop**. Look it up. Define it precisely. Then continue.

If you keep reading past unknown terms, you'll finish the page and remember nothing. You'll have the feeling of having learned without the substance of having learned. Every undefined term is a broken link in a chain of reasoning. Three broken links and the chain is useless.

```
Reading about virtual memory:

"The TLB caches page table entries for faster
 translation of virtual to physical addresses."

Do you know what a TLB is?
Do you know what a page table entry is?
Do you know what virtual-to-physical translation means?

If ANY of these is fuzzy → stop. Define it. Then re-read.
```

:::danger
This is the number one reason people plateau. They accumulate undefined terms like debt, and eventually everything they read is built on a foundation of vagueness. Going back to define basic terms is not a sign of weakness — it's the only path that works.
:::

## Learning is associative, not linear

You don't learn by going A, then B, then C. You learn by connecting pieces: A relates to D, which explains C, which reframes B. Knowledge is a graph, not a sequence.

```
Linear (how curricula are organized):
A ──► B ──► C ──► D ──► E

Actual learning (how understanding forms):
    A ◄──────────┐
    │            │
    ▼            │
    B ────► D ◄──┤
    │       │    │
    ▼       ▼    │
    C ────► E ───┘
```

This is why following curiosity works better than following a curriculum. When something sparks your interest — a term, a mechanism, a "how does that actually work?" — chase it. That spark is your brain recognizing a connection it wants to form.

Curricula assume knowledge builds linearly. Reality doesn't work that way. You might need to understand memory layout before pointers make sense, but pointers might be what makes memory layout click. Let yourself bounce between topics.

## The depth ladder

Four levels of understanding, from shallow to deep:

**Level 1** — "Does this API exist?" You know `malloc` allocates memory. You can call it. This is where most people stop.

**Level 2** — "How does it work internally? What are the failure modes?" You know `malloc` searches a free list, returns NULL on failure, and the returned memory is uninitialized. You handle edge cases.

**Level 3** — "What would I build if this didn't exist?" You could write a simple allocator: maintain a free list, split blocks, coalesce adjacent free blocks, call `mmap` when you need more memory from the kernel. You understand the *problem*, not just the *solution*.

**Level 4** — "What does the spec say? What does the kernel do? What bytes move where?" You've read the `mmap` man page, know the difference between `brk` and `mmap`, understand page alignment, know how the kernel maintains the VMAs (virtual memory areas) in the process's `mm_struct`.

:::tip
For core skills — the things your work depends on — always reach Level 3. If you can't answer "what would I build if this didn't exist?", you don't understand it yet. You understand the API. You don't understand the problem.

For glue code — config files, boilerplate, one-off scripts — Level 1-2 is fine. Don't go deep on everything. Go deep on the things that matter.
:::

## How to ask good questions

Before asking anyone (or any AI) a question:

1. **Try to solve it yourself.** Spend real time. The attempt builds the context needed to understand the answer.
2. **Search for the exact error message.** Copy-paste it. Someone has hit it before.
3. **Read the documentation.** Not a tutorial *about* the tool. The actual docs.
4. **Read the source code.** If the docs don't answer it, the source will.
5. **Experiment.** Write a minimal program that isolates the question. Often the answer reveals itself.

If you've done all five and you're still stuck, now you can ask. And when you ask:

- State what you expected to happen
- State what actually happened
- Show the exact error message
- Show the minimal code that reproduces it
- List what you've already tried

This is not about etiquette. It's about efficiency. A precise question gets a precise answer. A vague question gets "it depends."

:::note
The act of formulating a good question often answers it. This is why rubber duck debugging works — explaining the problem forces you to organize your understanding, and the gaps become visible.
:::

## The jade tiger principle

There's a parable: a martial arts student asks the master for the secret technique. The master says, "I'll tell you, but it won't help." He tells. The student tries it. It doesn't work. Years later, after training the fundamentals, the student discovers the technique on their own. Now it works.

Knowledge without preparation is just information. You can read the answer — you can read that `malloc` uses a free list, that virtual memory uses page tables, that the CPU has an L1 cache — but you can't *understand* it without the foundation beneath it.

This is why you build from the ground up. Not because there's a correct order. Because understanding is layered, and each layer can only support what the layers below it can bear.

## Deep work

The deepest thinking happens in extended, uninterrupted solitude.

The obstacle isn't lack of resources. It's lack of focus. Context switching between learning and notifications has the same cost as context switching between processes — you lose state, and reloading it takes time.

Practical rules:

- **Block time.** Two hours minimum. One hour to load context, one hour of actual depth.
- **Eliminate interruptions.** Not reduce. Eliminate. Phone off. Notifications off.
- **Write while you think.** Notes, diagrams, code. Externalize your working memory so you can think deeper.
- **One topic at a time.** Not "learn systems programming." Instead: "understand how `fork()` creates a new process by duplicating page table entries with copy-on-write."

## The practical framework

Five actions that compound:

**1. Define every term you encounter.**
Not approximately. Precisely. If you can't define it in one sentence without using other undefined terms, you don't know it yet.

**2. Build something with each concept.**
Reading about hash tables is Level 1. Implementing one from scratch is Level 3. The gap between them is the gap between recognition and understanding.

**3. Explain it to someone (or write it down).**
If you can't explain it simply, you don't understand it deeply. Writing forces clarity. Vague understanding can hide in your head. It can't hide on paper.

**4. Connect it to what you already know.**
"Virtual memory is like..." — what? Find the analogy. Find the connection. Isolated knowledge decays. Connected knowledge compounds.

**5. Go deeper than the tutorial.**
The tutorial shows you how to use the API. The source code shows you how the API works. The spec shows you why the API exists. Each level deepens your understanding and makes you harder to fool.

## How you know it's working

- You can explain the concept without notes
- You can predict what will happen before running the code
- You can debug by reasoning instead of by trial-and-error
- You can build it from scratch if the library disappeared
- You see connections between concepts you learned separately

When all five are true, you own the knowledge. It's part of your model of the world, not just a fact you memorized.

## Experiment

Pick a concept you think you understand. Try to implement it from scratch without any reference material. Hash table. Linked list. A simple memory allocator. An HTTP parser.

Where you get stuck reveals exactly what you don't understand. Those gaps are your curriculum.

## Connections

- [The Path to Wizardry](/the-way/path/) — the hacker mindset and the long road from novice to master
- [Principles of Mastery](/the-way/principles/) — the operational habits that sustain learning over years
- Every technical section in this site — learning the method means nothing without applying it to real material
