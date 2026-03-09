# 07 -- Memory Management

How the kernel gives each process the illusion of its own flat address space, and what happens at the hardware level.

## Requirements for Memory Management (6.1a)

The memory management subsystem must solve:

1. **Isolation**: process A cannot read/write process B's memory (unless explicitly shared)
2. **Abstraction**: each process sees a contiguous address space starting at 0, regardless of physical layout
3. **Efficiency**: use physical RAM across all processes without waste
4. **Overcommit**: allow more virtual memory than physical RAM exists (swap + demand paging)

The mechanism: **virtual memory**. Every address your code uses is a virtual address. The MMU (Memory Management Unit), a hardware component on the CPU die, translates virtual addresses to physical addresses on every memory access.

```
Process view:     0x00000000_00000000 - 0x00007FFF_FFFFFFFF  (user space, 128TB)
                  0xFFFF8000_00000000 - 0xFFFFFFFF_FFFFFFFF  (kernel space, 128TB)

Physical RAM:     scattered 4KB frames, allocated on demand
```

The kernel maintains a **page table** per process. On context switch, the kernel loads a different page table base into the `CR3` register, instantly changing the entire address mapping.

## Paging on x86_64 (6.1b)

x86_64 uses 4-level page tables (5-level with LA57 extension). Virtual addresses are 48 bits (256 TB), split into:

```
Bits 47-39:  PML4 index    (9 bits, 512 entries)
Bits 38-30:  PDPT index    (9 bits, 512 entries)
Bits 29-21:  PD index      (9 bits, 512 entries)
Bits 20-12:  PT index      (9 bits, 512 entries)
Bits 11-0:   Page offset   (12 bits = 4096 byte pages)
```

Translation walk:
```
CR3 -> PML4 table [bits 47-39] -> PDPT table [bits 38-30] ->
PD table [bits 29-21] -> PT table [bits 20-12] -> physical frame + offset
```

Each table is a 4KB page containing 512 8-byte entries. Each entry holds:
- Physical address of the next table (or the final frame)
- Flags: Present, Read/Write, User/Supervisor, No-Execute (NX), Accessed, Dirty

If the Present bit is 0, the CPU raises a **page fault** (#PF). The kernel's fault handler decides:
- **Valid fault**: page is on swap or was never allocated (demand paging). Kernel loads/allocates the page, updates the PTE, resumes.
- **Invalid fault**: segmentation violation. Kernel sends SIGSEGV, process dies.

```c
// Trigger a page fault intentionally:
char *p = mmap(NULL, 4096, PROT_READ | PROT_WRITE,
               MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
// No physical page allocated yet
*p = 'A';  // page fault -> kernel allocates physical page -> resumes
```

Huge pages: 2MB (PD entry maps directly to frame) or 1GB (PDPT entry). Fewer TLB entries needed. Use for large allocations:

```c
void *p = mmap(NULL, 2 * 1024 * 1024, PROT_READ | PROT_WRITE,
               MAP_PRIVATE | MAP_ANONYMOUS | MAP_HUGETLB, -1, 0);
```

## TLB: Translation Lookaside Buffer (6.1c)

The 4-level page walk requires 4 memory accesses per translation. At 3GHz, that's ~50ns total --- unacceptable for every load/store.

The **TLB** is a cache of virtual-to-physical translations, built into the CPU. Typical size: 64-1536 entries (split into L1 dTLB, L1 iTLB, L2 sTLB).

```
TLB hit:   virtual -> physical in 1 cycle (~0.3ns)
TLB miss:  4 memory accesses for page walk (~50ns), then cached
```

TLB entries are per-process (tagged by PCID on modern Intel/AMD, or flushed on context switch). When the kernel changes page tables, it must invalidate affected TLB entries with `invlpg` or a full flush via CR3 reload.

Why huge pages help: one 2MB huge page replaces 512 regular TLB entries. Same coverage, 1 TLB slot instead of 512.

```bash
# Check TLB misses (perf counters)
perf stat -e dTLB-load-misses,dTLB-store-misses ./myprogram
```

## Swap Space (6.1d)

When physical RAM is full, the kernel evicts pages to disk (swap). The page table entry is updated: Present bit cleared, swap location stored in the remaining bits.

```bash
# Check swap usage
swapon --show
free -h
cat /proc/swaps

# Create and enable swap
dd if=/dev/zero of=/swapfile bs=1M count=1024
mkswap /swapfile
swapon /swapfile
```

The kernel uses page replacement algorithms (a variant of LRU via the "inactive list") to decide which pages to evict. Pages accessed recently stay in RAM. Pages on the inactive list get evicted first.

**Swappiness** (`/proc/sys/vm/swappiness`, 0-200): controls the kernel's preference for swapping anonymous pages vs dropping file cache pages. Default 60. Lower values prefer keeping anonymous pages in RAM.

Swap is slow. A swap-in is a disk read: ~100 microseconds for SSD, ~10 milliseconds for spinning disk. Compare to ~100 nanoseconds for a TLB miss page walk. Swap is a safety net, not a performance feature.

## Memory-Mapped Files (6.1e)

`mmap` maps a file into the process's virtual address space. Reads and writes to the mapped region go directly to the page cache --- the same cache the kernel uses for `read()`/`write()`.

```c
#include <sys/mman.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

int fd = open("data.bin", O_RDWR);
struct stat st;
fstat(fd, &st);

// Map entire file
void *map = mmap(NULL, st.st_size, PROT_READ | PROT_WRITE,
                 MAP_SHARED, fd, 0);
close(fd);  // fd not needed after mmap

// Access file contents directly as memory
char first_byte = ((char *)map)[0];
((char *)map)[0] = 'X';  // writes to page cache, eventually to disk

// Force write to disk
msync(map, st.st_size, MS_SYNC);

munmap(map, st.st_size);
```

Flags:
- `MAP_SHARED`: changes are visible to other mappings and written to the file
- `MAP_PRIVATE`: copy-on-write; changes are process-private, never written to file
- `MAP_ANONYMOUS`: no file backing; memory is zero-filled (used for heap/stack)

Why mmap over read/write:
- No copy: data goes from page cache to your virtual address space. `read()` copies from page cache to userspace buffer.
- Random access without seeking.
- Shared mappings for zero-copy IPC.

When NOT to use mmap:
- Small files with sequential access (`read` is fine)
- Files that might generate SIGBUS on truncation
- When you need precise error handling per-operation

## The Process Address Space

```bash
cat /proc/self/maps
```

```
Address range                   Perms  Mapping
555555554000-555555558000       r--p   /usr/bin/cat     # ELF headers, .rodata
555555558000-555555560000       r-xp   /usr/bin/cat     # .text
555555560000-555555563000       r--p   /usr/bin/cat     # .rodata continued
555555564000-555555565000       rw-p   /usr/bin/cat     # .data, .bss
555555565000-555555586000       rw-p   [heap]
7ffff7d00000-7ffff7f00000       r-xp   /lib/libc.so.6  # libc .text
...
7ffff7ffd000-7ffff7fff000       rw-p   [stack]          # main thread stack
ffffffffff600000-...           --xp   [vsyscall]       # fast syscalls
```

Every mapped region is a `vm_area_struct` in the kernel, organized in a maple tree (formerly red-black tree) for fast lookup. Page faults consult this structure to determine if an access is valid.

---

**You should now be able to:**

- [ ] Explain the 4-level page table walk on x86_64
- [ ] Describe what happens during a page fault (valid vs invalid)
- [ ] Explain the TLB's role and why huge pages reduce TLB pressure
- [ ] Configure and monitor swap space
- [ ] Use mmap for file I/O and explain why it avoids copies
- [ ] Distinguish MAP_SHARED from MAP_PRIVATE semantics
- [ ] Read /proc/PID/maps and identify each region's purpose
- [ ] Explain copy-on-write and demand paging
