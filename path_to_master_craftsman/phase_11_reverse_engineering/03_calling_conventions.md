# Calling Conventions

A calling convention is the contract between caller and callee: where
arguments go, who cleans the stack, which registers are preserved.
Misidentifying the convention means misreading every function call.

## cdecl (C Declaration) — 32-bit Default

Arguments pushed right-to-left on the stack. Caller cleans up after.

```asm
; C: result = add(1, 2, 3);
push 3              ; arg3 (rightmost pushed first)
push 2              ; arg2
push 1              ; arg1
call add
add  esp, 12        ; caller cleans 3 args * 4 bytes = 12
mov  [result], eax  ; return value in EAX
```

```
 Stack at entry to add():
 ┌──────────────┐
 │  arg3 = 3    │  [esp+12]
 ├──────────────┤
 │  arg2 = 2    │  [esp+8]
 ├──────────────┤
 │  arg1 = 1    │  [esp+4]
 ├──────────────┤
 │  return addr │  [esp]     ← ESP points here
 └──────────────┘
```

**Signature in disassembly:** `add esp, N` after the call.
N / 4 = number of arguments (assuming all 4-byte args).

## stdcall — Win32 API Convention

Same argument passing as cdecl (right-to-left on stack), but the
callee cleans the stack with `ret N`.

```asm
push 2
push 1
call MessageBoxA     ; stdcall — callee cleans
; no ADD ESP here — callee already cleaned it

; inside MessageBoxA:
; ...
ret 8                ; pop return addr + clean 8 bytes (2 args)
```

**Signature:** `ret N` where N > 0 inside the callee.
No `add esp` after the call site.

## fastcall — First Args in Registers

Microsoft fastcall: first two integer args in ECX, EDX. Rest on stack.
Callee cleans the stack.

```asm
; C: result = fast_func(10, 20, 30);
push 30             ; arg3 on stack
mov  edx, 20        ; arg2 in EDX
mov  ecx, 10        ; arg1 in ECX
call fast_func
```

**Signature:** ECX/EDX loaded before CALL, fewer stack pushes than
expected for the number of arguments.

## System V AMD64 ABI — x64 Linux/macOS Default

The convention you will encounter most often in modern RE work.

```
 Argument  | Integer/Pointer  | Floating Point
-----------+------------------+---------------
 1st       | RDI              | XMM0
 2nd       | RSI              | XMM1
 3rd       | RDX              | XMM2
 4th       | RCX              | XMM3
 5th       | R8               | XMM4
 6th       | R9               | XMM5
 7th+      | stack            | XMM6-7, then stack
```

Return value: RAX (integer), XMM0 (float).
128-bit return: RDX:RAX.

```asm
; C: write(1, buf, len);
mov  edi, 1          ; fd = STDOUT
lea  rsi, [buf]      ; buffer address
mov  edx, len        ; length
call write
; return value in RAX
```

**Caller-saved (volatile):** RAX, RCX, RDX, RSI, RDI, R8-R11
The callee may destroy these. Caller must save them if needed.

**Callee-saved (non-volatile):** RBX, RBP, R12-R15
The callee must restore these before returning. If you see `push rbx`
in a prologue, the function uses RBX internally and will restore it.

**Stack alignment:** RSP must be 16-byte aligned before CALL.

## Identifying Conventions in Disassembly

1. **Look at the call site.** Are arguments loaded into RDI/RSI/RDX
   (SysV) or pushed onto the stack (cdecl/stdcall)?

2. **Look after the call.** Is there `add esp, N`? That is cdecl.
   No cleanup? Callee-cleaned (stdcall) or register-based (SysV x64).

3. **Look at RET.** `ret 0x8` = stdcall with 2 dword args.
   Plain `ret` = cdecl, SysV, or fastcall.

4. **Count the register loads before CALL.** On x64 SysV, up to 6
   integer args in registers. If you see EDI, ESI, EDX loaded in
   sequence, you are reading the arguments left-to-right.

5. **Check the callee's prologue for preserved registers.** Multiple
   `push` instructions for RBX, R12-R15 = SysV callee-saved registers.

## Syscall Convention (Linux x64)

Distinct from function calls. Uses the `syscall` instruction.

```
 Syscall number: RAX
 Arguments:      RDI, RSI, RDX, R10, R8, R9
 Return:         RAX (negative = -errno)
 Clobbered:      RCX, R11 (kernel uses these internally)
```

Note R10 replaces RCX (which `syscall` itself overwrites with the
return address). This is why libc wrappers do `mov r10, rcx` before
`syscall`.

```asm
; sys_write(1, msg, 13)
mov eax, 1          ; __NR_write
mov edi, 1          ; fd = stdout
lea rsi, [msg]      ; buffer
mov edx, 13         ; length
syscall
```
