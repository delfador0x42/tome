# 10 — Dynamic Memory: malloc, free, and Valgrind

Every program gets a virtual address space. It's divided into regions with different purposes. Understanding this layout is fundamental to everything that follows — exploits, OS internals, debugging.

## The Memory Map of a Process

```
High addresses
┌──────────────────────┐
│       Stack          │  ← grows downward
│   (local variables,  │
│    return addresses)  │
├──────────────────────┤
│         ↓            │
│    (free space)      │
│         ↑            │
├──────────────────────┤
│       Heap           │  ← grows upward
│  (malloc'd memory)   │
├──────────────────────┤
│       BSS            │  ← uninitialized globals (zeroed)
├──────────────────────┤
│       Data           │  ← initialized globals
├──────────────────────┤
│       Text           │  ← machine code (read-only, executable)
└──────────────────────┘
Low addresses
```

**Text** — your compiled code. Read-only and executable. `int main(void) { ... }` lives here as machine instructions.

**Data** — initialized global and static variables. `int g = 42;` lives here.

**BSS** — uninitialized globals and statics. `int g;` at file scope lives here. Zeroed at startup. Named from "Block Started by Symbol."

**Heap** — dynamically allocated memory. `malloc()` returns addresses here. Grows upward.

**Stack** — function call frames. Local variables, arguments, return addresses. Grows downward. Each function call pushes a frame; each return pops one.

## Stack vs Heap

| Property      | Stack                  | Heap                    |
|---------------|------------------------|-------------------------|
| Allocation    | Automatic (enter scope)| Manual (malloc/free)    |
| Deallocation  | Automatic (leave scope)| Manual (free)           |
| Speed         | ~1 nanosecond          | ~100 nanoseconds        |
| Size          | Small (default 1-8 MB) | Large (limited by RAM)  |
| Fragmentation | None                   | Yes                     |
| Thread safety | Each thread has its own| Shared (needs locking)  |

Stack allocation is just moving the stack pointer. One instruction. Heap allocation involves searching free lists, potentially calling the kernel for more memory.

## Automatic Allocation (Stack)

```c
void func(void) {
    int x = 42;          /* on the stack — automatic */
    char buf[256];        /* on the stack — automatic */
}
/* x and buf are gone when func returns */
/* their memory is reclaimed instantly */
```

Never return a pointer to a local variable — the memory is gone after the function returns:

```c
/* BUG: dangling pointer */
int *bad(void) {
    int x = 42;
    return &x;  /* x is destroyed when bad() returns */
}
```

## Dynamic Allocation (Heap)

```c
#include <stdlib.h>

/* malloc: allocate N bytes, uninitialized */
int *arr = malloc(10 * sizeof(int));
if (arr == NULL) {
    perror("malloc");
    return 1;
}

/* calloc: allocate N elements of size S, zero-initialized */
int *zeros = calloc(10, sizeof(int));

/* realloc: resize an existing allocation */
int *bigger = realloc(arr, 20 * sizeof(int));
if (bigger == NULL) {
    /* arr is still valid — don't lose it */
    free(arr);
    return 1;
}
arr = bigger;  /* may have moved to a new address */

/* free: release memory back to the heap */
free(arr);
arr = NULL;    /* prevent use-after-free */
free(zeros);
zeros = NULL;
```

## Error Checking Allocations

`malloc`, `calloc`, and `realloc` return NULL on failure. **Always check.**

```c
void *safe_malloc(size_t size) {
    void *ptr = malloc(size);
    if (ptr == NULL) {
        fprintf(stderr, "malloc(%zu) failed\n", size);
        exit(EXIT_FAILURE);
    }
    return ptr;
}
```

Common allocation patterns:

```c
/* allocate a struct */
typedef struct {
    int id;
    char name[64];
} Record;

Record *r = malloc(sizeof(Record));  /* not sizeof(Record *) */

/* allocate an array of structs */
Record *records = calloc(100, sizeof(Record));

/* allocate a string copy */
char *dup = malloc(strlen(original) + 1);  /* +1 for null terminator */
strcpy(dup, original);
```

**Common bugs:**
- `malloc(sizeof(Record *))` — allocates 8 bytes (pointer size) instead of the struct size. Use `malloc(sizeof(*ptr))` to always get the right size.
- Forgetting `+1` for the null terminator when allocating strings.
- Using `realloc` and losing the original pointer on failure.

## Memory Leaks

A memory leak happens when you lose all pointers to an allocation without freeing it. The memory is still allocated but can never be reclaimed.

```c
/* leak: overwrite the only pointer without freeing */
char *p = malloc(100);
p = malloc(200);    /* the first 100 bytes are leaked */

/* leak: function returns without freeing */
void leaky(void) {
    char *buf = malloc(1024);
    if (some_error)
        return;    /* buf is leaked */
    free(buf);
}
```

## Ownership and Discipline

Every allocation needs exactly one owner responsible for freeing it. Rules:

1. **Same scope**: allocate and free in the same function when possible.
2. **Transfer ownership explicitly**: document who frees what.
3. **Set pointers to NULL after free**: prevents use-after-free.
4. **Never free twice**: double-free corrupts the heap allocator.
5. **Never use after free**: use-after-free reads garbage or crashes.

```c
/* cleanup pattern */
int process(const char *path) {
    int ret = -1;
    char *buf = NULL;
    FILE *f = NULL;

    f = fopen(path, "r");
    if (!f) goto cleanup;

    buf = malloc(4096);
    if (!buf) goto cleanup;

    /* ... do work ... */
    ret = 0;

cleanup:
    free(buf);    /* free(NULL) is safe — does nothing */
    if (f) fclose(f);
    return ret;
}
```

## Valgrind: Finding Memory Errors

Valgrind runs your program in an instrumented environment that tracks every byte of memory.

```
gcc -g -O0 -o prog prog.c
valgrind --leak-check=full ./prog
```

What Valgrind catches:
- **Memory leaks**: allocated but never freed
- **Use-after-free**: accessing freed memory
- **Double-free**: freeing the same memory twice
- **Invalid reads/writes**: buffer overflows, out-of-bounds access
- **Uninitialized memory use**: reading memory that was never written

```
==12345== 100 bytes in 1 blocks are definitely lost in loss record 1 of 1
==12345==    at 0x4C2AB80: malloc (vg_replace_malloc.c:299)
==12345==    by 0x400544: leaky (prog.c:10)
==12345==    by 0x400580: main (prog.c:15)
```

This tells you: 100 bytes were allocated at line 10 of prog.c and never freed. Fix: add `free()` before the pointer goes out of scope.

A clean Valgrind report looks like:

```
==12345== All heap blocks were freed -- no leaks are possible
==12345== ERROR SUMMARY: 0 errors from 0 contexts
```

Run every C program through Valgrind during development. No exceptions.

## Identifying and Fixing Memory Leaks

Strategy:

1. Run with `valgrind --leak-check=full --show-leak-kinds=all`
2. Read the stack traces — they show exactly where the leaked memory was allocated
3. Trace the code path to find where the pointer is lost
4. Add the missing `free()` or fix the logic that drops the pointer

```c
/* before: leaks on error path */
char *data = malloc(len);
if (parse(data) < 0)
    return -1;         /* leak */
free(data);
return 0;

/* after: cleanup on all paths */
char *data = malloc(len);
if (parse(data) < 0) {
    free(data);
    return -1;
}
free(data);
return 0;
```

## You should now be able to:

- [ ] Draw the memory map of a process and name each region's purpose
- [ ] Explain the difference between stack and heap allocation
- [ ] Use malloc, calloc, realloc, and free correctly
- [ ] Always check malloc/calloc/realloc return values for NULL
- [ ] Avoid dangling pointers, double-free, and use-after-free
- [ ] Set freed pointers to NULL
- [ ] Run Valgrind and interpret its output
- [ ] Find and fix memory leaks using Valgrind stack traces
- [ ] Use the goto-cleanup pattern for functions with multiple allocations
