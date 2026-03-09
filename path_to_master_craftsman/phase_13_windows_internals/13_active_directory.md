# Active Directory and Windows Protocols

## Windows Protocols

### MS-SMB (Server Message Block)
File sharing, printer sharing, and named pipe transport. SMBv1 is the protocol
that gave us EternalBlue. SMBv2/3 are current. Port 445 (direct) or 139 (NetBIOS).

SMB operations: negotiate, session setup (authenticate), tree connect (share),
create/read/write/close (files), IOCTL (named pipes, FSCTL).

Named pipe RPC over SMB: `\\server\IPC$\pipe_name`. This is how MSRPC services
are accessed remotely (e.g., `\pipe\svcctl` for service management,
`\pipe\samr` for SAM database, `\pipe\lsarpc` for LSA operations).

### MS-WMI (Windows Management Instrumentation)
COM/DCOM-based remote management. WMI exposes system information via a
SQL-like query language (WQL) against object namespaces.

```
// Remote process creation via WMI
wmic /node:TARGET process call create "cmd.exe /c whoami > C:\out.txt"
```

WMI uses DCOM (TCP 135 + dynamic ports). The WMI provider hosts run as
`wmiprvse.exe`. Class definitions and instances are stored in the WMI
repository (`%SystemRoot%\System32\wbem\Repository`).

### MSRPC (Microsoft Remote Procedure Call)
The backbone of remote Windows administration. Every management interface
(services, registry, event log, scheduled tasks) is exposed via RPC.

Key RPC interfaces:
| Interface | UUID (partial) | Named Pipe | Purpose |
|-----------|---------------|------------|---------|
| SVCCTL | `367abb81...` | `\pipe\svcctl` | Service management |
| SAMR | `12345778...` | `\pipe\samr` | User/group management |
| LSARPC | `12345778...` | `\pipe\lsarpc` | LSA policy |
| DRSUAPI | `e3514235...` | N/A (TCP) | AD replication (DCSync) |
| ATSVC | `1ff70682...` | `\pipe\atsvc` | Scheduled tasks |

### WS-Management (WSMAN)
HTTP(S)-based remote management (port 5985/5986). Successor to DCOM-based
management. PowerShell Remoting uses WSMAN.

### PSRP (PowerShell Remoting Protocol)
Layered on WSMAN. Serializes PowerShell objects, creates remote runspaces.
```
Enter-PSSession -ComputerName TARGET
Invoke-Command -ComputerName TARGET -ScriptBlock { whoami }
```

## Active Directory Concepts

### What AD Is
Active Directory is a distributed directory service built on LDAP, Kerberos,
and DNS. It stores information about network objects (users, computers, groups,
policies) and provides authentication and authorization.

AD is the single most important target in enterprise Windows networks. Control
AD, control everything.

### Forests and Domains
```
Forest (contoso.com)             <- trust boundary
  |
  +-- Domain (contoso.com)       <- administrative boundary
  |     +-- OU (Engineering)     <- organizational unit
  |     +-- OU (Sales)
  |
  +-- Domain (dev.contoso.com)   <- child domain
  |
  +-- Domain (corp.contoso.com)
```

**Forest**: top-level container. Shares a single schema and Global Catalog.
Forest trust is the highest trust boundary. Compromise one domain in a forest,
you can typically compromise the entire forest (SID History, Golden Ticket, etc.).

**Domain**: administrative boundary. Has its own domain controllers, security
policies, and trust relationships.

**Organizational Unit (OU)**: container for delegated administration and GPO application.

### Domain Controller (DC)
The server running AD Domain Services (AD DS). Stores the AD database
(`ntds.dit`), handles authentication (Kerberos KDC, NTLM), replicates with
other DCs, serves LDAP queries. Port 389 (LDAP), 636 (LDAPS), 88 (Kerberos),
53 (DNS), 445 (SMB), 135 (RPC).

`ntds.dit` is the crown jewel: contains all password hashes. Extract via
`ntdsutil`, `vssadmin` shadow copy, or DCSync (DRSUAPI replication).

### Read-Only Domain Controller (RODC)
DC with read-only copy of AD. Used in branch offices with physical security
concerns. Cannot process password changes. Has a Password Replication Policy
controlling which accounts' passwords are cached.

### Authentication Mechanisms

**WORKGROUP**: standalone mode. Each machine has its own SAM database.
Authentication is local NTLM: client sends challenge-response to server,
server validates against its own SAM.

**DOMAIN**: centralized authentication.

**NTLM**: challenge-response protocol. Server sends challenge, client hashes
password with challenge, server forwards to DC for validation. NTLM is the
fallback when Kerberos fails (IP-based access, non-domain systems, cross-forest
where no trust exists).

**Kerberos**: ticket-based. Client authenticates to KDC (DC), gets TGT
(Ticket Granting Ticket), presents TGT to get service tickets for specific
resources. All tickets are encrypted with secrets the services know.

```
1. Client -> KDC (AS-REQ):  "I'm user X" (encrypted with user's hash)
2. KDC -> Client (AS-REP):  TGT (encrypted with krbtgt hash)
3. Client -> KDC (TGS-REQ): "I want access to service Y" + TGT
4. KDC -> Client (TGS-REP): Service ticket (encrypted with service's hash)
5. Client -> Service (AP-REQ): Service ticket
6. Service validates ticket (decrypts with its own hash)
```

Attack surface:
- **AS-REP Roasting**: if pre-auth disabled, anyone can request AS-REP and
  crack the user's hash offline
- **Kerberoasting**: any domain user can request service tickets and crack
  the service account's hash offline
- **Golden Ticket**: forge TGT with compromised krbtgt hash (domain persistence)
- **Silver Ticket**: forge service ticket with compromised service hash
- **DCSync**: impersonate DC replication to extract all hashes

### Group Policy Objects (GPOs)
Domain-wide configuration policies. Stored in SYSVOL (`\\domain\SYSVOL`).
Applied at startup (computer) and logon (user). GPOs can deploy software,
configure security settings, map drives, run scripts.

GPO abuse: if you can modify a GPO applied to high-value targets, you can
deploy arbitrary code domain-wide. Check GPO permissions with `BloodHound`
or `Get-GPPermission`.

## LDAP Queries

AD is accessed via LDAP (Lightweight Directory Access Protocol):

```
// Find all domain admins
(&(objectClass=user)(memberOf=CN=Domain Admins,CN=Users,DC=contoso,DC=com))

// Find all computers running Windows Server
(&(objectClass=computer)(operatingSystem=Windows Server*))

// Find all users with SPNs (kerberoastable)
(&(objectClass=user)(servicePrincipalName=*))

// Find unconstrained delegation
(&(objectClass=computer)(userAccountControl:1.2.840.113556.1.4.803:=524288))
```

Programmatic LDAP access via `ldap_*` functions from `wldap32.dll` or
`System.DirectoryServices` in .NET. Command line: `dsquery`, `ldapsearch`,
or PowerShell `Get-ADUser`/`Get-ADComputer`.
