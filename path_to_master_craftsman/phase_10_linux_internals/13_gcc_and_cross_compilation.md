# 13 -- GCC Advanced Features and Cross-Compilation

The C preprocessor, GCC extensions, alternative C libraries, and building for foreign architectures.

## Function-Like Macros with Variadic Arguments (2.1a)

```c
// Fixed-arg macro:
#define MAX(a, b) ((a) > (b) ? (a) : (b))

// Variadic macro: __VA_ARGS__ expands to all trailing arguments
#define LOG(fmt, ...) fprintf(stderr, "[LOG] " fmt "\n", ##__VA_ARGS__)
// ## before __VA_ARGS__: removes the trailing comma if no args

LOG("starting");           // fprintf(stderr, "[LOG] starting\n");
LOG("count=%d", 42);      // fprintf(stderr, "[LOG] count=%d\n", 42);

// Debug macro with file/line:
#define DBG(fmt, ...) \
    fprintf(stderr, "%s:%d: " fmt "\n", __FILE__, __LINE__, ##__VA_ARGS__)
```

Pitfalls: macro arguments are not evaluated --- they are textually substituted. Always parenthesize:

```c
#define SQUARE(x) ((x) * (x))
// SQUARE(a+1) -> ((a+1) * (a+1))  correct
// Without parens: a+1 * a+1 -> a + (1*a) + 1  wrong
```

Double-evaluation: `SQUARE(i++)` evaluates `i++` twice. Use `_Generic` or inline functions for type-safe alternatives.

## C Preprocessor Stringization (2.1b)

`#` converts a macro argument to a string literal. `##` concatenates tokens.

```c
// Stringization:
#define STRINGIFY(x) #x
#define XSTRINGIFY(x) STRINGIFY(x)  // forces expansion first

#define VERSION 3
STRINGIFY(VERSION)     // "VERSION" (literal text)
XSTRINGIFY(VERSION)   // "3" (expanded, then stringified)

// Token pasting:
#define CONCAT(a, b) a ## b
CONCAT(my, func)()    // myfunc()

// Practical use: generate struct field + name string pairs
#define FIELD(name) { #name, offsetof(struct config, name) }
struct field_info fields[] = {
    FIELD(width),    // { "width", offsetof(struct config, width) }
    FIELD(height),   // { "height", offsetof(struct config, height) }
};
```

## GCC Attributes (2.2a-c)

### Function Attributes (2.2a)

```c
// Never returns (exit, abort, etc.)
void die(const char *msg) __attribute__((noreturn));

// Warn if return value is ignored
int parse(const char *s) __attribute__((warn_unused_result));

// Printf-style format checking
void logmsg(const char *fmt, ...) __attribute__((format(printf, 1, 2)));

// Always inline (bypass compiler heuristics)
static inline int fast_add(int a, int b) __attribute__((always_inline));

// Hot/cold: optimize for frequency
void fast_path(void) __attribute__((hot));
void error_path(void) __attribute__((cold));

// Section placement
void my_init(void) __attribute__((section(".myinit")));
```

### Variable Attributes (2.2b)

```c
// Alignment
int aligned_var __attribute__((aligned(64)));    // 64-byte aligned (cache line)

// Place in specific section
int my_data __attribute__((section(".mydata"))) = 42;

// Unused (suppress warning)
int __attribute__((unused)) debug_only = 0;
```

### Type Attributes (2.2c)

```c
// Packed: no padding between fields
struct __attribute__((packed)) wire_header {
    uint8_t  type;     // offset 0
    uint32_t length;   // offset 1 (not 4!)
    uint16_t id;       // offset 5
};
// sizeof = 7, not 8

// Aligned: minimum alignment for instances of this type
struct __attribute__((aligned(16))) vec4 {
    float x, y, z, w;
};
```

## Variable Arguments: va_list (2.3)

The C mechanism for functions with variable argument counts:

```c
#include <stdarg.h>

int sum(int count, ...) {
    va_list ap;
    va_start(ap, count);     // initialize, 'count' is the last fixed arg
    int total = 0;
    for (int i = 0; i < count; i++)
        total += va_arg(ap, int);  // extract next arg as int
    va_end(ap);              // cleanup
    return total;
}

sum(3, 10, 20, 30);  // 60
```

On x86_64, the first 6 integer args are in registers (RDI, RSI, RDX, RCX, R8, R9). Additional args go on the stack. `va_list` is a structure that tracks position across both register save area and stack overflow area.

```c
// Forwarding variadic args:
void wrapper(const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    vfprintf(stderr, fmt, ap);   // v-variants accept va_list
    va_end(ap);
}
```

## setjmp / longjmp (2.4)

Non-local goto. Saves and restores the call stack. The C equivalent of exceptions.

```c
#include <setjmp.h>

jmp_buf env;

void deep_function(void) {
    // Something goes wrong
    longjmp(env, 42);   // jump back to setjmp, return 42
    // Code after longjmp never executes
}

int main(void) {
    int val = setjmp(env);  // returns 0 on first call
    if (val == 0) {
        // Normal path
        deep_function();
    } else {
        // Arrived via longjmp. val = 42.
        printf("caught error: %d\n", val);
    }
}
```

`setjmp` saves: instruction pointer, stack pointer, frame pointer, callee-saved registers. `longjmp` restores them, effectively unwinding the stack.

Danger: longjmp skips destructors, cleanup code, and stack frames. Local variables in the setjmp function modified between setjmp and longjmp must be `volatile`, or their values are indeterminate.

Use case: error recovery in C (before C had anything better). Lua and CPython use setjmp/longjmp for their error handling.

## GCC Special Attributes (2.5a-e)

### constructor / destructor (2.5a)

Run before/after `main`:

```c
__attribute__((constructor))
void init(void) {
    printf("before main\n");  // runs at load time
}

__attribute__((destructor))
void fini(void) {
    printf("after main\n");   // runs at exit or dlclose
}

// Priority: lower number = runs first (constructor), last (destructor)
__attribute__((constructor(101)))
void early_init(void) { /* runs before priority-102 constructors */ }
```

### packed (2.5b)

```c
struct __attribute__((packed)) packet {
    uint8_t  flags;
    uint32_t seq;     // no padding, potentially unaligned
    uint16_t len;
};
// sizeof = 7. Without packed: sizeof = 8 (1 byte padding after flags).
```

Warning: unaligned access is slow on x86 and crashes on some architectures (ARM without unaligned support). Use packed only for wire formats, then copy to aligned structures for processing.

### visibility (2.5c)

Controls symbol export in shared libraries:

```c
// Default: symbol is exported (visible to other libraries)
__attribute__((visibility("default")))
int public_api(void) { return 42; }

// Hidden: symbol is not exported (internal to this library)
__attribute__((visibility("hidden")))
int internal_helper(void) { return 0; }
```

Compile with `-fvisibility=hidden` to make hidden the default, then mark public functions explicitly. Reduces symbol table size and enables better optimization.

### cleanup (2.5d)

Automatic resource cleanup when a variable goes out of scope:

```c
void close_fd(int *fd) {
    if (*fd >= 0) close(*fd);
}

void do_work(void) {
    int fd __attribute__((cleanup(close_fd))) = open("/tmp/x", O_RDONLY);
    if (fd < 0) return;  // cleanup runs even here
    // ... use fd ...
}   // close_fd(&fd) called automatically here
```

This is how systemd implements `_cleanup_free_`, `_cleanup_close_`, etc. RAII in C.

## Cross-Compilation Toolchains (2.6)

Cross-compilation: build on one architecture (host) for another (target).

```bash
# Install ARM cross-compiler:
sudo apt install gcc-aarch64-linux-gnu

# Cross-compile:
aarch64-linux-gnu-gcc -o hello hello.c

# Check the binary:
file hello
# hello: ELF 64-bit LSB executable, ARM aarch64, ...

# Cannot run directly (wrong architecture). Use qemu:
qemu-aarch64 -L /usr/aarch64-linux-gnu/ ./hello
```

Toolchain naming convention: `<arch>-<vendor>-<os>-<abi>-gcc`
- `aarch64-linux-gnu-gcc`: ARM 64-bit, Linux, GNU ABI
- `arm-none-eabi-gcc`: ARM 32-bit, bare metal, EABI
- `x86_64-w64-mingw32-gcc`: x86_64, Windows, MinGW

For kernel modules or complex projects, set `CROSS_COMPILE`:
```bash
make ARCH=arm64 CROSS_COMPILE=aarch64-linux-gnu- defconfig
make ARCH=arm64 CROSS_COMPILE=aarch64-linux-gnu- -j$(nproc)
```

## Standards: ANSI C, POSIX, SUS (2.7a-c)

### ANSI C / ISO C (2.7a)

The language standard. Defines syntax, types, standard library (stdio, stdlib, string, etc.). Versions: C89, C99, C11, C17, C23.

```bash
gcc -std=c11 -pedantic prog.c   # strict C11 compliance
gcc -std=gnu11 prog.c            # C11 + GNU extensions (default)
```

### POSIX (2.7b)

Defines the OS interface: syscalls, shell utilities, threading (pthreads), IPC, signals. POSIX programs work across Linux, macOS, FreeBSD, Solaris.

Key POSIX headers not in ISO C: `<unistd.h>`, `<pthread.h>`, `<sys/socket.h>`, `<sys/mman.h>`, `<dlfcn.h>`, `<sys/wait.h>`.

### Single UNIX Specification (SUS) (2.7c)

Superset of POSIX. Adds X/Open Curses, advanced realtime, networking extensions. Conformance gets you the UNIX trademark.

## Standards and Portability (2.8-2.9)

Compile-time standard selection:

```bash
gcc -std=c11 -D_POSIX_C_SOURCE=200809L prog.c  # C11 + POSIX.1-2008
gcc -std=c11 -D_XOPEN_SOURCE=700 prog.c        # SUSv4 (implies POSIX)
gcc -std=gnu11 prog.c   # enables all GNU extensions + POSIX + BSD
```

Write portable code by targeting the intersection of standards your platforms support. Use `#ifdef` for platform-specific code:

```c
#ifdef __linux__
    #include <sys/epoll.h>
#elif defined(__APPLE__)
    #include <sys/event.h>   // kqueue
#endif
```

## Alternative C Libraries (2.10-2.11)

### musl (2.10)

Lightweight, static-linking friendly, POSIX-conformant. Produces small, fully static binaries.

```bash
sudo apt install musl-tools
musl-gcc -static -o hello hello.c
file hello      # statically linked
ldd hello       # "not a dynamic executable"
wc -c hello     # much smaller than glibc static
```

musl targets correctness and simplicity. Smaller code, no GNU extensions (`__attribute__((cleanup))` works but glibc-specific functions like `getline` need `_GNU_SOURCE`).

### uClibc-ng (2.11)

Designed for embedded Linux. Even smaller than musl. Supports configurable feature sets (disable parts you don't need). Common in OpenWrt, Buildroot toolchains.

## Feature Test Macros (2.12)

These macros tell the C library which APIs to expose:

```c
#define _GNU_SOURCE        // everything: POSIX + BSD + GNU extensions
// Must be defined BEFORE any #include

#define _POSIX_C_SOURCE 200809L   // POSIX.1-2008
#define _XOPEN_SOURCE 700         // SUSv4
#define _BSD_SOURCE                // BSD extensions (deprecated, use _DEFAULT_SOURCE)
#define _DEFAULT_SOURCE            // glibc default features
```

Without these, some functions are not declared even though the library contains them. Example: `strsep`, `pipe2`, `accept4` require `_GNU_SOURCE` with glibc.

```c
// This fails to compile without _GNU_SOURCE:
#define _GNU_SOURCE
#include <string.h>
char *token = strsep(&str, ",");

// This fails without _POSIX_C_SOURCE >= 200112L:
#define _POSIX_C_SOURCE 200112L
#include <unistd.h>
int ret = setenv("KEY", "VALUE", 1);
```

Check what's available:
```bash
gcc -E -dM -x c /dev/null | grep _POSIX   # predefined macros
man feature_test_macros                     # full documentation
```

---

**You should now be able to:**

- [ ] Write variadic macros and use stringization/token pasting
- [ ] Apply GCC function, variable, and type attributes correctly
- [ ] Implement variadic functions with va_list
- [ ] Use setjmp/longjmp and explain why volatile is needed
- [ ] Use constructor/destructor, packed, visibility, and cleanup attributes
- [ ] Set up and use a cross-compilation toolchain
- [ ] Distinguish ANSI C, POSIX, and SUS standards
- [ ] Choose between glibc, musl, and uClibc for a given use case
- [ ] Use feature test macros to control API availability
