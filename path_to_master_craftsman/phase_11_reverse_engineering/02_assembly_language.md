# x86 Assembly Language

## Data Movement

Everything the CPU does is move data and transform it. Five categories
of data movement exist on x86. One is notably absent.

### Immediate to Register

```asm
mov eax, 0x41        ; EAX = 0x41
mov rdi, 0xdeadbeef  ; RDI = 0xDEADBEEF
```

Constant baked into the instruction encoding. Fast — no memory access.

### Register to Register

```asm
mov rbx, rax         ; RBX = RAX
mov ecx, edx         ; ECX = EDX (upper 32 bits of RCX cleared)
```

### Immediate to Memory

```asm
mov dword [rbp-0x4], 0x0    ; 4 bytes at [rbp-4] = 0
mov qword [rsp], 0x1        ; 8 bytes at [rsp] = 1
```

You must specify the size (byte/word/dword/qword) because the assembler
cannot infer it from an immediate alone.

### Register to Memory / Memory to Register

```asm
mov [rbp-0x8], rax   ; store RAX to stack local
mov rax, [rbp-0x8]   ; load stack local into RAX
mov eax, [rdi+0x10]  ; load dword at rdi+16 (struct field access)
```

Addressing modes — how memory operands are computed:

```
 [reg]                  — direct:   address in register
 [reg + offset]         — base+disp: struct field, stack local
 [reg + reg*scale]      — indexed:  array access (scale: 1, 2, 4, 8)
 [reg + reg*scale + offset] — full: array of structs
```

### Memory to Memory: DOES NOT EXIST

x86 cannot move memory-to-memory in a single instruction. You must
go through a register:

```asm
mov rax, [src]       ; load from source
mov [dst], rax       ; store to destination
```

Exception: string instructions (MOVSB/MOVSW/MOVSD/MOVSQ) copy from
[RSI] to [RDI], but those are specialized — the general MOV cannot.

## LEA: Load Effective Address

```asm
lea rax, [rbx + rcx*4 + 0x10]
```

LEA computes the address but does NOT dereference it. It is the
compiler's favorite trick for fast arithmetic:

```asm
lea rax, [rdi + rdi*2]   ; RAX = RDI * 3 (no MUL needed)
lea rax, [rdi + 0x5]     ; RAX = RDI + 5 (no ADD needed, preserves flags)
```

When you see LEA with no obvious pointer context, it is arithmetic.

## Arithmetic and Logic

```
 Instruction     | Operation              | Flags affected
-----------------+------------------------+----------------
 ADD dst, src    | dst = dst + src        | CF, ZF, SF, OF
 SUB dst, src    | dst = dst - src        | CF, ZF, SF, OF
 INC dst         | dst = dst + 1          | ZF, SF, OF (not CF)
 DEC dst         | dst = dst - 1          | ZF, SF, OF (not CF)
 IMUL dst, src   | dst = dst * src (signed)| CF, OF
 MUL src         | RDX:RAX = RAX * src    | CF, OF
 DIV src         | RAX = RDX:RAX / src    | undefined
                 | RDX = RDX:RAX % src    |
 NEG dst         | dst = -dst (two's comp)| CF, ZF, SF, OF
```

```
 AND dst, src    | dst = dst & src        | ZF, SF (CF=OF=0)
 OR  dst, src    | dst = dst | src        | ZF, SF (CF=OF=0)
 XOR dst, src    | dst = dst ^ src        | ZF, SF (CF=OF=0)
 NOT dst         | dst = ~dst             | none
 SHL dst, cnt    | dst = dst << cnt       | CF = last bit shifted out
 SHR dst, cnt    | dst = dst >> cnt (logical)  | CF
 SAR dst, cnt    | dst = dst >> cnt (arithmetic)| CF (preserves sign)
```

Pattern: `xor eax, eax` is the canonical way to zero a register.
Shorter encoding than `mov eax, 0` and breaks dependency chains.

## Comparison and Branching

```asm
cmp rax, rbx        ; compute RAX - RBX, set flags, discard result
je  equal_label      ; jump if ZF=1 (RAX == RBX)
jne not_equal        ; jump if ZF=0
jg  greater          ; jump if RAX > RBX (signed)
jl  less             ; jump if RAX < RBX (signed)
ja  above            ; jump if RAX > RBX (unsigned)
jb  below            ; jump if RAX < RBX (unsigned)
jmp always           ; unconditional jump
```

```asm
test rax, rax        ; compute RAX & RAX, set flags
jz  is_zero          ; jump if RAX == 0 (ZF=1)
jnz not_zero         ; jump if RAX != 0
js  is_negative      ; jump if sign bit set
```

`test reg, reg` is the canonical null-pointer / zero check.
`test al, 1` checks if the low bit is set (odd number test).

## Stack Operations

The stack grows DOWN on x86. RSP points to the top (lowest address).

```
 High addresses
 ┌──────────────┐
 │  prev frame  │
 ├──────────────┤ ← RBP (frame pointer)
 │  saved RBP   │
 ├──────────────┤
 │  local vars  │
 ├──────────────┤
 │  ...         │
 ├──────────────┤ ← RSP (stack pointer)
 │  (free)      │
 └──────────────┘
 Low addresses
```

```asm
push rax        ; RSP -= 8; [RSP] = RAX
pop  rbx        ; RBX = [RSP]; RSP += 8
```

PUSH decrements RSP then stores. POP loads then increments RSP.
On x64, PUSH/POP always operate on 8 bytes.

## Function Prologue and Epilogue

Standard frame-pointer prologue:

```asm
; === PROLOGUE ===
push rbp              ; save caller's frame pointer
mov  rbp, rsp         ; establish our frame pointer
sub  rsp, 0x20        ; allocate 32 bytes for locals

; === FUNCTION BODY ===
mov  [rbp-0x8], rdi   ; first arg → local variable
; ...

; === EPILOGUE ===
mov  rsp, rbp         ; deallocate locals (or: leave)
pop  rbp              ; restore caller's frame pointer
ret                   ; pop return address into RIP
```

Optimized code often omits the frame pointer (`-fomit-frame-pointer`).
RBP becomes a general-purpose register, and locals are accessed via
RSP-relative offsets. This makes stack traces harder to follow.

## CALL and RET

```asm
call function_addr    ; push RIP (return addr); RIP = function_addr
ret                   ; pop into RIP (return to caller)
```

At the moment of CALL, the stack must be 16-byte aligned (SysV ABI).
CALL itself pushes 8 bytes (the return address), so upon entry to the
called function, RSP is 8 mod 16. The prologue's `push rbp` restores
16-byte alignment.

## REP Prefix (String Operations)

```asm
rep movsb       ; copy RCX bytes from [RSI] to [RDI]; RCX=0 when done
rep stosb       ; fill RCX bytes at [RDI] with AL
repne scasb     ; scan [RDI] for AL, up to RCX bytes
```

These are memcpy, memset, and strlen under the hood. The compiler
emits them for small known-size copies. Recognizing them helps you
identify standard library operations in disassembly.

## NOP and Alignment

```asm
nop                     ; 1-byte: 0x90
nop dword [rax]         ; multi-byte NOP (used for alignment padding)
```

NOPs between functions align the next function to a 16-byte boundary
for instruction fetch efficiency. Ignore them during analysis.
