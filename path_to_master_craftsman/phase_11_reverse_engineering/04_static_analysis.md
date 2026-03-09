# Static Analysis

Static analysis is examining a binary without executing it. You are
reading the program's structure from its bytes on disk.

## Three Tools, Three Jobs

**Disassembler** — Translates machine code bytes into assembly mnemonics.
Raw bytes `48 89 e5` become `mov rbp, rsp`. The disassembler makes the
instruction stream human-readable, but the output is still assembly.
Tools: objdump, Ghidra, IDA, Binary Ninja, radare2.

**Decompiler** — Reconstructs approximate C source from assembly. Takes
the disassembly and applies pattern matching, data flow analysis, and
type inference to produce pseudo-C. The output is an approximation —
variable names are invented, some constructs are wrong, optimized code
may decompile to something very different from the original source.
Tools: Ghidra (built-in), IDA + Hex-Rays, Binary Ninja.

**Debugger** — Executes the binary under controlled conditions. Sets
breakpoints, steps through instructions, inspects live memory. This is
dynamic analysis (covered in the next file). GDB, LLDB, WinDbg.

## Static vs Dynamic Analysis

```
 Static                          | Dynamic
---------------------------------+---------------------------------
 No execution required           | Must run the binary
 Sees all code paths             | Only sees executed paths
 Cannot resolve runtime values   | Can inspect live state
 Safe (no malware execution)     | Risk of executing malware
 Slower for complex logic        | Fast for understanding flow
 Can analyze stripped/packed bins | Can dump unpacked code at runtime
```

Use both. Static to build the map. Dynamic to verify your hypotheses.

## Identifying Functions

Functions have recognizable structure:

```asm
; Function start — look for prologue patterns:
push rbp
mov  rbp, rsp
sub  rsp, 0x30         ; allocate locals

; ... body ...

; Function end — epilogue:
leave                   ; or: mov rsp, rbp; pop rbp
ret
```

Ghidra and IDA identify functions automatically via:
- Symbol table entries (if not stripped)
- Prologue pattern matching
- CALL target analysis (every CALL target is a function)
- Exception handling tables (.eh_frame)

Stripped binaries lose symbol names but function boundaries are still
recoverable from CALL targets and prologue patterns.

## Identifying Loops

A loop in assembly is a backward jump:

```asm
.loop_top:
    mov  eax, [rdi + rcx*4]   ; array access
    add  eax, 1
    mov  [rdi + rcx*4], eax
    inc  rcx
    cmp  rcx, rsi
    jl   .loop_top             ; backward jump = loop
```

**for loop:** look for an initialization, a comparison at top or
bottom, and an increment near the backward jump.

**while loop:** comparison at the top, backward jump at the bottom.

**do-while:** body first, comparison and backward jump at the end.

Ghidra's decompiler reconstructs these into C-like loops automatically.

## Identifying Conditionals

```asm
cmp  eax, 5
jne  .else_branch
; ... if-true code ...
jmp  .end_if
.else_branch:
; ... if-false code ...
.end_if:
```

**switch/case:** Look for a jump table — an indirect jump through a
table of addresses: `jmp [rax*8 + table_base]`. The table entries are
the case targets. Ghidra recognizes these and displays them as switches.

## Identifying Data Structures

**Structs** — Accessed via base+offset: `mov eax, [rdi+0x10]`.
Multiple different offsets from the same base register suggest a struct.
Map each offset to a field. Size is the highest offset + field size.

**Arrays** — Accessed via base+index*scale: `mov eax, [rdi+rcx*4]`.
The scale (1/2/4/8) tells you the element size. The loop counter
gives you the access pattern.

**Linked lists** — A load, then using the loaded value as the next
base address: `mov rdi, [rdi+0x8]` inside a loop. Offset 0x8 is the
"next" pointer within the node struct.

## Identifying the Attack Surface

The attack surface is every point where external input enters the
program and reaches processing code. Trace these entry points:

1. **File I/O:** calls to `open`, `read`, `fread`, `mmap`
2. **Network I/O:** `recv`, `recvfrom`, `read` on a socket fd
3. **User input:** `scanf`, `gets`, `fgets`, `getenv`, `argv` processing
4. **IPC:** shared memory, pipes, Unix domain sockets, D-Bus

In a disassembler, find these imports (PLT entries or dynamic symbols)
and trace their return values forward through the code. Every buffer
that holds external data, and every function that processes it, is
attack surface.

## Analyzing Control Flow

Build a control flow graph (CFG): nodes are basic blocks (straight-line
instruction sequences ending in a branch), edges are jump targets.

Ghidra and IDA display CFGs natively. Key patterns to look for:

- **Sanitization checks:** `cmp` followed by an error path before
  the buffer is used. If the check is missing or bypassable, it is
  a vulnerability candidate.
- **Error handling paths:** Do they free resources? Do they leave
  dangling pointers?
- **Unreachable code:** Dead code that was patched out but not removed
  may contain older, vulnerable logic.

## Automating Vulnerability Pattern Detection

Write scripts (Python + Ghidra API or IDAPython) to find patterns:

```python
# Ghidra script: find calls to dangerous functions
dangerous = ['strcpy', 'strcat', 'sprintf', 'gets', 'scanf']
fm = currentProgram.getFunctionManager()
for func_name in dangerous:
    refs = getReferencesTo(getFunction(func_name).getEntryPoint())
    for ref in refs:
        caller = fm.getFunctionContaining(ref.getFromAddress())
        println(f"  {func_name} called from {caller} at {ref.getFromAddress()}")
```

Common patterns to search for:
- Calls to `strcpy`/`strcat`/`sprintf` without length checks
- `malloc` return values used without NULL check
- `free` calls without NULLing the pointer afterward
- Integer truncation before size arguments (`mov edi, eax` before `malloc`)
- User-controlled format strings passed to `printf`
