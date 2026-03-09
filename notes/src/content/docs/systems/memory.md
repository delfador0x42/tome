---
title: Virtual Memory
description: How your program sees memory vs what actually exists.
sidebar:
  order: 1
---

Every process thinks it has the entire address space to itself. It doesn't. This is the illusion the kernel maintains, and understanding how it works changes how you think about every program you write.

## The lie your process believes

When your program does `malloc(1024)`, it gets back a pointer — say `0x7f8b4c000000`. Your process believes this is a real memory address. It is not.

It's a **virtual address**. The CPU's Memory Management Unit (MMU) translates it to a physical address on every single memory access. Your process never touches real RAM directly.

```
Your process sees:     0x0000000000000000 — 0x00007FFFFFFFFFFF
Reality:               Scattered 4KB pages across physical RAM + disk
```

## Why the kernel does this

Three reasons, each essential:

1. **Isolation** — Process A cannot read Process B's memory. The page tables simply don't map to it.
2. **Overcommit** — The kernel can promise more memory than physically exists. Pages only need physical RAM when actually written to.
3. **Flexibility** — The kernel can move, swap, share, and protect pages without the process knowing.

## The page table

The translation from virtual → physical happens through a **page table**, a tree structure the kernel maintains per-process.

On x86-64 with 4-level paging:

```
Virtual address (48 bits used):
┌────────┬────────┬────────┬────────┬────────────┐
│ PML4   │ PDPT   │  PD    │  PT    │   Offset   │
│ 9 bits │ 9 bits │ 9 bits │ 9 bits │  12 bits   │
└────────┴────────┴────────┴────────┴────────────┘
```

Each level indexes into a table of 512 entries. The walk: PML4 → Page Directory Pointer → Page Directory → Page Table → Physical Page + Offset.

That's **four memory accesses** just to resolve one address. This is why the TLB (Translation Lookaside Buffer) exists — it caches recent translations. A TLB miss is expensive.

:::note[The cost]
A TLB hit: ~1 cycle. A TLB miss with full page walk: ~100 cycles on modern hardware. That's a 100x penalty. This is why huge pages (2MB or 1GB) exist — fewer TLB entries needed to cover the same address range.
:::

## Page faults

When a virtual address has no physical mapping, the CPU raises a **page fault**. The kernel handles it:

| Fault type | What happened | Kernel response |
|-----------|--------------|-----------------|
| **Minor** | Page allocated but not yet backed by physical RAM | Allocate a physical frame, update page table |
| **Major** | Page was swapped to disk | Read from swap, allocate frame, update page table |
| **Invalid** | Address not mapped at all | Send SIGSEGV — your program crashes |

Minor faults are normal — they're how lazy allocation works. Major faults are expensive (disk I/O). Invalid faults are bugs.

## Experiment: watch it happen

```bash
# See your shell's memory map right now
cat /proc/self/maps

# Watch page faults in real time
perf stat -e page-faults,minor-faults,major-faults ./your_program

# On macOS:
vmmap $PID
```

The `maps` file shows every virtual memory region: code, heap, stack, shared libraries, mapped files. Each line is a contiguous range with permissions (rwxp) and the backing source.

## Connections

- **[Processes](/systems/processes/)** — each process gets its own page table, which is what isolation actually means
- **Performance** — TLB pressure is a real bottleneck in high-performance code; huge pages and memory-mapped I/O are the tools
- **Security** — ASLR works by randomizing the virtual address layout; understanding virtual memory is prerequisite to understanding exploitation
