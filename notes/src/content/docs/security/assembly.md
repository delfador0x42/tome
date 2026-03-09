---
title: Assembly Language
description: Writing machine code — the layer between you and the CPU.
sidebar:
  order: 1
---

The [reverse engineering page](/security/reverse-engineering/) covers reading assembly. This page covers writing it. Same language, different skill. Reading is pattern matching. Writing is understanding the machine deeply enough to speak its language directly.

## Why assembly

Assembly is the human-readable form of machine code. Every instruction maps 1:1 to bytes the CPU executes. No compiler between you and the hardware. No abstractions hiding what actually happens.

When you need it:

- **Shellcode** — hand-crafted payloads with no library dependencies, no relocations, position-independent
- **Exploit development** — ROP gadgets, stack pivots, bypassing protections
- **Bootloaders** — no OS, no libc, no runtime — just you and the CPU
- **Performance-critical inner loops** — when the compiler's output isn't good enough
- **Kernel code** — context switching, interrupt handlers, syscall entry points
- **Bare-metal embedded** — no OS, direct hardware register manipulation

Every CPU architecture has its own assembly language. x86-64 and ARM64 are the two that matter today.

## x86-64 fundamentals

Two syntaxes exist:

| | Intel | AT&T |
|---|---|---|
| Order | `mov dst, src` | `movq %src, %dst` |
| Registers | `rax` | `%rax` |
| Immediates | `42` | `$42` |
| Memory | `[rbp-8]` | `-8(%rbp)` |
| Used by | NASM, IDA, most RE tools | GCC, GDB default, GNU as |

We use Intel syntax. It reads like assignment: `mov rax, 42` means `rax = 42`.

### Registers

```
64-bit   32-bit   16-bit   8-bit    Purpose
───────  ───────  ───────  ───────  ──────────────────────────
RAX      EAX      AX       AL/AH   Return value, accumulator
RBX      EBX      BX       BL/BH   General purpose (callee-saved)
RCX      ECX      CX       CL/CH   4th arg, counter
RDX      EDX      DX       DL/DH   3rd arg, data
RSI      ESI      SI       SIL     2nd argument
RDI      EDI      DI       DIL     1st argument
RSP      ESP      SP       SPL     Stack pointer
RBP      EBP      BP       BPL     Base pointer (callee-saved)
R8-R15   R8D-R15D R8W-R15W R8B-R15B Additional GP registers
```

Writing to a 32-bit register (e.g., `mov eax, 42`) zero-extends into the full 64-bit register. Writing to 8-bit or 16-bit does NOT zero-extend — the upper bits are preserved. This matters for shellcode and avoiding null bytes.

:::note[Why EAX instead of RAX?]
`mov eax, 0` is 5 bytes. `mov rax, 0` is 7 bytes (needs REX prefix). Compilers use 32-bit operands whenever possible to save code size. `xor eax, eax` is 2 bytes and zeros all of RAX due to zero-extension.
:::

## Core instructions

Every instruction modifies registers, memory, or the flags register. Know what each one touches.

### Data movement

```nasm
mov rax, 42           ; rax = 42 (immediate to register)
mov rax, rbx          ; rax = rbx (register to register)
mov rax, [rbp-8]      ; rax = *(rbp-8) (memory to register)
mov [rbp-8], rax      ; *(rbp-8) = rax (register to memory)
; You CANNOT mov memory to memory. Must go through a register.

lea rdi, [rel msg]    ; rdi = address of msg (NO memory access)
                      ; lea computes the address, mov would load the value

movzx eax, byte [rsi] ; zero-extend byte to 32-bit
movsx eax, byte [rsi] ; sign-extend byte to 32-bit
```

`lea` (load effective address) is the Swiss Army knife. It does pointer math without touching memory. `lea rax, [rbx + rcx*4 + 8]` computes `rbx + rcx*4 + 8` and stores the result — useful for array indexing and arbitrary arithmetic in one instruction.

### Arithmetic

```nasm
add rax, rbx          ; rax += rbx          (sets CF, OF, ZF, SF)
sub rax, 1            ; rax -= 1            (sets flags)
imul rax, rbx         ; rax *= rbx (signed) (sets CF, OF)
inc rcx               ; rcx++               (sets flags, NOT CF)
dec rcx               ; rcx--               (sets flags, NOT CF)
neg rax               ; rax = -rax          (two's complement)

; Division is weird — uses implicit registers
; rdx:rax / operand → quotient in rax, remainder in rdx
xor edx, edx          ; clear rdx (unsigned) or use cqo (signed)
div rbx               ; rax = rdx:rax / rbx, rdx = remainder
```

### Bitwise

```nasm
and rax, 0xFF         ; mask to low byte
or  rax, rbx          ; bitwise OR
xor rax, rax          ; rax = 0 (fastest way, 2 bytes, no immediate)
not rax               ; bitwise NOT (flip all bits)
shl rax, 3            ; shift left 3 — multiply by 8
shr rax, 1            ; logical shift right 1 — unsigned divide by 2
sar rax, 1            ; arithmetic shift right — signed divide by 2
                      ; (preserves sign bit)
```

### Control flow

```nasm
cmp rax, rbx          ; compute rax - rbx, set flags, discard result
test rax, rax         ; compute rax & rax, set flags — check if zero/negative

je  label             ; jump if equal         (ZF=1)
jne label             ; jump if not equal     (ZF=0)
jl  label             ; jump if less (signed) (SF≠OF)
jg  label             ; jump if greater       (ZF=0 and SF=OF)
jb  label             ; jump if below (unsigned) (CF=1)
ja  label             ; jump if above (unsigned) (CF=0 and ZF=0)
jmp label             ; unconditional jump

; Conditional move (avoids branch misprediction)
cmovl rax, rbx        ; if less: rax = rbx (no branch)
```

:::tip[test vs cmp]
`test rax, rax` is the idiomatic way to check if a register is zero or negative. It's faster than `cmp rax, 0` because it doesn't need an immediate operand. You'll see this pattern constantly in compiled code.
:::

### Stack and function calls

```nasm
push rax              ; rsp -= 8; [rsp] = rax
pop  rax              ; rax = [rsp]; rsp += 8

call function         ; push rip (return address); jmp function
ret                   ; pop rip (jump back to caller)
```

The stack grows downward. `push` decrements RSP, `pop` increments it. Every `call` pushes 8 bytes (the return address). The callee is responsible for cleaning up the stack before `ret`.

### System calls

The interface between user space and the kernel. On Linux x86-64:

```nasm
; Syscall number in RAX
; Arguments: RDI, RSI, RDX, R10, R8, R9
; Return value in RAX
; RCX and R11 are clobbered by the kernel

mov rax, 1            ; sys_write
mov rdi, 1            ; fd = stdout
lea rsi, [rel msg]    ; buffer
mov rdx, 14           ; length
syscall               ; trap to kernel
```

## A complete program

Hello World in x86-64 assembly, Linux:

```nasm
; hello.asm — NASM syntax, Linux x86-64
section .data
    msg db "Hello, world!", 0x0a    ; string + newline (14 bytes)

section .text
    global _start

_start:
    ; write(1, msg, 14)
    mov rax, 1              ; sys_write
    mov rdi, 1              ; fd = stdout
    lea rsi, [rel msg]      ; buffer address
    mov rdx, 14             ; byte count
    syscall

    ; exit(0)
    mov rax, 60             ; sys_exit
    xor rdi, rdi            ; status = 0
    syscall
```

Build and run:

```bash
nasm -f elf64 hello.asm -o hello.o
ld hello.o -o hello
./hello
```

No libc, no runtime, no `main()`. The linker entry point is `_start`. The program does two syscalls and exits. That's all a program is at the lowest level.

### macOS variant

macOS uses Mach-O format and different syscall numbers (BSD syscalls have `0x2000000` added):

```nasm
; hello.asm — NASM syntax, macOS x86-64
section .data
    msg db "Hello, world!", 0x0a

section .text
    global _main

_main:
    mov rax, 0x2000004      ; sys_write (macOS)
    mov rdi, 1
    lea rsi, [rel msg]
    mov rdx, 14
    syscall

    mov rax, 0x2000001      ; sys_exit (macOS)
    xor rdi, rdi
    syscall
```

```bash
nasm -f macho64 hello.asm -o hello.o
ld -lSystem hello.o -o hello    # link against libSystem
./hello
```

:::caution[macOS differences]
macOS requires linking against libSystem (even for raw syscalls in recent versions), uses `_main` instead of `_start`, and the syscall numbers differ. Position-independent code is mandatory for shared libraries. Always use `[rel label]` for data references.
:::

## ARM64 assembly

Different architecture, different philosophy. ARM is RISC — fewer, simpler, fixed-width instructions.

```asm
// ARM64 (AArch64) Hello World — Linux
.data
msg: .ascii "Hello, world!\n"

.text
.global _start
_start:
    mov x8, #64             // sys_write
    mov x0, #1              // fd = stdout
    ldr x1, =msg            // buffer address
    mov x2, #14             // length
    svc #0                  // supervisor call (syscall)

    mov x8, #93             // sys_exit
    mov x0, #0
    svc #0
```

Key differences from x86-64:

| | x86-64 | ARM64 |
|---|---|---|
| Instruction width | Variable (1-15 bytes) | Fixed (4 bytes) |
| Memory access | Any instruction can access memory | Load/store only — must load to register first |
| Registers | 16 GP (RAX-R15) | 31 GP (x0-x30) + SP, XZR |
| Condition codes | Flags set implicitly by arithmetic | Flags set only with `s` suffix (`adds`, `subs`) |
| Immediates | Large immediates allowed | Limited — use `movz`/`movk` for large constants |

ARM can't do `add x0, x1, [x2]` — it must `ldr x3, [x2]` first, then `add x0, x1, x3`. This constraint makes the pipeline simpler and faster per clock, which is why ARM dominates mobile and is taking over servers.

## Calling convention

How functions pass arguments and return values. This is the contract between caller and callee. Break it and you corrupt the stack.

### System V AMD64 ABI (Linux, macOS, BSD)

```
Arguments (integer/pointer):  RDI, RSI, RDX, RCX, R8, R9
Arguments (floating point):   XMM0-XMM7
Return value:                 RAX (and RDX for 128-bit)
Caller-saved (volatile):      RAX, RCX, RDX, RSI, RDI, R8-R11
Callee-saved (non-volatile):  RBX, RBP, R12-R15, RSP
Stack alignment:              16-byte aligned BEFORE call instruction
```

The caller pushes arguments 7+ onto the stack (right to left). The `call` instruction pushes 8 bytes (return address), misaligning the stack. The callee must realign if needed.

### Calling C from assembly

```nasm
; call_printf.asm
extern printf

section .data
    fmt db "Result: %d", 0x0a, 0    ; format string (null-terminated)

section .text
    global main

main:
    push rbp
    mov  rbp, rsp

    ; printf("Result: %d\n", 42)
    lea  rdi, [rel fmt]     ; 1st arg: format string
    mov  esi, 42            ; 2nd arg: value (32-bit is fine, zero-extends)
    xor  eax, eax           ; AL = 0 = number of vector (SSE) args
    call printf             ; libc handles the rest

    xor  eax, eax           ; return 0
    pop  rbp
    ret
```

```bash
nasm -f elf64 call_printf.asm -o call_printf.o
gcc call_printf.o -o call_printf -no-pie
./call_printf
```

:::note[xor eax, eax before printf]
For variadic functions (like `printf`), AL must contain the number of floating-point arguments passed in XMM registers. If you forget to zero it, `printf` may try to save XMM registers and crash. This is a common gotcha.
:::

### Calling assembly from C

Write a function in assembly that follows the calling convention, then call it from C:

```nasm
; add.asm — a function callable from C
section .text
    global add_numbers      ; export symbol

add_numbers:                ; int add_numbers(int a, int b)
    lea eax, [rdi + rsi]   ; eax = rdi + rsi (return value in eax)
    ret
```

```c
// main.c
#include <stdio.h>
extern int add_numbers(int a, int b);

int main(void) {
    printf("%d\n", add_numbers(17, 25));  // prints 42
    return 0;
}
```

```bash
nasm -f elf64 add.asm -o add.o
gcc main.c add.o -o test_add
./test_add
```

## Inline assembly

Embed assembly directly in C. Use for instructions the compiler can't emit (`rdtsc`, `cpuid`, special registers).

```c
// Read the CPU timestamp counter
static inline uint64_t rdtsc(void) {
    uint32_t lo, hi;
    __asm__ volatile (
        "rdtsc"
        : "=a"(lo), "=d"(hi)   // outputs: lo in EAX, hi in EDX
        // no inputs
        // no clobbers (rdtsc only touches EAX, EDX)
    );
    return ((uint64_t)hi << 32) | lo;
}

// Atomic compare-and-swap
static inline int cas(int *ptr, int expected, int desired) {
    int result;
    __asm__ volatile (
        "lock cmpxchg %[desired], %[ptr]"
        : "=a"(result), [ptr] "+m"(*ptr)      // outputs
        : "a"(expected), [desired] "r"(desired) // inputs
        : "cc", "memory"                        // clobbers
    );
    return result;
}
```

The constraint syntax: `"=a"(var)` means "output in EAX, store in `var`". `"r"(var)` means "any register, load from `var`". `"+m"(*ptr)` means "memory operand, both read and written". `"cc"` means condition codes are clobbered. `"memory"` means arbitrary memory may be accessed (acts as a compiler barrier).

:::caution[Inline assembly is fragile]
The compiler can't optimize through inline assembly. It doesn't know what your code does. Wrong constraints = silent corruption. Prefer compiler intrinsics (`__builtin_*`, `_mm_*`) when they exist. Use inline assembly only for instructions with no intrinsic equivalent.
:::

## Experiment

```bash
# Assemble and run (Linux)
nasm -f elf64 hello.asm -o hello.o && ld hello.o -o hello && ./hello

# Examine the raw bytes
objdump -d -M intel hello
xxd hello.o | head -20

# Step through in GDB
gdb ./hello
(gdb) break _start
(gdb) run
(gdb) info registers
(gdb) stepi                    # execute one instruction
(gdb) x/5i $rip               # show next 5 instructions
(gdb) x/8xg $rsp              # show 8 qwords at stack pointer

# Write a function in assembly, call it from C, debug it
nasm -f elf64 add.asm -o add.o
gcc -g main.c add.o -o test_add
gdb ./test_add
(gdb) break add_numbers
(gdb) run
(gdb) info registers rdi rsi   # see the arguments arrive
(gdb) stepi                    # watch the computation
(gdb) info registers rax       # see the return value

# On macOS, use LLDB instead
lldb ./hello
(lldb) breakpoint set -n _main
(lldb) run
(lldb) register read
(lldb) disassemble --frame
(lldb) si                      # step one instruction
```

Compile a simple C function with `gcc -S -O0` and `gcc -S -O2`. Compare the output. See how the optimizer eliminates stack frames, replaces multiplication with shifts, and reorders instructions. Then write the optimized version by hand. That's how you learn what the machine actually does.

## Connections

- **[Hardware](/foundations/hardware/)** — registers, caches, pipelines — assembly is the direct interface to all of it
- **[Reverse Engineering](/security/reverse-engineering/)** — same instructions, opposite direction; writing assembly makes reading it trivial
- **[Shellcode](/security/shellcode/)** — shellcode IS hand-written assembly with extra constraints (no nulls, position-independent)
- **[Stack Buffer Overflow](/security/stack-overflow/)** — understanding the stack layout in assembly is prerequisite to exploiting it
- **[Binary Protections](/security/binary-protections/)** — NX, ASLR, stack canaries — understanding what they protect requires understanding what assembly does to the stack
