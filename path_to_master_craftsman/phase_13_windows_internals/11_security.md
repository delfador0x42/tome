# Security

## LSASS

Local Security Authority Subsystem Service (`lsass.exe`) is the central
security process. It handles:

- User authentication (password validation, Kerberos/NTLM)
- Security policy enforcement
- Security token creation
- Credential caching (password hashes, Kerberos tickets in memory)

LSASS stores credentials via Security Support Providers (SSPs): msv1_0
(NTLM hashes), kerberos, wdigest (plaintext pre-Win8.1), tspkg, livessp.
`Mimikatz` extracts credentials by reading LSASS memory. Modern defenses:
Credential Guard (virtualizes LSASS), RunAsPPL (PPL protection on lsass.exe).

## Event Logging and ETW

**Event Log**: structured log entries stored in `.evtx` files under
`%SystemRoot%\System32\winevt\Logs\`. Key channels: Security, System,
Application, Sysmon. Query with `wevtutil` or `Get-WinEvent`.

**Event Tracing for Windows (ETW)**: high-performance kernel tracing.
Architecture:
```
Providers (emit events) --> Session (buffers) --> Consumers (process events)
```

Providers are identified by GUID. Key security-relevant providers:
- `Microsoft-Windows-Kernel-Process` -- process creation/exit
- `Microsoft-Windows-Kernel-File` -- file operations
- `Microsoft-Windows-DotNETRuntime` -- .NET assembly loading
- `Microsoft-Windows-Threat-Intelligence` -- protected process monitoring

ETW is how EDRs see everything. Attacking ETW (`EtwEventWrite` patching,
provider unregistration, blind session consumption) is a key evasion technique.

## SIDs and RIDs

Security Identifiers (SIDs) uniquely identify security principals:

```
S-1-5-21-3623811015-3361044348-30300820-1013
| | |  |                                |
| | |  +-- Domain/machine identifier    +-- RID (relative ID)
| | +-- Authority (5 = NT Authority)
| +-- Revision
+-- SID marker
```

Well-known SIDs:
| SID | Identity |
|-----|----------|
| `S-1-5-18` | SYSTEM (LocalSystem) |
| `S-1-5-19` | Local Service |
| `S-1-5-20` | Network Service |
| `S-1-5-32-544` | Administrators group |
| `S-1-5-21-...-500` | Domain Administrator |
| `S-1-5-21-...-513` | Domain Users |

The RID is the last component: 500 = Administrator, 501 = Guest,
1000+ = regular users.

```c
// Get current user SID
HANDLE hToken;
OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &hToken);
DWORD len;
GetTokenInformation(hToken, TokenUser, NULL, 0, &len);
PTOKEN_USER pUser = malloc(len);
GetTokenInformation(hToken, TokenUser, pUser, len, &len);

WCHAR sidStr[256];
ConvertSidToStringSidW(pUser->User.Sid, &sidStr);
// sidStr = "S-1-5-21-..."
```

## Windows Tokens

A token is a kernel object containing a security context:

```c
typedef struct _TOKEN {
    TOKEN_SOURCE       TokenSource;
    LUID               TokenId;
    LUID               AuthenticationId;   // logon session
    SID_AND_ATTRIBUTES User;               // primary user SID
    SID_AND_ATTRIBUTES Groups[];           // group memberships
    PRIVILEGE_SET      Privileges[];        // assigned privileges
    TOKEN_TYPE         TokenType;           // Primary or Impersonation
    SECURITY_IMPERSONATION_LEVEL ImpLevel; // if impersonation token
    DWORD              MandatoryPolicy;    // integrity level enforcement
    // ...
} TOKEN;
```

**Primary token**: assigned to a process. Determines what the process can do.
**Impersonation token**: assigned to a thread. Temporarily assumes another identity.

## Impersonation

A thread can impersonate another user's security context:

```c
// Server receives client connection, impersonates
ImpersonateNamedPipeClient(hPipe);  // thread now runs as the pipe client

// Check who we are now
HANDLE hToken;
OpenThreadToken(GetCurrentThread(), TOKEN_QUERY, TRUE, &hToken);
// Query token -- it's the client's identity

RevertToSelf();  // stop impersonating
```

Impersonation levels:
| Level | Power |
|-------|-------|
| `SecurityAnonymous` | Can't query token |
| `SecurityIdentification` | Can query but not use |
| `SecurityImpersonation` | Can use for local access |
| `SecurityDelegation` | Can use for network access |

Token stealing: open a privileged process, duplicate its token, impersonate:
```c
HANDLE hProc = OpenProcess(PROCESS_QUERY_INFORMATION, FALSE, systemPid);
HANDLE hToken;
OpenProcessToken(hProc, TOKEN_DUPLICATE | TOKEN_QUERY, &hToken);

HANDLE hDup;
DuplicateTokenEx(hToken, MAXIMUM_ALLOWED, NULL,
    SecurityImpersonation, TokenImpersonation, &hDup);
SetThreadToken(NULL, hDup);
// Thread now runs as SYSTEM (or whoever owned the target process)
```

## Privileges

Privileges authorize specific system operations. They're granted in the token
but must be enabled before use:

| Privilege | Purpose |
|-----------|---------|
| `SeDebugPrivilege` | Open any process regardless of DACL |
| `SeBackupPrivilege` | Read any file (bypass ACLs) |
| `SeRestorePrivilege` | Write any file (bypass ACLs) |
| `SeTakeOwnershipPrivilege` | Take ownership of any object |
| `SeLoadDriverPrivilege` | Load kernel drivers |
| `SeImpersonatePrivilege` | Impersonate tokens |
| `SeAssignPrimaryTokenPrivilege` | Assign process tokens |

Enabling a privilege:
```c
HANDLE hToken;
OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &hToken);

TOKEN_PRIVILEGES tp;
tp.PrivilegeCount = 1;
LookupPrivilegeValueW(NULL, SE_DEBUG_NAME, &tp.Privileges[0].Luid);
tp.Privileges[0].Attributes = SE_PRIVILEGE_ENABLED;

AdjustTokenPrivileges(hToken, FALSE, &tp, 0, NULL, NULL);
if (GetLastError() == ERROR_NOT_ALL_ASSIGNED) {
    // Privilege not held -- can't enable what you don't have
}
```

## Access Masks and Security Descriptors

Every securable object has a **security descriptor**:

```c
typedef struct _SECURITY_DESCRIPTOR {
    BYTE  Revision;
    BYTE  Sbz1;
    WORD  Control;        // SE_DACL_PRESENT, SE_SACL_PRESENT, etc.
    PSID  Owner;          // owner SID
    PSID  Group;          // primary group SID
    PACL  Sacl;           // System ACL (auditing)
    PACL  Dacl;           // Discretionary ACL (access control)
} SECURITY_DESCRIPTOR;
```

**DACL** (Discretionary Access Control List): ordered list of ACEs that grant
or deny access. If no DACL present (NULL DACL), everyone has full access.
If DACL is empty (no ACEs), no one has access.

**SACL** (System Access Control List): defines auditing rules. When a matching
access is attempted, an event is logged. Requires `SeSecurityPrivilege` to read/write.

## ACEs (Access Control Entries)

```c
typedef struct _ACCESS_ALLOWED_ACE {
    ACE_HEADER  Header;    // AceType, AceFlags, AceSize
    ACCESS_MASK Mask;      // granted permissions
    DWORD       SidStart;  // trustee SID
} ACCESS_ALLOWED_ACE;
```

ACE types: `ACCESS_ALLOWED_ACE`, `ACCESS_DENIED_ACE`, `SYSTEM_AUDIT_ACE`,
`SYSTEM_MANDATORY_LABEL_ACE` (integrity level).

ACEs are evaluated in order. First match wins for allow/deny. Deny ACEs should
come before allow ACEs (the system puts them first by default).

Access mask bits:
```
31      24 23    16 15      0
+--------+---------+---------+
|Generic | Standard| Specific|
| R W X A|  Del    | Object- |
|        |  Read   | specific|
|        |  Sync   | rights  |
+--------+---------+---------+
```

## UAC (User Account Control)

Admin users get a split token: a filtered token (medium integrity, admin group
disabled) for normal use, and a full token (high integrity) for elevated operations.

Elevation triggers the consent prompt. `ShellExecuteEx` with `"runas"` verb
requests elevation. UAC bypass techniques exploit auto-elevated COM objects
or trusted directories.

```c
// Check if running elevated
BOOL isElevated = FALSE;
HANDLE hToken;
OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &hToken);
TOKEN_ELEVATION elev;
DWORD len;
GetTokenInformation(hToken, TokenElevation, &elev, sizeof(elev), &len);
isElevated = elev.TokenIsElevated;
```

## Session Isolation

Windows sessions isolate user environments:
- **Session 0**: services run here (since Vista). No interactive desktop.
- **Session 1+**: interactive user logons.

Services cannot display UI to user sessions. `WTSSendMessage` or a separate
user-mode agent is needed. Named objects require `Global\` prefix to be
visible across sessions; otherwise they're per-session in `\Sessions\N\BaseNamedObjects`.

Session boundaries prevent services from being tricked into displaying
attacker-controlled UI (shatter attacks, which worked pre-Vista when services
ran in the same session as users).
