---
title: C Fundamentals
description: The language the machine speaks, one step removed.
sidebar:
  order: 1
---

C is not a "beginner language." It's the language your operating system is written in. It's the language that lets you see what the machine is actually doing. Every pointer is a memory address. Every type is a number of bytes. There's no garbage collector, no runtime, no magic.

That's the point.

## Why C

Every abstraction you'll ever use — Python objects, JavaScript closures, Rust's borrow checker — compiles down to something C could express directly. Learning C doesn't teach you "a programming language." It teaches you what programming languages *are*.

```
Your code  →  C-level concepts  →  Assembly  →  Machine code  →  Transistors
```

You're learning the layer just above the metal.

:::note
C was created in 1972 by Dennis Ritchie to rewrite Unix. It's 50+ years old and still the lingua franca of systems programming. The Linux kernel, macOS kernel (XNU), Windows kernel, PostgreSQL, SQLite, Python's interpreter, Ruby's interpreter — all C.
:::

## main()

Every C program starts at `main()`. The operating system calls it — it's the entry point.

```c
#include <stdio.h>

int main(int argc, char *argv[]) {
    printf("arguments: %d\n", argc);
    for (int i = 0; i < argc; i++) {
        printf("  argv[%d] = %s\n", i, argv[i]);
    }
    return 0;  // 0 = success, anything else = error
}
```

- `argc` — argument count (always at least 1, the program name)
- `argv` — argument vector, an array of strings
- Return value goes back to the OS (`echo $?` in the shell)

`#include <stdio.h>` pastes the standard I/O header into your file. Without it, the compiler doesn't know what `printf` is.

## Data types — what they really are

A type in C is a byte width. That's it. `int` means "give me 4 bytes." The CPU interprets those bytes based on the instruction — signed vs unsigned, integer vs float.

| Type | Bytes | Range (signed) | What it is |
|------|-------|----------------|------------|
| `char` | 1 | -128 to 127 | A single byte. Used for characters AND small numbers. |
| `short` | 2 | -32,768 to 32,767 | Rarely used directly. |
| `int` | 4 | -2B to 2B | The workhorse integer. |
| `long` | 8* | huge | Pointer-sized on 64-bit. |
| `float` | 4 | ~7 decimal digits | Single precision IEEE 754. |
| `double` | 8 | ~15 decimal digits | Double precision. Default for floating point. |

*`long` is 4 bytes on 32-bit systems and Windows 64-bit. This inconsistency is real and matters.

:::caution[The portability problem]
`int` is "at least 16 bits." On most modern platforms it's 32, but the C standard doesn't guarantee it. This is why `stdint.h` exists.
:::

### Fixed-width types (stdint.h)

When you need *exactly* N bits, use these:

```c
#include <stdint.h>

int8_t   byte_val  = -1;    // exactly 8 bits, signed
uint8_t  ubyte_val = 255;   // exactly 8 bits, unsigned
int16_t  short_val = -1000;
uint16_t ushort_val = 60000;
int32_t  int_val   = -1;
uint32_t uint_val  = 0xDEADBEEF;
int64_t  long_val  = -1;
uint64_t ulong_val = 0xFFFFFFFFFFFFFFFF;
```

Use these in any code that needs to be portable or interacts with hardware/network protocols. `uint32_t` means "32 unsigned bits" on every platform, always.

## Operators

### Arithmetic

```c
int a = 17, b = 5;
a + b   // 22
a - b   // 12
a * b   // 85
a / b   // 3   (integer division — truncates, doesn't round)
a % b   // 2   (modulo — the remainder)
```

:::tip[Integer division truncates]
`17 / 5` is `3`, not `3.4`. If you want the real answer: `17.0 / 5.0` gives `3.4`. Mixing types: `17.0 / 5` also gives `3.4` because the int gets promoted to double.
:::

### Pre-increment vs post-increment

This trips people up. Understand it once:

```c
int x = 5;
int a = ++x;  // x becomes 6 FIRST, then a = 6
// x = 6, a = 6

int y = 5;
int b = y++;  // b = 5 FIRST, then y becomes 6
// y = 6, b = 5
```

`++x` — increment, then use the value.
`x++` — use the value, then increment.

In a standalone statement (`i++;`), it doesn't matter. In an expression, it changes the result.

### Comparison and logical

```c
a == b   // equal
a != b   // not equal
a > b    // greater than
a < b    // less than
a >= b   // greater or equal
a <= b   // less or equal

a && b   // logical AND (short-circuits)
a || b   // logical OR  (short-circuits)
!a       // logical NOT
```

Short-circuit evaluation: in `a && b`, if `a` is false, `b` is never evaluated. This is not just an optimization — it's a feature you rely on: `if (ptr != NULL && ptr->value > 0)` is safe because `ptr->value` is never reached if `ptr` is NULL.

### Bitwise (brief)

```c
a & b    // AND  — both bits must be 1
a | b    // OR   — either bit can be 1
a ^ b    // XOR  — exactly one bit must be 1
~a       // NOT  — flip all bits
a << n   // left shift  — multiply by 2^n
a >> n   // right shift — divide by 2^n
```

You'll use these constantly when working with hardware registers, network protocols, and flags.

## Control flow

### if / else

```c
if (x > 0) {
    printf("positive\n");
} else if (x == 0) {
    printf("zero\n");
} else {
    printf("negative\n");
}
```

### for

```c
for (int i = 0; i < 10; i++) {
    printf("%d ", i);
}
// 0 1 2 3 4 5 6 7 8 9
```

The three parts: `init; condition; update`. All optional. `for (;;)` is an infinite loop.

### while and do-while

```c
int n = 10;
while (n > 0) {
    printf("%d ", n);
    n--;
}

// do-while: body runs at least once
do {
    char c = getchar();
} while (c != '\n');
```

### switch

```c
switch (opcode) {
    case 0x01: add(); break;
    case 0x02: sub(); break;
    case 0x03: mul(); break;
    default:   error("unknown opcode"); break;
}
```

:::danger[Fallthrough is silent]
If you forget `break`, execution falls through to the next case. This is intentional in C's design but is the source of countless bugs. Some compilers warn about it; always use `break` unless you explicitly want fallthrough.
:::

### goto

`goto` exists. It's useful for one pattern — error cleanup with a single exit point:

```c
int process_file(const char *path) {
    FILE *f = fopen(path, "r");
    if (!f) goto fail;

    char *buf = malloc(1024);
    if (!buf) goto close_file;

    // ... do work ...

    free(buf);
close_file:
    fclose(f);
    return 0;

fail:
    return -1;
}
```

This is the pattern the Linux kernel uses extensively. It's cleaner than deeply nested if/else for cleanup sequences.

## Experiment

Write a program that takes an integer from the command line and prints its binary representation:

```c
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

int main(int argc, char *argv[]) {
    if (argc != 2) {
        fprintf(stderr, "usage: %s <integer>\n", argv[0]);
        return 1;
    }

    int32_t num = atoi(argv[1]);
    printf("decimal: %d\n", num);
    printf("hex:     0x%08X\n", num);
    printf("binary:  ");

    for (int i = 31; i >= 0; i--) {
        printf("%d", (num >> i) & 1);
        if (i % 8 == 0) printf(" ");
    }
    printf("\n");

    return 0;
}
```

Compile and run: `gcc -o bits bits.c && ./bits 42`

This exercises: argc/argv, types, bitwise shift, bitwise AND, loops, printf formatting.

Try negative numbers. See how two's complement represents them. Try `./bits -1` — all ones.

## `size_t` — the portable size type

Why not just use `unsigned int` for sizes? Portability. On an I16LP32 processor (16-bit int, 32-bit pointers), `unsigned int` maxes out at 65,535 — you can't represent the size of a large array. Use `unsigned long` instead? That works everywhere but is unnecessarily slow on platforms where `unsigned int` suffices.

`size_t` solves both: it's a typedef that maps to the unsigned integer type matching the platform's pointer size. 32-bit system → 32-bit `size_t`. 64-bit → 64-bit. It's the return type of `sizeof` and the type used by `memcpy`, `strlen`, and every standard library function that deals with sizes.

```c
void *memcpy(void *s1, void const *s2, size_t n);  // correct
void *memcpy(void *s1, void const *s2, unsigned int n);  // breaks on 64-bit
```

Always use `size_t` for array indices, loop counters over arrays, and anything representing a count or size.

## `sizeof` vs `strlen`

`sizeof` is a **compile-time operator** (not a function) that returns the size in bytes including the null terminator. `strlen` is a **runtime function** that counts characters until it hits `\0`.

```c
char str[] = "November";
sizeof(str);   // 9 — includes the '\0'
strlen(str);   // 8 — does not include '\0'
```

This distinction matters when allocating: `malloc(strlen(src) + 1)` — the +1 is for the null terminator.

## Connections

- **[Pointers and Memory](/c/pointers-and-memory/)** — every variable lives at a memory address; pointers let you work with those addresses directly
- **[Functions and Program Flow](/c/functions-and-flow/)** — how function calls actually work on the stack
- **[The Compilation Pipeline](/c/compilation/)** — what happens between your `.c` file and the running binary
- **[Virtual Memory](/systems/memory/)** — the address space your C program thinks it has
