---
title: Functions and Program Flow
description: How function calls actually work, from source to stack frames.
sidebar:
  order: 3
---

Functions in C aren't just organizational conveniences. Each call is a physical event — the CPU pushes data onto the stack, jumps to a new address, executes, tears down the frame, and jumps back. Understanding this machinery is prerequisite to understanding everything from debugging to exploitation.

## Function basics

A function has a return type, a name, parameters, and a body.

```c
// Declaration (prototype) — tells the compiler the function exists
int add(int a, int b);

// Definition — the actual implementation
int add(int a, int b) {
    return a + b;
}

// Void function — returns nothing
void greet(const char *name) {
    printf("hello, %s\n", name);
}
```

C requires that a function be declared before it's used. Either define it above the call site, or put a prototype at the top of the file (or in a header file).

```c
// Forward declaration
int compute(int x);

int main(void) {
    int result = compute(42);  // compiler knows the signature
    return 0;
}

int compute(int x) {
    return x * x + 1;
}
```

### Header files

When your program spans multiple `.c` files, headers (`.h`) hold the declarations:

```c
// math_ops.h
#ifndef MATH_OPS_H
#define MATH_OPS_H
int add(int a, int b);
int multiply(int a, int b);
#endif

// math_ops.c
#include "math_ops.h"
int add(int a, int b) { return a + b; }
int multiply(int a, int b) { return a * b; }

// main.c
#include "math_ops.h"
int main(void) { return add(2, 3); }
```

The `#ifndef` / `#define` / `#endif` pattern is an **include guard** — it prevents the header from being pasted multiple times if included from multiple places.

## Pass by value vs pass by pointer

C always passes by value. When you call `f(x)`, the function gets a *copy* of `x`. Modifying the parameter inside `f` does not affect the original.

```c
void double_it(int n) {
    n = n * 2;  // modifies the LOCAL copy only
}

int x = 5;
double_it(x);
// x is still 5
```

To modify the original, pass a pointer to it:

```c
void double_it(int *n) {
    *n = *n * 2;  // dereference: modify the value AT the address
}

int x = 5;
double_it(&x);  // pass the ADDRESS of x
// x is now 10
```

The pointer itself is passed by value — the function gets a copy of the address. But since both copies point to the same memory, dereferencing either one reaches the same data.

### The classic swap

```c
void swap(int *a, int *b) {
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

int x = 3, y = 7;
swap(&x, &y);
// x = 7, y = 3
```

This is the only way to have "output parameters" in C.

## What happens on the stack

When you call a function, the CPU performs a precise sequence:

```
1. Push arguments onto the stack (or into registers — calling convention dependent)
2. Push the return address (address of the instruction AFTER the call)
3. Jump to the function's address
4. Function prologue: save old base pointer, set up new stack frame
5. Allocate space for local variables
6. Execute the function body
7. Function epilogue: restore base pointer, pop return address
8. Return value goes in a register (RAX on x86-64)
9. Jump back to the return address
```

The stack frame for a function looks like:

```
High addresses (stack grows down)
┌─────────────────────────┐
│  Caller's stack frame    │
├─────────────────────────┤
│  Arguments (if any)      │
├─────────────────────────┤
│  Return address          │  ← saved by CALL instruction
├─────────────────────────┤
│  Saved base pointer      │  ← old RBP
├─────────────────────────┤
│  Local variable 1        │
│  Local variable 2        │
│  ...                     │
├─────────────────────────┤
│  (next call's frame)     │
└─────────────────────────┘
Low addresses
```

:::caution[Stack layout is not source order]
The compiler decides where local variables go in the stack frame. The order in your code does NOT determine the order in memory. Compilers may reorder, pad, or even eliminate variables entirely. This matters when analyzing security vulnerabilities or debugging with a disassembler.
:::

## Recursion

A function that calls itself. Each call creates a new stack frame with its own local variables.

```c
int factorial(int n) {
    if (n <= 1) return 1;       // base case
    return n * factorial(n - 1); // recursive case
}
```

Stack frames for `factorial(4)`:

```
factorial(4) — waiting for factorial(3)
  factorial(3) — waiting for factorial(2)
    factorial(2) — waiting for factorial(1)
      factorial(1) — returns 1
    returns 2 * 1 = 2
  returns 3 * 2 = 6
returns 4 * 6 = 24
```

:::danger[Stack overflow]
Each frame costs memory. Too-deep recursion exhausts the stack (typically 1-8 MB). `factorial(1000000)` won't compute a big number — it'll crash with a segmentation fault. The stack is finite. Always ensure recursion has a reachable base case and a reasonable depth.
:::

### Tail recursion

If the recursive call is the *last* thing the function does, the compiler can optimize it into a loop (tail call optimization). But C compilers don't guarantee this — check the assembly if it matters.

## Function pointers

Functions live at memory addresses. You can store those addresses in variables and call functions indirectly.

```c
int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }

// Declare a function pointer
int (*op)(int, int);

op = add;
printf("%d\n", op(3, 4));  // 7

op = mul;
printf("%d\n", op(3, 4));  // 12
```

The syntax is ugly but logical: `int (*op)(int, int)` reads as "`op` is a pointer to a function that takes two ints and returns an int."

### Function pointer tables

An array of function pointers — the foundation of dispatch tables, plugin systems, and virtual method tables.

```c
typedef int (*BinOp)(int, int);

BinOp operations[] = {add, sub, mul};
const char *names[] = {"add", "sub", "mul"};

for (int i = 0; i < 3; i++) {
    printf("%s(10, 3) = %d\n", names[i], operations[i](10, 3));
}
```

### Callbacks

Pass a function pointer as an argument. The called function can invoke your code at the right moment.

```c
void apply(int *arr, int len, int (*transform)(int)) {
    for (int i = 0; i < len; i++) {
        arr[i] = transform(arr[i]);
    }
}

int double_it(int x) { return x * 2; }
int negate(int x)    { return -x; }

int data[] = {1, 2, 3, 4, 5};
apply(data, 5, double_it);  // data is now {2, 4, 6, 8, 10}
apply(data, 5, negate);     // data is now {-2, -4, -6, -8, -10}
```

This is the same concept as closures/lambdas in other languages, just without captured state.

## File I/O

Everything in Unix is a file. C's file I/O reflects this.

```c
#include <stdio.h>

// Open a file
FILE *f = fopen("data.txt", "r");  // "r" read, "w" write, "a" append, "rb"/"wb" binary
if (!f) {
    perror("fopen");  // prints the actual error
    return 1;
}

// Read line by line
char line[256];
while (fgets(line, sizeof(line), f)) {
    printf("%s", line);
}

// Or read binary data
uint8_t buffer[4096];
size_t bytes_read = fread(buffer, 1, sizeof(buffer), f);

// Write
FILE *out = fopen("output.txt", "w");
fprintf(out, "result: %d\n", 42);
fwrite(buffer, 1, bytes_read, out);

// Always close
fclose(f);
fclose(out);
```

:::tip[perror is your friend]
When a system call fails, `errno` is set to an error code. `perror("label")` prints `label: human-readable error message`. Always use it instead of a generic "file open failed" message.
:::

Beneath `FILE *` are file descriptors — small integers the kernel uses to track open files. `stdin` is fd 0, `stdout` is fd 1, `stderr` is fd 2. The `open()`, `read()`, `write()`, `close()` syscalls work directly with file descriptors for lower-level control.

## Experiment

Build a calculator with a function pointer dispatch table, then observe the stack with a debugger:

```c
#include <stdio.h>

int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }

int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

typedef int (*BinOp)(int, int);

int main(void) {
    BinOp ops[] = {add, sub, mul};
    const char *syms = "+-*";

    for (int i = 0; i < 3; i++) {
        printf("10 %c 3 = %d\n", syms[i], ops[i](10, 3));
    }

    printf("factorial(6) = %d\n", factorial(6));
    return 0;
}
```

Compile with debug symbols and inspect the stack:

```bash
gcc -g -o calc calc.c
lldb ./calc            # or gdb ./calc

# In the debugger:
(lldb) b factorial
(lldb) run
(lldb) bt              # backtrace — shows all stack frames
(lldb) frame variable  # shows local variables in current frame
(lldb) c               # continue to next breakpoint hit (recursive call)
(lldb) bt              # now you see the frames stacking up
```

Watch the frames accumulate on each recursive call and unwind on each return.

## Why header files exist

The compiler reads source top-down. When it encounters a function call, it needs to know: the return type, the number of parameters, and each parameter's type. This is **type checking** — catching bugs at compile time rather than runtime.

```c
#include <stdio.h>   // expands to ~thousands of lines of function prototypes

// After preprocessing, the compiler knows:
// int printf(const char * restrict, ...);
// int puts(const char *);
// etc.
```

A **function prototype** provides the function's signature without the body. Header files (`.h`) are collections of prototypes for functions defined in separate `.c` files. `#include` literally pastes the header into your file so the compiler can type-check your calls.

Without the prototype, the compiler either guesses (dangerous — implicit function declaration, removed in C99) or refuses to compile. With the prototype, passing a string to a function that expects an int is caught immediately.

## Stack layout is not declaration order

The compiler does NOT place local variables on the stack in the order you declare them. It reorders them for alignment, size optimization, or security (placing buffers adjacent to canaries).

```c
void f() {
    int a;       // declared first
    char buf[64]; // declared second
    int b;       // declared third
}
// On the stack, buf might be at the top (lowest address),
// with a and b at higher addresses — NOT in declaration order.
```

This matters for exploit development: you can't assume buffer overflow will hit the variable declared right after the buffer. Use a debugger to see the actual layout.

## Connections

- **[Pointers and Memory](/c/pointers-and-memory/)** — pass-by-pointer is the mechanism for "output parameters"
- **[Stack Buffer Overflow](/security/stack-overflow/)** — exploits overwrite the return address stored in the stack frame
- **[The Compilation Pipeline](/c/compilation/)** — how function calls become CALL/RET instructions
- **[Virtual Memory](/systems/memory/)** — the stack lives in a specific region of the process's virtual address space
