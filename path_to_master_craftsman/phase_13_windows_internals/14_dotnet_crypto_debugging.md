# .NET, Cryptography, and Debugging

## CNG vs WinCrypt

**WinCrypt** (CryptoAPI): legacy cryptographic API. Functions prefixed `Crypt*`.
`advapi32.dll` / `crypt32.dll`. Still works but deprecated for new development.

**CNG** (Cryptography Next Generation): modern replacement since Vista.
Functions prefixed `BCrypt*` (primitive crypto) and `NCrypt*` (key storage).
`bcrypt.dll` / `ncrypt.dll`.

CNG advantages: algorithm agility, better key isolation, support for modern
algorithms (AES-GCM, ECDH, ECDSA), hardware provider support (TPM, HSM).

### CNG Providers
Providers implement algorithms. Default: Microsoft Primitive Provider.
```c
// Open algorithm handle
BCRYPT_ALG_HANDLE hAlg;
BCryptOpenAlgorithmProvider(&hAlg, BCRYPT_AES_ALGORITHM,
    NULL,  // NULL = default provider (MS_PRIMITIVE_PROVIDER)
    0);
```

Key storage providers (NCrypt): `MS_KEY_STORAGE_PROVIDER`, `MS_SMART_CARD_KEY_STORAGE_PROVIDER`, `MS_PLATFORM_KEY_STORAGE_PROVIDER` (TPM).

### Symmetric Encryption with CNG
```c
BCRYPT_ALG_HANDLE hAlg;
BCryptOpenAlgorithmProvider(&hAlg, BCRYPT_AES_ALGORITHM, NULL, 0);
BCryptSetProperty(hAlg, BCRYPT_CHAINING_MODE,
    (PUCHAR)BCRYPT_CHAIN_MODE_GCM, sizeof(BCRYPT_CHAIN_MODE_GCM), 0);

BCRYPT_KEY_HANDLE hKey;
BYTE key[32]; // 256-bit AES key
BCryptGenerateSymmetricKey(hAlg, &hKey, NULL, 0, key, sizeof(key), 0);

// Encrypt
BCRYPT_AUTHENTICATED_CIPHER_MODE_INFO authInfo;
BCRYPT_INIT_AUTH_MODE_INFO(authInfo);
BYTE nonce[12], tag[16];
authInfo.pbNonce = nonce;  authInfo.cbNonce = 12;
authInfo.pbTag = tag;      authInfo.cbTag = 16;

DWORD cbCiphertext;
BCryptEncrypt(hKey, plaintext, ptLen, &authInfo,
    NULL, 0, ciphertext, ctBufLen, &cbCiphertext, 0);

BCryptDestroyKey(hKey);
BCryptCloseAlgorithmProvider(hAlg, 0);
```

### Asymmetric Operations
```c
// RSA key pair generation
BCRYPT_ALG_HANDLE hAlg;
BCryptOpenAlgorithmProvider(&hAlg, BCRYPT_RSA_ALGORITHM, NULL, 0);

BCRYPT_KEY_HANDLE hKey;
BCryptGenerateKeyPair(hAlg, &hKey, 2048, 0);
BCryptFinalizeKeyPair(hKey, 0);

// Sign data
DWORD cbSig;
BCryptSignHash(hKey, NULL, hash, hashLen, NULL, 0, &cbSig, 0);
PBYTE sig = malloc(cbSig);
BCryptSignHash(hKey, NULL, hash, hashLen, sig, cbSig, &cbSig, 0);
```

### Hashing
```c
BCRYPT_ALG_HANDLE hAlg;
BCryptOpenAlgorithmProvider(&hAlg, BCRYPT_SHA256_ALGORITHM, NULL, 0);

BCRYPT_HASH_HANDLE hHash;
BCryptCreateHash(hAlg, &hHash, NULL, 0, NULL, 0, 0);
BCryptHashData(hHash, data, dataLen, 0);

BYTE hash[32];  // SHA-256 = 32 bytes
BCryptFinishHash(hHash, hash, sizeof(hash), 0);

BCryptDestroyHash(hHash);
BCryptCloseAlgorithmProvider(hAlg, 0);
```

### Random Data
```c
BYTE randomBytes[32];
BCryptGenRandom(NULL, randomBytes, sizeof(randomBytes),
    BCRYPT_USE_SYSTEM_PREFERRED_RNG);
```

### Schannel
Windows TLS/SSL implementation. Used by WinHTTP, WinInet, and .NET
`SslStream`. Schannel is an SSP (Security Support Provider) loaded by LSASS.

Applications typically use Schannel indirectly via `WinHttpOpen` +
`WINHTTP_FLAG_SECURE` or `InternetOpen` + `INTERNET_FLAG_SECURE`.

Direct Schannel usage: `AcquireCredentialsHandle` + `InitializeSecurityContext`
for TLS handshake, `EncryptMessage`/`DecryptMessage` for data transfer.

## .NET Runtime

### .NET Framework vs .NET Core vs .NET 5+
- **.NET Framework**: Windows-only, ships with OS. 4.8 is final version. CLR.
- **.NET Core**: cross-platform, side-by-side install. CoreCLR.
- **.NET 5+**: unified platform. Continuation of Core. Current standard.

For offensive tooling, .NET Framework is preferred because it's pre-installed
on every Windows machine since 7 (v3.5) and 10 (v4.x). No deployment needed.

### MSIL (Microsoft Intermediate Language)
.NET compiles to MSIL (also called CIL/IL), not native code. The JIT compiler
translates MSIL to native code at runtime.

```
C# source -> csc.exe -> .NET assembly (PE with MSIL) -> CLR JIT -> native
```

MSIL is easily decompilable (dnSpy, ILSpy, dotPeek). Obfuscation (ConfuserEx,
.NET Reactor) helps but is always reversible given enough effort.

Key: .NET assemblies are PE files. The `IMAGE_DATA_DIRECTORY[14]` (CLR Header)
points to `IMAGE_COR20_HEADER` with metadata, entry point token, resources.

### Reflection
.NET can inspect and invoke types at runtime:
```csharp
Assembly asm = Assembly.Load(rawBytes);  // load from byte array in memory
Type t = asm.GetType("Namespace.ClassName");
MethodInfo m = t.GetMethod("Execute");
m.Invoke(null, new object[] { args });   // call static method
```

This is the basis of in-memory .NET execution: download assembly as bytes,
load via reflection, invoke entry point. No file on disk.

### COM Interop
.NET can consume and expose COM objects:
```csharp
// Consuming COM from .NET
Type comType = Type.GetTypeFromCLSID(new Guid("CLSID-here"));
dynamic obj = Activator.CreateInstance(comType);
obj.Method();

// Exposing .NET as COM
[ComVisible(true)]
[Guid("...")]
public class MyComClass : IMyInterface { }
```

### Loading CLR in Native Processes
Host the .NET runtime from C/C++ to execute .NET assemblies:

```c
#include <metahost.h>
#pragma comment(lib, "mscoree.lib")

ICLRMetaHost* pMetaHost;
CLRCreateInstance(CLSID_CLRMetaHost, IID_ICLRMetaHost, (LPVOID*)&pMetaHost);

ICLRRuntimeInfo* pRuntime;
pMetaHost->lpVtbl->GetRuntime(pMetaHost, L"v4.0.30319",
    IID_ICLRRuntimeInfo, (LPVOID*)&pRuntime);

ICLRRuntimeHost* pHost;
pRuntime->lpVtbl->GetInterface(pRuntime, CLSID_CLRRuntimeHost,
    IID_ICLRRuntimeHost, (LPVOID*)&pHost);

pHost->lpVtbl->Start(pHost);
DWORD retVal;
pHost->lpVtbl->ExecuteInDefaultAppDomain(pHost,
    L"C:\\payload.dll",    // assembly path
    L"Namespace.Class",    // type name
    L"Execute",            // method name
    L"arguments",          // argument string
    &retVal);
```

In-memory variant: use `ICLRRuntimeHost2` or `AppDomain.Load(byte[])` via
COM interop to load assemblies from byte arrays without touching disk.

### In-Memory Assembly Loading
```c
// Using the Assembly.Load approach via CLR hosting
// 1. Host CLR as above
// 2. Get default AppDomain via ICorRuntimeHost
// 3. Call AppDomain.Load(byte[]) with your assembly bytes
// 4. Use reflection to invoke methods

// Or use the managed approach (execute-assembly pattern):
// Native loader -> hosts CLR -> loads .NET assembly from memory -> invokes
```

This is how Cobalt Strike's `execute-assembly` works: host CLR in the
beacon process, load the .NET assembly from memory, invoke the entry point.

## Debugging

### Visual Studio Debugger
Full-featured GUI debugger. Source-level debugging, edit-and-continue,
IntelliTrace (historical debugging). Best for managed code and user-mode
native debugging with source.

### WinDbg
The kernel debugger. Essential for:
- Kernel-mode debugging (connect via COM, network, or 1394)
- Crash dump analysis (`.dmp` files from BSOD)
- User-mode debugging (less common but powerful)

Key WinDbg commands:
```
lm              - list loaded modules
!process 0 0    - list all processes
!thread         - current thread info
dt _EPROCESS    - display type structure
db/dw/dd/dq     - display memory (byte/word/dword/qword)
u addr          - unassemble (disassemble)
bp addr         - set breakpoint
g               - go (continue)
p / t           - step over / step into
k               - stack trace
!pte addr       - page table entry
!pool addr      - pool allocation info
.reload /f      - force reload symbols
```

Setting up kernel debugging:
```
// Target machine (debuggee):
bcdedit /debug on
bcdedit /dbgsettings net hostip:X.X.X.X port:50000

// Host machine (debugger):
windbg -k net:port=50000,key=GENERATED_KEY
```

### ETW for Debugging
Create real-time tracing sessions:
```
// Start trace session
logman create trace MyTrace -p Microsoft-Windows-Kernel-Process -o trace.etl
logman start MyTrace

// Stop and analyze
logman stop MyTrace
// Open trace.etl in Windows Performance Analyzer or process with TraceEvent
```

Programmatic ETW consumption:
```c
// Use TDH (Trace Data Helper) APIs
// OpenTrace -> ProcessTrace callback -> CloseTrace
EVENT_TRACE_LOGFILEW logfile = { 0 };
logfile.LoggerName = L"MyTrace";
logfile.ProcessTraceMode = PROCESS_TRACE_MODE_REAL_TIME |
                           PROCESS_TRACE_MODE_EVENT_RECORD;
logfile.EventRecordCallback = EventCallback;
TRACEHANDLE hTrace = OpenTraceW(&logfile);
ProcessTrace(&hTrace, 1, NULL, NULL);
```

ETW is the telemetry backbone. Understanding it is essential for both
building detection and evading it.
