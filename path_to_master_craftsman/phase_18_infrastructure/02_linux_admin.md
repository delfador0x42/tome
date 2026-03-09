# Linux Administration and Scripting

## OS Concepts Revisited for Administration

**Memory management in practice.** The kernel virtualizes physical RAM into per-process address spaces. As an admin, you care about: RSS (resident set size -- physical RAM a process actually uses), VSZ (virtual size -- address space reserved, often far larger), swap usage, and the OOM killer. When the system runs out of memory, the OOM killer picks a process and kills it. The score is based on memory consumption. You can adjust it: `echo -1000 > /proc/<pid>/oom_score_adj` to protect critical processes.

**Interpreters and execution.** A shebang (`#!/bin/bash`) tells the kernel to load `/bin/bash` and pass the script as argument. The kernel doesn't interpret scripts -- it executes the interpreter binary, which reads the script. This is why `#!/usr/bin/env python3` is more portable: it searches PATH for python3 rather than hardcoding a path.

**Communication links.** Processes communicate through: pipes (unidirectional byte stream), named pipes / FIFOs (persistent pipe with filesystem path), Unix domain sockets (bidirectional, like TCP but local-only, much faster), shared memory (fastest, requires synchronization), signals (asynchronous notifications), files (slowest, simplest). Admins care about all of these when debugging hangs -- `lsof` shows what file descriptors a process has open and who it's talking to.

**Naming and abstraction layers.** Everything is a file. Devices are files in `/dev`. Processes are directories in `/proc`. System parameters are files in `/sys`. Network sockets appear in `/proc/net`. This uniform interface means the same tools (cat, echo, read, write) work on everything. `echo 1 > /proc/sys/net/ipv4/ip_forward` enables IP forwarding. No special API required.

## UNIX Filesystem

**File types.** Seven types, each identified by a single character in `ls -l`:

```
-  regular file       (data, executables, scripts)
d  directory          (a file containing name→inode mappings)
l  symbolic link      (a path pointing to another path)
c  character device   (byte-stream device: /dev/tty, /dev/urandom)
b  block device       (block-addressable: /dev/sda, /dev/nvme0n1p1)
p  named pipe (FIFO)  (inter-process communication)
s  socket             (Unix domain socket: /var/run/docker.sock)
```

**Directory layout (Filesystem Hierarchy Standard):**

```
/bin      essential user binaries (ls, cp, cat)
/sbin     essential system binaries (mount, iptables, init)
/etc      configuration files (all text, all version-controllable)
/home     user home directories
/root     root's home
/var      variable data: logs (/var/log), mail, spool, runtime
/tmp      temporary files (cleared on reboot)
/usr      secondary hierarchy: /usr/bin, /usr/lib, /usr/share
/lib      shared libraries for /bin and /sbin
/dev      device files (populated by udev at boot)
/proc     virtual filesystem exposing kernel/process data
/sys      virtual filesystem exposing device/driver data
/opt      optional/third-party software
/mnt      temporary mount points
/boot     bootloader and kernel images
```

**Inodes.** Every file has an inode: a data structure containing metadata (permissions, owner, size, timestamps, pointers to data blocks). The inode does NOT contain the filename. Directory entries map names to inode numbers. This is why:
- Hard links: two names, same inode, same data. `ln file hardlink`. Deleting one name doesn't delete the data (reference count > 0).
- Symbolic links: a separate inode whose data is a path string. `ln -s file symlink`. Can cross filesystems. Can dangle if the target is deleted.
- `mv` within a filesystem is instant (just update directory entry). `mv` across filesystems is copy + delete.
- You can delete a file another process has open. The inode remains until all file descriptors close.

**Permissions.** Three classes (user, group, other), three bits each (read, write, execute). Plus three special bits:

```
setuid (4000)  execute as file owner, not as caller
setgid (2000)  execute as file group / new files inherit directory group
sticky (1000)  only file owner can delete from directory (/tmp uses this)
```

`chmod 755 file` = rwxr-xr-x. `chmod u+s file` = setuid. `find / -perm -4000` finds all setuid binaries -- a standard security audit.

## Bash vs POSIX Shell

POSIX shell (`/bin/sh`) is the portable standard. Bash extends it with arrays, `[[ ]]` tests, `{brace,expansion}`, `<(process substitution)`, `$((arithmetic))`, and more. If your script uses `#!/bin/sh`, use ONLY POSIX features. Many systems symlink `/bin/sh` to dash, not bash. Bashisms in a dash script break silently.

Rule: use `#!/bin/bash` when you need bash features. Use `#!/bin/sh` for maximum portability.

## POSIX Shell Scripting

```sh
#!/bin/sh
set -eu  # -e: exit on error. -u: error on undefined variable.

# Variables: no spaces around =
HOST="10.0.0.1"
PORT=8080

# Quoting: ALWAYS quote variables. Unquoted variables word-split on spaces.
echo "$HOST"          # correct
echo $HOST            # bug waiting to happen

# Conditionals: [ is a command (/usr/bin/[). Spaces matter.
if [ "$PORT" -gt 1024 ]; then
    echo "unprivileged port"
fi

# Loops
for f in /etc/*.conf; do
    echo "config: $f"
done

# Functions
check_host() {
    ping -c1 -W2 "$1" > /dev/null 2>&1
}

# Command substitution
KERNEL=$(uname -r)

# Exit codes: 0 = success, nonzero = failure
if check_host "$HOST"; then
    echo "$HOST is up"
else
    echo "$HOST is down" >&2
    exit 1
fi
```

Key patterns: `set -eu` always. Quote everything. Use `$()` not backticks. Redirect stderr with `2>&1`. Test with `shellcheck`.

## Windows Scripting: PowerShell and Batch

**Batch files (.bat/.cmd).** Legacy. Environment variables with `%VAR%`, `if`, `for /f`, `goto`. Limited string handling. No real data structures. Still useful for simple automation on systems without PowerShell.

**PowerShell.** Object-oriented shell. Commands (cmdlets) return .NET objects, not text. `Get-Process | Where-Object { $_.CPU -gt 100 } | Sort-Object CPU -Descending` -- no parsing text output.

```powershell
# List services sorted by status
Get-Service | Sort-Object Status

# Remote command execution
Invoke-Command -ComputerName Server01 -ScriptBlock { Get-Process }

# Registry access (registry is a PSDrive)
Get-ItemProperty HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion

# WMI/CIM queries
Get-CimInstance -ClassName Win32_OperatingSystem | Select-Object LastBootUpTime

# Pipeline filtering
Get-EventLog -LogName Security -Newest 100 |
    Where-Object { $_.EventID -eq 4625 } |
    Group-Object -Property Source
```

PowerShell's pipeline passes objects, not text. This is its fundamental advantage over bash for complex automation. It's also available on Linux (`pwsh`).

## Exercises

1. Write a POSIX shell script that monitors a log file for a pattern and sends an alert (email, webhook, or file) when found. Test it with `shellcheck`.
2. Write a PowerShell script that inventories all running services, their states, and their executable paths. Format as CSV.
3. Create a hard link and a symbolic link. Delete the original file. Observe what happens to each. Explain why using inode numbers (`ls -i`).
4. Find all setuid binaries on your system. For each, explain why it needs setuid.
