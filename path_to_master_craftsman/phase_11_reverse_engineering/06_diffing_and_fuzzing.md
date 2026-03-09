# Binary Diffing and Fuzzing

## Binary Diffing for Vulnerability Research

When a vendor releases a security patch, the diff between the patched
and unpatched binary reveals the exact vulnerability. This is the
fastest path to a working exploit for known CVEs.

### The Process

1. Obtain the unpatched binary (before the security update)
2. Obtain the patched binary (after the security update)
3. Diff them at the function level
4. Analyze changed functions — the smallest changes are usually the fix
5. Reverse the fix to understand the vulnerability

### What Diffs Reveal

```
 Patch Pattern               | Likely Vulnerability
-----------------------------+----------------------------------
 Added bounds check          | Buffer overflow
 Added NULL check            | NULL pointer dereference
 Changed integer arithmetic  | Integer overflow
 Added input validation      | Injection / format string
 Changed free() ordering     | Use-after-free / double free
 Added lock/mutex            | Race condition
```

### Manual Diffing with objdump

Quick and dirty — works when you have no tools:

```bash
# Disassemble both versions
objdump -d vulnerable_binary > old.asm
objdump -d patched_binary > new.asm

# Diff the disassembly
diff old.asm new.asm | head -100
```

The output is noisy (addresses shift, NOP padding changes). Useful
only for small binaries or when you know which function changed.

## Diffing Tools

### BinDiff (Google)

The industry standard. Exports from IDA or Ghidra, compares at the
function level using graph isomorphism matching.

```
 Match Quality    | Meaning
------------------+------------------------------------------------
 Matched (1.0)    | Functions are identical
 Matched (0.7+)   | Similar but modified — investigate these
 Unmatched (new)  | Function exists only in the new binary
 Unmatched (old)  | Function removed — also interesting
```

BinDiff compares basic block structure, call graphs, and instruction
sequences. It handles recompilation noise (different registers, shifted
addresses) well. Focus on functions with similarity score 0.5-0.95 —
those have meaningful changes.

### Diaphora (Open Source)

Open-source alternative to BinDiff. Runs as an IDA plugin or
standalone. Uses multiple matching algorithms:

- **Exact matching** — identical bytes
- **Structural matching** — same CFG shape, different instructions
- **Heuristic matching** — fuzzy comparison of constants, strings, calls

Exports results to a SQLite database for further analysis.

### Ghidra Version Tracking

Built into Ghidra. Compares two program databases using multiple
correlators (exact match, function reference, data reference). Less
polished than BinDiff but free and integrated.

## Fuzzing

Fuzzing is automated testing that feeds random or semi-random input
to a program and monitors for crashes. A crash means a bug. Many
bugs found by fuzzers are security-relevant (memory corruption).

### Black-Box Fuzzing

No knowledge of the program's internals. Generate random inputs,
feed them to the program, observe if it crashes.

```bash
# Primitive black-box fuzzer in 5 lines
for i in $(seq 1 10000); do
    dd if=/dev/urandom bs=1024 count=1 2>/dev/null > fuzz_input
    timeout 1 ./target fuzz_input 2>/dev/null || echo "Crash: $i"
done
```

Inefficient — most random inputs are rejected by the parser before
reaching deep code. But it works with zero setup and finds shallow bugs.

**Mutation-based:** Start with valid inputs (corpus), apply random
mutations (bit flips, byte insertions, deletions, interesting values
like 0, -1, INT_MAX). Reaches deeper than pure random.

### Grey-Box Fuzzing (Coverage-Guided)

The breakthrough. The fuzzer instruments the binary to track which
code paths each input exercises. Inputs that discover new paths are
kept and mutated further. Inputs that don't discover new paths are
discarded.

**AFL (American Fuzzy Lop) / AFL++:**

```bash
# Compile with AFL instrumentation
afl-cc -o target_afl target.c

# Create corpus directory with seed inputs
mkdir corpus
echo "valid input" > corpus/seed1

# Fuzz
afl-fuzz -i corpus -o findings ./target_afl @@
```

`@@` is replaced by the input file path. AFL mutates the corpus,
runs the target, tracks edge coverage via a shared memory bitmap,
and saves inputs that discover new edges.

```
 AFL Status Screen
 ┌─ process timing ─────────────────────┐
 │ run time : 0 days, 2 hrs, 15 min     │
 │ last find : 0 days, 0 hrs, 3 min     │
 ├─ overall results ────────────────────┤
 │ cycles done : 12                     │
 │ corpus count : 847                   │
 │ saved crashes : 3        ← THESE     │
 │ saved hangs : 1                      │
 └──────────────────────────────────────┘
```

Crashes are saved in `findings/crashes/`. Reproduce with:
`./target findings/crashes/id:000000,...`

**For binaries you cannot recompile:** Use QEMU mode (`afl-fuzz -Q`)
which instruments at runtime via binary translation. Slower but
requires no source code.

### White-Box Fuzzing (Symbolic Execution)

Uses constraint solvers to reason about which inputs reach which code
paths. Instead of random mutations, it symbolically executes the program,
building equations for each branch condition, and solves for inputs
that satisfy specific paths.

Tools: KLEE, angr, Manticore. Extremely powerful for small programs,
but suffers path explosion in large ones.

```python
# angr example: find input that reaches a target address
import angr
proj = angr.Project('./target', auto_load_libs=False)
state = proj.factory.entry_state()
simgr = proj.factory.simulation_manager(state)
simgr.explore(find=0x401234, avoid=0x401300)
if simgr.found:
    found = simgr.found[0]
    print(f"Input: {found.posix.dumps(0)}")  # stdin contents
```

## Coverage-Guided Fuzzing Concepts

The key insight: code coverage is the fitness function.

```
 Input mutation
      │
      ▼
 Run target (instrumented)
      │
      ▼
 Collect coverage bitmap
      │
      ├── New edge discovered? ──→ Save input to corpus
      │                            Mutate it further
      └── No new coverage ───────→ Discard input
```

**Edge coverage** — Track which pairs of basic blocks execute in
sequence. More granular than basic-block coverage alone.

**Power schedules** — Not all corpus entries are equal. AFL++ assigns
more mutation energy to inputs that are small, fast, and recently
found. Inputs that have been heavily fuzzed without finding new
coverage get less attention.

**Dictionary mode** — Provide the fuzzer with a list of magic values
the format uses (header bytes, keywords). The fuzzer inserts these
during mutation, dramatically improving parser penetration.

```bash
# AFL dictionary file: pdf_keywords.dict
"%%PDF"
"endobj"
"stream"
"/Length"
```
