# Objects and Handles

## Kernel Objects

Everything in the Windows kernel is an object: processes, threads, files,
registry keys, mutexes, events, semaphores, sections, tokens, timers.

The Object Manager (`Ob`) manages object lifecycle: creation, naming,
reference counting, security, and destruction.

Each object has a header (`OBJECT_HEADER`) preceding the object body:

```
OBJECT_HEADER (kernel-only)
+---------------------------+
| PointerCount              |  reference count (kernel refs)
| HandleCount               |  handle count (user-mode refs)
| TypeIndex                 |  index into ObTypeIndexTable
| SecurityDescriptor        |  who can access this object
| ObjectName                |  optional name in namespace
+---------------------------+
OBJECT_BODY (type-specific)
+---------------------------+
| (EPROCESS, FILE_OBJECT,   |
|  KMUTANT, etc.)           |
+---------------------------+
```

Objects live in a namespace rooted at `\`. View with WinObj (Sysinternals):
```
\Device          -- device objects
\BaseNamedObjects -- named mutexes, events, sections
\Sessions\N      -- per-session namespace
\KnownDlls       -- preloaded system DLLs (section objects)
\ObjectTypes      -- type objects themselves
```

## Handles

A handle is a user-mode reference to a kernel object. It's an index into the
per-process handle table (`EPROCESS.ObjectTable`).

Handle values are multiples of 4 (bottom 2 bits reserved). First valid handle
is 4. The handle table is a three-level sparse array (like page tables).

```c
// Creating an object returns a handle
HANDLE hEvent = CreateEventW(NULL, TRUE, FALSE, L"MyEvent");
// hEvent might be 0x000000A4

// Use it
SetEvent(hEvent);
WaitForSingleObject(hEvent, INFINITE);

// Done -- close it
CloseHandle(hEvent);
```

**Every handle must be closed.** Handle leaks waste kernel memory and can
prevent objects from being destroyed. The kernel decrements `HandleCount`
on close; when it reaches zero and `PointerCount` is also zero, the object
is freed.

**Handle access rights** are checked at open time, not use time:
```c
HANDLE hProc = OpenProcess(PROCESS_VM_WRITE | PROCESS_VM_OPERATION,
                           FALSE, pid);
// This handle can ONLY be used for VM operations
// WriteProcessMemory will work, but ReadProcessMemory will fail (no VM_READ)
```

Common handle access masks:
| Object | Full Access | Common Rights |
|--------|------------|---------------|
| Process | `PROCESS_ALL_ACCESS` | `PROCESS_VM_READ`, `PROCESS_VM_WRITE`, `PROCESS_VM_OPERATION`, `PROCESS_CREATE_THREAD`, `PROCESS_QUERY_INFORMATION` |
| Thread | `THREAD_ALL_ACCESS` | `THREAD_SET_CONTEXT`, `THREAD_GET_CONTEXT`, `THREAD_SUSPEND_RESUME` |
| File | `FILE_ALL_ACCESS` | `FILE_READ_DATA`, `FILE_WRITE_DATA`, `GENERIC_READ` |

## Pseudo-Handles

Some handles don't go through the handle table. They're hardcoded constants:

```c
GetCurrentProcess()   // returns (HANDLE)-1, always refers to calling process
GetCurrentThread()    // returns (HANDLE)-2, always refers to calling thread
```

Pseudo-handles don't consume handle table entries. Don't call `CloseHandle`
on them -- it's a no-op but signals confusion.

`NtCurrentProcess()` and `NtCurrentThread()` are the ntdll equivalents.

They're useful when you need a handle to yourself without an `OpenProcess` call:
```c
// Read own memory (silly example, but demonstrates the concept)
ReadProcessMemory(GetCurrentProcess(), addr, buf, size, NULL);

// Duplicate a handle from yourself to another process
DuplicateHandle(GetCurrentProcess(), hFile,
                hTargetProcess, &hDuplicate,
                0, FALSE, DUPLICATE_SAME_ACCESS);
```

## Handle Inheritance

When `CreateProcess` is called with `bInheritHandles = TRUE`, inheritable
handles in the parent are duplicated into the child.

A handle is inheritable if created with `bInheritHandle = TRUE` in the
`SECURITY_ATTRIBUTES`:
```c
SECURITY_ATTRIBUTES sa = { sizeof(sa), NULL, TRUE };  // TRUE = inheritable
HANDLE hFile = CreateFileW(L"log.txt", GENERIC_WRITE, 0, &sa,
                           CREATE_ALWAYS, 0, NULL);

// Child process inherits hFile -- same numeric value works in child
CreateProcessW(L"child.exe", cmdLine, NULL, NULL,
               TRUE,  // bInheritHandles
               0, NULL, NULL, &si, &pi);
```

## Sharing Handles Between Processes

Three mechanisms:

**1. Inheritance** -- as above. Parent creates inheritable handle, child uses
the same numeric value. Pass the value via command line or environment.

**2. DuplicateHandle** -- explicitly copy a handle from one process to another:
```c
// Process A duplicates its handle into Process B
DuplicateHandle(
    GetCurrentProcess(),    // source process
    hMyFile,                // source handle
    hProcessB,              // target process
    &hDuplicated,           // receives new handle (in B's table)
    0,                      // desired access (0 = same as source)
    FALSE,                  // inheritable
    DUPLICATE_SAME_ACCESS   // flags
);
// Now communicate hDuplicated value to process B (IPC, shared memory, etc.)
```

**3. Named objects** -- create named kernel objects, open by name from another
process:
```c
// Process A
HANDLE hMutex = CreateMutexW(NULL, FALSE, L"Global\\MyMutex");

// Process B
HANDLE hMutex = OpenMutexW(SYNCHRONIZATION, FALSE, L"Global\\MyMutex");
```

`Global\` prefix puts the name in the global namespace (visible across sessions).
Without it, names are per-session.

## Handle Table Inspection

Process Hacker / System Informer shows all handles per process. Programmatically:
```c
// NtQuerySystemInformation with SystemHandleInformation
// Returns SYSTEM_HANDLE_TABLE_ENTRY_INFO for every handle in the system
// Useful for handle scanning: find which process holds a handle to what
```

This is used offensively to find processes with exploitable handles --
for example, a service that holds an inheritable handle to a privileged object.

## Practical Rules

1. Always `CloseHandle` when done. Use RAII wrappers in C++.
2. Request minimum access rights -- don't open with `ALL_ACCESS` unless needed.
3. Check return values -- `INVALID_HANDLE_VALUE` from `CreateFile`,
   `NULL` from most other creation functions.
4. Don't close pseudo-handles.
5. Don't use a handle after closing it (use-after-close is a real bug class).
6. Named objects can be squatted -- an attacker creates the name first.
   Use unique names or unnamed objects when possible.
