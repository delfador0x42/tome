# 03 -- ELF Binary Format

ELF (Executable and Linkable Format) is the binary format for Linux executables, shared libraries, object files, and core dumps. You need to read it fluently.

## ELF Header

Every ELF file starts with a 64-byte header (on 64-bit systems):

```bash
readelf -h /bin/ls
```

```
ELF Header:
  Magic:   7f 45 4c 46 02 01 01 00 ...    # \x7fELF, class, endian
  Class:                             ELF64
  Data:                              2's complement, little endian
  Type:                              DYN (Position-Independent Executable)
  Machine:                           Advanced Micro Devices X86-64
  Entry point address:               0x6ab0
  Start of program headers:          64 (bytes into file)
  Start of section headers:          140224 (bytes into file)
  Number of program headers:         13
  Number of section headers:         31
```

The magic bytes `\x7f\x45\x4c\x46` (`\x7fELF`) identify the format. Every ELF parser checks these first four bytes.

**Three types of headers:**
1. **ELF header** (offset 0): identifies the file, points to the other headers
2. **Program headers** (runtime view): tell the kernel how to load segments into memory
3. **Section headers** (link-time view): tell the linker about sections (.text, .data, etc.)

The kernel uses program headers. The linker uses section headers. An executable needs program headers to run. Section headers can be stripped (`strip --strip-section-headers`), and the binary still executes.

## Program Headers and Segments

```bash
readelf -l /bin/ls
```

Program headers describe **segments** --- contiguous regions loaded into memory:

```
Type      Offset   VirtAddr           FileSiz  MemSiz   Flg
LOAD      0x000000 0x0000000000000000 0x03a48  0x03a48  R
LOAD      0x004000 0x0000000000004000 0x13581  0x13581  R E    # .text
LOAD      0x018000 0x0000000000018000 0x08ac8  0x08ac8  R
LOAD      0x021010 0x0000000000022010 0x001258 0x002d30 RW     # .data, .bss
```

`R E` = readable + executable (code). `RW` = readable + writable (data). Notice `MemSiz > FileSiz` on the last segment --- the difference is .bss (zero-initialized, no bytes in the file).

## Sections in Detail

Sections are the linker's view. Each has a name, type, and flags.

### .text -- Executable Code (8.1a)

Machine instructions. Mapped read-only + executable. This is where your compiled functions live.

```bash
objdump -d -j .text /bin/ls | head -30
```

```
0000000000006ab0 <_start>:
    6ab0:  f3 0f 1e fa          endbr64
    6ab4:  31 ed                xor    ebp, ebp
    6ab6:  49 89 d1             mov    r9, rdx
    6ab9:  5e                   pop    rsi
```

### .data -- Initialized Data (8.1b)

Global and static variables with nonzero initial values. Mapped read-write.

```c
int global_count = 42;        // lives in .data
static char tag[] = "v1.0";   // lives in .data
```

```bash
objdump -s -j .data a.out     # raw hex dump of .data
```

### .bss -- Uninitialized Data (8.1c)

Global and static variables initialized to zero (or not explicitly initialized). Takes no space in the file --- just a size field. The kernel zero-fills the memory at load time.

```c
int counters[1024];           // 4096 bytes in .bss, 0 bytes in file
static char buffer[8192];     // .bss
```

The name comes from a 1950s assembler directive: "Block Started by Symbol."

### .rodata -- Read-Only Data

String literals, constants. Mapped read-only. Writing to .rodata causes a segfault.

```c
const char *msg = "hello";    // "hello" is in .rodata
printf("fmt string\n");       // "fmt string\n" is in .rodata
```

### .got -- Global Offset Table (8.1d)

An array of pointers used for position-independent code. When your code references a global variable from a shared library, it goes through the GOT. The dynamic linker fills in the real addresses at load time.

```bash
readelf -x .got a.out         # hex dump of GOT entries
objdump -R a.out              # relocation entries (GOT targets)
```

Each GOT entry is 8 bytes (a pointer). Before relocation, it contains a placeholder. After the dynamic linker runs, it contains the actual address.

### .plt -- Procedure Linkage Table (8.1e)

Trampolines for calling functions in shared libraries. Each PLT entry is a small stub:

```
plt[n]:
    jmp *got[n]         ; jump through GOT entry
    push n              ; push relocation index
    jmp plt[0]          ; jump to resolver
```

On the first call, `got[n]` points back to the `push` instruction. The resolver (`_dl_runtime_resolve`) finds the real function address, patches `got[n]`, and jumps there. Subsequent calls go directly --- this is **lazy binding**.

```bash
objdump -d -j .plt a.out      # disassemble PLT stubs
objdump -d -j .plt.got a.out  # direct GOT entries (non-lazy)
```

The flow: `call printf@plt` -> PLT stub -> GOT -> (first time) resolver -> (patched) -> `printf` in libc.

## Section Headers

```bash
readelf -S /bin/ls
```

```
[Nr] Name       Type      Address          Off    Size   ES Flg
[ 1] .interp    PROGBITS  0000000000000318 000318 00001c 00   A    # path to ld-linux.so
[ 6] .dynstr    STRTAB    0000000000000f08 000f08 000654 00   A    # dynamic string table
[14] .text      PROGBITS  0000000000006530 006530 013051 00  AX
[16] .rodata    PROGBITS  000000000001a000 01a000 005ac8 00   A
[24] .data      PROGBITS  0000000000023010 022010 000268 00  WA
[25] .bss       NOBITS    0000000000023278 022278 0012d0 00  WA
```

Flags: A = allocatable (loaded into memory), W = writable, X = executable.

`.interp` contains the path to the dynamic linker: `/lib64/ld-linux-x86-64.so.2`. The kernel reads this to know which interpreter to invoke.

## Practical ELF Analysis

```bash
# Header overview
readelf -h binary

# All sections with sizes
readelf -S binary

# Program headers (segments)
readelf -l binary

# Symbol table (functions and globals)
readelf -s binary
nm binary                # shorter format

# Dynamic symbols (imports/exports)
readelf --dyn-syms binary
nm -D binary

# Relocations (what the dynamic linker must patch)
readelf -r binary

# String tables
readelf -p .rodata binary
strings binary           # brute-force string search

# Full disassembly
objdump -d binary

# Specific section disassembly
objdump -d -j .text binary

# Hex dump of any section
objdump -s -j .data binary
readelf -x .got binary
```

## Minimal ELF by Hand

A valid ELF that exits with status 42, no libc, no linker:

```asm
; tiny.asm -- nasm -f elf64 tiny.asm && ld -o tiny tiny.o
BITS 64
section .text
global _start
_start:
    mov rax, 60     ; __NR_exit
    mov rdi, 42     ; exit code
    syscall
```

```bash
nasm -f elf64 tiny.asm && ld -o tiny tiny.o
./tiny; echo $?    # prints 42
readelf -h tiny    # examine the ELF header
readelf -l tiny    # one LOAD segment
wc -c tiny         # ~4.5KB with default ld. Can be smaller.
strip tiny && wc -c tiny  # ~350 bytes after stripping
```

---

**You should now be able to:**

- [ ] Identify an ELF file by its magic bytes (\x7fELF)
- [ ] Explain the difference between program headers and section headers
- [ ] Describe what lives in .text, .data, .bss, .rodata, .got, and .plt
- [ ] Explain lazy binding: PLT -> GOT -> resolver -> patch -> direct
- [ ] Use readelf to examine headers, sections, symbols, and relocations
- [ ] Use objdump to disassemble specific sections
- [ ] Explain why .bss takes no file space but occupies memory
- [ ] Explain what .interp is and why the kernel reads it
