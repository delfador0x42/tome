---
title: Reverse Engineering
description: Reading compiled code when you don't have the source.
sidebar:
  order: 5
---

Reverse engineering is reading the output of the compiler to understand what a program does. You do this when there's no source code — malware analysis, vulnerability research, CTF challenges, understanding proprietary software. The binary is just compiled C (or C++, Rust, Go). RE is decompiling it in your head.

## CPU registers

The CPU's working memory. Registers are tiny, fast storage inside the processor — an operation on a register takes 1 cycle. Everything the CPU does involves moving data between registers and memory.

x86-64 general purpose registers:

```
Register  Purpose                          Calling Convention
────────  ───────────────────────────────   ──────────────────
RAX       return value, accumulator         caller-saved
RBX       general purpose                   callee-saved
RCX       4th argument, counter             caller-saved
RDX       3rd argument, data                caller-saved
RSI       2nd argument, source index        caller-saved
RDI       1st argument, destination index   caller-saved
R8        5th argument                      caller-saved
R9        6th argument                      caller-saved
R10-R11   temporary                         caller-saved
R12-R15   general purpose                   callee-saved
```

Special registers:

```
RSP  — stack pointer: always points to the top of the stack
RBP  — base pointer: marks the bottom of the current stack frame
RIP  — instruction pointer: address of the NEXT instruction to execute
RFLAGS — status flags set by arithmetic/comparison operations
         ZF (zero flag): result was zero
         CF (carry flag): unsigned overflow
         SF (sign flag): result was negative
         OF (overflow flag): signed overflow
```

:::note[RIP is the target]
In exploitation, controlling RIP means controlling execution. A stack overflow overwrites the saved return address, which gets loaded into RIP when the function returns. That's the whole game.
:::

## Reading assembly

Two syntaxes exist. Intel (destination first) is more common in RE. AT&T (source first) is the GCC/GDB default.

```asm
; Intel syntax               ; AT&T syntax
mov rax, rbx                 ; movq %rbx, %rax
mov rax, [rbx]               ; movq (%rbx), %rax
mov rax, [rbx+8]             ; movq 8(%rbx), %rax
```

The essential instructions:

```asm
mov  dst, src      ; copy src to dst
push val           ; decrement RSP, store val at [RSP]
pop  dst           ; load [RSP] into dst, increment RSP
add  dst, src      ; dst += src
sub  dst, src      ; dst -= src
xor  dst, src      ; dst ^= src  (xor reg, reg → zero it)
lea  dst, [addr]   ; load effective address (pointer math, no memory access)

cmp  a, b          ; compute a - b, set flags, discard result
test a, b          ; compute a & b, set flags, discard result
jmp  addr          ; unconditional jump
je/jz  addr        ; jump if equal (ZF=1)
jne/jnz addr       ; jump if not equal (ZF=0)
jl/jg  addr        ; jump if less/greater (signed)
jb/ja  addr        ; jump if below/above (unsigned)

call addr          ; push return address, jump to addr
ret                ; pop return address, jump to it
nop                ; do nothing (1 byte: 0x90)
```

## Reading a function

```c
int add(int a, int b) {
    return a + b;
}
```

Compiles to (Intel syntax, no optimization):

```asm
add:
    push rbp              ; save caller's base pointer
    mov  rbp, rsp         ; set up our stack frame
    mov  [rbp-4], edi     ; store first arg (a) on stack
    mov  [rbp-8], esi     ; store second arg (b) on stack
    mov  eax, [rbp-4]     ; load a into eax
    add  eax, [rbp-8]     ; eax += b
    pop  rbp              ; restore caller's base pointer
    ret                   ; return (result in eax)
```

With optimization (`-O2`):

```asm
add:
    lea eax, [rdi+rsi]    ; eax = rdi + rsi (one instruction)
    ret
```

The optimizer eliminated the stack frame entirely. `lea` does the addition without touching memory. Understanding optimization levels matters — release binaries look very different from debug builds.

## Recognizing patterns

**if/else:**
```asm
cmp  eax, 5        ; compare eax to 5
jne  .else_branch  ; if not equal, jump to else
; ... then branch ...
jmp  .end_if
.else_branch:
; ... else branch ...
.end_if:
```

**for loop:**
```asm
mov  ecx, 0        ; i = 0
.loop:
cmp  ecx, 10       ; i < 10?
jge  .done          ; if not, exit
; ... loop body ...
inc  ecx            ; i++
jmp  .loop
.done:
```

**Function call (System V AMD64 ABI):**
```asm
mov  edi, 1         ; first arg
lea  rsi, [msg]     ; second arg (pointer)
mov  edx, 13        ; third arg
call write          ; write(1, msg, 13)
```

## Tools

**Static analysis** (no execution):
- **Ghidra** (NSA, free) — decompiler, produces pseudo-C from assembly
- **IDA Pro** (commercial) — industry standard disassembler
- **objdump / otool** — quick command-line disassembly
- **strings** — extract ASCII/Unicode strings from binaries
- **nm** — list symbols (function names, global variables)
- **readelf** — ELF header, sections, segments, symbols

**Dynamic analysis** (run the binary):
- **GDB** (Linux) — breakpoints, step through execution, inspect memory
- **LLDB** (macOS) — same capabilities, different commands
- **strace/dtruss** — trace system calls
- **ltrace** — trace library calls

:::tip[Start with strings and nm]
Before opening a disassembler, run `strings` and `nm`. You'll often find function names, error messages, format strings, and hardcoded paths that tell you what the binary does without reading a single instruction.
:::

## The process

```
1. Recon        strings, file, nm, checksec — what is this binary?
2. Entry point  Find main() or the interesting function
3. Control flow Map the jumps and calls — draw the function graph
4. Data flow    Track what goes into registers and where it comes from
5. Reconstruct  Write pseudocode for each function
6. Verify       Run it in a debugger to confirm your understanding
```

## Experiment

```bash
# macOS — disassemble a binary
otool -tv /bin/ls | head -100

# Linux — disassemble with Intel syntax
objdump -d -M intel /bin/ls | head -100

# Find interesting strings
strings /bin/ls | head -50

# List symbols
nm -g /bin/ls 2>/dev/null || nm /usr/bin/ls 2>/dev/null

# Dynamic analysis with LLDB (macOS)
lldb /bin/echo
(lldb) breakpoint set --name main
(lldb) run hello
(lldb) disassemble --frame
(lldb) register read
(lldb) memory read --size 8 --count 16 $rsp

# Dynamic analysis with GDB (Linux)
gdb /bin/echo
(gdb) break main
(gdb) run hello
(gdb) disas
(gdb) info registers
(gdb) x/16xg $rsp
```

:::caution[Stripped binaries]
Release binaries are usually stripped — `nm` returns nothing, function names are gone. You identify functions by their behavior, not their name. Look for prologue patterns (`push rbp; mov rbp, rsp`), syscall numbers, and string references.
:::

## Connections

- **[Shellcode](/security/shellcode/)** — reading shellcode IS reading assembly; same skill
- **[Binary Protections](/security/binary-protections/)** — `checksec` and `readelf` are RE tools; knowing what protections are active shapes your analysis
- **[Stack Buffer Overflow](/security/stack-overflow/)** — finding overflows in assembly means spotting unbounded copies
- **[Secure Coding](/security/secure-coding/)** — RE reveals whether secure coding practices were actually followed
