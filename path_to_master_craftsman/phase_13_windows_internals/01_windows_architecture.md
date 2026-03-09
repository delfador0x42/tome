# Windows Architecture

## The Machine Model

Windows NT was designed as a portable, microkernel-influenced hybrid OS.
The reality: it's a monolithic kernel with clean internal layering.

```
User Mode
+-----------------------------------------+
| Win32 App | .NET App | UWP App | WSL    |
+-----------------------------------------+
| Subsystem DLLs (kernel32, user32, etc.) |
+-----------------------------------------+
| NTDLL.DLL (Native API)                  |
+==========================================+  <- syscall boundary
Kernel Mode
+-----------------------------------------+
| Executive (Ob, Io, Mm, Ps, Se, Cm, Ex)  |
+-----------------------------------------+
| Kernel (scheduling, sync, interrupts)   |
+-----------------------------------------+
| HAL (Hardware Abstraction Layer)        |
+-----------------------------------------+
| Hardware                                |
+-----------------------------------------+
```

## Hardware Abstraction Layer (HAL)

The HAL isolates the kernel from hardware specifics: interrupt controllers,
timers, DMA, firmware interfaces. On modern x64 Windows, `hal.dll` handles
APIC programming, ACPI table parsing, and platform timer selection.

The HAL is not a driver -- it's linked into the kernel image at boot. The
loader selects the correct HAL variant based on detected hardware.

## Kernel Layer

The kernel (`ntoskrnl.exe`) implements the scheduling primitives, interrupt
dispatch (IDT management), DPC/APC queuing, and synchronization objects.
It does NOT implement policy -- that's the executive's job.

Key objects: KTHREAD, KPROCESS, KDPC, KAPC, KTIMER, KEVENT.

## Executive Layer

The executive implements the high-level OS policy on top of kernel primitives:

| Manager | Prefix | Job |
|---------|--------|-----|
| Object Manager | `Ob` | Kernel object lifecycle, namespace |
| I/O Manager | `Io` | Driver model, IRP dispatch |
| Memory Manager | `Mm` | Virtual memory, paging, sections |
| Process Manager | `Ps` | Process/thread creation |
| Security Reference Monitor | `Se` | Access checks, tokens |
| Configuration Manager | `Cm` | Registry |
| Cache Manager | `Cc` | File system cache |
| Executive Support | `Ex` | Pools, lookaside lists, workers |

## Subsystems

Environment subsystems translate native NT APIs into platform-specific APIs.
The Windows subsystem (`csrss.exe` + `win32k.sys`) is the only one that matters.
POSIX and OS/2 subsystems were removed long ago. WSL1 added a Linux subsystem
(pico processes). WSL2 replaced it with a real Linux kernel in a lightweight VM.

The subsystem DLLs (`kernel32.dll`, `user32.dll`, `advapi32.dll`) are thin
wrappers that validate parameters, convert strings, then call into `ntdll.dll`.

## User Mode vs Kernel Mode

x64 Windows uses ring 0 (kernel) and ring 3 (user). The transition happens via
the `syscall` instruction. NTDLL contains the syscall stubs:

```asm
; NtCreateFile syscall stub (ntdll.dll)
mov     r10, rcx        ; syscall convention: r10 = 1st arg
mov     eax, 0x55       ; syscall number (varies by build)
syscall                 ; ring3 -> ring0
ret
```

Syscall numbers change every Windows build. This is intentional -- Microsoft
wants you calling the documented Win32 API, not making raw syscalls.

## WoW64 (Windows on Windows 64)

WoW64 lets 32-bit x86 applications run on 64-bit Windows. Three DLLs do the work:

- `wow64.dll` -- manages the 32-bit/64-bit transition
- `wow64cpu.dll` -- switches CPU between 32-bit and 64-bit mode
- `wow64win.dll` -- thunks Win32k system calls

A 32-bit process has two PEBs (one 32-bit, one 64-bit), two copies of ntdll
(one 32-bit, one 64-bit), and runs with 4GB address space.

File system redirection: `%windir%\System32` contains 64-bit binaries.
WoW64 redirects 32-bit access to `%windir%\SysWOW64`. Use
`Wow64DisableWow64FsRedirection` to bypass.

Registry redirection: some keys under `HKLM\SOFTWARE` redirect 32-bit access
to the `Wow6432Node` subkey. Use `KEY_WOW64_64KEY` / `KEY_WOW64_32KEY` flags.

## Windows C Runtime (CRT)

The Universal CRT (`ucrtbase.dll`) ships with Windows 10+. It provides standard
C library functions. The Visual C++ runtime (`vcruntime140.dll`) provides
compiler-specific support: exception handling, security cookies, `__CxxFrameHandler`.

Static CRT (`/MT`): links CRT into your binary. Larger, no runtime dependency.
Dynamic CRT (`/MD`): links against DLL. Smaller, shares CRT across processes.

For implant development: static CRT avoids dependency hell but inflates binary
size. Consider replacing CRT functions with direct Win32 calls to minimize both.

## Build Environment

**CL.EXE** -- Microsoft's C/C++ compiler. Key flags:
```
cl /O2 /W4 /GS- /MT source.c /link /ENTRY:main /SUBSYSTEM:CONSOLE
```
`/GS-` disables stack cookies. `/MT` static CRT. `/ENTRY` overrides entry point.

**LINK.EXE** -- Microsoft's linker. Controls subsystem, entry point, DEF files.

**MSBuild** -- builds `.vcxproj`/`.sln` files. `msbuild /p:Configuration=Release`.

**CMake** -- generates MSBuild/NMake projects. Use `-G "Visual Studio 17 2022"`.

**NMake** -- Microsoft's make. Uses `Makefile`. Simpler than MSBuild for small projects.

**Clang/LLVM** -- `clang-cl` is a drop-in CL replacement. Supports MSVC ABI.
Useful for cross-compilation from Linux: `clang --target=x86_64-pc-windows-msvc`.

**MinGW** -- GCC cross-compiler for Windows. Uses its own CRT (`msvcrt.dll`).
`x86_64-w64-mingw32-gcc -o payload.exe payload.c -lws2_32 -lntdll`.
Produces PE binaries from Linux. Useful but sometimes incompatible with
MSVC-specific features (SEH, COM, ATL).

**Developer Command Prompt** -- sets up `PATH`, `INCLUDE`, `LIB` for CL/LINK.
Run `vcvarsall.bat x64` or launch from Start Menu.

## Practical: Minimal Windows Program

```c
#include <windows.h>

// No CRT -- direct Win32 entry point
void __stdcall WinMainCRTStartup(void) {
    HANDLE hOut = GetStdHandle(STD_OUTPUT_HANDLE);
    const char msg[] = "No CRT needed\n";
    DWORD written;
    WriteFile(hOut, msg, sizeof(msg) - 1, &written, NULL);
    ExitProcess(0);
}
```

Compile: `cl /GS- /O2 payload.c /link /ENTRY:WinMainCRTStartup /SUBSYSTEM:CONSOLE /NODEFAULTLIB kernel32.lib`

This produces a ~3KB binary with zero CRT dependency. The import table contains
only `kernel32.dll`. This is the starting point for minimal implants.
