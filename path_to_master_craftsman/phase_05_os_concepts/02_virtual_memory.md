# Virtual Memory and Paging

## Why Virtual Memory Exists

Without virtual memory, every process accesses physical RAM directly. Process A writes to address 0x1000, it hits physical byte 0x1000. This creates two fatal problems:

1. **No isolation.** Process A can read or corrupt Process B's memory. One buggy program destroys the system.
2. **No flexibility.** Each process must know which physical addresses are free. Loading a program at a different address requires relinking. Running two copies of the same program is a nightmare.

Virtual memory solves both. Each process gets its own **virtual address space** --- a private illusion that it owns a contiguous block of memory starting at address 0. The hardware (MMU --- Memory Management Unit) translates virtual addresses to physical addresses on every memory access. Process A's virtual address 0x1000 maps to physical address 0x50000. Process B's virtual address 0x1000 maps to physical address 0x90000. Neither can see the other.

## Paging: Virtual to Physical Translation

The virtual and physical address spaces are divided into fixed-size **pages** (typically 4 KB = 4096 bytes). The translation works on pages, not individual bytes.

A virtual address has two parts:

```
Virtual address (32-bit, 4KB pages):
┌──────────────────┬──────────────┐
│  Page number (20) │ Offset (12)  │
└──────────────────┴──────────────┘

20 bits = 2^20 = 1,048,576 virtual pages
12 bits = 2^12 = 4096 byte offset within page
```

The **page table** maps virtual page numbers to physical frame numbers. The offset stays the same.

```
Virtual:  page 0x00305, offset 0xA4C
Page table: page 0x00305 -> frame 0x7F210
Physical: frame 0x7F210, offset 0xA4C -> 0x7F210A4C
```

### Page Table Entries

Each entry in the page table contains:

- **Physical frame number.** Where this page lives in RAM.
- **Present bit.** Is this page currently in RAM? If 0, accessing it triggers a page fault.
- **Read/Write bit.** Can this page be written? Code pages are read-only.
- **User/Supervisor bit.** Can user-mode code access this page?
- **Dirty bit.** Has this page been written since it was loaded?
- **Accessed bit.** Has this page been read or written recently? Used by page replacement algorithms.

### Multi-Level Page Tables

A flat page table for 64-bit addresses would be enormous (2^52 entries at 8 bytes each = 32 PB). Solution: hierarchical page tables.

x86-64 uses 4 levels:

```
Virtual address (48-bit, 4 levels):
┌───────┬───────┬───────┬───────┬──────────┐
│ PML4  │  PDP  │  PD   │  PT   │  Offset  │
│ (9)   │  (9)  │  (9)  │  (9)  │  (12)    │
└───────┴───────┴───────┴───────┴──────────┘

Each level indexes 512 entries (2^9).
Only populated regions allocate lower-level tables.
```

A process using 10MB of memory has a handful of page table pages instead of a multi-petabyte flat table. Empty regions of the virtual address space have no page table entries at all.

## Page Faults and Demand Paging

When a process accesses a page whose present bit is 0, the MMU generates a **page fault** --- a hardware exception that transfers control to the kernel's page fault handler.

The kernel examines the fault:

1. **Valid but not loaded (demand paging).** The page is part of the process's address space but has not been loaded into RAM yet. The kernel allocates a physical frame, reads the page from disk (or zeros it), updates the page table entry, and returns. The instruction that faulted re-executes transparently.

2. **Valid but swapped out.** The page was in RAM but got evicted to disk (swap space) under memory pressure. The kernel reads it back from swap.

3. **Invalid access.** The address is not part of the process's address space, or the access violates permissions (writing a read-only page, user-mode accessing a kernel page). The kernel delivers SIGSEGV. Segmentation fault. Your program is dead.

**Demand paging** means the OS does not load a program's pages into RAM until they are actually accessed. `exec()` a program: the kernel sets up page table entries pointing to the executable on disk, marks them all "not present," and starts execution. The first instruction triggers a page fault, which loads the first code page. Pages are loaded on demand, one fault at a time.

## The TLB: Translation Lookaside Buffer

Every memory access requires a page table walk: 4 memory reads to traverse 4 levels of page tables, then the actual data access. That is 5 memory accesses instead of 1 --- an 80% slowdown.

The **TLB** is a small hardware cache (typically 64-1024 entries) that stores recent virtual-to-physical translations. On a TLB hit, the translation costs zero extra cycles. On a TLB miss, the hardware walks the page table and fills the TLB entry.

TLB hit rates are typically >99% because programs exhibit temporal and spatial locality. But a context switch flushes the TLB (different process, different page tables), which is another reason context switches are expensive.

## CPU Cache Hierarchy

The CPU caches are between the CPU and RAM, operating on physical addresses (after translation).

```
CPU registers  (~1 ns,  ~1 KB)
    │
L1 cache       (~1 ns,  32-64 KB, per core)
    │
L2 cache       (~4 ns,  256 KB - 1 MB, per core)
    │
L3 cache       (~10 ns, 8-64 MB, shared across cores)
    │
Main memory    (~100 ns, GBs)
    │
Disk/SSD       (~10 us SSD, ~10 ms HDD)
```

Each level is roughly 10x slower and 10-100x larger than the level above. When the CPU reads address X:

1. Check L1. Hit? Done (~1ns). Miss? Check L2.
2. Check L2. Hit? Done (~4ns). Miss? Check L3.
3. Check L3. Hit? Done (~10ns). Miss? Read from RAM (~100ns).

A cache **line** (typically 64 bytes) is the unit of transfer. Reading one byte fetches the entire 64-byte line. This is why sequential array access is fast (spatial locality) and linked-list traversal is slow (pointer chasing, cache misses on every node).

## Kernel vs User-Mode Memory

The virtual address space is split between user space and kernel space:

```
x86-64 Linux (48-bit virtual addresses):

0x0000000000000000 ─┐
                    │  User space (128 TB)
                    │  Process code, data, heap, stack
0x00007FFFFFFFFFFF ─┘
       ...           (non-canonical gap)
0xFFFF800000000000 ─┐
                    │  Kernel space (128 TB)
                    │  Kernel code, data, page tables
0xFFFFFFFFFFFFFFFF ─┘
```

The kernel pages are mapped into every process's virtual address space but are marked supervisor-only in the page table. User-mode code cannot access them --- the MMU checks the user/supervisor bit on every access and faults if violated.

When a process makes a system call, the CPU switches to kernel mode (ring 0 on x86). Now the same virtual addresses for kernel memory become accessible. No page table switch needed --- the kernel memory was always mapped, just protected.

This design means syscalls are fast (no address space switch), but it opened the door to Meltdown (2018), where speculative execution leaked kernel memory to user space. The mitigation (KPTI / page table isolation) unmaps most kernel pages from user-space page tables, adding overhead to every syscall.

## Overcommit

Linux allows processes to allocate more virtual memory than physically exists. `malloc(1 GB)` succeeds even if only 512 MB of RAM is free, because the kernel does not allocate physical frames until the pages are actually touched. If all processes simultaneously touch all their allocations and physical memory runs out, the OOM (Out of Memory) killer picks a process and terminates it.

This is a deliberate design choice. Most programs allocate far more memory than they use. Overcommit lets them coexist.

---

**You should now be able to:**

- [ ] Explain why virtual memory exists (isolation and flexibility)
- [ ] Describe how a virtual address is split into page number and offset
- [ ] Walk through a page table lookup: virtual page -> PTE -> physical frame + offset
- [ ] Explain multi-level page tables and why they save space
- [ ] Describe the three types of page faults (demand page, swap, invalid)
- [ ] Explain what the TLB does and why context switches flush it
- [ ] Draw the cache hierarchy: L1, L2, L3, RAM, disk
- [ ] Explain the kernel/user memory split and why kernel pages are mapped but protected
- [ ] Explain memory overcommit and the OOM killer
