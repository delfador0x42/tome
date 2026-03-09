# 02 — Types, Variables, and the Memory They Occupy

Every variable is a named region of memory. The type tells the compiler how many bytes to allocate and how to interpret the bits.

## Fundamental Types

```c
#include <stdio.h>

int main(void) {
    char c           = 'A';     /* at least 8 bits  */
    short s          = -1000;   /* at least 16 bits  */
    int i            = -70000;  /* at least 16 bits, usually 32 */
    long l           = -1L;     /* at least 32 bits  */
    long long ll     = -1LL;    /* at least 64 bits  */

    unsigned char uc       = 255;
    unsigned short us      = 65535;
    unsigned int ui        = 4000000000U;
    unsigned long ul       = 0UL;
    unsigned long long ull = 0ULL;

    float f          = 3.14f;   /* 32-bit IEEE 754 */
    double d         = 3.14;    /* 64-bit IEEE 754 */
    long double ld   = 3.14L;   /* 80-bit or 128-bit, platform-dependent */

    printf("char:        %zu bytes\n", sizeof(c));
    printf("short:       %zu bytes\n", sizeof(s));
    printf("int:         %zu bytes\n", sizeof(i));
    printf("long:        %zu bytes\n", sizeof(l));
    printf("long long:   %zu bytes\n", sizeof(ll));
    printf("float:       %zu bytes\n", sizeof(f));
    printf("double:      %zu bytes\n", sizeof(d));
    printf("long double: %zu bytes\n", sizeof(ld));

    return 0;
}
```

On a typical 64-bit system (x86_64 Linux): char=1, short=2, int=4, long=8, long long=8, float=4, double=8. But these are **minimums** in the standard, not guarantees. That's why fixed-width types exist.

## Fixed-Width Types (stdint.h)

When you need exact sizes — serialization, protocol headers, hardware registers — use `stdint.h`:

```c
#include <stdint.h>
#include <stdio.h>

int main(void) {
    int8_t   a = -128;             /* exactly 8 bits, signed    */
    uint8_t  b = 255;              /* exactly 8 bits, unsigned  */
    int16_t  c = -32768;           /* exactly 16 bits, signed   */
    uint16_t d = 65535;            /* exactly 16 bits, unsigned */
    int32_t  e = -2147483648;      /* exactly 32 bits, signed   */
    uint32_t f = 4294967295U;      /* exactly 32 bits, unsigned */
    int64_t  g = -1;              /* exactly 64 bits, signed   */
    uint64_t h = 0xFFFFFFFFFFFFFFFF; /* exactly 64 bits, unsigned */

    /* print with the correct format specifiers from inttypes.h */
    printf("int8:   %d\n", a);
    printf("uint8:  %u\n", b);
    printf("uint32: %" PRIu32 "\n", f);  /* PRIu32 from inttypes.h */
    printf("uint64: %" PRIu64 "\n", h);

    /* size_t for sizes and counts — always unsigned, pointer-sized */
    size_t len = sizeof(h);
    printf("size_t: %zu bytes\n", sizeof(size_t));  /* 8 on 64-bit */

    return 0;
}
```

Use `int` for loop counters and local math. Use `uint8_t`/`uint32_t`/etc. for anything that crosses a boundary: network, file, hardware.

## sizeof()

`sizeof` returns the number of bytes a type or variable occupies. It's evaluated at compile time (except for VLAs). It returns `size_t`.

```c
sizeof(int)       /* size of the type */
sizeof(x)         /* size of the variable */
sizeof(int[10])   /* size of an array type: 40 bytes */
```

## Casting

Casting reinterprets bits as a different type. Implicit casts happen automatically. Explicit casts are when you force it.

```c
int i = 260;
char c = (char)i;  /* truncation: 260 = 0x104, c gets 0x04 = 4 */

float f = 3.99f;
int n = (int)f;     /* truncation toward zero: n = 3 */

unsigned int u = 0xFFFFFFFF;
int s = (int)u;     /* reinterpretation: s = -1 (two's complement) */

/* pointer casts — reinterpret the memory */
uint32_t val = 0x41424344;
char *p = (char *)&val;
/* p[0] through p[3] are the individual bytes of val */
/* on little-endian: p[0]='D', p[1]='C', p[2]='B', p[3]='A' */
```

Integer promotions: in expressions, `char` and `short` are promoted to `int` before arithmetic. Mixing signed and unsigned can cause bugs — `unsigned int` compared with `int` promotes the `int` to unsigned, making `-1` become a huge positive number.

## Storage Classes: static and extern

```c
/* counter.c */
#include <stdio.h>

void count(void) {
    static int n = 0;  /* initialized once, persists across calls */
    n++;
    printf("called %d times\n", n);
}

int main(void) {
    count();  /* called 1 times */
    count();  /* called 2 times */
    count();  /* called 3 times */
    return 0;
}
```

`static` local variable: lives for the entire program, but only visible inside its function. Stored in the data segment, not the stack.

`static` at file scope: visible only within that file. Other files can't see it even with `extern`.

`extern`: declares a variable that's defined in another file. No memory is allocated — it's a reference.

```c
/* config.c */
int verbose = 0;  /* definition — allocates memory */

/* main.c */
extern int verbose;  /* declaration — no memory, just says "it exists" */
```

## Scope

```c
int global = 10;          /* global scope: visible everywhere */

static int file_var = 20; /* file scope: visible only in this file */

void func(void) {
    int local = 30;       /* local scope: visible only in func */
    {
        int block = 40;   /* block scope: visible only in this block */
    }
    /* block is not accessible here */
}
/* local is not accessible here */
```

Variables shadow outer variables of the same name. The innermost definition wins. This is legal but confusing — avoid it.

## Initialization

Uninitialized local variables contain garbage — whatever bits were on the stack. Always initialize.

```c
int x;          /* global: automatically zero */
static int y;   /* static: automatically zero */

void func(void) {
    int z;      /* local: GARBAGE. could be anything. */
    int w = 0;  /* local: explicitly initialized. do this. */
}
```

## You should now be able to:

- [ ] Name every fundamental C type and its minimum size
- [ ] Use stdint.h types for exact-width integers
- [ ] Use sizeof() to determine the size of any type or variable
- [ ] Explain what happens when you cast between types (truncation, reinterpretation)
- [ ] Use static for persistent local state and file-private globals
- [ ] Use extern to share variables across files
- [ ] Explain the difference between global, file, local, and block scope
- [ ] Explain why uninitialized local variables are dangerous
