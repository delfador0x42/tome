---
title: The Cache Hierarchy
description: Why memory access patterns determine your program's speed — and what to do about it.
sidebar:
  order: 1
---

Your CPU runs at ~3 GHz. Main memory (DRAM) has ~70-100ns latency. That's 200-300 cycles of the CPU doing absolutely nothing, waiting for data. The cache hierarchy exists to hide this gap. Understanding it is the difference between code that runs and code that flies.

## The numbers

These are concrete measurements for modern hardware (2024-2025 era CPUs). They vary by vendor and generation, but the ratios are stable.

```
                  ┌──────────┐
                  │ Registers│  ~0.3ns  (1 cycle)
                  └────┬─────┘
                       │
                  ┌────▼─────┐
                  │  L1 Cache│  ~1ns    (3-5 cycles)
                  │  per core│  32-192KB per core
                  └────┬─────┘
                       │
                  ┌────▼─────┐
                  │  L2 Cache│  ~3-5ns  (10-15 cycles)
                  │per core/ │  256KB-16MB per core/cluster
                  │ cluster  │
                  └────┬─────┘
                       │
                  ┌────▼─────┐
                  │  L3/SLC  │  ~10-17ns (30-50 cycles)
                  │  shared  │  8-96MB shared
                  └────┬─────┘
                       │
                  ┌────▼─────┐
                  │   DRAM   │  ~70-100ns (200-300 cycles)
                  │  main mem│  16-128GB
                  └────┬─────┘
                       │
                  ┌────▼─────┐
                  │   SSD    │  ~100us   (300,000 cycles)
                  └────┬─────┘
                       │
                  ┌────▼─────┐
                  │   HDD    │  ~10ms    (30,000,000 cycles)
                  └──────────┘
```

The ratio between L1 and DRAM is **~70x**. The ratio between L1 and SSD is **100,000x**. Every level farther from the CPU is roughly an order of magnitude slower.

### Real hardware numbers

#### Apple Silicon

| | M1 (Firestorm P-core) | M2 (Avalanche P-core) | M3 (Everest P-core) | M4 (P-core) |
|---|---|---|---|---|
| **L1d** | 128 KB | 128 KB | 128 KB | 128 KB |
| **L1i** | 192 KB | 192 KB | 192 KB | 192 KB |
| **L2** | 12 MB (shared, P-cluster) | 16 MB (shared, P-cluster) | 16 MB (shared, P-cluster) | 16 MB (shared, P-cluster) |
| **L3/SLC** | 8 MB | 8 MB | 8 MB | 8 MB |
| **E-core L1d** | 64 KB | 64 KB | 64 KB | ~64 KB |
| **E-core L2** | 4 MB (shared) | 4 MB (shared) | 4 MB (shared) | 4 MB (shared) |
| **Cache line** | **128 bytes** | **128 bytes** | **128 bytes** | **128 bytes** |
| **L1d latency** | **3 cycles** (~1 ns) | ~3 cycles | ~3 cycles | ~3 cycles |
| **L2 latency** | ~15 cycles | ~15 cycles | ~15 cycles | ~15 cycles |
| **SLC latency** | ~18 cycles + 10-15 ns | similar | similar | similar |

Apple Silicon uses a 2-level cache per core cluster plus a System Level Cache (SLC) shared across all clusters. There is no traditional "L3" — the SLC sits in front of DRAM and serves a similar role. The Pro/Max/Ultra variants scale up: M3 Max has 32 MB P-core L2 and 48 MB SLC. M4 Max similarly scales.

The Firestorm core (M1) has a massive reorder buffer: ~630 entries (compared to ~350 for Intel Golden Cove). It can sustain 8 instructions decoded per cycle and dispatch 8 micro-ops wide.

#### Intel Alder Lake / Raptor Lake (12th-14th gen)

| | Golden Cove P-core (12th gen) | Raptor Cove P-core (13th/14th gen) | Gracemont E-core |
|---|---|---|---|
| **L1d** | 48 KB, 12-way | 48 KB, 12-way | 32 KB, 8-way |
| **L1i** | 32 KB, 8-way | 32 KB, 8-way | 64 KB, 8-way |
| **L2** | 1.25 MB, 10-way | 2 MB, 16-way | 2 MB (shared per 4-core cluster) |
| **L3** | 30 MB shared (i7) | 36 MB shared (i9) | shared with P-cores |
| **Cache line** | 64 bytes | 64 bytes | 64 bytes |
| **L1d latency** | **5 cycles** (~1.0 ns) | **5 cycles** (~1.0 ns) | ~4 cycles |
| **L2 latency** | **14 cycles** (~2.9 ns) | **15 cycles** (~3.1 ns) | ~20 cycles |
| **L3 latency** | ~46 cycles (~17.7 ns) | ~44 cycles (~16.6 ns) | similar |

Raptor Lake doubled L2 from 1.25 to 2 MB per P-core at a cost of exactly 1 extra cycle of latency. That tradeoff is nearly always worth it: the doubled L2 catches far more accesses than the 1-cycle penalty costs. L3 latency dropped slightly (17.7 ns to 16.6 ns) because of uncore frequency improvements.

Intel's P-cores can do 3 loads and 2 stores per cycle. The 6-wide decode (upgraded from 4-wide in Skylake) added an extra pipeline stage, which pushed branch misprediction penalty from ~16 to **~17 cycles**.

#### AMD Zen 4 / Zen 5

| | Zen 4 (Ryzen 7000) | Zen 5 (Ryzen 9000) |
|---|---|---|
| **L1d** | 32 KB, 8-way | 32 KB, 8-way |
| **L1i** | 32 KB, 8-way | 32 KB, 8-way |
| **L2** | 1 MB, 8-way | 1 MB, 16-way |
| **L3** | 32 MB shared per CCD (96 MB with V-Cache) | 32 MB per CCD |
| **Cache line** | 64 bytes | 64 bytes |
| **L1d latency** | **4 cycles** (~0.7 ns at 5.7 GHz) | ~4 cycles |
| **L2 latency** | **14 cycles** (~2.5 ns) | ~12-13 cycles |
| **L3 latency** | **~40 cycles** (~9.5 ns, 4 KB pages) | ~37 cycles |

Zen 4 doubled L2 from 512 KB (Zen 3) to 1 MB, costing 2 extra cycles of latency. Zen 5 responded by doubling L2 associativity to 16-way and shaving latency back down. Zen 4's L1d at 0.7 ns is the fastest measured L1d latency of any desktop CPU.

AMD's V-Cache technology stacks an additional 64 MB of L3 on top of the existing 32 MB die, reaching 96 MB per CCD. This benefits workloads with large working sets (gaming, databases, compilers) — the 7950X3D sees 5-15% improvement in games purely from reduced L3 misses.

Zen 5 introduced a "2-ahead" branch predictor: it can predict two consecutive branches per cycle, which is unprecedented. This uses a large TAGE predictor with an L1 BTB of 16K entries (same size as Zen 4's L2 BTB).

:::danger[Apple Silicon uses 128-byte cache lines]
Almost all x86 CPUs use 64-byte cache lines. Apple Silicon uses **128-byte** cache lines. This affects false sharing padding, struct layout, SIMD alignment, and prefetch distances. If you write performance-critical cross-platform code, you must account for this difference. The `std::hardware_destructive_interference_size` constant (C++17) handles this portably.
:::

## How caches work

When the CPU needs data at an address, it checks L1 first. Miss → check L2. Miss → check L3. Miss → fetch from DRAM. Each miss costs the full latency of the next level.

### Cache lines: the unit of transfer

Memory is never loaded one byte at a time. The CPU loads an entire **cache line** — 64 bytes on x86, 128 bytes on Apple Silicon. When you read `arr[0]`, the CPU fetches `arr[0]` through `arr[15]` (for 4-byte ints on a 64-byte line) into L1 in a single transaction.

```
One cache line (64 bytes on x86):
┌──────┬──────┬──────┬──────┬──────┬──────┬──────┬──────┐
│int[0]│int[1]│int[2]│int[3]│int[4]│int[5]│int[6]│int[7]│
│  4B  │  4B  │  4B  │  4B  │  4B  │  4B  │  4B  │  4B  │
└──────┴──────┴──────┴──────┴──────┴──────┴──────┴──────┘
│<──────────── 32 bytes (half) ──────────────>│
│<──────────── 64 bytes (full line) ──────────────────────────────>│
                                              ... 8 more ints

One cache line (128 bytes on Apple Silicon):
┌──────┬──────┬──────┬──────┬─────────┬──────┬──────┬──────┐
│int[0]│int[1]│int[2]│ .... │int[29]  │int[30│int[31│      │
│  4B  │  4B  │  4B  │ .... │  4B     │  4B  │  4B  │      │
└──────┴──────┴──────┴──────┴─────────┴──────┴──────┴──────┘
│<───────────────────── 128 bytes ────────────────────────>│
32 ints per cache line. One miss serves 32 sequential reads.
```

This is why sequential access is fast: after one cache miss loads the line, the next 15 (x86) or 31 (Apple Silicon) reads are free (L1 hits).

### Associativity

Caches aren't fully associative (any line can go anywhere). They're **set-associative** — each memory address maps to a specific set, and the cache has N slots (ways) per set. A "4-way set-associative" L1 means each set has 4 slots. If you access 5 addresses that map to the same set, one gets evicted. This is **conflict eviction** — the cache has room, but not in the right set.

```
Set-associative cache (4-way, simplified):

Address 0x1000 ──────► Set 0: [way0] [way1] [way2] [way3]
Address 0x2000 ──────► Set 0: same set! Must compete for 4 slots.
Address 0x3000 ──────► Set 0: same set!
Address 0x4000 ──────► Set 0: same set!
Address 0x5000 ──────► Set 0: 5th address → evicts one of the above!

Address 0x1040 ──────► Set 1: [way0] [way1] [way2] [way3]  (no conflict)
```

Real associativity numbers: Intel L1d is 12-way, AMD L1d is 8-way, Apple L1d is 8-way. L2 ranges from 8-way to 16-way. L3 is typically 12-16 way.

The pathological case: power-of-two strides. If your matrix has a dimension that is a power of two and your cache maps addresses modulo cache size, different rows map to the same sets. Fix: pad dimensions by a prime number (e.g., allocate N+13 instead of N per row). This is why BLAS libraries always pad their internal buffers.

## Locality: why access patterns matter

Two types of locality determine cache effectiveness:

**Temporal locality** — if you accessed it recently, you'll access it again. Loops accessing the same variables exploit this. The data stays in L1 across iterations.

**Spatial locality** — if you accessed address X, you'll access X+1, X+2, etc. Arrays exploit this. One cache miss serves many subsequent accesses.

```c
// Excellent spatial + temporal locality
// Sequential access, each element touched once per pass
for (int i = 0; i < N; i++)
    sum += arr[i];

// Poor spatial locality: stride = 16 ints = 64 bytes = 1 full cache line per access
// Every access misses (on x86)
for (int i = 0; i < N; i += 16)
    sum += arr[i];

// Terrible locality: pointer chasing
// Each node could be anywhere in memory
for (Node *n = head; n; n = n->next)
    sum += n->value;
```

The sequential loop can be **10-50x faster** than pointer chasing on large datasets, because the prefetcher can predict sequential access but cannot predict pointer destinations.

## The MESI protocol: cache coherence

When multiple cores share memory, their caches must agree. The **MESI protocol** (Modified, Exclusive, Shared, Invalid) maintains coherence. Intel uses MESIF (adding Forward state), AMD uses MOESI (adding Owned state). The core logic is the same.

Each cache line in every core's L1 is in one of four states:

```
State       Meaning                                  Can read?  Can write?
────────────────────────────────────────────────────────────────────────────
Modified    Only this core has it. Dirty (changed).  Yes        Yes
Exclusive   Only this core has it. Clean.            Yes        Yes (→ Modified)
Shared      Multiple cores have it. Clean.           Yes        No
Invalid     This copy is stale. Don't use it.        No         No
```

### State transitions

```
Core A reads address X (no one has it):
  → A gets line in Exclusive state (no bus traffic needed for future write)

Core B also reads address X:
  → A's line transitions: Exclusive → Shared
  → B gets line in Shared state
  → Both can read, neither can write without invalidating the other

Core A writes to address X (both in Shared):
  → A broadcasts invalidation on the bus
  → B's line transitions: Shared → Invalid
  → A's line transitions: Shared → Modified
  → Cost: ~50 cycles for the invalidation round-trip

Core B reads address X (A has it Modified):
  → A intercepts the read, supplies data (Modified → Shared)
  → B gets line in Shared state
  → Cost: ~50-100 cycles (cross-core snoop + data transfer)
```

This is the physical mechanism behind every concurrency performance problem. When two cores bounce a cache line back and forth, each transition costs 50-100 cycles (~15-30 ns).

### Vendor variants

**Intel MESIF** adds a **Forward** state: one cache in Shared state is designated the "forwarder." When another core requests the line, the forwarder supplies it instead of memory, reducing latency. Intel also uses two coherence modes: Source Snoop (broadcast-based, lower latency for small core counts) and Home Snoop (directory-based via the home agent, scales better).

**AMD MOESI** adds an **Owned** state: a cache line can be dirty AND shared. The owning core is responsible for supplying data on requests, avoiding a write-back to DRAM. This reduces memory traffic when multiple cores read data that one core has modified.

## False sharing

The most insidious cache performance bug. Two threads write to different variables, but those variables share the same cache line. The line bounces between cores on every write.

```c
// BAD: false sharing
struct Counters {
    int thread_0_count;  // offset 0
    int thread_1_count;  // offset 4
};
// Both on the same cache line! Every write invalidates the other core's copy.

// GOOD: pad to cache line boundary
struct Counters {
    alignas(64) int thread_0_count;  // own cache line
    alignas(64) int thread_1_count;  // own cache line
};
```

### How bad is it? Concrete numbers.

The slowdown depends on thread count and write frequency:

| Threads | False sharing overhead | Notes |
|---|---|---|
| 2 threads | **3-5x slower** | Each write invalidates the other core |
| 4 threads | **5-10x slower** | More cores contending for same line |
| 8 threads | **10-20x slower** | Coherence traffic dominates |
| 16-32 threads | **up to 300x slower** | Measured on Zen 4, 16c/32t |

A benchmark on a 32-thread Zen 4 system showed that concurrent false-sharing access by 32 threads required **over 300x more compute time** than single-threaded access. The properly padded version (no sharing) ran **25% faster** than even the single-threaded baseline due to parallel scaling.

Each write triggers a MESI transition: the writing core takes the line to Modified, every other core's copy goes Invalid. Each core that writes next must refetch — paying the full cross-core snoop latency (~50-100 cycles) for every single increment.

:::caution[Apple Silicon: pad to 128 bytes]
On Apple Silicon, cache lines are 128 bytes. `alignas(64)` is insufficient. Use `alignas(128)` or define a macro that adapts:
```c
#ifdef __APPLE__
#define CACHE_LINE 128
#else
#define CACHE_LINE 64
#endif
```
In C++17, use `std::hardware_destructive_interference_size` for portability.
:::

## Write policies

**Write-back** (default on all modern desktop/server CPUs): writes go to the cache only. The modified line is written to the next level only when evicted. Reduces memory bus traffic dramatically.

**Write-through**: every write goes to both cache and the next level simultaneously. Simpler coherence, more bus traffic. Used in some GPU caches, some embedded systems, and historically in Intel's L1 to L2 path (pre-Nehalem).

**Write-allocate** (aka "fetch-on-write"): on a write miss, fetch the line into cache first, then write. This is the standard pairing with write-back, because you need the full line to maintain coherence (other bytes in the line might be valid).

**No-write-allocate**: on a write miss, write directly to the next level without loading into cache. Paired with write-through. Used when you know you won't read the data back soon (streaming stores).

```
Common pairings on modern CPUs:

Write-back + Write-allocate     ← Intel, AMD, Apple: all cache levels
Write-through + No-write-allocate ← some GPU caches, embedded MCUs

The reason: write-back + write-allocate minimizes bus traffic.
Write-allocate ensures the full cache line is present for coherence.
Write-back batches dirty writes until eviction.
```

### Non-temporal stores

When you're writing data you won't read again (e.g., copying large buffers), cache pollution wastes precious L1/L2 space. **Non-temporal stores** bypass the cache:

```c
#include <immintrin.h>

// Normal store: loads cache line, modifies it, eventually writes back
arr[i] = value;

// Non-temporal store: writes directly to DRAM, doesn't pollute cache
_mm_stream_si32(&arr[i], value);

// For 128-bit / 256-bit writes:
_mm_stream_si128((__m128i*)&arr[i], vec128);
_mm256_stream_si256((__m256i*)&arr[i], vec256);
```

Use non-temporal stores for large sequential writes (memcpy of >L3 size, zeroing large buffers). The CPU combines non-temporal stores in a **write-combining buffer** (typically 10-12 entries on Intel) and flushes full cache lines directly to DRAM. The write-combining buffer has its own timing constraints: you must fill an entire cache line before the buffer entry gets repurposed, or you'll get partial writes that waste bandwidth.

On ARM (Apple Silicon), use `STNP` (Store Non-temporal Pair) instructions. The compiler can generate these with `__builtin_nontemporal_store()`.

## The TLB: another cache you need to know

The Translation Lookaside Buffer caches virtual-to-physical address translations (from the page table). Without it, every memory access would require 4-5 additional memory reads to walk the page table (4 levels on x86-64, 3-4 on ARM64).

### TLB sizes by vendor

#### Intel (Golden Cove / Raptor Cove)

| TLB level | Entries | Page size | Coverage | Latency |
|---|---|---|---|---|
| L1 DTLB | 96 entries, fully assoc | 4 KB | 384 KB | ~1 cycle |
| L1 DTLB | 32 entries | 2 MB | 64 MB | ~1 cycle |
| L1 ITLB | 256 entries, 8-way | 4 KB | 1 MB | ~1 cycle |
| L2 STLB (unified) | 2048 entries, 16-way | 4 KB | 8 MB | ~7 cycles |
| L2 STLB | 1024 entries | 2 MB | 2 GB | ~7 cycles |

#### AMD (Zen 4 / Zen 5)

| TLB level | Zen 4 | Zen 5 | Page size |
|---|---|---|---|
| L1 DTLB | 72 entries | 96 entries | 4 KB |
| L1 ITLB | 64 entries | 64 entries | 4 KB |
| L2 DTLB | 3072 entries | 4096 entries | 4 KB |
| L2 ITLB | 512 entries | 2048 entries | 4 KB |

#### Apple Silicon (M1 Firestorm)

| TLB level | Entries | Page size | Coverage |
|---|---|---|---|
| L1 DTLB | 256 entries | 16 KB (default on macOS) | 4 MB |
| L2 TLB | 3072 entries | 16 KB | 48 MB |

Note: macOS defaults to 16 KB pages (not 4 KB like Linux). This gives Apple Silicon 4x the TLB coverage per entry — one reason memory-heavy workloads perform well on M-series chips.

### TLB miss cost

A TLB miss triggers a **page table walk**: 4 sequential memory reads through the PML4 → PDPT → PD → PT hierarchy (x86-64). Cost:

| Scenario | Cost |
|---|---|
| Page walk, all levels in L1/L2 cache | ~7-12 cycles |
| Page walk, some levels in L3 | ~20-50 cycles |
| Page walk, levels in DRAM | ~100-400+ cycles |
| Typical measured cost | ~19 cycles (~8.8 ns) on hot path |

Hardware page-walk caches (PMH / Page Miss Handler) store intermediate page table entries, so not every TLB miss requires a full 4-level walk. But the worst case (cold page tables, large address space) can cost 400+ cycles per TLB miss.

### Huge pages

4 KB pages with a 2048-entry STLB = 8 MB coverage. If your working set is 1 GB, you're guaranteed constant TLB misses. **Huge pages** (2 MB or 1 GB) map more memory per TLB entry:

| Page size | STLB entries | Coverage | Use case |
|---|---|---|---|
| 4 KB | 2048 | 8 MB | Default, fine-grained |
| 2 MB | 1024 | 2 GB | Databases, JVMs, general large heaps |
| 1 GB | 4-16 | 4-16 GB | HPC, huge pinned buffers |

```bash
# Linux: allocate huge pages
echo 512 > /proc/sys/vm/nr_hugepages  # reserve 512 x 2MB = 1GB

# Use in code
#include <sys/mman.h>
void *p = mmap(NULL, size, PROT_READ|PROT_WRITE,
               MAP_PRIVATE|MAP_ANONYMOUS|MAP_HUGETLB, -1, 0);
```

### Measured huge page impact

| Workload | Improvement | Source |
|---|---|---|
| PostgreSQL (180+ connections) | **9-20%** TPS improvement | Percona benchmarks |
| Meta's production servers | **~20% of cycles** spent on TLB misses without THP | Meta engineering |
| Clang compilation | **~5%** faster compile times | easyperf benchmarks |
| RandomX (memory-hard compute) | **10-30%** hashrate improvement | Mining benchmarks |

For databases, keep Transparent HugePages (THP) off and use explicit HugePages. THP causes latency spikes from compaction. Explicit huge pages are pinned and deterministic.

## Branch prediction

Modern CPUs speculatively execute instructions before knowing if a branch is taken. The branch predictor guesses the outcome. If correct, zero penalty. If wrong, the pipeline is flushed.

### Misprediction costs by vendor

| CPU | Misprediction penalty | Notes |
|---|---|---|
| Apple M1 (Firestorm) | **~13-14 cycles** | Shorter pipeline than x86, massive ROB (630 entries) |
| Intel Golden Cove | **~17 cycles** | Added 1 cycle vs Skylake due to 6-wide decode stage |
| Intel Raptor Cove | **~17 cycles** | Same pipeline depth as Golden Cove |
| AMD Zen 4 | **11-18 cycles** | Range depends on branch type and op cache hit |
| AMD Zen 5 | **~11-18 cycles** | 2-ahead predictor reduces effective penalty |

### Modern predictor architectures

**TAGE (TAgged GEometric history length)**: the dominant predictor family. Uses multiple pattern history tables indexed by global branch history of geometrically increasing lengths (e.g., 8, 16, 32, 64, 128, 256 branches of history). Longer history tables catch longer patterns; shorter tables handle recent behavior. Used by Intel, AMD, and Apple.

**Apple Firestorm**: uses a 6-table TAGE predictor. The L1 BTB holds enough entries to avoid most BTB misses. When both L1I cache and L1 BTB hit, the instruction fetcher can jump to the predicted target every cycle with zero bubble.

**AMD Zen 5 "2-ahead"**: predicts two consecutive taken branches per cycle. This is a 30-year-old idea (from IBM's 1996 research) finally made practical. It effectively doubles the branch prediction bandwidth, which matters for code with frequent branches (interpreters, tree traversals).

Modern predictors achieve **>97% accuracy** on well-structured code. But pathological patterns defeat them:

```c
// Predictable: sorted data, branch pattern is regular
// The predictor learns the pattern and barely mispredicts
for (int i = 0; i < N; i++)
    if (arr[i] > threshold) sum += arr[i];

// If arr is sorted, this loop runs ~2x faster than if arr is random
// because the branch predictor nails the pattern after the transition point
```

This is the reason sorting data before processing can dramatically improve performance — even when the algorithm doesn't require it.

### Branchless programming

Eliminate branches entirely with conditional moves or arithmetic:

```c
// Branchy — mispredicts 50% of the time on random data
if (a > b) max = a; else max = b;

// Branchless (compiler often does this at -O2)
max = a > b ? a : b;  // compiles to cmov on x86

// Branchless absolute value
int abs_x = (x ^ (x >> 31)) - (x >> 31);

// Branchless min/max for unsigned
unsigned min_u = b ^ ((a ^ b) & -(a < b));
```

Caveat: `cmov` has a data dependency that can stall the pipeline. For highly predictable branches (>95% one direction), a real branch is faster because the predictor nails it and the CPU can speculate ahead. Use branchless only for unpredictable branches.

## Prefetching

### Hardware prefetchers

Modern CPUs have several hardware prefetchers that work in parallel:

| Prefetcher | What it detects | Where it prefetches | Notes |
|---|---|---|---|
| **Next-line (adjacent)** | Sequential access | L2 → L1 | Always on. Fetches next cache line. |
| **Stride** | Regular stride pattern (e.g., +128B, +256B) | L2 → L1 | Detects per-instruction access patterns. |
| **Stream** | Sequential streams across pages | DRAM → L2 | Can track 16-32 independent streams. |
| **L2 hardware prefetcher** | Patterns in L2 miss stream | DRAM → L2 | More aggressive, larger lookahead. |

Intel's P-cores have 4 distinct prefetchers: L1 next-line, L1 stride (IP-based), L2 streamer, and L2 adjacent line. These work automatically. Your job is to make access patterns predictable.

**What defeats hardware prefetchers**: pointer chasing (next address depends on current data), random access patterns, irregular strides. Linked lists are the enemy.

### Software prefetch

For irregular but predictable access patterns (e.g., you know you'll need `arr[i+8]` in 8 iterations):

```c
// x86: __builtin_prefetch or _mm_prefetch
for (int i = 0; i < N; i++) {
    __builtin_prefetch(&arr[i + 8], 0, 3);  // prefetch for read, high locality
    process(arr[i]);
}

// x86 intrinsics with explicit cache level hints:
_mm_prefetch(&data[i+16], _MM_HINT_T0);   // L1 + L2 + L3 (high temporal)
_mm_prefetch(&data[i+16], _MM_HINT_T1);   // L2 + L3 (skip L1)
_mm_prefetch(&data[i+16], _MM_HINT_T2);   // L3 only
_mm_prefetch(&data[i+16], _MM_HINT_NTA);  // non-temporal, minimize pollution

// ARM (Apple Silicon): PRFM instruction via intrinsics
__builtin_prefetch(&data[i+16], 0, 3);    // PLD — targets L1
__builtin_prefetch(&data[i+16], 0, 2);    // targets L2 via PRFM
```

Arguments to `__builtin_prefetch(addr, rw, locality)`:
- `rw`: 0 = prefetch for read, 1 = prefetch for write (gets Exclusive state)
- `locality`: 0 = non-temporal (drop quickly), 3 = high temporal (keep in all caches)

Use sparingly. Bad prefetch hints can evict useful data and hurt performance. The prefetch distance must be tuned: too close and the data isn't ready yet; too far and it gets evicted before use. Typical sweet spot: 8-16 iterations ahead for tight loops.

## Practical optimization

### Array of Structs vs Struct of Arrays

```c
// Array of Structs (AoS) — poor for selective access
struct Particle {
    float x, y, z;      // position (12 bytes)
    float vx, vy, vz;   // velocity (12 bytes)
    float mass;          // 4 bytes
    int type;            // 4 bytes
};  // 32 bytes total
struct Particle particles[N];

// To process only positions: loads 32 bytes per particle,
// but you only use 12 (x,y,z). 62.5% of each cache line is wasted.
for (int i = 0; i < N; i++)
    update_position(particles[i].x, particles[i].y, particles[i].z);

// Struct of Arrays (SoA) — excellent for selective access
struct Particles {
    float x[N], y[N], z[N];
    float vx[N], vy[N], vz[N];
    float mass[N];
    int type[N];
};

// To process only positions: sequential access through x[], y[], z[]
// Every byte loaded is used. Prefetcher kicks in. SIMD-friendly.
for (int i = 0; i < N; i++)
    update_position(particles.x[i], particles.y[i], particles.z[i]);
```

Measured speedups:

| Scenario | SoA vs AoS speedup | Why |
|---|---|---|
| Accessing 1-2 fields per element | **2-4x** | Less wasted bandwidth |
| Tight SIMD loop on one field | **3-10x** | Contiguous data enables vectorization |
| Extreme case (many unused fields) | **up to 40x** | AoS fetches entire struct per access |
| Accessing all fields per element | **~1x** (AoS wins slightly) | AoS has better spatial locality when all fields needed |

**Hybrid: AoSoA (Array of Structs of Arrays)**: interleave data in tiles of SIMD width. Best of both worlds — SIMD-friendly and cache-friendly. Used in game engines and physics simulations.

### Loop tiling (blocking)

Matrix multiplication is the canonical example. Naive triple loop has terrible cache behavior for large matrices:

```c
// Naive: column access of B causes cache misses every iteration
// For N=1024 with 8-byte doubles: each column step = 8192 bytes = 128 cache lines
for (int i = 0; i < N; i++)
    for (int j = 0; j < N; j++)
        for (int k = 0; k < N; k++)
            C[i][j] += A[i][k] * B[k][j];

// Tiled: process in blocks that fit in L1 cache
// Block size chosen so 3 blocks (A tile + B tile + C tile) fit in L1
// For 48KB L1d: sqrt(48KB / (3 * 8 bytes)) ≈ 44, round down to 32
#define BLOCK 32
for (int i0 = 0; i0 < N; i0 += BLOCK)
    for (int j0 = 0; j0 < N; j0 += BLOCK)
        for (int k0 = 0; k0 < N; k0 += BLOCK)
            for (int i = i0; i < i0+BLOCK; i++)
                for (int j = j0; j < j0+BLOCK; j++)
                    for (int k = k0; k < k0+BLOCK; k++)
                        C[i][j] += A[i][k] * B[k][j];
```

The tiled version keeps working blocks in L1, reducing DRAM accesses by orders of magnitude. For N=1024, tiling typically gives **3-5x speedup**. Multi-level tiling (L1 + L2 + L3) can push further. Production BLAS libraries (OpenBLAS, MKL) tile at all three cache levels and pack data into contiguous buffers to eliminate TLB misses.

### Choosing tile size

```
Rule of thumb:
  3 * BLOCK^2 * element_size <= L1_data_cache_size * 0.75

  Intel: 3 * BLOCK^2 * 8 <= 48KB * 0.75 → BLOCK ≈ 38 → use 32
  AMD:   3 * BLOCK^2 * 8 <= 32KB * 0.75 → BLOCK ≈ 31 → use 32
  Apple: 3 * BLOCK^2 * 8 <= 128KB * 0.75 → BLOCK ≈ 63 → use 64

Use powers of 2 or multiples of SIMD width for alignment.
Tune empirically — start at the calculated value, test +/- 50%.
```

### Data alignment

Misaligned accesses that straddle a cache line boundary require two line fetches:

```c
// Ensure struct is aligned to cache line boundary
struct alignas(64) CriticalData {
    int counter;
    char pad[60];  // fill to 64 bytes
};

// Aligned allocation
void *p;
posix_memalign(&p, 64, size);  // POSIX
p = aligned_alloc(64, size);    // C11
p = _mm_malloc(size, 64);       // Intel intrinsic (use _mm_free)

// Check alignment at runtime
assert(((uintptr_t)p & 63) == 0);  // verify 64-byte aligned
```

SIMD instructions often require alignment: `_mm256_load_ps` requires 32-byte alignment, `_mm512_load_ps` requires 64-byte alignment. The unaligned variants (`_mm256_loadu_ps`) work on any address but can be slower when crossing a cache line boundary.

### Avoiding cache thrashing

The power-of-two stride problem is real and devastating:

```c
// BAD: matrix with power-of-2 dimension
// If N=4096 and cache has 256 sets:
// Row 0 col 0 and Row 1 col 0 map to same set!
float matrix[4096][4096];

// GOOD: pad to break the stride alignment
float matrix[4096][4096 + 16];  // 16 floats of padding per row

// Why +16? We need the row stride to not be a multiple of
// (cache_size / associativity). Adding a prime offset works too:
float matrix[4096][4096 + 13];  // prime padding
```

Scientific codes that stride through matrices dimensioned to powers of two can suffer **10-100x slowdowns** from set conflict misses. The fix costs negligible extra memory.

## Measuring cache performance

### Linux: perf

```bash
# Overall cache performance summary
perf stat -e cache-references,cache-misses,\
L1-dcache-loads,L1-dcache-load-misses,\
LLC-loads,LLC-load-misses,\
dTLB-loads,dTLB-load-misses,\
instructions,cycles \
./program

# Key derived metrics:
# IPC = instructions / cycles            (good: >2, bad: <0.5)
# L1 miss rate = L1-dcache-load-misses / L1-dcache-loads
# LLC miss rate = LLC-load-misses / LLC-loads
# LLC MPKI = LLC-load-misses / (instructions / 1000)

# Record detailed profile for hotspot analysis
perf record -e cache-misses -c 10000 -ag ./program
perf report  # interactive view of hot spots

# Memory access latency histogram
perf mem record ./program
perf mem report --sort=mem
```

### macOS: Instruments

```bash
# Use the "Counters" instrument template in Instruments.app
# Available PMC events on Apple Silicon:
#   FIXED_CYCLES, FIXED_INSTRUCTIONS
#   L1D_CACHE_MISS_LD, L1D_CACHE_MISS_ST
#   L2_CACHE_MISS_DATA, L2_CACHE_MISS_INST
#   BRANCH_MISPRED_NONSPEC
#   MAP_DISPATCH_BUBBLE (pipeline stalls)
#
# Configure via File → Recording Options
# Limit: 8-10 counters max per run (hardware PMU constraint)

# Quick power/thermal monitoring from terminal
sudo powermetrics --samplers cpu_power -i 1000
```

Note: Apple restricts direct PMU access. Instruments is the official path. The "CPU Counters" template provides the most detailed hardware event visibility available on macOS.

### Interpreting results

| Metric | Good | Investigate | Bad |
|---|---|---|---|
| L1d miss rate | < 1% | 1-5% | > 5% |
| LLC miss rate | < 5% | 5-20% | > 20% |
| IPC | > 2.0 | 1.0-2.0 | < 1.0 |
| Branch mispredict rate | < 1% | 1-5% | > 5% |
| dTLB miss rate | < 0.1% | 0.1-1% | > 1% |
| LLC MPKI | < 1 | 1-10 | > 10 |

If IPC is low and cache miss rate is high, your problem is memory-bound. Restructure data layout. If IPC is low and branch misprediction is high, your problem is control-flow-bound. Eliminate branches or make patterns predictable.

## Experiment

```c
// cache_test.c — demonstrate cache effects
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define SIZE (64 * 1024 * 1024)  // 64 MB array
#define ITERS 10

double measure(int *arr, int stride, int n) {
    struct timespec start, end;
    volatile int sink = 0;  // prevent optimization

    clock_gettime(CLOCK_MONOTONIC, &start);
    for (int iter = 0; iter < ITERS; iter++)
        for (int i = 0; i < n; i += stride)
            sink += arr[i];
    clock_gettime(CLOCK_MONOTONIC, &end);

    double ns = (end.tv_sec - start.tv_sec) * 1e9
              + (end.tv_nsec - start.tv_nsec);
    int accesses = (n / stride) * ITERS;
    return ns / accesses;
}

int main(void) {
    int n = SIZE / sizeof(int);
    int *arr = malloc(SIZE);
    if (!arr) return 1;

    // Touch every page to ensure physical allocation
    for (int i = 0; i < n; i++) arr[i] = i;

    printf("Stride (ints)  ns/access\n");
    for (int stride = 1; stride <= 1024; stride *= 2) {
        double ns = measure(arr, stride, n);
        printf("%13d  %9.2f\n", stride, ns);
    }

    free(arr);
    return 0;
}
```

Compile and run: `gcc -O2 -o cache_test cache_test.c && ./cache_test`

You'll see ns/access stay flat for small strides (spatial locality — each cache miss serves multiple accesses) then jump dramatically around stride 8-16 on x86 (stride 16-32 on Apple Silicon). The flat-to-steep transition reveals the cache line size. On Apple Silicon, expect the transition at stride 32 (32 * 4 bytes = 128 bytes = one cache line).

## Connections

- **[From Transistors to Programs](/foundations/hardware/)** — the CPU pipeline that creates the latency the cache hides
- **[Memory Layout](/foundations/memory-layout/)** — stack locality is why stack access is fast; heap fragmentation hurts cache
- **[Virtual Memory](/systems/memory/)** — TLB misses are another latency layer; huge pages are the mitigation
- **[Concurrency](/systems/concurrency/)** — false sharing and MESI coherence traffic are the hidden costs of multithreading
- **[Data Structures](/algorithms/data-structures/)** — B-trees beat binary trees because of cache line width; arrays beat linked lists because of prefetching
