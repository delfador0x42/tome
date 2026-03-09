# x86 Architecture for Reverse Engineering

## The Register File

A CPU register is a storage cell inside the processor core itself — zero latency,
one cycle access. x86 has a small set of them. You must know every one by name.

## General Purpose Registers (32-bit / 64-bit)

```
 64-bit  | 32-bit | 16-bit | 8-hi | 8-lo | Primary Role
---------+--------+--------+------+------+---------------------------
 RAX     | EAX    | AX     | AH   | AL   | Accumulator, return value
 RBX     | EBX    | BX     | BH   | BL   | Base (callee-saved)
 RCX     | ECX    | CX     | CH   | CL   | Counter (loop, shift)
 RDX     | EDX    | DX     | DH   | DL   | Data, I/O, mul/div extend
 RSI     | ESI    | SI     |  —   | SIL  | Source index
 RDI     | EDI    | DI     |  —   | DIL  | Destination index
 RBP     | EBP    | BP     |  —   | BPL  | Base/frame pointer
 RSP     | ESP    | SP     |  —   | SPL  | Stack pointer
```

x64 added eight more general purpose registers: R8 through R15.
Their sub-registers follow a different naming pattern:

```
 R8  → R8D  (32-bit), R8W  (16-bit), R8B  (8-bit)
 R9  → R9D,           R9W,           R9B
 ...
 R15 → R15D,          R15W,          R15B
```

## Register Naming: How Sub-Registers Map

```
 63                             31              15      7       0
 ┌──────────────────────────────┬───────────────┬───────┬───────┐
 │              RAX             │     EAX       │  AX   │  AL   │
 │                              │               │ AH:AL │       │
 └──────────────────────────────┴───────────────┴───────┴───────┘
```

Writing to EAX zero-extends into RAX (upper 32 bits cleared).
Writing to AX does NOT zero-extend — upper bits of EAX preserved.
Writing to AL does NOT zero-extend — upper bits of AX preserved.

This asymmetry matters. A `mov eax, 5` clears bits 63-32.
A `mov ax, 5` leaves bits 63-16 untouched. Know the difference.

## The Instruction Pointer: EIP / RIP

RIP holds the address of the next instruction to execute. You cannot
MOV into RIP directly. It changes via:

- Sequential execution (RIP += instruction length)
- JMP / Jcc (conditional jumps)
- CALL (pushes return address, jumps to target)
- RET (pops address into RIP)
- Interrupts and exceptions

RIP-relative addressing (x64 only): `lea rax, [rip + 0x1234]`
This is how position-independent code references data. The assembler
computes the offset at build time. At runtime, RIP holds the current
address, so `rip + offset` resolves to the correct absolute address
regardless of where the binary is loaded. Critical for PIE/ASLR.

## EFLAGS / RFLAGS

A 64-bit register where individual bits are condition flags. The flags
you care about for RE:

```
 Bit | Flag | Name        | Set When
-----+------+-------------+------------------------------------------
  0  |  CF  | Carry       | Unsigned overflow (result doesn't fit)
  2  |  PF  | Parity      | Low byte has even number of 1-bits
  6  |  ZF  | Zero        | Result is zero
  7  |  SF  | Sign        | Result is negative (MSB = 1)
 10  |  DF  | Direction   | String ops decrement (REP MOVSB direction)
 11  |  OF  | Overflow    | Signed overflow
```

CMP and TEST set flags without storing a result:
- `CMP a, b` computes `a - b`, sets flags, discards result
- `TEST a, b` computes `a & b`, sets flags, discards result

Conditional jumps read these flags:
- `JE` / `JZ`  — jump if ZF=1 (equal / zero)
- `JNE` / `JNZ` — jump if ZF=0
- `JG`  — jump if greater (signed): ZF=0 and SF=OF
- `JL`  — jump if less (signed): SF != OF
- `JA`  — jump if above (unsigned): CF=0 and ZF=0
- `JB`  — jump if below (unsigned): CF=1

## x86 (32-bit) vs x64 Differences

| Aspect              | x86 (IA-32)            | x64 (AMD64)                |
|---------------------|------------------------|----------------------------|
| GPR count           | 8                      | 16 (added R8-R15)          |
| GPR width           | 32-bit                 | 64-bit                     |
| Address space       | 4 GB                   | 128 TB (48-bit virtual)    |
| Default operand     | 32-bit                 | 32-bit (REX prefix → 64)   |
| Calling convention  | Stack-based (cdecl)    | Register-based (SysV ABI)  |
| Instruction pointer | EIP                    | RIP (+ RIP-relative addr)  |
| Stack alignment     | 4-byte                 | 16-byte (at CALL)          |

The REX prefix (0x40-0x4F) is how x64 encodes access to R8-R15 and
64-bit operand sizes. You will see it constantly in x64 disassembly.

## Segment Registers

```
 CS — Code segment     (used by CPU, do not touch)
 DS — Data segment     (flat model: base 0)
 SS — Stack segment    (flat model: base 0)
 ES — Extra segment    (string ops destination)
 FS — Thread-local storage (Linux: points to TLS)
 GS — Per-CPU data (kernel); TLS on some platforms
```

In modern flat-memory x64 Linux, CS/DS/SS/ES bases are 0. FS and GS
are the only ones actively used — FS typically points to the thread
control block. `fs:[0x28]` is the stack canary on glibc systems.

## What This Means for RE

When you open a binary in a disassembler, you are reading a sequence of
register manipulations and memory accesses built from these primitives.
Every function is: set up registers, do arithmetic, read/write memory,
branch on flags, return a value in RAX. That is the entire model.
