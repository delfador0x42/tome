---
title: From Transistors to Programs
description: How dumb silicon executes your code.
sidebar:
  order: 1
---

Computers are dumb. They are silicon in a box. They cannot think, reason, or understand anything. They do exactly one thing: they flip switches very fast.

The question that matters: how do you get from dumb switches to running a web browser?

The answer is layers. Each layer is simple. Stack enough simple layers and complex behavior emerges. Here is every layer, from the bottom.

## Transistors: the only real thing

A transistor is an electrically controlled switch. Apply voltage to the gate, current flows from source to drain. Remove voltage, current stops.

```
        Gate
         │
    ┌────┴────┐
    │         │
Source      Drain
    │         │
    ▼         ▼

Gate ON  → current flows (1)
Gate OFF → no current    (0)
```

That's it. Everything else in computing is built from this. Your CPU has billions of them. Each one is either on or off. 1 or 0.

## NAND: the universal gate

Wire two transistors together in a specific way and you get a NAND gate. It takes two inputs and produces one output:

```
A │ B │ NAND(A,B)
──┼───┼──────────
0 │ 0 │    1
0 │ 1 │    1
1 │ 0 │    1
1 │ 1 │    0
```

NAND is special because it's **universal** — you can build every other logic gate from NAND alone. NOT, AND, OR, XOR, everything. One gate to rule them all.

:::tip
If you can only remember one gate, remember NAND. It's the atom of digital logic. Every circuit in every computer you've ever used is NAND gates arranged in different patterns.
:::

## Memory from nothing

Here's the magic trick: how do you make silicon *remember*?

### The SR Flip-Flop: one bit of memory

Wire two NAND gates in a loop — the output of each feeds into the input of the other. This creates a circuit that is stable in two states. It *remembers* which state it was last set to.

Add a Set line and an Enable line, and you get a controllable bit of memory:

```
A Single Bit of Memory (SR Flip-Flop):

     Set ────┐
             ▼
         ┌───────┐
         │       │
         │ NAND  ├──────┬──► Q (stored bit)
         │ latch │      │
         └───┬───┘      │
             │     feedback loop
             ◄──────────┘
  Enable ────┘

  Enable=1, Set=1  →  stores 1
  Enable=1, Set=0  →  stores 0
  Enable=0         →  holds previous value (memory!)
```

When Enable goes low, the circuit holds its state. No power is used to "decide" — the feedback loop just sustains itself. This is how silicon remembers.

### From one bit to a byte

Line up 8 flip-flops sharing the same Enable line but with independent Set lines. Now you can store 8 bits at once — one byte. This is a **register**.

```
One Byte Register (8 flip-flops):

Enable ──────────────────────────────────┐
         │     │     │     │     │     │     │     │
         ▼     ▼     ▼     ▼     ▼     ▼     ▼     ▼
        [FF7] [FF6] [FF5] [FF4] [FF3] [FF2] [FF1] [FF0]
         │     │     │     │     │     │     │     │
Set ►    s7    s6    s5    s4    s3    s2    s1    s0
         │     │     │     │     │     │     │     │
Out:     Q7    Q6    Q5    Q4    Q3    Q2    Q1    Q0

         ═══════════════════════════════════════════
                    8-bit value stored
```

You write to it by setting the 8 Set lines to the bits you want, then pulsing Enable. The byte is stored.

### From bytes to RAM

Take 256 of these byte registers. Give each one an address from 0x00 to 0xFF. Add a decoder that takes an 8-bit address and activates exactly one register.

```
256-Byte RAM:

  8-bit address ──► ┌──────────┐
                    │ Decoder  │
                    │ (8→256)  │
                    └──┬───────┘
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
     ┌─────────┐ ┌─────────┐ ┌─────────┐
     │ Reg 0   │ │ Reg 1   │ │ Reg 255 │
     │ (1 byte)│ │ (1 byte)│ │ (1 byte)│
     └────┬────┘ └────┬────┘ └────┬────┘
          │            │            │
          └────────────┴────────────┘
                       │
                   8-bit data out
```

The decoder is clever: split the 8-bit address into two 4-bit halves. One half goes to a 4-to-16 vertical decoder, the other to a 4-to-16 horizontal decoder. Their intersection selects exactly one of 256 registers using only 32 wires instead of 256.

```
Address byte: [high nibble | low nibble]
                   │              │
              4-to-16         4-to-16
              vertical       horizontal
              decoder         decoder
                   │              │
                   ▼              ▼
           row ──►  X  ◄── column
                    │
              selected register
```

:::note
Real RAM is more complex (capacitors in DRAM, sense amplifiers, refresh cycles), but the concept is the same: address in, data out. Every RAM chip is a grid of storage cells with decoders selecting which cells to read or write.
:::

This is RAM. An address goes in, a byte comes out. Or a byte goes in and gets stored at that address. That's all memory is.

## The CPU: a machine that follows instructions

Now you have memory to store things. You need a machine that can read instructions from memory and do what they say. That machine is the CPU.

A CPU has four core components:

```
┌───────────────────────────────────────────────┐
│                    CPU                        │
│                                               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │ Registers│  │   ALU    │  │ Decoder  │   │
│  │          │  │          │  │          │   │
│  │ R0: [  ] │  │  A ──┐  │  │ opcode   │   │
│  │ R1: [  ] │  │  B ──┤  │  │   │      │   │
│  │ R2: [  ] │  │      ▼  │  │   ▼      │   │
│  │ R3: [  ] │  │   [OP]  │  │ control  │   │
│  │ PC: [  ] │  │      │  │  │ signals  │   │
│  │ IR: [  ] │  │  OUT ◄┘ │  │          │   │
│  └──────────┘  └──────────┘  └──────────┘   │
│                                               │
│  ┌──────────────────────────────────────┐    │
│  │             Clock                     │    │
│  │  tick─tick─tick─tick─tick─tick─tick   │    │
│  └──────────────────────────────────────┘    │
└───────────────────────────────────────────────┘
```

**Registers** — Tiny, fast storage inside the CPU. A handful of bytes. The Program Counter (PC) holds the address of the next instruction. The Instruction Register (IR) holds the current instruction being executed.

**ALU (Arithmetic Logic Unit)** — Does math. Takes two inputs, an operation code (ADD, SUB, AND, OR, XOR, shift), and produces a result. It's built from the same NAND gates.

**Decoder** — Reads the bit pattern in the Instruction Register and sets the right control signals. "This pattern means ADD. Route register R1 to ALU input A, register R2 to ALU input B, set ALU to ADD mode, write the result back to R1."

**Clock** — A crystal that oscillates at a fixed frequency (3 GHz on Apple Silicon = 3 billion ticks per second). Each tick advances the CPU through the next step.

## The fetch-decode-execute cycle

The CPU runs an endless loop. Every program that has ever run on any computer has been executed by this loop:

```
1. FETCH    →  Read the instruction at the address in PC
                Copy it from RAM into the Instruction Register
                Increment PC to point to the next instruction

2. DECODE   →  The decoder reads the IR bit pattern
                Sets control signals (which registers, which ALU op)

3. EXECUTE  →  The ALU performs the operation
                Result is written back to a register or memory

4. Go to 1.
```

:::caution
This is simplified. Real CPUs pipeline these stages (executing one instruction while decoding the next while fetching the one after that), reorder instructions, and speculate on branches. But the conceptual model is: fetch, decode, execute, repeat. Forever.
:::

The clock steps through this cycle using a **stepper** — a circuit that activates each stage in sequence. On each clock tick, the stepper advances. A simple CPU might take 7 clock ticks per instruction (some steps need sub-steps). At 3 GHz, that's still ~400 million instructions per second.

## The bridge: where hardware meets software

This is the key insight of the entire page. Read it twice.

The Instruction Register is the exact point where hardware and software meet. On one side: bit patterns. On the other side: wires and gates. There is no magic. There is no interpreter. There is no "understanding."

An assembly instruction like `ADD R1, R2` is a specific bit pattern — say `0x01 0x12`. When those bits land in the IR, the decoder activates specific wires:

```
Instruction Register: 0000 0001  0001 0010
                      ─────────  ─────────
                       opcode     operands
                        │            │
                        ▼            ▼
               "ADD operation"   "R1 and R2"
                        │            │
                        ▼            ▼
              ┌─────────────────────────────┐
              │  Decoder sets these wires:  │
              │                             │
              │  • Route R1 → ALU input A   │
              │  • Route R2 → ALU input B   │
              │  • Set ALU mode to ADD      │
              │  • Route ALU output → R1    │
              └─────────────────────────────┘
```

Software is not "running." Software is a pattern of bits that physically controls which wires carry voltage. Your program is not executed in the way you "execute a plan." Your program is a sequence of bit patterns that physically flip switches.

:::danger
There is no homunculus inside the CPU. No interpreter. No understanding. Just electricity flowing through gates, controlled by the bit pattern in the IR. When people say "the CPU executes the instruction," they mean: the decoder routes signals based on the bit pattern. That's all.
:::

## From C to transistors

Now trace the full path. You write:

```c
int x = 5 + 3;
```

Here's what actually happens:

**Step 1: Compiler translates C to assembly**

```asm
mov  r0, #5       ; load immediate 5 into register 0
mov  r1, #3       ; load immediate 3 into register 1
add  r0, r0, r1   ; r0 = r0 + r1
str  r0, [sp, #4] ; store result to stack (variable x)
```

**Step 2: Assembler translates assembly to machine code**

Each instruction becomes a fixed-width bit pattern:

```
mov r0, #5    →  0xE3A00005
mov r1, #3    →  0xE3A01003
add r0, r0, r1 → 0xE0800001
str r0, [sp]  →  0xE58D0004
```

**Step 3: These bytes are stored in RAM (in the .text section)**

```
Address    Contents       Meaning
0x1000     E3 A0 00 05    mov r0, #5
0x1004     E3 A0 10 03    mov r1, #3
0x1008     E0 80 00 01    add r0, r0, r1
0x100C     E5 8D 00 04    str r0, [sp, #4]
```

**Step 4: The CPU fetches and executes**

- PC = 0x1000. Fetch `E3A00005` into IR. Decoder sees `mov r0, #5`. Load 5 into R0.
- PC = 0x1004. Fetch `E3A01003` into IR. Decoder sees `mov r1, #3`. Load 3 into R1.
- PC = 0x1008. Fetch `E0800001` into IR. Decoder sees `add r0, r0, r1`. ALU adds R0+R1=8, writes 8 to R0.
- PC = 0x100C. Fetch `E58D0004` into IR. Decoder sees `str r0, [sp, #4]`. Write 8 to the stack. `x` is now 8.

**Step 5: At the hardware level**

When the ALU executes `5 + 3`:

```
      00000101  (5)
    + 00000011  (3)
    ──────────
      00001000  (8)
```

This addition happens in a circuit called a **full adder** — a handful of NAND gates per bit, chained together. Each bit position takes two input bits and a carry-in, produces a sum bit and a carry-out. Eight of them in a row add two bytes.

The entire path: your C code → compiler → assembler → bytes in RAM → instruction register → decoder → control signals → ALU gates → transistors flipping → result stored.

Every step is a translation. No step involves understanding. It's patterns all the way down to the physics.

## The layer stack

```
┌─────────────────────────────────┐
│  Browser / Application          │  ← what you see
├─────────────────────────────────┤
│  Operating System / Kernel      │  ← manages resources
├─────────────────────────────────┤
│  System Calls                   │  ← the boundary
├─────────────────────────────────┤
│  C / Compiled Language          │  ← what you write
├─────────────────────────────────┤
│  Assembly                       │  ← what the compiler produces
├─────────────────────────────────┤
│  Machine Code (Binary)          │  ← what the CPU actually reads
├─────────────────────────────────┤
│  Instruction Register / Decoder │  ← hardware/software boundary
├─────────────────────────────────┤
│  ALU / Registers / Control      │  ← digital circuits
├─────────────────────────────────┤
│  Logic Gates (NAND)             │  ← the universal building block
├─────────────────────────────────┤
│  Transistors                    │  ← the only real thing
└─────────────────────────────────┘
```

Every layer translates the one above into something the one below can act on. Remove any layer and the stack collapses.

## Experiment

See the layers yourself:

```bash
# Write a tiny C program
cat > /tmp/add.c << 'EOF'
int main() {
    int x = 5 + 3;
    return x;
}
EOF

# Compile to assembly — see what the compiler produces
gcc -S -O0 /tmp/add.c -o /tmp/add.s
cat /tmp/add.s

# Compile to a binary
gcc -o /tmp/add /tmp/add.c

# Disassemble — see the machine code and assembly side by side
# Linux:
objdump -d /tmp/add | head -50
# macOS:
otool -tv /tmp/add | head -50

# Run it and check the result (return value = exit code)
/tmp/add
echo $?   # should print 8
```

:::tip
Try compiling with `-O2` instead of `-O0` and compare the assembly. The optimizer might compute `5 + 3 = 8` at compile time and skip the ADD instruction entirely. The compiler is smarter than you think — it already knows the answer before the CPU sees the code.
:::

## Connections

- [Memory Layout of a Program](/foundations/memory-layout/) — Where those bytes actually live when your program runs
- [Virtual Memory](/systems/memory/) — The illusion that lets every process think it owns all of RAM
- [Cache Hierarchy](/performance/cache-hierarchy/) — Why some memory accesses are 100x faster than others
