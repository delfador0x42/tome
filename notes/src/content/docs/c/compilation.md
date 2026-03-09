---
title: The Compilation Pipeline
description: What actually happens between source code and running binary.
sidebar:
  order: 4
---

When you type `gcc hello.c -o hello`, four separate programs run in sequence. Each performs a complete transformation. Understanding these stages is the difference between "my code compiles" and "I know what my code *becomes*."

## The four stages

```
Source Code (.c)
      |  Preprocessor (cpp)
      v
Expanded Source (.i)
      |  Compiler (cc1)
      v
Assembly (.s)
      |  Assembler (as)
      v
Object File (.o)
      |  Linker (ld)
      v
Executable (ELF / Mach-O / PE)
```

Each stage has a dedicated tool. `gcc` orchestrates all four, but you can stop at any stage and inspect the output.

```bash
gcc -E hello.c -o hello.i    # Stop after preprocessing
gcc -S hello.c -o hello.s    # Stop after compilation (assembly)
gcc -c hello.c -o hello.o    # Stop after assembly (object file)
gcc    hello.o -o hello       # Link into executable
```

## Stage 1: Preprocessing

The preprocessor is a text-processing tool. It knows nothing about C syntax. It handles three directives:

**`#include`** — pastes file contents at the inclusion point.

```c
#include <stdio.h>   // searches system include paths
#include "myheader.h" // searches current directory first
```

Run `gcc -E hello.c` on a file that includes `stdio.h`. The output will be thousands of lines — the entire contents of `stdio.h` and everything *it* includes get pasted in.

**`#define`** — text replacement.

```c
#define MAX_SIZE 1024
#define SQUARE(x) ((x) * (x))

int arr[MAX_SIZE];       // becomes: int arr[1024];
int y = SQUARE(3 + 1);  // becomes: int y = ((3 + 1) * (3 + 1));
```

:::caution[Macro pitfalls]
Without parentheses: `#define SQUARE(x) x * x` would expand `SQUARE(3+1)` to `3+1 * 3+1` = `3+3+1` = `7`, not `16`. Always parenthesize macro arguments and the whole expression.
:::

**`#ifdef` / `#ifndef`** — conditional compilation.

```c
#ifdef DEBUG
    printf("debug: x = %d\n", x);
#endif

#ifndef HEADER_H
#define HEADER_H
// header contents — included only once
#endif
```

Compile with `gcc -DDEBUG` to define the `DEBUG` macro from the command line.

## Stage 2: Compilation

The compiler transforms C into assembly language. This is where the real work happens — parsing, type checking, optimization.

A simple function:

```c
int add(int a, int b) {
    return a + b;
}
```

Becomes (x86-64, unoptimized):

```asm
add:
    push    rbp
    mov     rbp, rsp
    mov     [rbp-4], edi     ; store first argument
    mov     [rbp-8], esi     ; store second argument
    mov     eax, [rbp-4]
    add     eax, [rbp-8]
    pop     rbp
    ret
```

Same function with `-O2`:

```asm
add:
    lea     eax, [rdi+rsi]
    ret
```

The optimizer collapsed five instructions into one. The entire stack frame setup was unnecessary — the result can be computed directly from the register arguments.

:::tip[Reading assembly pays off]
`gcc -S -O2 -fverbose-asm file.c` produces annotated assembly. You don't need to be fluent — just recognizing `mov`, `add`, `call`, `ret`, `cmp`, `jmp` covers most of what you'll see. It's the fastest way to understand what the compiler actually does with your code.
:::

### Optimization levels

| Flag | Meaning | Use case |
|------|---------|----------|
| `-O0` | No optimization | Debugging — variables match source, stepping is predictable |
| `-O1` | Basic optimization | Reasonable performance with some debuggability |
| `-O2` | Standard optimization | Production code — good balance |
| `-O3` | Aggressive optimization | May increase binary size, occasionally slower due to cache pressure |
| `-Os` | Optimize for size | Embedded systems, cache-sensitive code |

## Stage 3: Assembly

The assembler converts assembly language into machine code — the actual bytes the CPU executes. The output is an **object file** (`.o`).

An object file contains machine code but with **unresolved symbols**. If your code calls `printf`, the object file has a placeholder that says "insert the address of `printf` here." The linker fills these in.

Inspect an object file's symbols:

```bash
nm hello.o
```

Output:

```
                 U _printf     # U = undefined (needs to be resolved)
0000000000000000 T _main       # T = text (code) section, defined here
```

`U` means "this symbol is used but not defined here." `T` means "this symbol is defined here, in the code section."

## Stage 4: Linking

The linker resolves all undefined symbols by connecting object files and libraries together.

### Static linking

The library code is copied into your binary. The result is self-contained — no external dependencies at runtime.

```bash
gcc -static -o hello hello.o  # everything baked in
```

### Dynamic linking

The binary stores *references* to shared libraries (`.so` on Linux, `.dylib` on macOS, `.dll` on Windows). The actual code is loaded at runtime by the dynamic linker.

```bash
gcc -o hello hello.o  # default — dynamically linked
```

When you call `puts()`, your code doesn't jump directly to the function. It goes through two indirection tables:

**PLT (Procedure Linkage Table)** — a stub in your binary that handles the first call.

**GOT (Global Offset Table)** — a table of actual function addresses, filled in at runtime.

```
Your code calls puts()
    → jumps to PLT stub for puts
    → reads GOT entry for puts
    → first time: GOT points back to PLT, which calls the dynamic linker
    → dynamic linker resolves puts(), writes real address into GOT
    → all subsequent calls: GOT has the real address, direct jump
```

This is **lazy binding** — symbols are resolved on first use, not at program startup. Faster startup, slight overhead on first call.

:::note
The GOT is writable at runtime (the dynamic linker needs to update it). This makes it an attractive target for exploitation — overwriting a GOT entry redirects all future calls to that function. RELRO (RELocation Read-Only) is a mitigation that marks the GOT read-only after all symbols are resolved.
:::

## Executable formats

The executable file is a container format. Three dominate:

| Format | Platform | Inspect with |
|--------|----------|-------------|
| **ELF** (Executable and Linkable Format) | Linux, BSD, many Unix | `readelf -h`, `objdump -d` |
| **Mach-O** (Mach Object) | macOS, iOS | `otool -h`, `otool -tv` |
| **PE** (Portable Executable) | Windows | `dumpbin /headers` |

They all contain the same conceptual sections:

| Section | Contents |
|---------|----------|
| `.text` | Executable machine code |
| `.data` | Initialized global/static variables |
| `.bss` | Uninitialized global/static variables (zero-filled at load) |
| `.rodata` | Read-only data (string literals, constants) |
| Symbol table | Function/variable names and addresses |
| Relocation info | Where the linker needs to patch addresses |

```bash
# macOS: inspect a binary
otool -h hello          # header
otool -tv hello         # disassemble text section
otool -L hello          # list dynamic libraries

# Linux: inspect a binary
readelf -h hello        # header
readelf -S hello        # sections
objdump -d hello        # disassemble
ldd hello               # list dynamic libraries
```

### Apple framework naming

When reading macOS/iOS headers and symbols, these prefixes tell you which layer you're in:

| Prefix | Stands For | Layer |
|--------|-----------|-------|
| **CF** | Core Foundation | C-level primitives (CFString, CFArray) |
| **CG** | Core Graphics | 2D rendering, PDF, color |
| **NS** | NeXTSTEP | ObjC app-level (NSObject, NSString) |
| **UI** | User Interface | iOS touch-first UI (UIView, UIKit) |
| **AX** | Accessibility | Cross-process UI inspection |
| **IO** | I/O Kit | Kernel-userland device interface |
| **MTL** | Metal | GPU command submission |
| **AV** | Audio/Video | Media capture and playback |

## Debugging

Compile with `-g` to embed debug symbols — the mapping from machine code back to source lines and variable names.

```bash
gcc -g -O0 -o prog prog.c
lldb ./prog    # macOS
gdb ./prog     # Linux
```

Essential debugger commands (LLDB / GDB):

| Action | LLDB | GDB |
|--------|------|-----|
| Set breakpoint | `b main` | `break main` |
| Run | `run` or `r` | `run` or `r` |
| Step over | `next` or `n` | `next` or `n` |
| Step into | `step` or `s` | `step` or `s` |
| Continue | `continue` or `c` | `continue` or `c` |
| Print variable | `p variable` | `p variable` |
| Print expression | `p x + y` | `p x + y` |
| Backtrace | `bt` | `bt` |
| Examine memory | `x/16xb &var` | `x/16xb &var` |
| List source | `l` | `list` |
| Quit | `quit` | `quit` |

:::tip[The most useful command]
`x/Nfz address` — examine memory. `N` = count, `f` = format (x=hex, d=decimal, s=string, i=instruction), `z` = size (b=byte, h=halfword, w=word, g=giant/8 bytes). Example: `x/8xw $rsp` shows 8 words of hex starting at the stack pointer.
:::

## Experiment

Walk through every stage yourself:

```bash
# Write a minimal program
cat > hello.c << 'EOF'
#include <stdio.h>

int square(int x) { return x * x; }

int main(void) {
    printf("square(7) = %d\n", square(7));
    return 0;
}
EOF

# Stage 1: Preprocess — see how massive the output is
gcc -E hello.c -o hello.i
wc -l hello.i                     # thousands of lines from stdio.h alone

# Stage 2: Compile to assembly
gcc -S -O0 hello.c -o hello_O0.s  # unoptimized
gcc -S -O2 hello.c -o hello_O2.s  # optimized
diff hello_O0.s hello_O2.s        # see what the optimizer did

# Stage 3: Assemble to object file
gcc -c hello.c -o hello.o
nm hello.o                        # see symbols: _main defined, _printf undefined

# Stage 4: Link
gcc hello.o -o hello
nm hello                          # now _printf is resolved

# Inspect the final binary
otool -tv hello                   # disassembly (macOS)
otool -L hello                    # linked libraries
```

Compare `hello_O0.s` and `hello_O2.s`. At `-O2`, the compiler may inline `square` directly into `main`, eliminating the function call entirely. The function you wrote may not exist as a separate entity in the final binary.

## GNU vs LLVM toolchains

Two competing ecosystems for compiling C/C++:

**GNU toolchain**: GCC (compiler), GDB (debugger), GNU Make, GNU ld (linker). The original open-source toolchain. GCC includes `gcc` (C), `g++` (C++), `gccgo` (Go). GCC compiles to its own internal representation, then to target machine code.

**LLVM toolchain**: Clang (compiler), LLDB (debugger), lld (linker). Modular architecture built around **LLVM IR** — an architecture-independent intermediate representation. Clang compiles C/C++/Obj-C/Swift to LLVM IR, then the LLVM Code Generator translates IR to the target architecture (x86, ARM, MIPS, etc.).

Key difference: LLVM's modular IR means you can write new language frontends (input) or new architecture backends (output) independently. GCC has a similar internal representation but is less modular.

| | GCC | Clang/LLVM |
|---|-----|-----------|
| Debugger | GDB | LLDB |
| IR | GCC internal | LLVM IR (viewable with `clang -emit-llvm`) |
| Error messages | Good | Better (more precise, with fix-its) |
| macOS default | No (removed) | Yes (Apple Clang) |
| Linux default | Yes (most distros) | Growing |

On macOS, `gcc` is actually an alias for Apple Clang. Real GCC requires `brew install gcc`.

## Connections

- **[C Fundamentals](/c/fundamentals/)** — the source code that enters stage 1
- **[Functions and Program Flow](/c/functions-and-flow/)** — CALL/RET instructions are what function calls become after compilation
- **[Virtual Memory](/systems/memory/)** — the sections (.text, .data, .bss) map to regions in the process's virtual address space
- **[Stack Buffer Overflow](/security/stack-overflow/)** — understanding compilation is prerequisite to understanding binary exploitation
