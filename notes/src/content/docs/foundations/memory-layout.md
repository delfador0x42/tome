---
title: Memory Layout of a Program
description: Where your variables actually live and why it matters.
sidebar:
  order: 2
---

When your compiled program starts, the operating system doesn't just dump it into a flat blob of memory. It carves the process's virtual address space into five distinct regions, each with a specific purpose and specific rules.

Where you declare a variable determines which region it lives in. This isn't trivia. This is the difference between writing code and understanding what your code does to the machine.

## The five regions

```
High Addresses (0x7FFF...)
┌──────────────────────────┐
│         Stack            │  ← grows DOWNWARD
│           ↓              │
│                          │
│    (unmapped space)      │
│                          │
│           ↑              │
│          Heap            │  ← grows UPWARD
├──────────────────────────┤
│  Uninitialized Data      │
│       (.bss)             │
├──────────────────────────┤
│  Initialized Data        │
│       (.data)            │
├──────────────────────────┤
│     Text (.text)         │  ← your compiled code
└──────────────────────────┘
Low Addresses (0x0000...)
```

Stack grows down. Heap grows up. They grow toward each other. If they meet, you're out of memory.

## .text — your code as bytes

After compilation, your C code no longer exists. What exists is a sequence of machine instructions — binary opcodes — stored in the `.text` segment. This is what the CPU actually fetches and executes.

```c
int add(int a, int b) {
    return a + b;
}
```

After compilation, this becomes something like:

```
0x100003f60:  add  w0, w0, w1
0x100003f64:  ret
```

Those two instructions live in `.text`. The CPU's program counter walks through this region, fetching one instruction at a time.

:::caution
The `.text` segment is **read-only** at runtime. The CPU can execute these bytes but cannot write to them. This is enforced by the MMU's page permissions. If your program could modify its own code, an attacker who found a buffer overflow could inject instructions directly. Read-only `.text` is the first line of defense against code injection.
:::

## .data and .bss — global state

Two regions for global and static variables. The difference between them is whether the variable has an initial value.

### .data — initialized globals

```c
int counter = 42;           // .data — stored in the binary with value 42
static float pi = 3.14159;  // .data — same
char greeting[] = "hello";  // .data — the bytes h, e, l, l, o, \0
```

These values are baked into the binary file on disk. When the OS loads your program, it copies these bytes from the file into memory. The binary literally contains the number 42, the float 3.14159, and the string "hello".

### .bss — uninitialized and zero-initialized globals

```c
int total;                  // .bss — will be zero
static char buffer[4096];   // .bss — will be zero
int counts[1000] = {0};     // .bss — explicitly zero, same thing
```

:::tip
Why separate `.bss` from `.data`? Because `.bss` variables are all zero. The binary doesn't need to store thousands of zero bytes — it just records "allocate 4096 bytes of zeroed memory here." A 4KB buffer in `.bss` costs zero bytes in your binary file. The same buffer in `.data` (if initialized to non-zero values) would cost 4096 bytes on disk. This is why `.bss` exists: to save disk space.
:::

The name `.bss` comes from an old IBM assembler directive: "Block Started by Symbol." Nobody cares about the history. What matters: `.bss` = zero-initialized, not stored in the binary.

## The stack — automatic memory

The stack is the scratchpad for function execution. Every time you call a function, a new **stack frame** is pushed. Every time a function returns, its frame is popped. Variables declared inside a function live on the stack and die when the function returns.

### How a function call works

```c
int add(int a, int b) {
    int result = a + b;
    return result;
}

int main() {
    int x = 5;
    int y = add(x, 3);
    return 0;
}
```

When `main` calls `add(x, 3)`, the CPU:

1. Pushes the return address (where to continue after `add` finishes)
2. Pushes the saved frame pointer (so it can restore `main`'s frame)
3. Allocates space for `add`'s local variables
4. Jumps to `add`'s code

```
Stack during add() execution:

       ┌─────────────────────┐  ← Stack Pointer (SP)
       │ result = 8          │
       │ a = 5               │  add()'s frame
       │ b = 3               │
       ├─────────────────────┤
       │ return address       │  ← where to go when add() returns
       │ saved frame pointer  │  ← main's frame pointer, saved
       ├─────────────────────┤
       │ y = ? (not yet set) │
       │ x = 5               │  main()'s frame
       ├─────────────────────┤
       │ return address       │  ← where to go when main() returns
       │ ...                  │
       └─────────────────────┘
```

When `add` returns:
1. The return value (8) is placed in a register
2. The stack pointer moves back up, "freeing" `add`'s frame
3. Execution jumps to the saved return address (back into `main`)
4. `main` writes the return value into `y`

The frame is gone. The memory that held `result`, `a`, and `b` is abandoned. It still physically exists — but the stack pointer has moved past it, so it will be overwritten by the next function call.

### Why the stack is fast

Allocation is one instruction: subtract from the stack pointer. Deallocation is one instruction: add to the stack pointer. No searching for free blocks. No bookkeeping. No fragmentation. Just move a pointer.

```
Allocate 16 bytes:   SP = SP - 16     (one instruction)
Deallocate 16 bytes: SP = SP + 16     (one instruction)
```

### Why the stack has limits

The stack has a fixed maximum size (typically 8 MB on Linux, 512 KB on some embedded systems). If you recurse too deep or allocate too much on the stack, you hit the guard page and get a **stack overflow**.

```c
// This will stack overflow
void infinite() {
    char big[1024 * 1024];  // 1 MB per frame
    infinite();              // recurse forever
}
```

:::danger
Stack overflow is not just an inconvenience — it's a classic attack vector. If an attacker can write past the end of a stack buffer, they can overwrite the return address. When the function returns, it jumps to the attacker's chosen address. This is the foundation of buffer overflow exploits. See [Stack Overflow Attacks](/security/stack-overflow/).
:::

## The heap — manual memory

Sometimes you don't know how much memory you need at compile time. User input could be 10 bytes or 10 megabytes. A linked list could have 3 nodes or 3 million. The stack can't handle this — its allocations are fixed at compile time and freed in strict order.

The heap is the answer. You ask for memory at runtime, you get a pointer, and you're responsible for giving it back.

### malloc and free

```c
#include <stdlib.h>

// Allocate an array of n ints on the heap
int *scores = malloc(sizeof *scores * n);

// Use it
scores[0] = 100;
scores[1] = 95;

// Free it when done
free(scores);
scores = NULL;  // good practice: avoid dangling pointer
```

:::tip
The correct way to call malloc in C:
```c
int *p = malloc(sizeof *p * count);    // Good: type is locked to the variable
int *p = (int *)malloc(sizeof(int) * count);  // Bad: redundant cast, type repeated
```
The first form is better because if you change `p`'s type, `sizeof *p` automatically matches. The cast is unnecessary in C (it's required in C++, but C and C++ are different languages).
:::

### What malloc actually does

When you call `malloc(100)`, the C runtime:

1. Checks its internal free list for a block of at least 100 bytes
2. If found, marks it as used and returns a pointer to it
3. If not found, asks the kernel for more memory via `brk` or `mmap`
4. The kernel maps new virtual pages for the process
5. Returns a pointer to the start of the usable block

The heap allocator maintains metadata (block size, free/used status) alongside your data. This is why heap allocation is slower than stack — there's bookkeeping on every call.

### Heap bugs — the three killers

**Use-after-free** — You free memory, then keep using the pointer. The memory might be reallocated to something else. You're now reading or writing someone else's data.

```c
int *p = malloc(sizeof *p);
*p = 42;
free(p);
printf("%d\n", *p);  // undefined behavior — p points to freed memory
```

**Double free** — You free the same pointer twice. This corrupts the allocator's internal bookkeeping and can lead to exploitable conditions.

```c
free(p);
free(p);  // corrupts the free list — anything can happen
```

**Memory leak** — You allocate memory and never free it. For short-lived programs this doesn't matter (the OS reclaims everything on exit). For long-running programs (servers, daemons), leaked memory accumulates until you run out.

```c
void leak() {
    int *p = malloc(1024);
    // function returns without free(p)
    // 1024 bytes lost forever (until process exits)
}
```

## Stack vs heap

| Property | Stack | Heap |
|---|---|---|
| **Allocation speed** | One instruction (move SP) | Hundreds of instructions (search free list) |
| **Deallocation** | Automatic on function return | Manual (`free`) or garbage collector |
| **Size limit** | Fixed (8 MB typical) | Limited only by virtual address space |
| **Fragmentation** | None | Can fragment over time |
| **Lifetime** | Tied to function scope | Until you free it |
| **Thread safety** | Each thread gets its own stack | Shared — needs synchronization |
| **Use when** | Size known at compile time, short lifetime | Size unknown, outlives the function |

The rule is simple: use the stack by default. Use the heap when you must — when you don't know the size at compile time, or when the data needs to outlive the function that created it.

## Seeing it in memory

```c
#include <stdio.h>
#include <stdlib.h>

int global_init = 42;          // .data
int global_uninit;              // .bss

int main() {
    int stack_var = 10;         // stack
    int *heap_var = malloc(4);  // heap

    printf(".text  (code):  %p\n", (void *)main);
    printf(".data  (init):  %p\n", (void *)&global_init);
    printf(".bss   (zero):  %p\n", (void *)&global_uninit);
    printf("stack:          %p\n", (void *)&stack_var);
    printf("heap:           %p\n", (void *)heap_var);

    free(heap_var);
    return 0;
}
```

Compile and run this. You'll see the addresses cluster into groups — low addresses for `.text`, `.data`, `.bss`, higher addresses for heap, and the highest for stack. The gaps between them are unmapped memory — touching them causes a segfault.

## Experiment

```bash
# Compile the program above
cat > /tmp/layout.c << 'CEOF'
#include <stdio.h>
#include <stdlib.h>

int global_init = 42;
int global_uninit;

int main() {
    int stack_var = 10;
    int *heap_var = malloc(4);

    printf(".text  (code):  %p\n", (void *)main);
    printf(".data  (init):  %p\n", (void *)&global_init);
    printf(".bss   (zero):  %p\n", (void *)&global_uninit);
    printf("stack:          %p\n", (void *)&stack_var);
    printf("heap:           %p\n", (void *)heap_var);

    free(heap_var);
    return 0;
}
CEOF

gcc -o /tmp/layout /tmp/layout.c
/tmp/layout

# See the section sizes of the binary
size /tmp/layout

# See all section headers
# Linux:
objdump -h /tmp/layout
# macOS:
otool -l /tmp/layout | grep -A5 sectname

# See the full memory map of a process
# Linux:
cat /proc/self/maps
# macOS:
vmmap $$
```

:::tip
Run `size` on different binaries and compare. A binary with a large static array in `.bss` will show a big `.bss` but a small file on disk. Move that same array to `.data` (initialize it to non-zero values) and watch the file size grow while `size` output stays similar. That's `.bss` doing its job.
:::

## Connections

- [From Transistors to Programs](/foundations/hardware/) — How the CPU fetches and executes the bytes in `.text`
- [Virtual Memory](/systems/memory/) — These addresses are virtual. The kernel maps them to physical RAM.
- [Stack Overflow Attacks](/security/stack-overflow/) — What happens when the stack's boundaries are violated
- [Cache Hierarchy](/performance/cache-hierarchy/) — Stack locality is why stack access is faster than it looks
