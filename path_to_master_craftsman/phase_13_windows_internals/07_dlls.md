# DLLs

## DLLs vs Static Libraries

**Static library** (`.lib`): archive of `.obj` files. Linker copies referenced
functions into your executable at build time. No runtime dependency. Larger binary.

**Dynamic Link Library** (`.dll`): shared library loaded at runtime. Multiple
processes share one copy in memory (copy-on-write for writable sections).
Smaller binaries, but deployment requires the DLL.

A DLL is a PE file with `IMAGE_FILE_DLL` set in `FileHeader.Characteristics`.
It has a `DllMain` entry point instead of `main`:

```c
BOOL APIENTRY DllMain(HMODULE hModule, DWORD reason, LPVOID reserved) {
    switch (reason) {
    case DLL_PROCESS_ATTACH:  // loaded into process
        DisableThreadLibraryCalls(hModule);  // optimize: skip thread notifs
        break;
    case DLL_PROCESS_DETACH:  // unloaded
        break;
    case DLL_THREAD_ATTACH:   // new thread created
    case DLL_THREAD_DETACH:   // thread exiting
        break;
    }
    return TRUE;
}
```

**DllMain rules** (violating these causes deadlocks):
- Don't call `LoadLibrary` / `LoadLibraryEx`
- Don't call `GetModuleHandle` / `GetModuleFileName` for other DLLs
- Don't use synchronization to wait on other threads
- Don't call into the CRT (it hasn't fully initialized during PROCESS_ATTACH)
- Don't call `CoInitialize` or any COM functions

The loader lock (`LdrpLoaderLock`) is held during DllMain. Any operation that
acquires other locks risks deadlock.

## Implicit Loading (Load-Time)

The executable's import table lists DLLs and functions needed. The loader
resolves all imports before the process starts:

```c
// just calling the function causes implicit loading
HANDLE h = CreateFileW(L"test.txt", GENERIC_READ, 0, NULL,
                       OPEN_EXISTING, 0, NULL);
// kernel32.dll is in the import table -- loaded automatically
```

The linker creates the import table from `.lib` import libraries (stubs that
point to the DLL). Link with `kernel32.lib` to import from `kernel32.dll`.

Export/import matching:
```c
// DLL side: export a function
__declspec(dllexport) int MyFunc(int x) { return x * 2; }

// EXE side: import (typically via header + .lib)
__declspec(dllimport) int MyFunc(int x);
```

## Explicit Loading (Run-Time)

Load DLLs dynamically using `LoadLibrary` + `GetProcAddress`:

```c
HMODULE hMod = LoadLibraryW(L"advapi32.dll");
if (!hMod) return;

typedef BOOL (WINAPI *PFN_LookupPriv)(LPCWSTR, LPWSTR, LPDWORD);
PFN_LookupPriv pLookup = (PFN_LookupPriv)GetProcAddress(hMod,
    "LookupPrivilegeNameW");

if (pLookup) {
    WCHAR name[64];
    DWORD len = 64;
    pLookup(NULL, L"SeDebugPrivilege", &len);
}
FreeLibrary(hMod);
```

Explicit loading avoids import table entries -- useful when you want to hide
which APIs you're calling from static analysis. But `LoadLibrary` itself
appears in imports, and the DLL name is a string in the binary.

## DLL Search Order

When `LoadLibrary("foo.dll")` is called, Windows searches:

1. Known DLLs (`HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\KnownDLLs`)
2. Application directory (where the EXE is)
3. System directory (`C:\Windows\System32`)
4. 16-bit system directory (`C:\Windows\System`)
5. Windows directory (`C:\Windows`)
6. Current directory (CWD)
7. PATH directories

**DLL search order hijacking**: if a legitimate application loads a DLL that
doesn't exist in higher-priority locations, place a malicious version in a
lower-priority location (e.g., the application directory or CWD).

`SetDllDirectory` modifies the search order. `LoadLibraryEx` with
`LOAD_LIBRARY_SEARCH_*` flags restricts search paths.

## DLL Injection Methods

### CreateRemoteThread + LoadLibrary
Classic technique. Write DLL path into target, create remote thread calling
`LoadLibraryW`:

```c
// 1. Write DLL path into target process
LPVOID remotePath = VirtualAllocEx(hProc, NULL, pathLen,
    MEM_COMMIT, PAGE_READWRITE);
WriteProcessMemory(hProc, remotePath, dllPath, pathLen, NULL);

// 2. Get LoadLibraryW address (same across processes -- ASLR is per-boot)
LPTHREAD_START_ROUTINE pLoad =
    (LPTHREAD_START_ROUTINE)GetProcAddress(
        GetModuleHandleW(L"kernel32.dll"), "LoadLibraryW");

// 3. Create remote thread
CreateRemoteThread(hProc, NULL, 0, pLoad, remotePath, 0, NULL);
```

### SetWindowsHookEx
Install a hook procedure that injects your DLL into processes receiving messages:
```c
HMODULE hDll = LoadLibraryW(L"hook.dll");
HOOKPROC proc = (HOOKPROC)GetProcAddress(hDll, "HookProc");
SetWindowsHookExW(WH_KEYBOARD, proc, hDll, 0);  // 0 = all threads
```

### QueueUserAPC
Queue an APC to a thread in alertable wait state:
```c
QueueUserAPC((PAPCFUNC)pLoadLibraryW, hThread, (ULONG_PTR)remotePath);
```

### NtCreateThreadEx
Native API thread creation. Can target suspended threads, bypass some hooks.

### Thread Hijacking
Suspend target thread, modify its context (`RIP`/`EIP`) to point at your code,
resume. No new thread created -- harder to detect.

## In-Memory DLL Loading (Reflective Loading)

Load a DLL from memory without touching disk. The loader (`LoadLibrary`) only
loads from files, so you implement the loader yourself:

```
1. Map PE sections to allocated memory at correct RVAs
2. Process base relocations (fix absolute addresses)
3. Resolve imports (walk import table, call GetProcAddress)
4. Set memory protections per section
5. Call TLS callbacks (if any)
6. Call DllMain(DLL_PROCESS_ATTACH)
```

```c
// Simplified reflective loader pseudocode
void ReflectiveLoad(PBYTE rawDll) {
    PIMAGE_DOS_HEADER dos = (PIMAGE_DOS_HEADER)rawDll;
    PIMAGE_NT_HEADERS nt = (PIMAGE_NT_HEADERS)(rawDll + dos->e_lfanew);

    // Allocate at preferred base or any available address
    PBYTE base = VirtualAlloc((LPVOID)nt->OptionalHeader.ImageBase,
        nt->OptionalHeader.SizeOfImage, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
    if (!base)
        base = VirtualAlloc(NULL, nt->OptionalHeader.SizeOfImage,
            MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);

    // Copy headers
    memcpy(base, rawDll, nt->OptionalHeader.SizeOfHeaders);

    // Copy sections
    PIMAGE_SECTION_HEADER sec = IMAGE_FIRST_SECTION(nt);
    for (WORD i = 0; i < nt->FileHeader.NumberOfSections; i++) {
        memcpy(base + sec[i].VirtualAddress,
               rawDll + sec[i].PointerToRawData,
               sec[i].SizeOfRawData);
    }

    // Process relocations (delta = base - ImageBase)
    ProcessRelocations(base, base - nt->OptionalHeader.ImageBase);

    // Resolve imports
    ResolveImports(base);

    // Set section protections
    ApplySectionProtections(base, sec, nt->FileHeader.NumberOfSections);

    // Call entry point
    typedef BOOL (WINAPI *DllEntry)(HINSTANCE, DWORD, LPVOID);
    DllEntry entry = (DllEntry)(base + nt->OptionalHeader.AddressOfEntryPoint);
    entry((HINSTANCE)base, DLL_PROCESS_ATTACH, NULL);
}
```

The reflectively loaded DLL doesn't appear in the PEB's loaded module list
(`Ldr->InLoadOrderModuleList`). Memory is private (unbacked), not image-mapped.
This is detectable by scanning for PE headers in private memory, but avoids
file-based detection entirely.

Variants: sRDI (shellcode RDI), module stomping (overwrite a legitimate DLL's
memory with your payload), transacted hollowing (write to memory-mapped file
via NTFS transactions, then roll back the file change).
