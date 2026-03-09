# Win32 and Native API

## The API Layers

Windows has three API layers. Each lower layer has more power and less documentation.

```
Application
    |
    v
Win32 API (kernel32.dll, advapi32.dll, user32.dll)
    |  - Documented, stable, string conversion, parameter validation
    v
Native API (ntdll.dll)
    |  - Semi-documented, Nt*/Zw* functions, UNICODE_STRING
    v
Kernel (ntoskrnl.exe)
    |  - Syscall dispatch, not directly callable from user mode
    v
Hardware
```

## Win32 API

The primary documented interface. ~10,000+ functions across dozens of DLLs.

Key DLLs:
- `kernel32.dll` -- processes, threads, memory, files, synchronization
- `advapi32.dll` -- registry, security, services, crypto
- `user32.dll` -- windows, messages, input
- `gdi32.dll` -- graphics
- `ws2_32.dll` -- Winsock networking
- `ole32.dll` -- COM runtime

Win32 functions follow conventions: `VerbNoun` naming (`CreateFile`, `ReadFile`,
`CloseHandle`), return `BOOL`/`HANDLE`/`DWORD`, set error via `SetLastError`.

## Native API (NTDLL)

`ntdll.dll` is the real system interface. Every Win32 API eventually calls into
ntdll. The native API uses `Nt` prefix (`NtCreateFile`, `NtAllocateVirtualMemory`).

In kernel mode, the same functions exist with `Zw` prefix. The difference:
`Zw` functions go through the syscall dispatcher (checking previous mode),
`Nt` functions are direct calls (assume kernel-mode caller).

Native API uses `NTSTATUS` return codes, `UNICODE_STRING` for all strings,
`OBJECT_ATTRIBUTES` for object specification, and `IO_STATUS_BLOCK` for I/O results.

```c
// Native API: NtCreateFile
NTSTATUS NtCreateFile(
    PHANDLE            FileHandle,
    ACCESS_MASK        DesiredAccess,
    POBJECT_ATTRIBUTES ObjectAttributes,  // wraps UNICODE_STRING path
    PIO_STATUS_BLOCK   IoStatusBlock,
    PLARGE_INTEGER     AllocationSize,
    ULONG              FileAttributes,
    ULONG              ShareAccess,
    ULONG              CreateDisposition,
    ULONG              CreateOptions,
    PVOID              EaBuffer,
    ULONG              EaLength
);
```

Why use native API? Access to functionality Win32 doesn't expose: direct NT
object namespace manipulation, undocumented process creation flags, memory
section operations, specific NTSTATUS error details.

## The Syscall Path

```
CreateFile("C:\\test.txt", ...)        // kernel32.dll
  -> NtCreateFile(...)                 // ntdll.dll
    -> mov eax, SYSCALL_NUMBER         // syscall stub
    -> syscall                         // CPU ring transition
      -> KiSystemCall64()              // ntoskrnl.exe
        -> NtCreateFile(...)           // kernel implementation
          -> IoCallDriver(...)         // IRP to file system driver
```

The indirection exists for stability: Microsoft can change syscall numbers,
internal structures, and kernel implementation while keeping Win32 stable.

## Windows String Types

Windows has a string problem. Historical baggage from the ANSI/Unicode transition.

| Type | Definition | Width | Usage |
|------|-----------|-------|-------|
| `CHAR` / `LPSTR` | `char*` | 8-bit | ANSI strings |
| `WCHAR` / `LPWSTR` | `wchar_t*` (UTF-16LE) | 16-bit | Unicode strings |
| `TCHAR` / `LPTSTR` | `CHAR` or `WCHAR` | Depends on `UNICODE` define | Legacy compat |
| `UNICODE_STRING` | Counted struct | 16-bit | Native API |
| `BSTR` | Length-prefixed `WCHAR*` | 16-bit | COM/OLE |

```c
// UNICODE_STRING -- the kernel's string type
typedef struct _UNICODE_STRING {
    USHORT Length;        // byte length (not including null)
    USHORT MaximumLength; // buffer size in bytes
    PWSTR  Buffer;        // UTF-16LE data
} UNICODE_STRING;

// Initialize with RTL macro
UNICODE_STRING us;
RtlInitUnicodeString(&us, L"\\??\\C:\\test.txt");
```

UNICODE_STRING is NOT null-terminated by contract. Length field is authoritative.
This matters for exploitation -- you can embed nulls in paths/names.

BSTR is allocated with `SysAllocString`, freed with `SysFreeString`. The length
is stored as a DWORD at `pointer - 4`. COM interfaces use BSTR exclusively.

## A/W Function Variants

Most Win32 APIs exist in two versions:
```c
#define CreateFile  CreateFileW  // when UNICODE defined (default since VS2005)
#define CreateFile  CreateFileA  // when UNICODE not defined
```

`CreateFileA` converts ANSI to UTF-16 via `MultiByteToWideChar`, then calls
`CreateFileW`. `CreateFileW` builds a `UNICODE_STRING` and calls `NtCreateFile`.
Always use the W variants directly -- skip the conversion overhead.

## Error Handling

Win32 functions signal errors in several ways:

**BOOL return**: `FALSE` = failure. Call `GetLastError()` for the error code.
```c
if (!CreateDirectoryW(L"C:\\test", NULL)) {
    DWORD err = GetLastError();
    if (err == ERROR_ALREADY_EXISTS) { /* ... */ }
}
```

**HANDLE return**: `INVALID_HANDLE_VALUE` (-1) or `NULL` = failure.
`CreateFile` returns `INVALID_HANDLE_VALUE`. `CreateMutex` returns `NULL`.
Yes, they're inconsistent. Check MSDN for each function.

**NTSTATUS return**: native API returns `NTSTATUS`. Test with macros:
```c
NTSTATUS status = NtCreateFile(&hFile, ...);
if (!NT_SUCCESS(status)) {
    // status contains specific error
    // Convert: RtlNtStatusToDosError(status) -> Win32 error code
}
```

**HRESULT return**: COM functions. `SUCCEEDED(hr)` / `FAILED(hr)` macros.

## Exception Handling

### Structured Exception Handling (SEH)

SEH is the OS-level exception mechanism. Compiler implements it with `__try/__except/__finally`.

```c
__try {
    *(int*)0 = 42;  // access violation
}
__except (EXCEPTION_EXECUTE_HANDLER) {
    printf("Caught AV\n");
}
```

On x64, SEH is table-based (`.pdata` section contains `RUNTIME_FUNCTION` entries).
No per-function registration at runtime -- the unwinder walks the table.

On x86, SEH is stack-based: each `__try` pushes an `EXCEPTION_REGISTRATION_RECORD`
onto a linked list rooted at `fs:[0]` (TEB). This is exploitable -- overwrite
the handler pointer to hijack control flow. x64 eliminated this attack surface.

### Vectored Exception Handling (VEH)

Process-wide exception handlers registered dynamically:
```c
LONG CALLBACK VehHandler(PEXCEPTION_POINTERS ep) {
    if (ep->ExceptionRecord->ExceptionCode == EXCEPTION_ACCESS_VIOLATION) {
        // fix up and continue, or pass to next handler
        return EXCEPTION_CONTINUE_EXECUTION;
    }
    return EXCEPTION_CONTINUE_SEARCH;
}
AddVectoredExceptionHandler(1, VehHandler);  // 1 = first handler
```

VEH runs before SEH. Useful for debugger detection, anti-tamper, and custom
page fault handling. The handler list is stored in `ntdll!LdrpVectorHandlerList`.

### C++ Exception Handling

Built on top of SEH. `throw` raises `EXCEPTION_CODE = 0xE06D7363` ("msc" in ASCII).
The compiler emits `__CxxFrameHandler4` and FuncInfo tables describing catch blocks.
C++ EH adds overhead: RTTI, unwind destructors, catch type matching.

For low-level code, avoid C++ exceptions. Use NTSTATUS/HRESULT error codes or SEH.
