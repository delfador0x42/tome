# File I/O and Devices

## NTFS

NTFS is the default Windows file system. Key properties versus ext4:

- **Master File Table (MFT)**: like inodes, but each entry is 1KB. Every file
  and directory has an MFT record. Small files (<700 bytes) are stored inline
  in the MFT record (resident attributes).
- **Journaling**: `$LogFile` records metadata changes for crash recovery.
  `$UsnJrnl` records change journal entries (useful for monitoring file changes).
- **ACLs**: per-file security descriptors (owner, DACL, SACL).
- **Streams**: every file can have multiple named data streams.
- **Hard links**: like Unix. Symlinks require `SeCreateSymbolicLinkPrivilege`.
- **Case preservation**: NTFS preserves case but is case-insensitive by default.
  (Subsystem can enable case sensitivity per-directory for WSL.)

## Windows Devices

Everything in Windows is a file -- or more precisely, an object in the
NT object namespace. Devices appear under `\Device\`:

```
\Device\HarddiskVolume1   -- C: drive volume
\Device\Tcp               -- TCP driver
\Device\Null              -- /dev/null equivalent
\Device\PhysicalMemory    -- physical RAM (restricted)
```

Win32 paths map through `\??\` (DOS device namespace):
```
C:\test.txt -> \??\C: -> \Device\HarddiskVolume1\test.txt
```

The NT path `\??\GLOBALROOT\Device\...` bypasses the drive letter mapping.

## File Operations

### CreateFile
```c
HANDLE hFile = CreateFileW(
    L"C:\\test.txt",        // file path
    GENERIC_READ | GENERIC_WRITE,  // access mode
    0,                      // share mode (0 = exclusive)
    NULL,                   // security attributes
    CREATE_ALWAYS,          // disposition
    FILE_ATTRIBUTE_NORMAL,  // flags
    NULL                    // template file
);
if (hFile == INVALID_HANDLE_VALUE) { /* error */ }
```

Dispositions: `CREATE_NEW`, `CREATE_ALWAYS`, `OPEN_EXISTING`, `OPEN_ALWAYS`,
`TRUNCATE_EXISTING`. These map to `NtCreateFile` CreateDisposition values.

### ReadFile / WriteFile
```c
BYTE buf[4096];
DWORD bytesRead;
ReadFile(hFile, buf, sizeof(buf), &bytesRead, NULL);

const char data[] = "payload data";
DWORD bytesWritten;
WriteFile(hFile, data, sizeof(data) - 1, &bytesWritten, NULL);
```

### File Position
```c
LARGE_INTEGER pos;
pos.QuadPart = 0x1000;
SetFilePointerEx(hFile, pos, NULL, FILE_BEGIN);

// Or use overlapped offset (doesn't change file pointer)
OVERLAPPED ov = { 0 };
ov.Offset = 0x1000;
ReadFile(hFile, buf, sizeof(buf), &bytesRead, &ov);
```

## Overlapped (Asynchronous) I/O

Synchronous I/O blocks the calling thread. Overlapped I/O starts the operation
and returns immediately:

```c
HANDLE hFile = CreateFileW(L"big.dat", GENERIC_READ, 0, NULL,
    OPEN_EXISTING, FILE_FLAG_OVERLAPPED, NULL);  // overlapped flag

OVERLAPPED ov = { 0 };
ov.hEvent = CreateEventW(NULL, TRUE, FALSE, NULL);
ov.Offset = 0;

BYTE buf[65536];
BOOL ok = ReadFile(hFile, buf, sizeof(buf), NULL, &ov);
if (!ok && GetLastError() == ERROR_IO_PENDING) {
    // I/O in progress -- do other work here
    WaitForSingleObject(ov.hEvent, INFINITE);
    DWORD transferred;
    GetOverlappedResult(hFile, &ov, &transferred, FALSE);
}
CloseHandle(ov.hEvent);
```

Completion notification mechanisms:
1. **Event** -- as above. Simple but doesn't scale.
2. **I/O Completion Port (IOCP)** -- scalable multiplexing (see networking chapter).
3. **Alertable I/O (APCs)** -- `ReadFileEx`/`WriteFileEx` with completion callback.
4. **GetQueuedCompletionStatus** -- poll/wait on IOCP.

## File System Transactions (TxF)

NTFS transactions let you perform atomic file operations:

```c
HANDLE hTxn;
CreateTransaction(NULL, NULL, 0, 0, 0, 0, NULL, &hTxn);  // KTM transaction

HANDLE hFile;
// Transacted version of CreateFile
CreateFileTransactedW(L"C:\\target.txt", GENERIC_WRITE, 0, NULL,
    CREATE_ALWAYS, 0, NULL, hTxn, NULL, NULL);
WriteFile(hFile, data, len, &written, NULL);

// Option 1: Commit -- changes are visible
CommitTransaction(hTxn);

// Option 2: Rollback -- changes are discarded
RollbackTransaction(hTxn);
```

TxF is deprecated but still functional. Offensive use: "transaction hollowing" --
write payload to a file (creating a section), map it into memory, then rollback
the transaction. The file reverts but the memory mapping persists.

## Alternate Data Streams (ADS)

NTFS files can have multiple data streams. The default stream is unnamed.
Named streams are accessed with `:StreamName` syntax:

```c
// Write to an alternate stream
HANDLE h = CreateFileW(L"C:\\test.txt:hidden",
    GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
WriteFile(h, payload, payloadLen, &written, NULL);
CloseHandle(h);

// The file C:\test.txt appears normal
// The stream C:\test.txt:hidden contains the payload
// dir /r shows ADS -- but most tools don't
```

ADS can be attached to directories. Mark-of-the-Web (MOTW) is stored in the
`Zone.Identifier` ADS. Deleting it removes the "downloaded from internet" flag.

ADS limitations: only on NTFS. Copying to FAT/exFAT/network shares drops streams.

## WoW64 File System Redirection

32-bit processes see a different view of System32:

| 32-bit app accesses | Redirected to |
|---------------------|---------------|
| `%windir%\System32` | `%windir%\SysWOW64` (32-bit binaries) |
| `%windir%\System32\drivers\etc` | Not redirected |

```c
// Disable redirection temporarily
PVOID oldValue;
Wow64DisableWow64FsRedirection(&oldValue);
// Now System32 accesses go to real System32
// ... do work ...
Wow64RevertWow64FsRedirection(oldValue);
```

## File Mapping (Memory-Mapped Files)

Map a file directly into the process address space:

```c
HANDLE hFile = CreateFileW(L"data.bin", GENERIC_READ, FILE_SHARE_READ,
    NULL, OPEN_EXISTING, 0, NULL);

// Create a section (file mapping object)
HANDLE hMap = CreateFileMappingW(hFile, NULL, PAGE_READONLY, 0, 0, NULL);

// Map a view into the process
LPVOID view = MapViewOfFile(hMap, FILE_MAP_READ, 0, 0, 0);  // map entire file

// Access file contents directly via pointer
PIMAGE_DOS_HEADER dos = (PIMAGE_DOS_HEADER)view;

UnmapViewOfFile(view);
CloseHandle(hMap);
CloseHandle(hFile);
```

Shared memory via named file mapping (no backing file):
```c
// Process A: create
HANDLE hMap = CreateFileMappingW(INVALID_HANDLE_VALUE, NULL,
    PAGE_READWRITE, 0, 4096, L"Global\\SharedMem");
LPVOID p = MapViewOfFile(hMap, FILE_MAP_ALL_ACCESS, 0, 0, 0);
memcpy(p, "hello", 5);

// Process B: open
HANDLE hMap = OpenFileMappingW(FILE_MAP_ALL_ACCESS, FALSE, L"Global\\SharedMem");
LPVOID p = MapViewOfFile(hMap, FILE_MAP_ALL_ACCESS, 0, 0, 0);
// p points to shared memory containing "hello"
```

File mappings are backed by NT section objects (`NtCreateSection`). Sections
are how the loader maps PE files. Image sections (`SEC_IMAGE`) trigger PE
parsing and relocation; data sections (`SEC_COMMIT`) are raw mappings.

## Practical: Copying Files Efficiently

```c
// Method 1: CopyFile (simplest, uses internal buffered I/O)
CopyFileW(L"src.bin", L"dst.bin", FALSE);

// Method 2: Memory-mapped copy (good for processing while copying)
HANDLE hSrc = CreateFileW(L"src.bin", GENERIC_READ, FILE_SHARE_READ,
    NULL, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, NULL);
DWORD size = GetFileSize(hSrc, NULL);
HANDLE hMapSrc = CreateFileMappingW(hSrc, NULL, PAGE_READONLY, 0, 0, NULL);
LPVOID viewSrc = MapViewOfFile(hMapSrc, FILE_MAP_READ, 0, 0, 0);

HANDLE hDst = CreateFileW(L"dst.bin", GENERIC_WRITE | GENERIC_READ, 0,
    NULL, CREATE_ALWAYS, 0, NULL);
HANDLE hMapDst = CreateFileMappingW(hDst, NULL, PAGE_READWRITE, 0, size, NULL);
LPVOID viewDst = MapViewOfFile(hMapDst, FILE_MAP_WRITE, 0, 0, 0);

memcpy(viewDst, viewSrc, size);
// cleanup: unmap, close handles
```
