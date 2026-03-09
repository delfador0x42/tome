# Memory Management

## Virtual Address Space Layout

### x64 (Current canonical address space)
```
0x00000000'00000000 - 0x00007FFF'FFFFFFFF  User space (128 TB)
  0x00000000'00010000   Typical EXE base (with ASLR)
  0x00007FF?'????????   System DLLs (ntdll, kernel32)
  0x00000000'7FFE0000   SharedUserData (KUSER_SHARED_DATA)

0xFFFF8000'00000000 - 0xFFFFFFFF'FFFFFFFF  Kernel space (128 TB)
  Page tables, kernel, drivers, pool, etc.
```

### x86 (Legacy, 2GB/2GB default)
```
0x00000000 - 0x7FFFFFFF  User space (2 GB)
0x80000000 - 0xFFFFFFFF  Kernel space (2 GB)
```

KUSER_SHARED_DATA at `0x7FFE0000` is mapped read-only into every process.
Contains system time, tick count, OS version -- accessible without syscalls.
Exploit authors used it for ROP gadgets (always at known address), but Microsoft
has been randomizing/removing usable gadgets.

## Memory APIs

Windows has four tiers of memory management:

### VirtualAlloc / VirtualFree (lowest-level user API)
Direct page-level allocation. Maps to `NtAllocateVirtualMemory`.

```c
// Reserve 64KB of address space
LPVOID base = VirtualAlloc(NULL, 0x10000,
    MEM_RESERVE, PAGE_NOACCESS);

// Commit first 4KB (actually back with physical memory)
VirtualAlloc(base, 0x1000,
    MEM_COMMIT, PAGE_READWRITE);

// Use it, then release
VirtualFree(base, 0, MEM_RELEASE);  // releases entire reservation
```

### HeapAlloc / HeapFree (general-purpose allocator)
Built on top of VirtualAlloc. Manages sub-page allocations efficiently.

```c
HANDLE hHeap = GetProcessHeap();  // default process heap
LPVOID p = HeapAlloc(hHeap, HEAP_ZERO_MEMORY, 256);
HeapFree(hHeap, 0, p);
```

`malloc`/`free` in the CRT call HeapAlloc/HeapFree on the CRT heap.

### GlobalAlloc / LocalAlloc (legacy, avoid)
Win16 remnants. `GlobalAlloc` with `GMEM_MOVEABLE` returns a handle that
must be locked (`GlobalLock`) before use. Still used by clipboard APIs.
Internally calls HeapAlloc on the default heap.

## Reserve vs Commit

Windows separates address space reservation from physical memory commitment:

**Reserve** (`MEM_RESERVE`): claims virtual address range. No physical memory
or pagefile space used. Accessing reserved-but-not-committed memory = AV.

**Commit** (`MEM_COMMIT`): backs the address range with physical/pagefile.
Pages are demand-zero -- physical page allocated on first access.

**Reserve + Commit** (`MEM_RESERVE | MEM_COMMIT`): does both atomically.
This is what you usually want for simple allocations.

Reservation granularity: 64KB (address must be 64KB-aligned).
Commit granularity: 4KB (page-aligned).

## Private Heaps

The default process heap is shared by all code. For isolation or performance:

```c
HANDLE hPrivate = HeapCreate(
    0,          // flags (HEAP_NO_SERIALIZE for single-threaded)
    0x10000,    // initial size
    0           // max size (0 = growable)
);
LPVOID p = HeapAlloc(hPrivate, 0, 1024);
HeapFree(hPrivate, 0, p);
HeapDestroy(hPrivate);  // frees everything at once
```

Private heaps isolate allocations. `HeapDestroy` frees all memory without
individual `HeapFree` calls -- useful for arena-style allocation.

## Memory Protections

```c
VirtualAlloc(addr, size, MEM_COMMIT, PAGE_READWRITE);
// Later, make executable:
DWORD oldProtect;
VirtualProtect(addr, size, PAGE_EXECUTE_READ, &oldProtect);
```

| Constant | Hex | Permissions |
|----------|-----|-------------|
| `PAGE_NOACCESS` | 0x01 | None |
| `PAGE_READONLY` | 0x02 | R-- |
| `PAGE_READWRITE` | 0x04 | RW- |
| `PAGE_EXECUTE` | 0x10 | --X |
| `PAGE_EXECUTE_READ` | 0x20 | R-X |
| `PAGE_EXECUTE_READWRITE` | 0x40 | RWX |
| `PAGE_GUARD` | 0x100 | Guard page (one-shot exception) |

`PAGE_EXECUTE_READWRITE` (RWX) is a red flag for defenders. Modern implants
allocate RW, write shellcode, then `VirtualProtect` to RX.

`PAGE_GUARD` raises `STATUS_GUARD_PAGE_VIOLATION` on first access, then
removes itself. Used for stack growth detection and lazy initialization.

## Remote Memory Operations

For injection into other processes:
```c
HANDLE hProc = OpenProcess(PROCESS_VM_OPERATION | PROCESS_VM_WRITE, FALSE, pid);
LPVOID remote = VirtualAllocEx(hProc, NULL, size,
    MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
WriteProcessMemory(hProc, remote, data, size, NULL);

DWORD old;
VirtualProtectEx(hProc, remote, size, PAGE_EXECUTE_READ, &old);
```

`VirtualAllocEx` / `VirtualProtectEx` / `WriteProcessMemory` / `ReadProcessMemory`
are the remote equivalents. They require appropriate handle access rights.

## NT Heap (Legacy Heap)

The original Windows heap manager. All allocations go through `RtlAllocateHeap`.

Structure: segments of committed memory, divided into chunks. Each chunk has
an 8-byte header on x86 (16-byte on x64):

```c
typedef struct _HEAP_ENTRY {
    USHORT Size;            // in allocation granularity units
    UCHAR  Flags;           // BUSY, EXTRA_PRESENT, FILL_PATTERN, etc.
    UCHAR  SmallTagIndex;   // heap cookie-based tag
    USHORT PreviousSize;    // size of previous chunk
    UCHAR  SegmentOffset;
    UCHAR  UnusedBytes;
} HEAP_ENTRY;
```

Heap entries are XOR-encoded with a per-heap cookie since Vista. This killed
classic heap metadata corruption attacks (unlink, lookaside overwrites).

Free chunks are organized in 128 free lists (bins by size). Coalescing merges
adjacent free chunks.

## Low Fragmentation Heap (LFH)

Enabled automatically when a size class sees 17+ consecutive allocations.
LFH replaces free-list allocation with bucket-based allocation:

- 128 size buckets (8, 16, 24, ..., 16384 bytes)
- Each bucket has subsegments with pre-allocated fixed-size blocks
- Allocation = grab next free block from bitmap (no list manipulation)
- Randomized block selection within subsegment (since Windows 8)

LFH's randomized allocation order makes heap grooming harder -- you can't
predict which slot an allocation will fill. But the entropy is limited
(bounded by subsegment size), so statistical approaches still work.

## Segment Heap

Default heap on Windows 10 for system processes (UWP, services). Opt-in for
Win32 via Image File Execution Options.

Architecture:
- **Variable-size allocations** (< 128KB): segment-based, with different size
  classes and allocation strategies than LFH
- **LFH integration**: still uses LFH for small hot allocations
- **Large blocks**: `VirtualAlloc`-based for big allocations
- **Backend**: direct page management

Segment Heap has better metadata integrity checks, guard pages between segments,
and less predictable layout. Makes exploitation harder than NT Heap + LFH.

Key structures: `_SEGMENT_HEAP`, `_HEAP_VS_CONTEXT` (variable size),
`_HEAP_LFH_CONTEXT`, `_HEAP_LARGE_ALLOC_DATA`.

## Practical: Scanning Process Memory

```c
MEMORY_BASIC_INFORMATION mbi;
LPVOID addr = 0;
while (VirtualQuery(addr, &mbi, sizeof(mbi))) {
    if (mbi.State == MEM_COMMIT) {
        printf("%p: %8zuKB  Protect=%04X  Type=%s\n",
            mbi.BaseAddress, mbi.RegionSize / 1024,
            mbi.Protect,
            mbi.Type == MEM_IMAGE ? "Image" :
            mbi.Type == MEM_MAPPED ? "Mapped" : "Private");
    }
    addr = (LPBYTE)mbi.BaseAddress + mbi.RegionSize;
}
```

This enumerates all committed memory regions -- finding RWX pages, private
executable memory (shellcode), and mapped files. Defensive and offensive uses.
