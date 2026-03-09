# The Memory Map of a Process

## What You See When a Program Runs

Every process on Linux gets its own virtual address space. The kernel lies to each process: "you have all of memory to yourself." The lie is maintained by the MMU translating virtual addresses to physical RAM. But the layout of that virtual space is not random. It follows a rigid structure, and understanding it is prerequisite to understanding every data structure that follows.

## The Layout

From lowest address to highest on a 64-bit Linux system:

```
0x0000000000000000  ┌──────────────────────┐
                    │    Unmapped (NULL)    │  Dereferencing NULL segfaults
                    ├──────────────────────┤
    ~0x00400000     │       .text          │  Your compiled code (read+execute)
                    ├──────────────────────┤
                    │       .rodata        │  String literals, const globals
                    ├──────────────────────┤
                    │       .data          │  Initialized globals/statics
                    ├──────────────────────┤
                    │       .bss           │  Uninitialized globals/statics (zeroed)
                    ├──────────────────────┤
                    │                      │
                    │       Heap ──▼       │  malloc() grows downward in this diagram
                    │                      │  (actually grows toward higher addresses)
                    │                      │
                    │   (unmapped gap)     │
                    │                      │
                    │       Stack ──▲      │  Function calls grow toward lower addresses
                    │                      │
                    ├──────────────────────┤
    0x7fff...       │  Kernel space        │  Off-limits. Syscall to enter.
0x7fffffffffff      └──────────────────────┘
```

The heap grows up (toward higher addresses). The stack grows down (toward lower addresses). They grow toward each other. In 64-bit systems the gap is so large they will never collide in practice, but on 32-bit systems with 3GB user space, it was a real concern.

## Seeing It Live: /proc/self/maps

```c
/* memory_map.c - print your own process memory layout */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int global_init = 42;           /* .data segment */
int global_uninit;              /* .bss segment */
const char *ro_string = "read-only";  /* pointer in .data, string in .rodata */

void print_maps(void) {
    FILE *f = fopen("/proc/self/maps", "r");
    if (!f) { perror("fopen"); return; }
    char line[256];
    while (fgets(line, sizeof(line), f))
        fputs(line, stdout);
    fclose(f);
}

int main(void) {
    int stack_var = 99;
    int *heap_var = malloc(sizeof(int));
    *heap_var = 77;

    printf("Segment locations:\n");
    printf("  main()       (text):   %p\n", (void *)main);
    printf("  ro_string    (rodata): %p\n", (void *)ro_string);
    printf("  global_init  (data):   %p\n", (void *)&global_init);
    printf("  global_uninit(bss):    %p\n", (void *)&global_uninit);
    printf("  heap_var     (heap):   %p\n", (void *)heap_var);
    printf("  stack_var    (stack):  %p\n", (void *)&stack_var);
    printf("\n--- /proc/self/maps ---\n");
    print_maps();

    free(heap_var);
    return 0;
}
```

Compile and run: `gcc -o memory_map memory_map.c && ./memory_map`. Compare the printed addresses against the memory map ranges. You will see each address falls exactly into the expected segment.

## The Three Allocation Strategies

### Static Allocation: .data and .bss

Variables with known lifetime (the entire program) live here. The compiler places them at fixed addresses decided at link time.

```c
int counter = 0;           /* .data - initialized, takes space in binary */
static int cache[1024];    /* .bss  - uninitialized, zeroed at load time */
```

`.data` stores values in the binary file itself. `.bss` just records the size needed --- the kernel zeros that memory when the process starts. A 1MB uninitialized array costs zero bytes in your binary.

### Automatic Allocation: The Stack

Local variables live on the stack. Allocation is a single instruction: the compiler subtracts from the stack pointer. Deallocation is adding it back. No bookkeeping, no fragmentation, no syscalls.

```c
void process(int n) {
    char buffer[256];    /* rsp -= 256 (approximately) */
    int result;          /* rsp -= 4 (or absorbed into same frame) */
    /* ... */
}   /* function returns, rsp restored. buffer and result are gone. */
```

The stack is fast because it is LIFO --- **Last In, First Out**. The most recently allocated frame is always the next one freed. No searching for free blocks. No metadata. Just move a pointer.

**LIFO**: imagine a stack of plates. You can only take the top plate off. The last plate placed is the first removed. Every function call pushes a frame; every return pops it.

### Dynamic Allocation: The Heap

When you need memory that outlives the current function, or whose size is unknown at compile time, you use the heap.

```c
int *data = malloc(n * sizeof(int));   /* request n ints from heap */
/* ... use data across function calls ... */
free(data);                            /* return memory to heap */
```

`malloc` manages a pool of memory obtained from the kernel via `brk()` or `mmap()`. It maintains metadata (block sizes, free lists) to track what is allocated and what is available. This bookkeeping is why `malloc` is slower than stack allocation --- it must search for a suitable free block, possibly split it, and update its internal structures.

## Stack Frames: What Happens During a Call

When a function is called, the CPU (on x86-64, System V ABI):

1. Pushes arguments that do not fit in registers onto the stack
2. Executes `call`, which pushes the return address onto the stack
3. The callee pushes the old base pointer (`rbp`) and sets `rbp = rsp`
4. The callee subtracts from `rsp` to make room for local variables

```
High addresses
┌─────────────────────┐
│  main()'s locals    │  ← main's stack frame
│  saved rbp          │
│  return addr to OS  │
├─────────────────────┤
│  arg to foo()       │
│  return addr (main) │  ← pushed by 'call foo'
│  saved rbp (main)   │  ← pushed by foo's prologue
│  foo()'s locals     │  ← foo's stack frame
│  buffer[64]         │
├─────────────────────┤
│  return addr (foo)  │  ← pushed by 'call bar'
│  saved rbp (foo)    │  ← pushed by bar's prologue
│  bar()'s locals     │  ← bar's stack frame  (rsp points here)
└─────────────────────┘
Low addresses
```

When `bar` returns, `rsp` moves back up. When `foo` returns, `rsp` moves further up. The stack unwinds in exact reverse order of the calls. LIFO.

```c
/* Demonstrate stack frame addresses */
#include <stdio.h>

void bar(void) {
    int z = 3;
    printf("  bar:  &z = %p\n", (void *)&z);
}

void foo(void) {
    int y = 2;
    printf("  foo:  &y = %p\n", (void *)&y);
    bar();
}

int main(void) {
    int x = 1;
    printf("  main: &x = %p\n", (void *)&x);
    foo();
    return 0;
}
```

Run this. The addresses decrease with each deeper call --- the stack grows downward.

## FIFO vs LIFO

These two orderings appear everywhere in data structures:

**LIFO** --- Last In, First Out. The stack. A pile of papers. Most recent item is accessed first. Use cases: function call tracking, undo operations, expression parsing.

**FIFO** --- First In, First Out. A queue. A line at a counter. First item in is the first item out. Use cases: task scheduling, buffered I/O, BFS graph traversal.

```
LIFO (Stack):           FIFO (Queue):
  push A, B, C           enqueue A, B, C
  pop -> C               dequeue -> A
  pop -> B               dequeue -> B
  pop -> A               dequeue -> C
```

The stack data structure (Phase 3, File 3) enforces LIFO. The queue data structure enforces FIFO. Both are built from the same underlying linked list --- the only difference is where you insert and where you remove.

## Heap vs Stack: The Tradeoffs

| Property       | Stack                    | Heap                        |
|----------------|--------------------------|-----------------------------|
| Speed          | 1 instruction (rsp sub)  | Function call + search      |
| Lifetime       | Current scope only       | Until you free it           |
| Size           | Limited (~8MB default)   | Limited by virtual memory   |
| Fragmentation  | None                     | Yes, over time              |
| Thread safety  | Each thread has its own  | Shared, needs synchronization |
| Overflow risk  | Stack overflow           | Memory exhaustion, leaks    |

Check your default stack size: `ulimit -s` (usually 8192 KB on Linux).

## Why This Matters for Data Structures

Every data structure in this phase lives somewhere in this memory map:

- **Linked list nodes**: heap-allocated, scattered across heap addresses
- **Stack (the data structure)**: heap-allocated nodes, LIFO access pattern
- **Queue**: heap-allocated nodes, FIFO access pattern
- **Hash table**: heap-allocated bucket array + heap-allocated chain nodes
- **Binary tree**: heap-allocated nodes with left/right pointers
- **Graph**: heap-allocated adjacency structures

The node metadata (next pointers, keys, values) is the overhead you pay for dynamic structures. An array on the stack has zero overhead but fixed size. A linked list on the heap has pointer overhead but arbitrary size. Every data structure is a tradeoff between these constraints.

Understanding where your data lives --- and what happens to that memory when functions return, when `free` is called, when the process exits --- is the foundation for everything that follows.

---

**You should now be able to:**

- [ ] Draw the memory layout of a Linux process from memory: text, rodata, data, bss, heap, stack, kernel
- [ ] Explain the difference between static, automatic, and dynamic allocation
- [ ] State which segment each variable type lives in (global init, global uninit, local, malloc'd)
- [ ] Explain why stack allocation is faster than heap allocation
- [ ] Describe what happens to the stack during a function call and return
- [ ] Define LIFO and FIFO and give a real-world example of each
- [ ] Use /proc/self/maps to verify segment addresses of a running program
- [ ] State the default stack size on Linux and how to check it
