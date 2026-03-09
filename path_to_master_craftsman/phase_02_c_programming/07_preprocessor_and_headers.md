# 07 — The Preprocessor, Headers, and Multi-File Projects

The C preprocessor runs before the compiler sees your code. It operates on text — it doesn't understand C syntax, types, or expressions. It does textual substitution, file inclusion, and conditional compilation.

## #include

```c
#include <stdio.h>      /* search system include paths */
#include "myheader.h"   /* search current directory first, then system */
```

`#include` literally pastes the contents of the file into your source. Run `gcc -E file.c` to see the result — a typical `#include <stdio.h>` expands to thousands of lines.

## #define — Constants and Macros

```c
/* constant — textual replacement */
#define MAX_BUFFER 4096
#define PI 3.14159265358979

char buf[MAX_BUFFER];  /* becomes: char buf[4096]; */

/* macro function — textual substitution with parameters */
#define SQUARE(x) ((x) * (x))
#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define MIN(a, b) ((a) < (b) ? (a) : (b))
```

**The parentheses are critical.** Without them:

```c
#define BAD_SQUARE(x) x * x

BAD_SQUARE(3 + 1)  /* expands to: 3 + 1 * 3 + 1 = 7, not 16 */
SQUARE(3 + 1)      /* expands to: ((3 + 1) * (3 + 1)) = 16 */
```

**Double-evaluation trap:**

```c
int a = 5;
int b = MAX(a++, 3);
/* expands to: ((a++) > (3) ? (a++) : (3)) */
/* a gets incremented TWICE if a > 3 */
```

Macros are powerful but dangerous. For simple constants, prefer `enum` or `static const`. For simple functions, use `static inline` (C99+):

```c
static inline int max(int a, int b) {
    return a > b ? a : b;
}
```

## Useful Preprocessor Operators

```c
/* stringification: # turns a macro argument into a string literal */
#define STRINGIFY(x) #x
printf("%s\n", STRINGIFY(hello));  /* prints: hello */

/* token pasting: ## concatenates tokens */
#define VAR(name) var_##name
int VAR(count) = 0;  /* becomes: int var_count = 0; */

/* variadic macros */
#define LOG(fmt, ...) fprintf(stderr, fmt, __VA_ARGS__)
LOG("error: %s at line %d\n", msg, line);
```

## Conditional Compilation

```c
/* compile code only if a macro is defined */
#ifdef DEBUG
    printf("debug: x = %d\n", x);
#endif

/* compile code only if a macro is NOT defined */
#ifndef RELEASE
    run_tests();
#endif

/* more complex conditions */
#if defined(LINUX) && !defined(ARM)
    /* x86 Linux-specific code */
#elif defined(WINDOWS)
    /* Windows-specific code */
#else
    /* fallback */
#endif
```

Set macros from the command line:

```
gcc -DDEBUG -DLINUX -o prog prog.c
```

## Header Guards

Without guards, including the same header twice causes "redefinition" errors:

```c
/* util.h */
#ifndef UTIL_H
#define UTIL_H

int helper(int x);

#endif /* UTIL_H */
```

First inclusion: `UTIL_H` is not defined, so the contents are included and `UTIL_H` gets defined. Second inclusion: `UTIL_H` is already defined, so `#ifndef` fails and the contents are skipped.

`#pragma once` does the same thing and is supported by every major compiler, but it's not part of the C standard:

```c
/* util.h */
#pragma once

int helper(int x);
```

## Header Files — What Goes Where

Headers (`.h`) contain declarations. Source files (`.c`) contain definitions.

```c
/* math_util.h */
#ifndef MATH_UTIL_H
#define MATH_UTIL_H

/* declarations — no memory allocated */
int gcd(int a, int b);
int lcm(int a, int b);

/* constants */
#define EPSILON 1e-9

/* type definitions */
typedef struct {
    double x, y;
} Point;

#endif
```

```c
/* math_util.c */
#include "math_util.h"

/* definitions — actual code */
int gcd(int a, int b) {
    while (b) {
        int t = b;
        b = a % b;
        a = t;
    }
    return a;
}

int lcm(int a, int b) {
    return a / gcd(a, b) * b;
}
```

```c
/* main.c */
#include <stdio.h>
#include "math_util.h"

int main(void) {
    printf("gcd(12,8) = %d\n", gcd(12, 8));
    return 0;
}
```

## Multi-File Compilation

```
gcc -c math_util.c -o math_util.o   # compile to object file
gcc -c main.c -o main.o             # compile to object file
gcc math_util.o main.o -o program   # link into executable
```

Each `.c` file is compiled independently. The compiler only needs to see declarations (from headers) to check types at call sites. The linker connects everything.

If you change only `main.c`, you only need to recompile `main.o` and re-link. This is why Makefiles exist — they track these dependencies.

## Predefined Macros

```c
printf("file: %s\n", __FILE__);      /* current filename */
printf("line: %d\n", __LINE__);      /* current line number */
printf("func: %s\n", __func__);      /* current function name (C99) */
printf("date: %s\n", __DATE__);      /* compilation date */
printf("time: %s\n", __TIME__);      /* compilation time */

/* useful for logging/debugging */
#define LOG(msg) fprintf(stderr, "%s:%d: %s\n", __FILE__, __LINE__, msg)
```

## #undef and #error

```c
#undef MAX_BUFFER  /* remove a macro definition */

#ifndef VERSION
#error "VERSION must be defined"  /* abort compilation with message */
#endif
```

## You should now be able to:

- [ ] Explain what the preprocessor does and when it runs (before compilation)
- [ ] Use #include with <> and "" and explain the difference
- [ ] Write #define constants and macro functions with proper parenthesization
- [ ] Explain the double-evaluation trap in macros
- [ ] Use #ifdef, #ifndef, #if, #else, #endif for conditional compilation
- [ ] Write header guards using #ifndef or #pragma once
- [ ] Split a project into header files and source files correctly
- [ ] Compile multi-file projects with separate compilation
