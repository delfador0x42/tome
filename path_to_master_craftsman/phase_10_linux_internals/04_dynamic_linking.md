# 04 -- Dynamic Linking

How binaries find and load shared libraries at runtime, and how to control it.

## The Dynamic Linker (8.3a)

When the kernel loads an ELF binary, it checks the `.interp` section for the path to the dynamic linker (usually `/lib64/ld-linux-x86-64.so.2`). The kernel maps the dynamic linker into the process's address space and transfers control to it --- not directly to your program.

The dynamic linker then:
1. Reads the binary's `NEEDED` entries (`readelf -d binary | grep NEEDED`)
2. Searches library paths to find each shared library
3. Maps each library into memory with `mmap`
4. Processes relocations: patches GOT entries, resolves symbols
5. Calls constructors (`__attribute__((constructor))` functions, `.init_array`)
6. Transfers control to the program's entry point

```bash
# See what libraries a binary needs
ldd /bin/ls
# Output: libc.so.6 => /lib/x86_64-linux-gnu/libc.so.6

# Verbose: watch the dynamic linker work
LD_DEBUG=all ./myprogram 2>&1 | head -50
LD_DEBUG=bindings ./myprogram  # just symbol resolution
LD_DEBUG=libs ./myprogram      # just library search
```

Search order for libraries:
1. `DT_RPATH` (in the binary, deprecated)
2. `LD_LIBRARY_PATH` environment variable
3. `DT_RUNPATH` (in the binary)
4. `/etc/ld.so.cache` (built by `ldconfig` from `/etc/ld.so.conf`)
5. `/lib`, `/usr/lib`

## LD_PRELOAD and LD_LIBRARY_PATH (8.3b)

**LD_PRELOAD**: load a shared library *before* all others. Symbols from this library override symbols in any later library. This is the mechanism for function interposition.

```c
// hook_malloc.c -- intercept malloc
#define _GNU_SOURCE
#include <stdio.h>
#include <dlfcn.h>

void *malloc(size_t size) {
    // Get the real malloc
    static void *(*real_malloc)(size_t) = NULL;
    if (!real_malloc)
        real_malloc = dlsym(RTLD_NEXT, "malloc");

    void *ptr = real_malloc(size);
    fprintf(stderr, "malloc(%zu) = %p\n", size, ptr);
    return ptr;
}
```

```bash
gcc -shared -fPIC -o hook_malloc.so hook_malloc.c -ldl
LD_PRELOAD=./hook_malloc.so ls   # every malloc call is logged
```

`RTLD_NEXT` tells `dlsym` to find the *next* occurrence of the symbol --- the one this library is shadowing.

**LD_LIBRARY_PATH**: colon-separated list of directories to search for shared libraries before the default paths.

```bash
LD_LIBRARY_PATH=/opt/mylibs ./myprogram
```

Security: both `LD_PRELOAD` and `LD_LIBRARY_PATH` are **ignored** for setuid/setgid binaries. The dynamic linker checks `AT_SECURE` in the auxiliary vector and skips these environment variables if set. Otherwise you could preload code into `sudo`.

## dlopen, dlsym, dlclose (8.4)

Runtime dynamic loading --- load libraries and resolve symbols at runtime, not link time.

```c
#include <dlfcn.h>
#include <stdio.h>

int main(void) {
    // Load library at runtime
    void *handle = dlopen("libm.so.6", RTLD_LAZY);
    if (!handle) {
        fprintf(stderr, "dlopen: %s\n", dlerror());
        return 1;
    }

    // Find the cos() function
    double (*cosine)(double) = dlsym(handle, "cos");
    char *err = dlerror();
    if (err) {
        fprintf(stderr, "dlsym: %s\n", err);
        dlclose(handle);
        return 1;
    }

    printf("cos(0) = %f\n", cosine(0.0));  // 1.000000

    dlclose(handle);  // unmap the library
    return 0;
}
```

```bash
gcc -o dldemo dldemo.c -ldl    # link against libdl
```

Flags for `dlopen`:
- `RTLD_LAZY`: resolve symbols on first use (lazy binding)
- `RTLD_NOW`: resolve all symbols immediately (fail fast)
- `RTLD_GLOBAL`: make symbols available to subsequently loaded libraries
- `RTLD_LOCAL`: symbols are private (default)

Use cases: plugin systems, optional features, loading code at runtime without compile-time dependency.

## Inline Assembly in C (8.2)

GCC's extended inline assembly lets you embed raw instructions:

```c
// Basic: read the timestamp counter
static inline uint64_t rdtsc(void) {
    uint32_t lo, hi;
    __asm__ volatile (
        "rdtsc"
        : "=a"(lo), "=d"(hi)   // outputs: EAX -> lo, EDX -> hi
        // no inputs
        // no clobbers (outputs cover the changed registers)
    );
    return ((uint64_t)hi << 32) | lo;
}
```

The syntax: `__asm__ volatile ("template" : outputs : inputs : clobbers);`

```c
// Syscall wrapper using inline asm
static inline long my_write(int fd, const void *buf, size_t count) {
    long ret;
    __asm__ volatile (
        "syscall"
        : "=a"(ret)                           // output: RAX = return value
        : "a"(1),                             // input: RAX = __NR_write
          "D"(fd), "S"(buf), "d"(count)       // RDI, RSI, RDX
        : "rcx", "r11", "memory"              // clobbered by syscall
    );
    return ret;
}
```

Constraint letters: `a`=RAX, `b`=RBX, `c`=RCX, `d`=RDX, `S`=RSI, `D`=RDI, `r`=any GPR, `m`=memory operand, `i`=immediate.

`volatile` tells the compiler not to optimize this away or reorder it. Always use it for side-effecting asm.

## Compiler Flags: No Standard Libraries (8.5a-c)

**-nostartfiles** (8.5a): skip the C runtime startup code (`crt0.o`, `crti.o`, `crtn.o`). Your binary must define `_start` instead of `main`. No `atexit`, no constructor/destructor arrays, no `__libc_start_main`. You still get libc.

```c
// start.c -- gcc -nostartfiles -o start start.c
#include <unistd.h>
void _start(void) {
    write(1, "no crt\n", 7);
    _exit(0);  // must use _exit, not return
}
```

**-nodefaultlibs** (8.5b): do not link the default libraries (libc, libgcc). You must provide all functions yourself or link them explicitly. The C runtime startup still runs.

**-nostdlib** (8.5c): combines both. No startup files, no default libraries. You are alone.

```c
// bare.c -- gcc -nostdlib -o bare bare.c
// Must do everything with raw syscalls
void _start(void) {
    // write(1, "bare\n", 5) via inline asm
    __asm__ volatile (
        "mov $1, %%rax\n"    // __NR_write
        "mov $1, %%rdi\n"    // stdout
        "mov %0, %%rsi\n"    // buf
        "mov $5, %%rdx\n"    // count
        "syscall\n"
        "mov $60, %%rax\n"   // __NR_exit
        "xor %%rdi, %%rdi\n" // status 0
        "syscall"
        :
        : "r"("bare\n")
        : "rax", "rdi", "rsi", "rdx", "rcx", "r11", "memory"
    );
}
```

Why use these? Embedded systems with no libc. Shellcode. Minimal binaries. Understanding exactly what the C runtime does for you.

## Putting It Together: A Minimal Shared Library

```c
// mylib.c
__attribute__((visibility("default")))
int add(int a, int b) { return a + b; }

__attribute__((constructor))
void init(void) {
    // runs when library is loaded
}

__attribute__((destructor))
void fini(void) {
    // runs when library is unloaded
}
```

```bash
gcc -shared -fPIC -o libmylib.so mylib.c
# Use it:
gcc -o main main.c -L. -lmylib
LD_LIBRARY_PATH=. ./main
# Or load at runtime with dlopen("./libmylib.so", RTLD_LAZY)
```

`-fPIC` generates position-independent code (required for shared libraries). All address references go through the GOT, so the code works at any load address.

---

**You should now be able to:**

- [ ] Explain the dynamic linker's role and the library search order
- [ ] Use LD_PRELOAD to intercept libc functions
- [ ] Explain why LD_PRELOAD is ignored for setuid binaries
- [ ] Load a shared library at runtime with dlopen/dlsym/dlclose
- [ ] Write inline assembly with GCC extended asm syntax
- [ ] Build a program with -nostartfiles, -nodefaultlibs, or -nostdlib
- [ ] Explain why _start must call _exit() and never return
- [ ] Create a shared library with -shared -fPIC
