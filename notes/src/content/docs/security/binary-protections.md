---
title: Binary Protections
description: Every defense exists because an attack worked without it.
sidebar:
  order: 4
---

Binary protections are the compiler's and OS's response to decades of exploitation. Each one closes a specific attack vector. Each one was eventually bypassed, forcing the next defense. Understanding this arms race is understanding modern exploitation.

## Stack Canaries

A random value injected between local variables and the saved return address. The function checks this value before returning. If it changed, something overwrote it — the program aborts instead of jumping to an attacker-controlled address.

```
Stack layout with canary:
┌──────────────────┐
│ return address   │ ← attacker wants this
├──────────────────┤
│ saved rbp        │
├──────────────────┤
│ *** CANARY ***   │ ← random value, verified before ret
├──────────────────┤
│ local buffer     │ ← overflow starts here
└──────────────────┘
```

The canary works because a sequential overflow must pass through it to reach the return address. The attacker can't skip over it — `strcpy` writes contiguously.

```c
// What the compiler generates (simplified):
void function() {
    long canary = __stack_chk_guard;  // load random canary
    char buf[64];
    // ... function body ...
    if (canary != __stack_chk_guard)  // verify before return
        __stack_chk_fail();           // abort — overflow detected
}
```

**Bypass**: Leak the canary value through a format string bug or partial overwrite, then include the correct canary in your payload. Or use a write primitive that isn't sequential (arbitrary write).

## NX / DEP (No-Execute)

Mark memory pages as either writable OR executable, never both. The stack is writable (you store data there) but not executable. The `.text` section is executable but not writable.

```
Without NX:              With NX:
Stack: RW + X             Stack: RW (no execute)
                          .text: R + X (no write)
```

This kills classic shellcode injection. You can still write shellcode to the stack, but the CPU raises a fault when it tries to execute from a non-executable page.

:::note[Hardware enforcement]
NX is enforced by the CPU's MMU via page table entries. The NX bit (bit 63) in each page table entry marks the page as non-executable. This isn't a software check — the hardware refuses the fetch.
:::

**Bypass**: Return-Oriented Programming (ROP). Instead of injecting new code, chain together snippets of existing executable code ("gadgets") that end in `ret`. Each gadget does a small operation, and the chain achieves the attacker's goal using only code that's already marked executable.

## ASLR (Address Space Layout Randomization)

Every time a program runs, the stack, heap, and shared libraries load at different random base addresses. The attacker can't hardcode addresses because they change each execution.

```
Run 1:                    Run 2:
Stack:  0x7ffc1a...      Stack:  0x7ffe8b...
libc:   0x7f3c2a...      libc:   0x7f9e1d...
Heap:   0x5612ab...      Heap:   0x55c3f7...
```

Without ASLR, every address is deterministic. The attacker can craft payloads offline and they work every time. With ASLR, they need to discover at least one address at runtime.

**Bypass**: Information leaks. If the program prints a pointer, leaks a stack address through a format string, or reveals any address from a randomized region, the attacker can calculate the base address and derive every other address from it. One leak breaks ASLR.

## PIE (Position Independent Executable)

ASLR randomizes the stack, heap, and libraries — but traditionally the main executable itself loaded at a fixed address (e.g., `0x400000`). PIE makes the executable's `.text`, `.data`, `.bss`, and other sections load at a random base too.

```
Without PIE:              With PIE:
Binary: 0x400000 (fixed)  Binary: 0x5612ab... (random)
libc:   0x7f3c2a (random) libc:   0x7f3c2a... (random)
Stack:  0x7ffc1a (random) Stack:  0x7ffc1a... (random)
```

With PIE + ASLR, **nothing** has a predictable address. Every code pointer, every data pointer, every function address is unknown to the attacker without a leak.

**Bypass**: Same as ASLR — leak any address from the executable region, subtract the known offset, recover the base.

## RELRO (Relocation Read-Only)

When a program calls a shared library function (like `printf`), the call goes through the **GOT** (Global Offset Table). The GOT stores the resolved address of each library function.

```
Your code:  call printf@plt
PLT stub:   jmp *GOT[printf]     ← follows pointer in GOT
GOT entry:  0x7f3c2a123456       ← actual printf address
```

Without RELRO, the GOT is writable. An attacker with an arbitrary write can overwrite `GOT[printf]` with the address of `system`, and the next `printf("cat /etc/shadow")` call actually executes `system("cat /etc/shadow")`.

**Partial RELRO**: Makes some sections read-only but leaves the GOT writable (lazy binding — symbols resolved on first call).

**Full RELRO**: Resolves ALL symbols at load time and marks the entire GOT read-only. No lazy binding. The GOT can't be overwritten.

**Bypass**: Target other writable memory — `.bss`, heap metadata, function pointers on the stack, C++ vtables.

## Fortify Source

The compiler replaces unsafe functions with bounds-checked versions when the buffer size is known at compile time:

```c
char buf[64];
strcpy(buf, input);       // compiled as __strcpy_chk(buf, input, 64)
sprintf(buf, "%s", input); // compiled as __sprintf_chk(buf, 64, "%s", input)
```

This catches overflows that the compiler can prove at compile time. It doesn't catch everything — dynamically sized buffers or heap allocations are still unchecked.

:::tip[Compile with `-D_FORTIFY_SOURCE=2`]
Level 1 checks when optimization is enabled. Level 2 adds stricter checks (e.g., `%n` format specifier restrictions). Always use level 2.
:::

## Checking protections

```bash
# pwntools checksec (comprehensive)
checksec ./binary

# Manual checks
readelf -l ./binary | grep GNU_STACK    # NX: look for RW (no E)
readelf -d ./binary | grep BIND_NOW     # Full RELRO indicator
readelf -h ./binary | grep Type         # PIE: shows DYN, not EXEC
file ./binary                           # PIE shows "shared object"
```

`checksec` output example:
```
Arch:     amd64-64-little
RELRO:    Full RELRO
Stack:    Canary found
NX:       NX enabled
PIE:      PIE enabled
FORTIFY:  Enabled
```

## The arms race

| Attack | Defense | Bypass |
|--------|---------|--------|
| Overflow return address | Stack canary | Leak canary value |
| Inject shellcode on stack | NX/DEP | ROP — reuse existing code |
| Hardcode addresses | ASLR | Information leak |
| Use fixed binary addresses | PIE | Leak binary base address |
| Overwrite GOT entries | Full RELRO | Target other writable memory |
| Unsafe string functions | Fortify Source | Dynamically-sized buffers |

:::caution[Defense in depth]
No single protection is sufficient. Every one has known bypasses. Real security comes from layering all of them — the attacker must bypass ALL defenses, not just one.
:::

## Experiment

```bash
# Compile the same binary with different protections and compare
gcc -o vuln_none -fno-stack-protector -z execstack -no-pie vuln.c
gcc -o vuln_canary -z execstack -no-pie vuln.c
gcc -o vuln_nx -fno-stack-protector -no-pie vuln.c
gcc -o vuln_full -fstack-protector-all -pie vuln.c

# Compare protections
checksec vuln_none vuln_canary vuln_nx vuln_full

# Try running an exploit against each — watch it succeed then fail
# as you add protections one at a time
```

## Connections

- **[Stack Buffer Overflow](/security/stack-overflow/)** — the attack that started the arms race
- **[Shellcode](/security/shellcode/)** — NX/DEP was the direct response to shellcode injection
- **[Reverse Engineering](/security/reverse-engineering/)** — `checksec` and `readelf` are RE tools
- **[Secure Coding](/security/secure-coding/)** — protections are the last line; writing safe code is the first
