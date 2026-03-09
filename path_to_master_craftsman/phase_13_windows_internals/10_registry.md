# Registry

## Structure

The registry is a hierarchical database of configuration data. Think of it
as `/etc/` and `/proc/` combined into one queryable tree.

**Keys** are containers (like directories). **Values** are named data items
within keys. Each value has a name, type, and data.

```
HKEY_LOCAL_MACHINE (HKLM)
  \SOFTWARE
    \Microsoft
      \Windows
        \CurrentVersion
          \Run               <- key
            "Updater"        <- value name
            REG_SZ           <- value type
            "C:\evil.exe"    <- value data
```

## Root Keys (Hives)

| Abbreviation | Full Name | Backing File | Purpose |
|-------------|-----------|--------------|---------|
| HKLM | HKEY_LOCAL_MACHINE | `\Windows\System32\config\SYSTEM`, `SOFTWARE`, `SAM`, `SECURITY` | Machine-wide config |
| HKCU | HKEY_CURRENT_USER | `\Users\<user>\NTUSER.DAT` | Per-user config |
| HKU | HKEY_USERS | Per-user hive files | All user profiles |
| HKCR | HKEY_CLASSES_ROOT | Merged view of HKLM\SOFTWARE\Classes + HKCU\SOFTWARE\Classes | File associations, COM |
| HKCC | HKEY_CURRENT_CONFIG | Link to HKLM\SYSTEM\CurrentControlSet\Hardware Profiles\Current | Hardware profile |

Hive files are binary databases loaded by the Configuration Manager (`Cm`).
Raw hive files can be parsed offline with tools like `regipy` or mounted with
`reg load`.

## Value Types

| Type | Constant | Description |
|------|----------|-------------|
| `REG_SZ` | 1 | Null-terminated Unicode string |
| `REG_EXPAND_SZ` | 2 | String with `%VARIABLE%` expansion |
| `REG_BINARY` | 3 | Raw bytes |
| `REG_DWORD` | 4 | 32-bit integer (little-endian) |
| `REG_QWORD` | 11 | 64-bit integer |
| `REG_MULTI_SZ` | 7 | Array of null-terminated strings, double-null terminated |
| `REG_NONE` | 0 | No defined type |

## Registry API

### Creating and Setting Values
```c
HKEY hKey;
DWORD disp;
RegCreateKeyExW(HKEY_CURRENT_USER, L"Software\\MyApp", 0, NULL,
    REG_OPTION_NON_VOLATILE,  // persist across reboot
    KEY_ALL_ACCESS, NULL, &hKey, &disp);

// String value
const WCHAR val[] = L"C:\\payload.exe";
RegSetValueExW(hKey, L"Path", 0, REG_SZ, (BYTE*)val, sizeof(val));

// DWORD value
DWORD num = 42;
RegSetValueExW(hKey, L"Count", 0, REG_DWORD, (BYTE*)&num, sizeof(num));

// Binary value
BYTE blob[] = { 0xDE, 0xAD, 0xBE, 0xEF };
RegSetValueExW(hKey, L"Config", 0, REG_BINARY, blob, sizeof(blob));

RegCloseKey(hKey);
```

### Reading Values
```c
HKEY hKey;
RegOpenKeyExW(HKEY_CURRENT_USER, L"Software\\MyApp", 0, KEY_READ, &hKey);

WCHAR buf[256];
DWORD size = sizeof(buf);
DWORD type;
RegQueryValueExW(hKey, L"Path", NULL, &type, (BYTE*)buf, &size);
// buf now contains the string, type = REG_SZ

RegCloseKey(hKey);
```

### Enumerating Keys and Values
```c
HKEY hKey;
RegOpenKeyExW(HKLM, L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run",
    0, KEY_READ, &hKey);

// Enumerate values
WCHAR name[256];
BYTE data[1024];
for (DWORD i = 0; ; i++) {
    DWORD nameLen = 256, dataLen = 1024, type;
    LONG ret = RegEnumValueW(hKey, i, name, &nameLen, NULL,
        &type, data, &dataLen);
    if (ret == ERROR_NO_MORE_ITEMS) break;
    // name = value name, data = value data, type = REG_SZ/etc.
}

// Enumerate subkeys
for (DWORD i = 0; ; i++) {
    DWORD nameLen = 256;
    LONG ret = RegEnumKeyExW(hKey, i, name, &nameLen,
        NULL, NULL, NULL, NULL);
    if (ret == ERROR_NO_MORE_ITEMS) break;
}
RegCloseKey(hKey);
```

## Run Keys (Persistence)

Auto-start entries -- programs run at logon:

```
HKCU\Software\Microsoft\Windows\CurrentVersion\Run
HKLM\Software\Microsoft\Windows\CurrentVersion\Run
HKCU\Software\Microsoft\Windows\CurrentVersion\RunOnce
HKLM\Software\Microsoft\Windows\CurrentVersion\RunOnce
```

`Run` executes every logon. `RunOnce` executes once, then deletes the value.
HKLM entries run for all users (requires admin). HKCU entries run for current user.

```c
// Persist via Run key
HKEY hKey;
RegOpenKeyExW(HKEY_CURRENT_USER,
    L"Software\\Microsoft\\Windows\\CurrentVersion\\Run",
    0, KEY_SET_VALUE, &hKey);
const WCHAR cmd[] = L"C:\\Users\\Public\\updater.exe";
RegSetValueExW(hKey, L"WindowsUpdate", 0, REG_SZ,
    (BYTE*)cmd, sizeof(cmd));
RegCloseKey(hKey);
```

Other persistence locations:
- `...\RunServices` -- before logon
- `...\Explorer\Shell Folders\Startup` -- Startup folder path
- `HKLM\SYSTEM\CurrentControlSet\Services` -- service entries
- `HKCR\CLSID\{...}\InprocServer32` -- COM hijacking
- `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options` -- debugger redirection

## WoW64 Registry Redirection

32-bit and 64-bit applications see different views of certain keys:

| 64-bit app | 32-bit app (redirected) |
|-----------|------------------------|
| `HKLM\SOFTWARE` | `HKLM\SOFTWARE\Wow6432Node` |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Run` | `HKLM\SOFTWARE\Wow6432Node\Microsoft\Windows\CurrentVersion\Run` |

Control with flags:
```c
// 64-bit view from 32-bit process
RegOpenKeyExW(HKLM, L"SOFTWARE\\Microsoft", 0,
    KEY_READ | KEY_WOW64_64KEY, &hKey);

// 32-bit view from 64-bit process
RegOpenKeyExW(HKLM, L"SOFTWARE\\Microsoft", 0,
    KEY_READ | KEY_WOW64_32KEY, &hKey);
```

## Storing Binary Data

For persistence, storing configuration or shellcode in the registry:

```c
// Store encrypted config blob
BYTE config[512];
// ... fill config ...
HKEY hKey;
RegCreateKeyExW(HKCU, L"Software\\Classes\\CLSID\\{random-guid}", 0, NULL,
    0, KEY_WRITE, NULL, &hKey, NULL);
RegSetValueExW(hKey, L"Data", 0, REG_BINARY, config, sizeof(config));
RegCloseKey(hKey);

// Retrieve later
DWORD size = 0;
RegGetValueW(HKCU, L"Software\\Classes\\CLSID\\{random-guid}",
    L"Data", RRF_RT_REG_BINARY, NULL, NULL, &size);
BYTE* buf = malloc(size);
RegGetValueW(HKCU, L"Software\\Classes\\CLSID\\{random-guid}",
    L"Data", RRF_RT_REG_BINARY, NULL, buf, &size);
```

Registry values can store up to ~1MB of data. For larger payloads, split
across multiple values. The registry is less monitored than the file system
by many security products.

## Registry Monitoring

Detect registry changes with `RegNotifyChangeKeyValue`:
```c
RegNotifyChangeKeyValue(hKey, TRUE,
    REG_NOTIFY_CHANGE_NAME | REG_NOTIFY_CHANGE_LAST_SET,
    hEvent, TRUE);  // async notification via event
```

Or use ETW's `Microsoft-Windows-Kernel-Registry` provider for comprehensive
registry auditing.
