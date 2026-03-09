# CPU Architecture

## The Machine

A CPU does three things, billions of times per second: **fetch** an instruction from memory, **decode** what it means, **execute** it. That is the entire model. Everything else --- operating systems, browsers, games, malware --- is built on this loop.

## Fetch-Decode-Execute

```
1. FETCH:   Read the instruction at the address in the instruction pointer.
2. DECODE:  Determine what operation and what operands.
3. EXECUTE: Perform the operation. Update registers/memory.
4. ADVANCE: Move the instruction pointer to the next instruction.
5. GOTO 1.
```

Every instruction is a number. The CPU has a lookup table (microcode) that maps instruction numbers to operations. `0xB8` on x86 means "move an immediate value into the EAX register." The CPU does not know what a "program" is. It sees numbers and executes them.

```
Memory at address 0x1000:
B8 05 00 00 00    ->  MOV EAX, 5       (put 5 into register EAX)
83 C0 03          ->  ADD EAX, 3       (add 3 to EAX, result: 8)
89 C1             ->  MOV ECX, EAX     (copy EAX into ECX)
```

The instruction pointer starts at 0x1000. CPU fetches `B8`, decodes it as MOV-immediate-to-EAX, reads the next 4 bytes as the value (05 00 00 00 = 5 in little-endian), executes, advances the pointer by 5 bytes to 0x1005. Next cycle: fetches `83`, decodes ADD-immediate-to-EAX, and so on.

## Registers

Registers are storage inside the CPU itself. They are not RAM. Accessing a register takes ~1 cycle. Accessing RAM takes ~100-300 cycles. Registers are the fastest storage that exists.

**x86-64 general-purpose registers** (the ones you will use most):

```
64-bit   32-bit   16-bit   8-bit    Typical use
RAX      EAX      AX       AL       Accumulator, return values
RBX      EBX      BX       BL       General purpose (callee-saved)
RCX      ECX      CX       CL       Counter (loop index, shift count)
RDX      EDX      DX       DL       Data, I/O, multiply/divide extension
RSI      ESI      SI       SIL      Source index (string operations)
RDI      EDI      DI       DIL      Destination index
RSP      ESP      SP       SPL      Stack pointer
RBP      EBP      BP       BPL      Base pointer (frame pointer)
R8-R15   R8D-R15D R8W-R15W R8B-R15B Additional GP registers (x86-64 only)
```

The naming is historical. EAX is the lower 32 bits of RAX. AX is the lower 16. AL is the lower 8. They overlap --- writing to EAX zeros the upper 32 bits of RAX.

```
RAX: |-------- 63:32 --------|-------- 31:0 ---------|
                               EAX
                                          |--- AX ---|
                                          | AH | AL  |
```

## The Instruction Pointer

**RIP** (x86-64) or **EIP** (x86-32): holds the address of the next instruction to execute. You do not write to it directly with MOV. It advances automatically, and you change it with jumps, calls, and returns.

When you exploit a buffer overflow to control RIP, you control what the CPU executes next. This is the single most important register in exploitation.

## The Stack Pointer

**RSP** (x86-64) / **ESP** (x86-32): points to the top of the stack. The stack grows downward on x86 --- pushing decreases RSP, popping increases it.

```
PUSH RAX    ->  RSP = RSP - 8; memory[RSP] = RAX
POP  RBX    ->  RBX = memory[RSP]; RSP = RSP + 8
```

The stack holds: local variables, function arguments (some), return addresses, saved registers. Every function call pushes a return address. `CALL 0x2000` pushes the address of the next instruction onto the stack, then sets RIP to 0x2000. `RET` pops the top of the stack into RIP.

```
Before CALL:  RSP = 0x7FF0, RIP = 0x1005
              CALL 0x2000
After CALL:   RSP = 0x7FE8, memory[0x7FE8] = 0x100A (return address)
              RIP = 0x2000

At 0x2000:    ... function body ...
              RET
After RET:    RIP = memory[0x7FE8] = 0x100A, RSP = 0x7FF0
```

## The ALU

The Arithmetic Logic Unit performs: addition, subtraction, multiplication, division, AND, OR, XOR, NOT, shifts, comparisons. It operates on register values and sets **flags** based on results.

Key flags (RFLAGS register):

```
ZF (Zero Flag):    set if result is 0
SF (Sign Flag):    set if result is negative (MSB = 1)
CF (Carry Flag):   set if unsigned overflow occurred
OF (Overflow Flag): set if signed overflow occurred
```

A comparison (`CMP A, B`) is just subtraction that discards the result but keeps the flags. A conditional jump (`JE`, `JNE`, `JG`, `JL`) reads the flags to decide whether to jump.

```asm
CMP  EAX, 5      ; compute EAX - 5, set flags, discard result
JE   equal_label  ; jump if ZF=1 (EAX was 5)
JG   greater_label; jump if ZF=0 and SF=OF (EAX > 5, signed)
```

## The Memory Bus

The CPU communicates with RAM through a bus --- a set of electrical lines carrying address bits, data bits, and control signals (read/write).

```
CPU  --[address bus: 48+ bits]--> Memory Controller --> RAM
     <--[data bus: 64 bits]-----
     --[control: R/W, size]---->
```

When the CPU executes `MOV EAX, [0x4000]`:
1. Place 0x4000 on the address bus
2. Assert READ on the control lines
3. Wait for RAM to respond (~100ns, ~300 cycles at 3GHz)
4. Read 4 bytes from the data bus into EAX

That 300-cycle wait is why caches exist.

## Cache Hierarchy

Caches are small, fast memory between the CPU and RAM. They store recently accessed data on the bet that you will access it again soon (temporal locality) or access nearby data (spatial locality).

```
Storage      Size        Latency        Note
Register     ~1 KB       ~1 cycle       Inside CPU core
L1 Cache     32-64 KB    ~4 cycles      Per core, split: L1i (instructions), L1d (data)
L2 Cache     256 KB-1 MB ~12 cycles     Per core
L3 Cache     8-64 MB     ~40 cycles     Shared across cores
RAM          8-128 GB    ~100-300 cyc   Off-chip, through memory controller
SSD          256 GB-8 TB ~25,000 cyc    Through I/O controller
```

When the CPU wants a byte, it checks L1 first. Miss? Check L2. Miss? L3. Miss? Go to RAM. Each miss costs more time. This is why data layout matters for performance --- if your data fits in L1, your code runs 25-75x faster than if every access goes to RAM.

Cache operates in **cache lines**, typically 64 bytes. When you read 1 byte, the cache fetches the entire 64-byte line. This means accessing `array[0]` effectively prefetches `array[1]` through `array[63]` (for a byte array). Sequential access patterns are fast. Random access patterns thrash the cache.

## Clock Speed

A CPU at 3 GHz executes 3 billion cycles per second. Each cycle is ~0.33 nanoseconds.

```
1 cycle   = 0.33 ns  = register access, simple ALU op
4 cycles  = 1.3 ns   = L1 cache hit
12 cycles = 4 ns     = L2 cache hit
40 cycles = 13 ns    = L3 cache hit
300 cycles = 100 ns  = RAM access
```

Perspective: light travels 10 cm in 0.33 ns. At 3 GHz, the signal cannot physically travel more than 10 cm and return in one cycle. This is why caches must be on the chip, physically close to the execution units.

One "simple" instruction (ADD, MOV) typically completes in 1 cycle. Division might take 20-90 cycles. A cache miss stalls the pipeline for hundreds of cycles. The instruction itself is rarely the bottleneck --- waiting for data is.

## Pipelining

A single instruction goes through multiple stages: fetch, decode, execute, memory access, write-back. Without pipelining, each instruction waits for the previous one to finish all stages.

With pipelining, stages overlap --- while instruction 1 is executing, instruction 2 is decoding, and instruction 3 is being fetched.

```
Cycle:      1     2     3     4     5     6     7
Instr 1:  Fetch Decode  Exec   Mem   WB
Instr 2:        Fetch  Decode  Exec  Mem   WB
Instr 3:               Fetch  Decode Exec  Mem   WB
```

Result: one instruction completes per cycle (throughput), even though each takes 5 cycles (latency). Modern CPUs have 15-20 stage pipelines and can issue 4-6 instructions per cycle (superscalar execution).

The catch: **branches** break the pipeline. If instruction 3 is a conditional jump, the CPU does not know what to fetch at cycle 3. It guesses (**branch prediction**). If wrong, it flushes the pipeline and restarts. This costs 10-20 cycles. Branch misprediction is one of the biggest performance killers.

This is why:
- Branchless code is faster than branchy code
- Sorted data can be faster to process (predictable branches)
- The CPU is doing speculative work that may be thrown away

---

**You should now be able to:**

- [ ] Describe the fetch-decode-execute cycle in your own words
- [ ] Name the x86-64 general-purpose registers and their typical roles
- [ ] Explain what the instruction pointer (RIP) does and why controlling it means controlling execution
- [ ] Explain what PUSH and POP do to the stack pointer and memory
- [ ] Describe how CALL and RET work using the stack
- [ ] Explain what the Zero Flag and Carry Flag indicate
- [ ] Describe the memory access path: CPU -> L1 -> L2 -> L3 -> RAM
- [ ] State the approximate latency (in cycles) for L1, L2, L3, and RAM access
- [ ] Calculate how many nanoseconds one cycle takes at 3 GHz
- [ ] Explain why pipelining allows more than one instruction to be "in flight" and why branches disrupt it
