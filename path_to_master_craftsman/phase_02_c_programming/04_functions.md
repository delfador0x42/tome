# 04 — Functions: Parameters, Returns, and Scope

A function is a named block of instructions at an address. When you call it, the CPU pushes the return address on the stack, jumps to the function, executes, and jumps back. That's all it is.

## Declaration vs Definition

```c
/* declaration (prototype) — tells the compiler the signature */
int add(int a, int b);

/* definition — provides the actual code */
int add(int a, int b) {
    return a + b;
}
```

The declaration goes in a header file. The definition goes in a `.c` file. The compiler needs to see the declaration before any call site. The linker connects the call to the definition.

## void Functions

```c
void greet(const char *name) {
    printf("hello %s\n", name);
    /* no return value — or just: return; */
}
```

`void` return means the function produces no value. `void` parameter list (`func(void)`) means no parameters. `func()` in C means "unspecified parameters" — not the same thing. Always write `func(void)` for zero parameters.

## Pass by Value

C passes everything by value. The function gets a copy.

```c
void try_modify(int x) {
    x = 999;  /* modifies the local copy only */
}

int main(void) {
    int a = 42;
    try_modify(a);
    printf("%d\n", a);  /* still 42 */
    return 0;
}
```

The function's `x` is a separate variable on the stack. Modifying it doesn't touch `a`.

## Pointer Parameters (Simulating Pass by Reference)

To modify the caller's variable, pass a pointer to it:

```c
void swap(int *a, int *b) {
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

int main(void) {
    int x = 10, y = 20;
    swap(&x, &y);
    printf("x=%d y=%d\n", x, y);  /* x=20 y=10 */
    return 0;
}
```

`&x` gives the address of x. The function receives a copy of the pointer (the address), but it can dereference that address to modify the original variable.

## Output Parameters

Functions return one value. For multiple outputs, use pointer parameters:

```c
int divide(int num, int den, int *quotient, int *remainder) {
    if (den == 0)
        return -1;  /* error */
    *quotient = num / den;
    *remainder = num % den;
    return 0;  /* success */
}

int main(void) {
    int q, r;
    if (divide(17, 5, &q, &r) == 0)
        printf("%d = %d * 5 + %d\n", 17, q, r);
    return 0;
}
```

Convention: return an int for success/failure, use pointer params for output. This is the standard C pattern — you see it everywhere in POSIX APIs.

## User Input Functions

```c
#include <stdio.h>

int read_int(const char *prompt) {
    int val;
    printf("%s", prompt);
    if (scanf("%d", &val) != 1) {
        fprintf(stderr, "invalid input\n");
        return -1;
    }
    return val;
}

/* safer: fgets + strtol instead of scanf */
int read_int_safe(const char *prompt, int *out) {
    char buf[64];
    printf("%s", prompt);
    if (!fgets(buf, sizeof(buf), stdin))
        return -1;
    char *end;
    long val = strtol(buf, &end, 10);
    if (end == buf || *end != '\n')
        return -1;
    *out = (int)val;
    return 0;
}
```

`scanf` is dangerous — it doesn't limit input length and leaves garbage in the input buffer on failure. Prefer `fgets` + `strtol` for real programs.

## Data Validation

Never trust input. Validate everything at the boundary.

```c
int set_port(uint16_t port) {
    if (port == 0) {
        fprintf(stderr, "port 0 is reserved\n");
        return -1;
    }
    /* proceed with valid port */
    return 0;
}

int parse_age(const char *str, int *age) {
    char *end;
    long val = strtol(str, &end, 10);
    if (*end != '\0' || val < 0 || val > 150)
        return -1;
    *age = (int)val;
    return 0;
}
```

Check every return value. Check every pointer for NULL. Check every buffer length. This is not paranoia — it's the difference between a tool and a vulnerability.

## Function Pointers

Functions live at addresses. You can store those addresses in variables.

```c
#include <stdio.h>

int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }

int main(void) {
    /* declare a function pointer */
    int (*op)(int, int);

    op = add;
    printf("add: %d\n", op(3, 4));  /* 7 */

    op = sub;
    printf("sub: %d\n", op(3, 4));  /* -1 */

    /* array of function pointers */
    int (*ops[])(int, int) = { add, sub, mul };
    for (int i = 0; i < 3; i++)
        printf("result: %d\n", ops[i](6, 2));

    return 0;
}
```

Use typedefs to keep function pointer syntax readable:

```c
typedef int (*binop_fn)(int, int);

binop_fn ops[] = { add, sub, mul };
```

Function pointers enable callbacks, dispatch tables, and plugin architectures. They're how `qsort` works — you pass it a comparison function.

```c
#include <stdlib.h>

int cmp_int(const void *a, const void *b) {
    return *(const int *)a - *(const int *)b;
}

int arr[] = {5, 2, 8, 1, 9};
qsort(arr, 5, sizeof(int), cmp_int);
```

## Recursive Functions

A function that calls itself. Needs a base case or it blows the stack.

```c
uint64_t factorial(int n) {
    if (n <= 1) return 1;         /* base case */
    return n * factorial(n - 1);  /* recursive case */
}

/* iterative is usually better — no stack overhead */
uint64_t factorial_iter(int n) {
    uint64_t result = 1;
    for (int i = 2; i <= n; i++)
        result *= i;
    return result;
}
```

Every recursive function can be rewritten iteratively. Recursion is elegant for trees and divide-and-conquer. For simple loops, use iteration — it's faster and doesn't risk stack overflow.

## You should now be able to:

- [ ] Write function declarations (prototypes) and definitions
- [ ] Explain why C is pass-by-value and how pointers simulate pass-by-reference
- [ ] Use output parameters to return multiple values
- [ ] Validate all function inputs and check all return values
- [ ] Declare, assign, and call through function pointers
- [ ] Use typedef to simplify function pointer types
- [ ] Write a recursive function with a proper base case
- [ ] Explain why fgets + strtol is safer than scanf
