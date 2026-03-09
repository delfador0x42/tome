# 12 — Compiling, Linking, Debugging: ELF and PE

You've been compiling C programs. Now understand what the compiler actually produces and how the OS loads and runs it.

## The Full Pipeline

```
source.c
    │
    ▼ Preprocessor (cpp)
source.i  (expanded macros, included headers)
    │
    ▼ Compiler (cc1)
source.s  (assembly text)
    │
    ▼ Assembler (as)
source.o  (object file — machine code + metadata)
    │
    ▼ Linker (ld)
executable (final binary with all references resolved)
```

Each stage is a separate program. `gcc` is a driver that invokes them in sequence.

## Object Files

An object file contains machine code, but it's not ready to run. It has unresolved references — calls to functions defined in other files or libraries.

```
gcc -c util.c -o util.o
```

Inspect it:

```
nm util.o          # list symbols (functions, globals)
objdump -d util.o  # disassemble
```

`nm` output shows symbols with flags: `T` = defined in text section, `U` = undefined (needs linking), `D` = data section, `B` = BSS section.

```
0000000000000000 T helper_func     # defined here
                 U printf           # defined elsewhere (libc)
```

## Linking

The linker resolves symbols. For every `U` (undefined) symbol, it finds a `T` (defined) symbol in another object file or library.

```
gcc main.o util.o -o program    # link object files
gcc main.o -lm -o program      # link with math library (libm)
```

`-lm` means "search for `libm.so` (shared) or `libm.a` (static)."

If a symbol is undefined and the linker can't find it: `undefined reference to 'helper_func'`. This means you forgot to link the object file or library that defines it.

## Static vs Shared Libraries

**Static library (.a)** — an archive of `.o` files. At link time, the linker copies the needed code into your executable. The result is self-contained but larger.

```
ar rcs libutil.a util.o config.o    # create static library
gcc main.o -L. -lutil -o program    # link against it
```

**Shared library (.so on Linux, .dylib on macOS, .dll on Windows)** — loaded at runtime. Multiple programs share one copy in memory. Smaller executables, but the library must be present at runtime.

```
gcc -shared -fPIC -o libutil.so util.o config.o  # create shared library
gcc main.o -L. -lutil -o program                  # link against it
export LD_LIBRARY_PATH=.                           # tell loader where to find it
```

`-fPIC` = Position Independent Code. Required for shared libraries so they can be loaded at any address.

| Property         | Static (.a)       | Shared (.so/.dll) |
|------------------|-------------------|-------------------|
| Link time        | Code copied in    | Reference recorded|
| Runtime          | Self-contained    | Library must exist|
| File size        | Larger            | Smaller           |
| Memory           | Each process copy | Shared in memory  |
| Update library   | Must relink       | Just replace file |

## ELF Format (Linux, BSD, macOS Mach-O is similar)

ELF = Executable and Linkable Format. The standard binary format on Linux.

```
┌──────────────────┐
│    ELF Header    │  magic bytes, architecture, entry point
├──────────────────┤
│ Program Headers  │  segments: what to load into memory
├──────────────────┤
│    .text         │  executable code
├──────────────────┤
│    .rodata       │  read-only data (string literals)
├──────────────────┤
│    .data         │  initialized globals
├──────────────────┤
│    .bss          │  uninitialized globals (no space in file)
├──────────────────┤
│    .symtab       │  symbol table
├──────────────────┤
│    .strtab       │  string table for symbol names
├──────────────────┤
│    .rel.text     │  relocations (for linking)
├──────────────────┤
│ Section Headers  │  metadata about each section
└──────────────────┘
```

Inspect an ELF binary:

```
readelf -h program       # ELF header (architecture, entry point)
readelf -l program       # program headers (segments)
readelf -S program       # section headers
readelf -s program       # symbol table
objdump -d program       # disassemble .text section
```

The ELF magic bytes: `7f 45 4c 46` = `\x7fELF`. Every ELF file starts with these four bytes.

## PE Format (Windows)

PE = Portable Executable. The standard binary format on Windows.

```
┌──────────────────┐
│   DOS Header     │  "MZ" magic, pointer to PE header
├──────────────────┤
│   DOS Stub       │  "This program cannot be run in DOS mode"
├──────────────────┤
│   PE Signature   │  "PE\0\0"
├──────────────────┤
│  COFF Header     │  architecture, number of sections
├──────────────────┤
│ Optional Header  │  entry point, image base, subsystem
├──────────────────┤
│ Section Headers  │  .text, .rdata, .data, .rsrc, .reloc
├──────────────────┤
│    .text         │  code
├──────────────────┤
│    .rdata        │  read-only data, import table
├──────────────────┤
│    .data         │  initialized globals
├──────────────────┤
│    .rsrc         │  resources (icons, dialogs)
└──────────────────┘
```

PE magic: `4D 5A` = "MZ" (Mark Zbikowski's initials, original DOS designer).

## ELF vs PE

| Feature          | ELF                | PE                  |
|------------------|--------------------|---------------------|
| Magic            | `7F 45 4C 46`      | `4D 5A`             |
| Platforms        | Linux, BSD, etc.   | Windows             |
| Sections         | .text, .data, .bss | .text, .rdata, .data|
| Dynamic linking  | .plt/.got, ld.so   | IAT, kernel32.dll   |
| Entry point      | `_start` (calls main) | varies (PE header) |
| Debug format     | DWARF              | PDB                 |
| Relocations      | REL/RELA           | .reloc section      |

Both formats serve the same purpose: tell the OS how to load the program into memory, where the code is, where the data is, and where to start execution.

## Calling Conventions / ABI

The Application Binary Interface defines how functions pass arguments and return values at the machine level. The compiler follows these rules so separately compiled code can call each other.

**System V AMD64 ABI (Linux/macOS x86_64):**
- First 6 integer args: RDI, RSI, RDX, RCX, R8, R9
- First 8 float args: XMM0-XMM7
- Return value: RAX (integer), XMM0 (float)
- Caller saves: RAX, RCX, RDX, RSI, RDI, R8-R11
- Callee saves: RBX, RBP, R12-R15
- Stack aligned to 16 bytes at call instruction

**Windows x64:**
- First 4 integer args: RCX, RDX, R8, R9
- Return value: RAX
- 32-byte shadow space on stack before call
- Different from Linux — you can't mix ABIs

```c
/* this C code: */
int result = add(3, 4);

/* becomes (System V): */
/* mov edi, 3      ; first arg in edi */
/* mov esi, 4      ; second arg in esi */
/* call add        ; call function */
/* ; result in eax */
```

You don't need to memorize calling conventions now. You need to know they exist and that they differ between platforms. Phase 11 (Reverse Engineering) covers this in detail.

## Using GDB for Debugging

GDB lets you execute your program one instruction at a time, inspect memory, and examine registers.

```
gcc -g -O0 -o program program.c   # -g for debug symbols, -O0 no optimization
gdb ./program
```

Essential GDB commands:

```
(gdb) break main           # set breakpoint at main
(gdb) run                  # start execution
(gdb) run arg1 arg2        # start with arguments
(gdb) next                 # execute next line (step over functions)
(gdb) step                 # execute next line (step into functions)
(gdb) continue             # resume until next breakpoint
(gdb) print x              # print variable value
(gdb) print/x x            # print in hex
(gdb) print *ptr           # dereference pointer
(gdb) print arr[0]@10      # print 10 elements of array
(gdb) x/16xb ptr           # examine 16 bytes in hex at ptr
(gdb) x/4xw ptr            # examine 4 words (32-bit) in hex
(gdb) info locals          # show all local variables
(gdb) info registers       # show CPU registers
(gdb) backtrace            # show call stack
(gdb) list                 # show source code around current line
(gdb) watch x              # break when x changes
(gdb) quit                 # exit
```

Example debugging session:

```
$ gdb ./program
(gdb) break main
(gdb) run
Breakpoint 1, main () at program.c:10
(gdb) next
(gdb) print buffer
$1 = 0x555555559260 "hello world"
(gdb) x/12xb buffer
0x555555559260: 0x68 0x65 0x6c 0x6c 0x6f 0x20 0x77 0x6f
0x555555559268: 0x72 0x6c 0x64 0x00
(gdb) continue
```

## Position-Independent Code and Cross-Compilation

**PIC** — code that works regardless of where it's loaded in memory. Uses relative addressing instead of absolute. Required for shared libraries, ASLR.

```
gcc -fPIC -c module.c        # generate position-independent code
gcc -fPIE -o program main.c  # position-independent executable
```

**Cross-compilation** — compiling on one architecture for a different target:

```
# compile on x86 for ARM
arm-linux-gnueabihf-gcc -o program program.c

# compile on Linux for Windows
x86_64-w64-mingw32-gcc -o program.exe program.c
```

Cross-compilation requires a cross-compiler toolchain — a compiler that runs on your host but emits code for the target architecture. You'll use this extensively in the embedded systems phase.

## Multi-Threading Introduction

A thread is an independent stream of execution within a process. All threads share the same address space (code, heap, globals) but have their own stack.

```c
#include <pthread.h>
#include <stdio.h>

void *worker(void *arg) {
    int id = *(int *)arg;
    printf("thread %d running\n", id);
    return NULL;
}

int main(void) {
    pthread_t threads[4];
    int ids[4];

    for (int i = 0; i < 4; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, worker, &ids[i]);
    }
    for (int i = 0; i < 4; i++)
        pthread_join(threads[i], NULL);

    return 0;
}
```

```
gcc -pthread -o threaded threaded.c
```

Shared data + multiple threads = race conditions. Phase 5 (OS Concepts) covers synchronization properly. For now, know that threads exist and sharing mutable data between them requires explicit coordination.

## Hashing Overview

A hash function maps arbitrary-length input to fixed-length output. Deterministic, fast, and (for cryptographic hashes) infeasible to reverse.

```c
/* simple non-cryptographic hash: djb2 */
uint32_t djb2(const char *str) {
    uint32_t hash = 5381;
    int c;
    while ((c = *str++))
        hash = ((hash << 5) + hash) + c;  /* hash * 33 + c */
    return hash;
}
```

Uses in systems programming:
- **Hash tables**: O(1) average lookup (Phase 3)
- **Data integrity**: checksums to detect corruption
- **Cryptography**: SHA-256, SHA-512 for signatures and authentication (Phase 9)
- **Deduplication**: detect identical files/blocks

Cryptographic hashes (SHA-256) are slow by design. Non-cryptographic hashes (djb2, FNV, xxHash) are fast. Choose based on your threat model: if adversarial input is possible, use a cryptographic hash or a hash with randomized seeds.

## You should now be able to:

- [ ] Describe the full compilation pipeline and what each stage produces
- [ ] Use nm and objdump to inspect object files and executables
- [ ] Explain the difference between static and shared libraries
- [ ] Describe the basic structure of ELF and PE formats
- [ ] State the ELF magic bytes and PE magic bytes
- [ ] Explain what a calling convention defines (argument passing, return values)
- [ ] Use GDB to set breakpoints, step through code, and inspect variables
- [ ] Compile with -fPIC and explain why shared libraries need it
- [ ] Create a basic multi-threaded program with pthreads
- [ ] Implement a simple hash function and explain where hashing is used
