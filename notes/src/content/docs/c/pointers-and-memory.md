---
title: Pointers and Memory
description: The single most important concept in C, explained so it sticks.
sidebar:
  order: 2
---

This is the topic where most people give up on C. They shouldn't. A pointer is a variable that stores a memory address. That's the entire concept. Everything else is consequences.

## What is a pointer?

A variable lives at a memory address and holds a value. A pointer is a variable that lives at a memory address and holds *another memory address* as its value.

```
Variable:   int x = 42;
Memory:     Address 0x1000 contains the bytes for 42

Pointer:    int *p = &x;
Memory:     Address 0x2000 contains the value 0x1000

p   holds  0x1000   (the address of x)
*p  gives  42       (the value AT that address)
&p  gives  0x2000   (the address of the pointer itself)
```

Three operations. That's all of pointer mechanics:

| Syntax | Name | Meaning |
|--------|------|---------|
| `&x` | address-of | "Where does x live?" |
| `*p` | dereference | "What's at the address p holds?" |
| `p + 1` | arithmetic | "Next element's address" |

```c
int x = 42;
int *p = &x;       // p points to x

printf("%p\n", p);  // 0x7fff5a3c (address of x)
printf("%d\n", *p); // 42 (value at that address)
printf("%p\n", &p); // 0x7fff5a30 (address of the pointer itself)

*p = 99;            // change x through the pointer
printf("%d\n", x);  // 99
```

:::note
A pointer on a 64-bit system is always 8 bytes, regardless of what it points to. `int *`, `char *`, `double *`, `struct Whatever *` — all 8 bytes. The type tells the compiler how many bytes to read/write when you dereference, and how far to move on pointer arithmetic.
:::

## Pointer arithmetic

When you add 1 to a pointer, you don't move 1 byte — you move forward by `sizeof(*p)` bytes. The pointer type determines the stride.

```c
int arr[] = {10, 20, 30, 40, 50};
int *p = arr;  // points to arr[0]

// Each step moves 4 bytes (sizeof(int))
printf("%d\n", *p);       // 10  (arr[0])
printf("%d\n", *(p + 1)); // 20  (arr[1])
printf("%d\n", *(p + 3)); // 40  (arr[3])
```

```
Memory layout (each int = 4 bytes):
Address:  0x1000  0x1004  0x1008  0x100C  0x1010
Value:      10      20      30      40      50
            p      p+1     p+2     p+3     p+4
```

This is why `arr[i]` is exactly `*(arr + i)`. They're the same operation. The bracket notation is syntactic sugar.

:::tip[Bizarre but true]
Since `arr[i]` is `*(arr + i)`, and addition is commutative, `i[arr]` also works. `3[arr]` gives you `arr[3]`. Don't ever write this in real code, but it proves that `[]` is just pointer arithmetic.
:::

## Arrays are pointers

An array name decays to a pointer to its first element in almost all contexts.

```c
int arr[6] = {11, 12, 13, 14, 15, 16};

// arr is a pointer to the first element
printf("%p\n", arr);     // address of arr[0]
printf("%p\n", &arr[0]); // same address

// These are identical
printf("%d\n", arr[3]);      // 14
printf("%d\n", *(arr + 3));  // 14
```

The memory is contiguous — one block of `6 * sizeof(int) = 24` bytes:

```
arr → [ 11 | 12 | 13 | 14 | 15 | 16 ]
       [0]  [1]  [2]  [3]  [4]  [5]
```

:::caution[Arrays and pointers are not identical]
`sizeof(arr)` gives the total array size (24 bytes). `sizeof(ptr)` gives pointer size (8 bytes). An array knows its full size; a pointer doesn't. Once you pass an array to a function, it decays to a pointer and the size information is lost — this is why C functions need a separate length parameter.
:::

### Strings are char arrays

A string in C is just a `char` array terminated by a null byte (`'\0'`).

```c
char name[] = "hello";
// Stored as: ['h', 'e', 'l', 'l', 'o', '\0']  — 6 bytes, not 5
```

Every string function (`strlen`, `strcpy`, `strcmp`) walks the array until it hits `'\0'`. If that null byte is missing, the function walks past the array into whatever memory comes next. This is the root cause of buffer overflows.

## Structs

A struct groups related data into a single type. The fields are laid out sequentially in memory.

```c
struct Point {
    int x;
    int y;
};

struct Point p1 = {10, 20};
printf("%d, %d\n", p1.x, p1.y);  // 10, 20
p1.x = 30;
```

### Pointers to structs — the arrow operator

When you have a pointer to a struct, use `->` instead of `.`:

```c
struct Point *ptr = &p1;

// These are equivalent:
(*ptr).x = 50;   // dereference, then access field
ptr->x = 50;     // arrow operator — shorthand
```

`->` exists because `(*ptr).field` is ugly and error-prone. You'll use `->` constantly.

### typedef

`typedef` creates an alias so you don't have to write `struct` every time:

```c
typedef struct {
    int x;
    int y;
} Point;

Point p3 = {10, 20};  // no 'struct' keyword needed
```

### Nested structs

```c
typedef struct {
    Point position;
    Point velocity;
    float mass;
} Particle;

Particle p = {{0, 0}, {1, 2}, 5.0f};
printf("x: %d, vx: %d\n", p.position.x, p.velocity.x);
```

## Dynamic allocation

Stack memory is automatic but limited and dies with the function. When you need memory that persists, or whose size you don't know at compile time, use the heap.

```c
#include <stdlib.h>

// malloc: allocate N bytes, contents uninitialized
int *arr = malloc(sizeof(int) * 100);

// calloc: allocate and zero-initialize
int *arr2 = calloc(100, sizeof(int));

// realloc: resize an existing allocation
arr = realloc(arr, sizeof(int) * 200);

// free: release memory back to the system
free(arr);
free(arr2);
```

:::tip[The sizeof pattern]
Always use `sizeof` on the variable, not the type:
```c
int *p = malloc(sizeof *p * count);  // Good — type locked to variable
int *p = malloc(sizeof(int) * count); // Works, but if you change p's type, this won't update
```
`sizeof` is an operator, not a function. The parentheses are only required when the argument is a type name.
:::

### The three deadly sins

```c
// 1. Memory leak — allocated but never freed
void leak() {
    int *p = malloc(1024);
    return;  // p is gone, memory still allocated
}

// 2. Double free — freeing the same memory twice
free(p);
free(p);  // undefined behavior, potential security vulnerability

// 3. Use-after-free — accessing memory after it's been freed
free(p);
printf("%d\n", *p);  // undefined behavior — memory may be reused
```

:::danger[Undefined behavior is not "it crashes"]
Undefined behavior means the compiler can do *anything*. Your program might crash, return garbage, appear to work correctly, or do something completely unrelated. The worst case is "appears to work" — because the bug hides until production.
:::

## Memory alignment

The compiler inserts padding bytes between struct fields to align them on natural boundaries. The CPU reads aligned data faster — and some architectures *require* it.

```c
struct Bad {
    char  a;    // 1 byte
                // 3 bytes padding
    int   b;    // 4 bytes
    char  c;    // 1 byte
                // 3 bytes padding
};  // Total: 12 bytes (not 6)

struct Better {
    int   b;    // 4 bytes
    char  a;    // 1 byte
    char  c;    // 1 byte
                // 2 bytes padding
};  // Total: 8 bytes
```

Rule of thumb: order fields from largest to smallest to minimize padding. Use `sizeof` to check — the result may surprise you.

```c
printf("Bad:    %zu bytes\n", sizeof(struct Bad));    // 12
printf("Better: %zu bytes\n", sizeof(struct Better)); // 8
```

## Experiment

Create a dynamic array of structs, observe the memory layout:

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

typedef struct {
    int32_t id;
    float x, y;
} Entity;

int main(void) {
    int count = 5;
    Entity *entities = malloc(sizeof(Entity) * count);
    if (!entities) {
        fprintf(stderr, "allocation failed\n");
        return 1;
    }

    for (int i = 0; i < count; i++) {
        entities[i] = (Entity){.id = i, .x = i * 1.5f, .y = i * 2.0f};
    }

    printf("sizeof(Entity) = %zu\n", sizeof(Entity));
    printf("total allocation = %zu bytes\n", sizeof(Entity) * count);
    printf("\n");

    for (int i = 0; i < count; i++) {
        printf("entities[%d] at %p: id=%d x=%.1f y=%.1f\n",
               i, (void *)&entities[i],
               entities[i].id, entities[i].x, entities[i].y);
    }

    printf("\nStride between elements: %ld bytes\n",
           (char *)&entities[1] - (char *)&entities[0]);

    free(entities);
    return 0;
}
```

Observe: the stride between elements equals `sizeof(Entity)`. The addresses are contiguous. The array is one block of memory. Pointer arithmetic works because the compiler knows the stride from the type.

## Endianness

x86 stores bytes in **little-endian** order: the least significant byte goes at the lowest address. This affects how multi-byte values appear in memory dumps.

```
int x = 0x0A0B0C0D;

Memory (little-endian, x86):
Address:  0x1000  0x1001  0x1002  0x1003
Value:    0x0D    0x0C    0x0B    0x0A
          LSB                     MSB

In GDB:
(gdb) x/xw &x        → 0x0a0b0c0d  (displayed as word, corrected)
(gdb) x/4xb &x       → 0x0d 0x0c 0x0b 0x0a  (raw bytes in memory)
```

Big-endian (network byte order, some ARM, PowerPC): MSB at lowest address — bytes stored in the order you'd write them. Network protocols use big-endian, which is why `htonl`/`ntohl` exist to convert between host and network byte order.

:::tip[When it matters]
Endianness matters when: reading binary files across platforms, network protocol parsing, shellcode (addresses must be in target endianness), and examining memory in a debugger. If you're only working with C types on one platform, the compiler handles it.
:::

## Connections

- **[C Fundamentals](/c/fundamentals/)** — types as byte widths is prerequisite to understanding pointer arithmetic
- **[Virtual Memory](/systems/memory/)** — the addresses pointers hold are virtual, not physical; the MMU translates them
- **[Stack Buffer Overflow](/security/stack-overflow/)** — what happens when you write past the end of an array on the stack
- **[Functions and Program Flow](/c/functions-and-flow/)** — pass-by-pointer is how C simulates pass-by-reference
