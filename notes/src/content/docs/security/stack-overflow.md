---
title: Stack Buffer Overflow
description: The classic vulnerability, from first principles.
sidebar:
  order: 2
---

The stack buffer overflow is the most studied vulnerability in computer security. Not because it's the most common today — modern mitigations have made it harder to exploit — but because understanding it teaches you how the machine *really* executes your code.

## What the stack actually is

The stack is a contiguous region of memory that grows downward (on x86). Every function call pushes a **stack frame** containing:

```
High addresses
┌──────────────────────┐
│   Caller's frame      │
├──────────────────────┤
│   Return address      │  ← where to jump back to after this function
├──────────────────────┤
│   Saved base pointer  │  ← previous RBP value
├──────────────────────┤
│   Local variables     │  ← your buffers live here
├──────────────────────┤
│   ...                 │
└──────────────────────┘
Low addresses (stack grows down)
```

The critical detail: **local variables sit below the return address**. If you write past the end of a local buffer, you overwrite the return address.

## The vulnerability

```c
void vulnerable(char *input) {
    char buffer[64];
    strcpy(buffer, input);  // no bounds check
}
```

If `input` is 80 bytes, `strcpy` writes past `buffer` into the saved base pointer and return address. When `vulnerable()` returns, the CPU jumps to whatever address now sits in the return address slot.

The attacker controls that address.

:::danger[This is not theoretical]
Morris Worm (1988) used this exact technique. Decades later, the same class of bug still appears in C/C++ codebases. The mitigations got better. The bug class didn't go away.
:::

## Modern mitigations

| Mitigation | What it does | Bypass |
|-----------|-------------|--------|
| **Stack canaries** | Random value between locals and return address; checked before return | Information leak to read the canary value |
| **ASLR** | Randomize stack/heap/library addresses | Information leak to discover base addresses |
| **DEP/NX** | Mark stack as non-executable | Return-Oriented Programming (ROP) — reuse existing code gadgets |
| **Shadow stack** | Hardware-backed separate stack for return addresses (CET) | Still emerging; limited bypass research |

Each mitigation forced attackers to develop new techniques. This arms race *is* the history of exploitation research.

## Experiment: see it yourself

```bash
# Compile without protections to study the raw vulnerability
gcc -fno-stack-protector -z execstack -no-pie -o vuln vuln.c

# Examine the stack layout
gdb ./vuln
(gdb) break vulnerable
(gdb) run AAAA
(gdb) info frame
(gdb) x/24xg $rsp
```

## Connections

- **[Virtual Memory](/systems/memory/)** — ASLR randomizes the virtual address layout
- **[Processes](/systems/processes/)** — understanding process memory layout is prerequisite
- **Return-Oriented Programming** — the modern evolution of stack overflow exploitation
- **Heap exploitation** — different memory region, different vulnerability patterns
