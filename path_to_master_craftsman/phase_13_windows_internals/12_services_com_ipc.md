# Services, COM, IPC, and Synchronization

## Synchronization Primitives

### Wait Functions
The universal waiting mechanism. Any waitable handle (event, mutex, semaphore,
process, thread, timer, job, etc.) works:

```c
WaitForSingleObject(hEvent, INFINITE);       // wait on one object
WaitForSingleObject(hMutex, 5000);           // 5-second timeout
WaitForMultipleObjects(n, handles, bWaitAll,  // wait on many
    INFINITE);                                // bWaitAll: AND vs OR
```

### Events
Signalable flags. Two types:
- **Manual-reset**: stays signaled until explicitly reset
- **Auto-reset**: resets after releasing one waiting thread

```c
HANDLE hEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
// (security, manualReset, initialState, name)

SetEvent(hEvent);    // signal
ResetEvent(hEvent);  // unsignal (manual-reset only)
PulseEvent(hEvent);  // signal + reset atomically (unreliable, avoid)
```

### Mutexes
Mutual exclusion. Owned by one thread at a time. Recursive (same thread
can acquire multiple times). Named mutexes work cross-process.

```c
HANDLE hMutex = CreateMutexW(NULL, FALSE, L"Global\\MyMutex");
WaitForSingleObject(hMutex, INFINITE);  // acquire
// critical section
ReleaseMutex(hMutex);
```

### Semaphores
Counting synchronization. Allows N concurrent accessors.

```c
HANDLE hSem = CreateSemaphoreW(NULL, 5, 5, NULL);  // initial=5, max=5
WaitForSingleObject(hSem, INFINITE);  // decrement count
// ... work ...
ReleaseSemaphore(hSem, 1, NULL);      // increment count
```

### Waitable Timers
Signal at a specific time or periodically:
```c
HANDLE hTimer = CreateWaitableTimerW(NULL, TRUE, NULL);
LARGE_INTEGER due;
due.QuadPart = -10000000LL;  // 1 second relative (negative = relative)
SetWaitableTimer(hTimer, &due, 0, NULL, NULL, FALSE);
WaitForSingleObject(hTimer, INFINITE);
```

### Critical Sections (User-Mode Only)
Fastest mutex for intra-process synchronization. No kernel transition
unless contended (uses spin lock + futex-style wait):

```c
CRITICAL_SECTION cs;
InitializeCriticalSection(&cs);
EnterCriticalSection(&cs);
// critical section -- only one thread at a time
LeaveCriticalSection(&cs);
DeleteCriticalSection(&cs);
```

### Condition Variables
Wait for a condition while holding a lock:
```c
CONDITION_VARIABLE cv;
InitializeConditionVariable(&cv);

EnterCriticalSection(&cs);
while (!condition)
    SleepConditionVariableCS(&cv, &cs, INFINITE);
// condition is true, cs is held
LeaveCriticalSection(&cs);

// Signaling thread:
WakeConditionVariable(&cv);       // wake one
WakeAllConditionVariable(&cv);    // wake all
```

### Slim Reader/Writer Locks (SRW)
Lightweight read-write lock. Multiple readers OR one writer:
```c
SRWLOCK lock = SRWLOCK_INIT;
AcquireSRWLockShared(&lock);    // reader
ReleaseSRWLockShared(&lock);
AcquireSRWLockExclusive(&lock); // writer
ReleaseSRWLockExclusive(&lock);
```

SRW locks are 8 bytes (one pointer). Non-recursive. Cannot be used cross-process.
Preferred over `CRITICAL_SECTION` for new code.

## IPC Mechanisms

### Named Pipes
Bidirectional byte/message streams. The primary IPC mechanism on Windows.
Used by SMB, MSRPC, and many services.

```c
// Server
HANDLE hPipe = CreateNamedPipeW(
    L"\\\\.\\pipe\\MyPipe",
    PIPE_ACCESS_DUPLEX,
    PIPE_TYPE_MESSAGE | PIPE_READMODE_MESSAGE | PIPE_WAIT,
    1,              // max instances
    4096, 4096,     // buffer sizes
    0, NULL);

ConnectNamedPipe(hPipe, NULL);  // wait for client

BYTE buf[4096];
DWORD bytesRead;
ReadFile(hPipe, buf, sizeof(buf), &bytesRead, NULL);
WriteFile(hPipe, response, respLen, &bytesWritten, NULL);

DisconnectNamedPipe(hPipe);
CloseHandle(hPipe);
```

```c
// Client
HANDLE hPipe = CreateFileW(L"\\\\.\\pipe\\MyPipe",
    GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL);
DWORD mode = PIPE_READMODE_MESSAGE;
SetNamedPipeHandleState(hPipe, &mode, NULL, NULL);
WriteFile(hPipe, data, len, &written, NULL);
ReadFile(hPipe, buf, sizeof(buf), &bytesRead, NULL);
CloseHandle(hPipe);
```

Named pipes are accessed via SMB over the network (`\\server\pipe\name`).
This is how lateral movement tools (psexec, smbexec) work.

### Anonymous Pipes
Unidirectional, unnamed pipes. Used for parent-child stdout/stdin redirection:
```c
HANDLE hRead, hWrite;
CreatePipe(&hRead, &hWrite, &sa, 0);  // sa.bInheritHandle = TRUE
// Give hWrite to child as stdout, read from hRead in parent
```

### Mailslots
One-directional, unreliable (like UDP). Used for broadcast messaging:
```c
HANDLE hSlot = CreateMailslotW(L"\\\\.\\mailslot\\MySlot", 0, 0, NULL);
// Clients write with CreateFile + WriteFile to the mailslot path
```

### MSRPC
Microsoft's RPC implementation. Underpins most Windows remote management.
Transport: named pipes (`ncacn_np`), TCP (`ncacn_ip_tcp`), local (`ncalrpc`).
Define interfaces in IDL, compile with `midl.exe`, link with `rpcrt4.lib`.

## Windows Services

### Architecture
The Service Control Manager (SCM, `services.exe`) manages service lifecycle.
Services are registered in `HKLM\SYSTEM\CurrentControlSet\Services`.

Registry entries per service:
- `Type` -- service type (own process, shared, driver)
- `Start` -- start type (boot, system, auto, manual, disabled)
- `ErrorControl` -- what to do on failure
- `ImagePath` -- binary path
- `ObjectName` -- account (LocalSystem, LocalService, NetworkService, domain user)
- `Description` -- human-readable description

Service host (`svchost.exe`): many services share a `svchost` process.
Each service is a DLL with a `ServiceMain` export, loaded by svchost.
Group configuration in `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Svchost`.

### Writing a Service

```c
SERVICE_STATUS_HANDLE g_StatusHandle;
SERVICE_STATUS g_Status;
HANDLE g_StopEvent;

void WINAPI ServiceMain(DWORD argc, LPWSTR* argv) {
    g_StatusHandle = RegisterServiceCtrlHandlerExW(L"MySvc", CtrlHandler, NULL);

    g_Status.dwServiceType = SERVICE_WIN32_OWN_PROCESS;
    g_Status.dwCurrentState = SERVICE_RUNNING;
    g_Status.dwControlsAccepted = SERVICE_ACCEPT_STOP;
    SetServiceStatus(g_StatusHandle, &g_Status);

    g_StopEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
    // Do work until stop requested
    WaitForSingleObject(g_StopEvent, INFINITE);

    g_Status.dwCurrentState = SERVICE_STOPPED;
    SetServiceStatus(g_StatusHandle, &g_Status);
}

DWORD WINAPI CtrlHandler(DWORD control, DWORD eventType,
                          LPVOID eventData, LPVOID context) {
    if (control == SERVICE_CONTROL_STOP) {
        g_Status.dwCurrentState = SERVICE_STOP_PENDING;
        SetServiceStatus(g_StatusHandle, &g_Status);
        SetEvent(g_StopEvent);
    }
    return NO_ERROR;
}

int wmain() {
    SERVICE_TABLE_ENTRYW table[] = {
        { L"MySvc", ServiceMain },
        { NULL, NULL }
    };
    StartServiceCtrlDispatcherW(table);
    return 0;
}
```

### Controlling Services
```c
SC_HANDLE hSCM = OpenSCManagerW(NULL, NULL, SC_MANAGER_ALL_ACCESS);
SC_HANDLE hSvc = OpenServiceW(hSCM, L"MySvc", SERVICE_ALL_ACCESS);
StartServiceW(hSvc, 0, NULL);

SERVICE_STATUS status;
ControlService(hSvc, SERVICE_CONTROL_STOP, &status);

// Install a service
SC_HANDLE hNew = CreateServiceW(hSCM, L"MySvc", L"My Service",
    SERVICE_ALL_ACCESS, SERVICE_WIN32_OWN_PROCESS,
    SERVICE_AUTO_START, SERVICE_ERROR_NORMAL,
    L"C:\\path\\to\\service.exe",
    NULL, NULL, NULL, NULL, NULL);
```

## COM (Component Object Model)

### IUnknown
Every COM object implements `IUnknown`:
```c
typedef struct IUnknownVtbl {
    HRESULT (*QueryInterface)(IUnknown* This, REFIID riid, void** ppv);
    ULONG   (*AddRef)(IUnknown* This);
    ULONG   (*Release)(IUnknown* This);
} IUnknownVtbl;
```

`QueryInterface` -- ask for a different interface (like dynamic_cast).
`AddRef`/`Release` -- reference counting. Release frees when count hits zero.

### Apartments
COM threading model. Each thread must initialize:
```c
CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);  // STA (single-threaded)
CoInitializeEx(NULL, COINIT_MULTITHREADED);       // MTA
```

STA: COM objects have thread affinity, calls are serialized via message queue.
MTA: COM objects can be called from any thread concurrently.

### Creating COM Objects
```c
CoInitializeEx(NULL, COINIT_MULTITHREADED);

IShellLink* psl;
HRESULT hr = CoCreateInstance(
    &CLSID_ShellLink,      // class ID
    NULL,                   // outer (aggregation)
    CLSCTX_INPROC_SERVER,  // in-process DLL
    &IID_IShellLink,        // requested interface
    (void**)&psl);

if (SUCCEEDED(hr)) {
    psl->lpVtbl->SetPath(psl, L"C:\\test.exe");
    // Save, use, etc.
    psl->lpVtbl->Release(psl);
}
CoUninitialize();
```

`CLSCTX_INPROC_SERVER` -- load DLL into our process.
`CLSCTX_LOCAL_SERVER` -- launch separate process (EXE COM server).
`CLSCTX_REMOTE_SERVER` -- launch on remote machine (DCOM).

COM objects are registered in `HKCR\CLSID\{guid}`. The `InprocServer32`
subkey points to the DLL. COM hijacking: modify this registry path to point
to your DLL -- it gets loaded whenever the COM object is instantiated.

COM is deeply embedded in Windows: task scheduler, WMI, Explorer, Windows
Update, UAC elevation. Understanding COM is essential for both offense and defense.
