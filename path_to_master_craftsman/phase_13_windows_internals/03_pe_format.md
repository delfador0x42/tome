# PE Format

## PE vs ELF

You know ELF. PE (Portable Executable) is the Windows equivalent. Same job,
different lineage -- PE descends from COFF (Common Object File Format).

| Concept | ELF | PE |
|---------|-----|------|
| Magic | `\x7fELF` | `MZ` (DOS) + `PE\0\0` |
| Sections | `.text`, `.data`, `.bss` | `.text`, `.data`, `.rsrc`, `.reloc` |
| Dynamic linking | `.dynsym`, `.plt`, `.got` | Import Table, IAT |
| Exports | `.dynsym` | Export Table |
| Position info | Program headers | Optional Header + Section Table |
| Relocations | `.rela.text` | `.reloc` (base relocation table) |

## File Layout

```
+---------------------------+  offset 0
| DOS Header (IMAGE_DOS_HEADER)         |
+---------------------------+  offset 0x3C -> e_lfanew
| DOS Stub (optional)                   |
+---------------------------+  e_lfanew
| NT Headers (IMAGE_NT_HEADERS)         |
|   - Signature ("PE\0\0")             |
|   - File Header                       |
|   - Optional Header                   |
+---------------------------+
| Section Table                         |
| (array of IMAGE_SECTION_HEADER)       |
+---------------------------+
| .text   (code)                        |
+---------------------------+
| .rdata  (read-only data, imports)     |
+---------------------------+
| .data   (read-write data)            |
+---------------------------+
| .rsrc   (resources)                   |
+---------------------------+
| .reloc  (base relocations)           |
+---------------------------+
```

## DOS Header

```c
typedef struct _IMAGE_DOS_HEADER {
    WORD  e_magic;    // 0x5A4D = "MZ"
    // ... 29 legacy fields (unused on modern Windows)
    LONG  e_lfanew;   // offset to IMAGE_NT_HEADERS
} IMAGE_DOS_HEADER;
```

`e_magic` must be `0x5A4D`. `e_lfanew` points to the PE signature. Everything
between the DOS header and `e_lfanew` is the DOS stub -- typically a small
16-bit program that prints "This program cannot be run in DOS mode."

For minimal PEs, the DOS stub can be eliminated. The loader only reads
`e_magic` and `e_lfanew` from this header.

## NT Headers

```c
typedef struct _IMAGE_NT_HEADERS64 {
    DWORD                   Signature;     // 0x00004550 = "PE\0\0"
    IMAGE_FILE_HEADER       FileHeader;
    IMAGE_OPTIONAL_HEADER64 OptionalHeader;
} IMAGE_NT_HEADERS64;
```

### File Header

```c
typedef struct _IMAGE_FILE_HEADER {
    WORD  Machine;              // 0x8664 (x64), 0x14C (x86), 0xAA64 (ARM64)
    WORD  NumberOfSections;
    DWORD TimeDateStamp;        // compilation timestamp (forgeable)
    DWORD PointerToSymbolTable; // 0 for images
    DWORD NumberOfSymbols;      // 0 for images
    WORD  SizeOfOptionalHeader;
    WORD  Characteristics;      // IMAGE_FILE_EXECUTABLE_IMAGE, IMAGE_FILE_DLL
} IMAGE_FILE_HEADER;
```

### Optional Header (Not Optional)

Confusingly named -- it's required for executables. Contains critical fields:

```c
typedef struct _IMAGE_OPTIONAL_HEADER64 {
    WORD  Magic;                // 0x20B (PE32+), 0x10B (PE32)
    BYTE  MajorLinkerVersion;
    BYTE  MinorLinkerVersion;
    DWORD SizeOfCode;
    DWORD SizeOfInitializedData;
    DWORD SizeOfUninitializedData;
    DWORD AddressOfEntryPoint;  // RVA of entry point
    DWORD BaseOfCode;
    ULONGLONG ImageBase;        // preferred load address
    DWORD SectionAlignment;     // memory alignment (usually 0x1000)
    DWORD FileAlignment;        // file alignment (usually 0x200)
    // ... version fields ...
    DWORD SizeOfImage;          // total memory size when loaded
    DWORD SizeOfHeaders;
    DWORD CheckSum;             // required for drivers, DLLs loaded at boot
    WORD  Subsystem;            // WINDOWS_GUI, WINDOWS_CUI, NATIVE
    WORD  DllCharacteristics;   // ASLR, DEP, CFG, CET flags
    // ... stack/heap sizes ...
    DWORD NumberOfRvaAndSizes;
    IMAGE_DATA_DIRECTORY DataDirectory[16];  // import, export, resource tables
} IMAGE_OPTIONAL_HEADER64;
```

**DllCharacteristics** flags that matter for exploitation:
- `IMAGE_DLLCHARACTERISTICS_DYNAMIC_BASE` (0x0040) -- ASLR enabled
- `IMAGE_DLLCHARACTERISTICS_NX_COMPAT` (0x0100) -- DEP enabled
- `IMAGE_DLLCHARACTERISTICS_GUARD_CF` (0x4000) -- CFG enabled
- `IMAGE_DLLCHARACTERISTICS_CET_COMPAT` (0x0020) -- CET shadow stack

**Data Directories** -- indexed array pointing to key tables:

| Index | Name | Purpose |
|-------|------|---------|
| 0 | Export Table | Functions this module exports |
| 1 | Import Table | Functions this module imports |
| 2 | Resource Table | Icons, strings, version info |
| 5 | Base Relocation | Fixups for ASLR |
| 6 | Debug | PDB path, debug info |
| 10 | TLS | Thread Local Storage callbacks |
| 14 | CLR Header | .NET metadata |

## Section Table

Array of `IMAGE_SECTION_HEADER` immediately after the optional header:

```c
typedef struct _IMAGE_SECTION_HEADER {
    BYTE  Name[8];                  // ".text\0\0\0"
    DWORD VirtualSize;              // size in memory
    DWORD VirtualAddress;           // RVA when loaded
    DWORD SizeOfRawData;            // size on disk (FileAlignment multiple)
    DWORD PointerToRawData;         // file offset
    // ... relocations, line numbers (unused) ...
    DWORD Characteristics;          // permissions flags
} IMAGE_SECTION_HEADER;
```

**Characteristics** flags:
- `IMAGE_SCN_MEM_EXECUTE` (0x20000000)
- `IMAGE_SCN_MEM_READ` (0x40000000)
- `IMAGE_SCN_MEM_WRITE` (0x80000000)
- `IMAGE_SCN_CNT_CODE` (0x00000020)

## Key Sections

**.text** -- executable code. Mapped `R-X`. Entry point RVA lands here.

**.rdata** -- read-only data: string literals, import/export tables, vtables,
CFG function table. Mapped `R--`.

**.data** -- initialized read-write globals. Mapped `RW-`.

**.bss** -- uninitialized data. Often merged into `.data` by the linker.

**.rsrc** -- resources (icons, manifests, version info). Tree structure
accessed via `FindResource`/`LoadResource`. Useful for embedding payloads.

**.reloc** -- base relocation table. Contains fixup entries for when the image
loads at a different address than `ImageBase`. Required for ASLR on DLLs.
EXEs can omit it if `DYNAMIC_BASE` is not set (but modern EXEs always have it).

## Import Table and IAT

The Import Directory Table lists DLLs and functions the PE needs. At load time,
the loader resolves function addresses and writes them into the Import Address
Table (IAT).

```
Import Directory Table:
  kernel32.dll -> [CreateFileW, ReadFile, CloseHandle, ...]
  ntdll.dll    -> [RtlInitUnicodeString, ...]

IAT (after loading):
  [0x00007FFB12340000]  <- resolved address of CreateFileW
  [0x00007FFB12341234]  <- resolved address of ReadFile
```

Code calls imports via IAT: `call [IAT_entry]`. Hooking an import means
overwriting its IAT entry. This is the basis of IAT hooking.

## Parsing a PE in Memory

```c
HMODULE hMod = GetModuleHandleW(NULL);  // base of current EXE
PIMAGE_DOS_HEADER dos = (PIMAGE_DOS_HEADER)hMod;
PIMAGE_NT_HEADERS nt = (PIMAGE_NT_HEADERS)((BYTE*)hMod + dos->e_lfanew);
PIMAGE_SECTION_HEADER sec = IMAGE_FIRST_SECTION(nt);

for (WORD i = 0; i < nt->FileHeader.NumberOfSections; i++) {
    printf("%-8.8s VA:%08X Size:%08X Flags:%08X\n",
        sec[i].Name, sec[i].VirtualAddress,
        sec[i].VirtualSize, sec[i].Characteristics);
}
```

This is the foundation for reflective loading, in-memory PE manipulation,
and manual mapping -- all covered in the DLL chapter.
