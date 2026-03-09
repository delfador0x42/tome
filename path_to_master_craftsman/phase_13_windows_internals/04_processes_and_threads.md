# Processes and Threads

## Windows Processes

A process is a container: virtual address space, handle table, token, threads.
The kernel representation is `EPROCESS` (executive process block), containing
`KPROCESS` (kernel scheduling state).

Key fields in EPROCESS:
- `UniqueProcessId` -- PID
- `ActiveProcessLinks` -- doubly-linked list of all processes
- `Token` -- security token (who this process runs as)
- `Peb` -- pointer to user-mode Process Environment Block
- `ObjectTable` -- handle table
- `ImageFileName` -- 15-char process name

## Process Tokens

Every process has a primary token describing its security context:
- User SID (who)
- Group SIDs (memberships)
- Privileges (what operations are allowed)
- Integrity level (how trusted)

```c
HANDLE hToken;
OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &hToken);

DWORD len;
GetTokenInformation(hToken, TokenUser, NULL, 0, &len);
PTOKEN_USER pUser = (PTOKEN_USER)malloc(len);
GetTokenInformation(hToken, TokenUser, pUser, len, &len);
// pUser->User.Sid now contains the process SID
```

Tokens are the foundation of Windows security. Steal a token, become that user.

## Integrity Levels

Mandatory Integrity Control (MIC) assigns a trust level to every process:

| Level | SID | RID | Typical |
|-------|-----|-----|---------|
| Untrusted | S-1-16-0 | 0x0000 | Sandboxed |
| Low | S-1-16-4096 | 0x1000 | Protected Mode IE |
| Medium | S-1-16-8192 | 0x2000 | Standard user |
| High | S-1-16-12288 | 0x3000 | Elevated admin |
| System | S-1-16-16384 | 0x4000 | SYSTEM services |

A lower-integrity process cannot write to higher-integrity objects. This is
checked BEFORE the DACL. Even if the DACL says "allow", MIC can deny.

## Process Environment Block (PEB)

The PEB lives in user-mode memory. The kernel maps it into each process.
Address: `gs:[0x60]` on x64, `fs:[0x30]` on x86.

```c
typedef struct _PEB {
    BOOLEAN InheritedAddressSpace;
    BOOLEAN ReadImageFileExecOptions;
    BOOLEAN BeingDebugged;              // offset 0x02 -- anti-debug check
    BYTE    BitField;
    PVOID   Mutant;
    PVOID   ImageBaseAddress;           // base of main EXE
    PPEB_LDR_DATA Ldr;                 // loaded module list
    PRTL_USER_PROCESS_PARAMETERS ProcessParameters;  // cmd line, env vars
    // ... many more fields
} PEB;
```

`PEB->Ldr` contains three linked lists of loaded modules (`LDR_DATA_TABLE_ENTRY`),
ordered by load order, memory order, and initialization order. Walking these
lists is how shellcode finds `kernel32.dll` without calling any API.

`PEB->BeingDebugged` is the simplest anti-debug check (`IsDebuggerPresent()`
just reads this byte). Trivially patchable.

## Protected Processes and PPL

Protected Process Light (PPL) prevents other processes from opening a protected
process with `PROCESS_ALL_ACCESS`. Even administrators cannot inject into PPL.

```
Protection levels:
  PsProtectedSignerWinTcb     (highest -- OS components)
  PsProtectedSignerWindows
  PsProtectedSignerAntimalware
  PsProtectedSignerLsa        (lsass when RunAsPPL enabled)
  PsProtectedSignerApp
```

The protection is stored in `EPROCESS.Protection` (a `PS_PROTECTION` struct).
To bypass PPL: load a vulnerable signed driver, use kernel debugger, or exploit
a kernel vulnerability. BYOVD (Bring Your Own Vulnerable Driver) is common.

## Process Types

**Full processes** -- normal Win32 processes with full subsystem support.

**Minimal processes** -- no user-mode address space, no PEB, no threads.
The kernel creates these for special containers (Secure Kernel, Registry process).
Created with `NtCreateProcessEx` + specific flags.

**Pico processes** -- ultra-lightweight processes for WSL1. The pico provider
(lxcore.sys) intercepts their syscalls and translates Linux syscalls to NT calls.
They have a Linux-compatible memory layout and thread state.

**UWP apps** -- run in AppContainers (a low-privilege sandbox). They have
restricted tokens, capability SIDs, and can't access arbitrary files/registry.

## Creating Processes

```c
// Standard process creation
STARTUPINFOW si = { sizeof(si) };
PROCESS_INFORMATION pi;
CreateProcessW(
    L"C:\\Windows\\System32\\cmd.exe",  // application
    NULL,               // command line
    NULL,               // process security attributes
    NULL,               // thread security attributes
    FALSE,              // inherit handles
    0,                  // creation flags
    NULL,               // environment (inherit)
    NULL,               // current directory (inherit)
    &si, &pi
);
// pi.hProcess, pi.hThread, pi.dwProcessId, pi.dwThreadId
CloseHandle(pi.hThread);
CloseHandle(pi.hProcess);
```

**Creation flags that matter:**
- `CREATE_SUSPENDED` (0x04) -- process starts suspended. Useful for hollowing.
- `CREATE_NO_WINDOW` (0x08000000) -- no console window.
- `DETACHED_PROCESS` (0x08) -- no console inheritance.
- `EXTENDED_STARTUPINFO_PRESENT` (0x80000) -- use `STARTUPINFOEX` with attribute list.

**Parent PID spoofing** via `STARTUPINFOEX`:
```c
STARTUPINFOEXW si = { 0 };
si.StartupInfo.cb = sizeof(si);
SIZE_T size;
InitializeProcThreadAttributeList(NULL, 1, 0, &size);
si.lpAttributeList = (LPPROC_THREAD_ATTRIBUTE_LIST)malloc(size);
InitializeProcThreadAttributeList(si.lpAttributeList, 1, 0, &size);

HANDLE hParent = OpenProcess(PROCESS_CREATE_PROCESS, FALSE, targetPid);
UpdateProcThreadAttribute(si.lpAttributeList, 0,
    PROC_THREAD_ATTRIBUTE_PARENT_PROCESS, &hParent, sizeof(HANDLE), NULL, NULL);
CreateProcessW(L"cmd.exe", NULL, NULL, NULL, FALSE,
    EXTENDED_STARTUPINFO_PRESENT | CREATE_SUSPENDED, NULL, NULL,
    &si.StartupInfo, &pi);
```

## Windows Threads

A thread is a unit of execution: register state, two stacks (user + kernel),
TEB, priority, affinity. Kernel representation: `ETHREAD` containing `KTHREAD`.

```c
HANDLE hThread = CreateThread(
    NULL,           // security attributes
    0,              // stack size (0 = default 1MB)
    ThreadFunc,     // start address
    lpParam,        // parameter
    0,              // flags (0 = run immediately, CREATE_SUSPENDED)
    &threadId
);
WaitForSingleObject(hThread, INFINITE);
CloseHandle(hThread);
```

## Thread Environment Block (TEB)

TEB lives in user-mode, one per thread. Address: `gs:[0x30]` on x64.

```c
typedef struct _TEB {
    NT_TIB NtTib;                      // exception list, stack base/limit
    PVOID  EnvironmentPointer;
    CLIENT_ID ClientId;                // ProcessId, ThreadId
    PVOID  ActiveRpcHandle;
    PVOID  ThreadLocalStoragePointer;
    PPEB   ProcessEnvironmentBlock;    // pointer to PEB
    DWORD  LastErrorValue;             // GetLastError() reads this
    // ...
} TEB;
```

`NtTib.ExceptionList` is the SEH chain head on x86. `NtTib.StackBase` and
`NtTib.StackLimit` define the thread's stack boundaries -- critical for
exploitation and stack pivot detection.

## Thread Local Storage (TLS)

TLS provides per-thread data. Two mechanisms:

**Implicit TLS** (`__declspec(thread)`):
```c
__declspec(thread) int tls_counter = 0;  // each thread gets its own copy
```
Implemented via `.tls` section and TLS directory in the PE. The loader allocates
slots from a bitmap in the PEB. Access: `gs:[0x58]` points to TLS array.

**Explicit TLS** (API-based):
```c
DWORD tlsIndex = TlsAlloc();
TlsSetValue(tlsIndex, myData);
void* data = TlsGetValue(tlsIndex);
TlsFree(tlsIndex);
```

## CRT Threading

`CreateThread` is the Win32 API. But the CRT has per-thread state (errno,
strtok buffer, etc.) that needs initialization.

`_beginthreadex` wraps `CreateThread` and initializes CRT thread-local state:
```c
unsigned __stdcall ThreadFunc(void* arg) {
    // CRT is properly initialized here
    return 0;
}
HANDLE h = (HANDLE)_beginthreadex(NULL, 0, ThreadFunc, NULL, 0, NULL);
```

If you use `CreateThread` with CRT functions, you'll get memory leaks (the
per-thread CRT data is never allocated or freed). For CRT-free code calling
only Win32 APIs, `CreateThread` is fine.

## Remote Thread Creation

`CreateRemoteThread` creates a thread in another process -- the classic
injection primitive:

```c
HANDLE hProc = OpenProcess(PROCESS_ALL_ACCESS, FALSE, pid);
LPVOID addr = VirtualAllocEx(hProc, NULL, size,
    MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
WriteProcessMemory(hProc, addr, shellcode, size, NULL);
CreateRemoteThread(hProc, NULL, 0,
    (LPTHREAD_START_ROUTINE)addr, NULL, 0, NULL);
```

This is the simplest injection. Detected by every EDR. The thread start
address pointing to unbacked memory is an obvious indicator. More advanced
techniques use APCs, thread hijacking, or callback-based execution.
