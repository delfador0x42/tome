# 01 — Your First C Program

You know what a CPU does: fetch, decode, execute. You know bytes sit in memory at addresses. Now you write the instructions.

## What Happens When You Run a C Program

You write text. The compiler turns that text into machine code. The OS loads that machine code into memory. The CPU executes it.

The entry point is `main`. The OS calls it. When `main` returns, the program is done. The return value goes back to the OS as an exit code. Zero means success. Anything else means failure.

```c
/* hello.c */
#include <stdio.h>

int main(void) {
    printf("hello\n");
    return 0;
}
```

`#include <stdio.h>` pulls in declarations for standard I/O functions. The `<>` means "search the system include paths." Without it, the compiler doesn't know what `printf` is.

`int main(void)` — main returns an int (the exit code). `void` means no parameters. The parentheses are required.

`printf("hello\n")` — writes bytes to stdout. `\n` is a newline (byte `0x0A`).

`return 0;` — exit code 0. The shell can inspect this with `$?`.

## Compilation: What Actually Happens

```
gcc -o hello hello.c
./hello
```

That single command hides four distinct stages:

```
Source (.c) → Preprocessor → Compiler → Assembler → Linker → Executable
```

**Stage 1 — Preprocessor.** Textual substitution. Expands `#include`, `#define`, `#ifdef`. Pure text manipulation. No understanding of C syntax. Output: a single expanded `.i` file.

```
gcc -E hello.c -o hello.i
```

**Stage 2 — Compiler.** Parses C, checks types, optimizes, emits assembly. This is where syntax errors and type errors appear.

```
gcc -S hello.c -o hello.s
```

**Stage 3 — Assembler.** Turns assembly text into machine code. Output: an object file (`.o`). Contains machine instructions but unresolved references — it doesn't know where `printf` lives yet.

```
gcc -c hello.c -o hello.o
```

**Stage 4 — Linker.** Resolves references. Connects your `printf` call to the actual implementation in libc. Produces the final executable.

```
gcc hello.o -o hello
```

Look at each intermediate file. `hello.s` is readable assembly. `hello.o` is raw machine code — run `xxd hello.o | head` to see bytes. The executable is a complete program with headers the OS knows how to load.

## Command Line Arguments

Programs take input. The OS passes command line arguments to `main`:

```c
/* args.c */
#include <stdio.h>

int main(int argc, char *argv[]) {
    printf("argument count: %d\n", argc);
    for (int i = 0; i < argc; i++) {
        printf("argv[%d] = \"%s\"\n", i, argv[i]);
    }
    return 0;
}
```

```
$ ./args foo bar baz
argument count: 4
argv[0] = "./args"
argv[1] = "foo"
argv[2] = "bar"
argv[3] = "baz"
```

`argc` — argument count. Always at least 1 (the program name).

`argv` — argument vector. An array of strings. `argv[0]` is the program name. `argv[argc]` is always `NULL`.

In memory, `argv` is a pointer to an array of pointers to char arrays. Each string is null-terminated. The array of pointers is also null-terminated.

```
argv --> [ ptr0 | ptr1 | ptr2 | ptr3 | NULL ]
            |      |      |      |
            v      v      v      v
         "./args" "foo"  "bar"  "baz"
```

## Environment Variables

The OS also passes environment variables to your process. Access them with `getenv()`:

```c
/* env.c */
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    char *home = getenv("HOME");
    char *path = getenv("PATH");
    char *nonexistent = getenv("DOESNT_EXIST");

    if (home)
        printf("HOME = %s\n", home);
    if (path)
        printf("PATH = %s\n", path);
    if (nonexistent == NULL)
        printf("DOESNT_EXIST is not set\n");

    return 0;
}
```

`getenv()` returns a pointer to the value string, or `NULL` if the variable doesn't exist. Always check for `NULL`.

There's also a third argument to main that some systems support:

```c
int main(int argc, char *argv[], char *envp[]) {
    /* envp is a NULL-terminated array of "KEY=VALUE" strings */
    for (int i = 0; envp[i] != NULL; i++)
        printf("%s\n", envp[i]);
    return 0;
}
```

This is non-standard but works on Linux and macOS. Prefer `getenv()` for portable code.

## Exit Codes

The return value from `main` becomes the process exit code:

```c
#include <stdlib.h>

int main(int argc, char *argv[]) {
    if (argc < 2) {
        fprintf(stderr, "usage: %s <filename>\n", argv[0]);
        return 1;  /* nonzero = failure */
    }
    /* ... */
    return 0;  /* success */
}
```

You can also call `exit(n)` from anywhere to terminate immediately. `EXIT_SUCCESS` (0) and `EXIT_FAILURE` (1) are defined in `<stdlib.h>`.

## Compiler Flags You Should Always Use

```
gcc -Wall -Wextra -Werror -std=c11 -o prog prog.c
```

- `-Wall` — enable most warnings
- `-Wextra` — enable additional warnings
- `-Werror` — treat warnings as errors (forces clean code)
- `-std=c11` — use the C11 standard
- `-g` — include debug symbols (for GDB)
- `-O0` — no optimization (for debugging)
- `-O2` — optimization (for release)

## You should now be able to:

- [ ] Write, compile, and run a C program that prints to stdout
- [ ] Explain the four stages of compilation and produce each intermediate file
- [ ] Parse command line arguments using argc and argv
- [ ] Read environment variables with getenv()
- [ ] Use fprintf(stderr, ...) for error messages
- [ ] Return meaningful exit codes and check them with `echo $?`
- [ ] Compile with -Wall -Wextra -Werror and fix all warnings
