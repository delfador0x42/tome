# 05 — Pointers: The Real Power of C

A pointer is a variable that holds a memory address. That's it. No magic, no mystery. You learned in Phase 1 that every byte in memory has an address. A pointer stores one of those addresses.

## Declaring Pointers

```c
int x = 42;
int *p;       /* p is a pointer to an int */
p = &x;       /* & = "address of". p now holds x's address */
```

If `x` lives at address `0x7ffc1234`, then `p` contains the value `0x7ffc1234`. The pointer itself is a variable — on a 64-bit system, `p` occupies 8 bytes regardless of what it points to.

```c
int    *ip;    /* pointer to int     — 8 bytes on 64-bit */
char   *cp;    /* pointer to char    — 8 bytes on 64-bit */
double *dp;    /* pointer to double  — 8 bytes on 64-bit */
void   *vp;    /* pointer to anything — 8 bytes on 64-bit */
```

The type of the pointer doesn't change its size. It tells the compiler how to interpret the memory at the target address and how many bytes to read/write when dereferenced.

## The Address-of Operator: &

```c
int val = 100;
int *ptr = &val;

printf("val   = %d\n", val);          /* 100 */
printf("&val  = %p\n", (void *)&val); /* 0x7ffc... */
printf("ptr   = %p\n", (void *)ptr);  /* same address */
```

`&val` gives the address where `val` is stored. You can take the address of any lvalue (a named variable, an array element, a struct member).

## Dereferencing: *

```c
int val = 100;
int *ptr = &val;

printf("*ptr = %d\n", *ptr);  /* 100 — read through the pointer */

*ptr = 200;                    /* write through the pointer */
printf("val = %d\n", val);    /* 200 — val changed */
```

`*ptr` means "go to the address stored in `ptr` and read/write the value there." This is dereferencing — following the pointer to the data.

The `*` in a declaration (`int *p`) means "p is a pointer." The `*` in an expression (`*p`) means "dereference p." Same symbol, different meaning based on context.

## Assigning Through Pointers

```c
int a = 10, b = 20;
int *p = &a;

*p = 30;      /* a is now 30 */
p = &b;       /* p now points to b */
*p = 40;      /* b is now 40 */

printf("a=%d b=%d\n", a, b);  /* a=30 b=40 */
```

Changing `p` changes what it points to. Changing `*p` changes the value at the pointed-to location. These are fundamentally different operations.

## Pointers and Functions

This is why pointers exist in C — to let functions modify the caller's data:

```c
void increment(int *p) {
    (*p)++;  /* parentheses matter: dereference first, then increment */
}

int main(void) {
    int x = 10;
    increment(&x);
    printf("%d\n", x);  /* 11 */
    return 0;
}
```

## Function Pointers

Functions have addresses too. A function pointer stores the address of a function:

```c
#include <stdio.h>

void hello(void) { printf("hello\n"); }
void goodbye(void) { printf("goodbye\n"); }

int main(void) {
    void (*greet)(void);  /* pointer to function taking void, returning void */

    greet = hello;
    greet();              /* calls hello */

    greet = goodbye;
    greet();              /* calls goodbye */

    return 0;
}
```

The function name without `()` is its address. `hello` and `&hello` are equivalent.

## Pointer Arithmetic

When you add 1 to a pointer, it advances by `sizeof(*ptr)` bytes, not by 1 byte:

```c
int arr[] = {10, 20, 30, 40, 50};
int *p = arr;     /* points to arr[0] */

printf("%d\n", *p);       /* 10 */
printf("%d\n", *(p + 1)); /* 20 — moved 4 bytes (sizeof(int)) */
printf("%d\n", *(p + 2)); /* 30 — moved 8 bytes */

p += 3;
printf("%d\n", *p);       /* 40 */
```

This is why the pointer type matters. `int *p; p+1` moves 4 bytes. `char *p; p+1` moves 1 byte. `double *p; p+1` moves 8 bytes.

Pointer subtraction gives the number of elements between two pointers:

```c
int *start = &arr[0];
int *end = &arr[4];
ptrdiff_t count = end - start;  /* 4 (elements, not bytes) */
```

## Pointer to Pointer

```c
int val = 42;
int *p = &val;
int **pp = &p;     /* pointer to pointer to int */

printf("%d\n", **pp);  /* 42 — dereference twice */
```

Common use: functions that need to modify a pointer (allocate memory and return it through a parameter):

```c
int allocate_buffer(char **buf, size_t size) {
    *buf = malloc(size);
    return (*buf == NULL) ? -1 : 0;
}

char *buffer;
allocate_buffer(&buffer, 1024);
```

## NULL Pointers

A NULL pointer points to address 0. Dereferencing it crashes (segfault).

```c
int *p = NULL;

/* always check before dereferencing */
if (p != NULL) {
    printf("%d\n", *p);
}

/* common pattern: functions return NULL on failure */
char *data = malloc(1024);
if (data == NULL) {
    perror("malloc");
    return -1;
}
```

Initialize pointers to NULL if you're not assigning them immediately. This makes bugs crash loudly (segfault at address 0) instead of silently corrupting some random memory location.

## const and Pointers

```c
const int *p;        /* pointer to const int — can't modify *p */
int *const p;        /* const pointer to int — can't modify p */
const int *const p;  /* both — can't modify *p or p */
```

Read right to left: `const int *p` — "p is a pointer to an int that is const." `int *const p` — "p is a const pointer to an int."

Use `const` on pointer parameters when the function shouldn't modify the data:

```c
void print_array(const int *arr, size_t len) {
    for (size_t i = 0; i < len; i++)
        printf("%d ", arr[i]);
    printf("\n");
}
```

## You should now be able to:

- [ ] Declare pointers to any type and explain what they contain (an address)
- [ ] Use & to get an address and * to dereference
- [ ] Modify a caller's variable through a pointer parameter
- [ ] Use function pointers to call functions indirectly
- [ ] Perform pointer arithmetic and explain why p+1 advances by sizeof(*p) bytes
- [ ] Use pointer-to-pointer for functions that modify pointers
- [ ] Check for NULL before every dereference
- [ ] Use const correctly with pointers
