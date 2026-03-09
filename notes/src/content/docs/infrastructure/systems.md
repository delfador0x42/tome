---
title: Systems and Virtualization
description: OS abstractions, UNIX filesystem, virtualization, containers, shell scripting.
sidebar:
  order: 1
---

## Unix File System

Everything is a file. This is the central UNIX abstraction.

- **Regular files**: bytes on disk
- **Directories**: files that list other files (name → inode mappings)
- **Symbolic links**: pointers to other file paths
- **Device files**: hardware represented in `/dev` (block devices like disks, character devices like terminals)
- **Pipes**: inter-process communication channels
- **Sockets**: network endpoints exposed as files

### Inodes

The inode is the real identity of a file. It stores permissions, size, timestamps, and block pointers. The filename is NOT in the inode — it lives in the directory entry that points to the inode. This is why hard links work: multiple directory entries point to the same inode.

```bash
ls -i file.txt     # show inode number
stat file.txt      # full inode details
ln file.txt hard   # new name, same inode
ln -s file.txt sym # new file, points to path
```

### Directory Layout

| Path | Purpose |
|------|---------|
| `/` | Root — everything lives under here |
| `/bin` | Essential binaries (ls, cp, sh) |
| `/etc` | System configuration |
| `/home` | User home directories |
| `/var` | Variable data — logs, caches, spools |
| `/tmp` | Temporary files (cleared on reboot) |
| `/proc` | Virtual filesystem — process info as files |
| `/dev` | Device files |
| `/usr` | User programs and libraries |

### Permissions

Three permission types (read, write, execute) for three classes (owner, group, other).

```bash
chmod 755 script.sh   # rwxr-xr-x
chmod u+x script.sh   # add execute for owner
chown user:group file  # change ownership
```

:::caution
SUID bit (`chmod u+s`) makes a program run as its owner, not the caller. SGID does the same for group. Misconfigured SUID binaries owned by root are a classic privilege escalation vector.
:::

## Virtualization

Running multiple operating systems on one physical machine.

### Type 1 vs Type 2 Hypervisors

```
Type 1 (bare metal):       Type 2 (hosted):
┌────────┬────────┐        ┌────────┬────────┐
│ VM 1   │ VM 2   │        │ VM 1   │ VM 2   │
├────────┴────────┤        ├────────┴────────┤
│   Hypervisor    │        │   Hypervisor    │
├─────────────────┤        ├─────────────────┤
│   Hardware      │        │   Host OS       │
└─────────────────┘        ├─────────────────┤
                           │   Hardware      │
                           └─────────────────┘
```

**Type 1** (ESXi, Xen, KVM): runs on bare hardware. Used in data centers. Lower overhead, better isolation.

**Type 2** (VirtualBox, VMware Workstation): runs on a host OS. Used for development. Easier to set up, more overhead.

:::danger
**VM escape**: an attack that breaks out of VM isolation to reach the hypervisor or other VMs. Critical threat in multi-tenant cloud environments. CVE-2015-3456 (VENOM) exploited the virtual floppy drive controller to escape QEMU.
:::

### RAID

Redundant Array of Independent Disks — combine multiple drives for performance and/or redundancy.

| Level | Method | Speed | Redundancy | Min Disks |
|-------|--------|-------|------------|-----------|
| RAID 0 | Striping | Fast reads/writes | None — one disk dies, all data lost | 2 |
| RAID 1 | Mirroring | Fast reads | Full copy | 2 |
| RAID 5 | Striping + parity | Good reads | Survives 1 disk failure | 3 |
| RAID 10 | Mirror + stripe | Fast everything | Survives 1 per mirror | 4 |

### OS Abstractions

The OS virtualizes hardware so programs don't deal with raw resources:

- **Virtual memory**: each process thinks it has the full address space. The MMU maps virtual → physical pages. Pages can be swapped to disk.
- **Threads**: multiple execution contexts sharing the same address space. OS schedules them across CPU cores.
- **Bounded buffers**: producer-consumer communication with fixed-size queues. Semaphores or mutexes prevent overflow/underflow.
- **Processes**: isolated execution units with their own memory space, created via `fork()` + `exec()`.

## Containers

Lighter than VMs. Containers share the host kernel but isolate processes.

Two kernel mechanisms make this work:

- **Namespaces**: isolate what a process can SEE — PID namespace (own process tree), network namespace (own network stack), mount namespace (own filesystem view), user namespace (own UID mapping)
- **Cgroups**: limit what a process can USE — CPU time, memory, disk I/O, network bandwidth

### Docker Workflow

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["python", "main.py"]
```

```bash
docker build -t myapp .
docker run -p 8080:8080 myapp
docker run -d --name bg myapp          # detached
docker exec -it bg /bin/sh             # shell into running container
docker logs bg                         # view stdout
```

:::tip
Layer ordering matters. Put things that change least (base image, dependencies) first. Things that change most (your code) last. Each layer is cached — changing a layer invalidates all layers after it.
:::

### Container Escapes

:::danger
Ways containers break isolation:
- **Kernel exploits**: containers share the host kernel. Kernel vuln = game over.
- **Docker socket mount**: `-v /var/run/docker.sock:/var/run/docker.sock` gives the container full control of Docker on the host.
- **Privileged mode**: `--privileged` removes all isolation.
- **Excessive capabilities**: `CAP_SYS_ADMIN` is nearly equivalent to root.

Defense: don't run as root inside containers, use read-only filesystems (`--read-only`), drop all capabilities and add back only what's needed, use seccomp profiles.
:::

## Shell Scripting

### POSIX sh vs Bash

**POSIX sh**: portable across all UNIX systems. Use `[` (test), no arrays, no `[[ ]]`, no brace expansion. The safe default for scripts that must run anywhere.

**Bash**: arrays, `[[ ]]` (pattern matching, regex), brace expansion `{1..10}`, process substitution `<()`. Available on most Linux systems, not guaranteed elsewhere.

```bash
#!/bin/sh
# POSIX-safe script header
set -eu  # exit on error, error on undefined variables

cleanup() { rm -f "$tmpfile"; }
trap cleanup EXIT

tmpfile=$(mktemp)
```

```bash
#!/bin/bash
# Bash-specific features
set -euo pipefail  # pipefail is bash-specific

declare -A map     # associative arrays
map[key]="value"

if [[ "$str" =~ ^[0-9]+$ ]]; then
    echo "numeric"
fi
```

:::note
`set -euo pipefail` — the safety net. `-e` exits on error, `-u` errors on undefined variables, `-o pipefail` catches failures in piped commands (not just the last one).
:::

### Key Patterns

```bash
# Loops
for f in *.txt; do echo "$f"; done
while read -r line; do echo "$line"; done < file.txt

# Exit codes: 0 = success, non-zero = failure
command && echo "success" || echo "failure"

# Functions
greet() { echo "Hello, $1"; return 0; }

# Redirections
cmd > out.txt 2>&1    # stdout + stderr to file
cmd 2>/dev/null       # discard stderr
cmd1 | cmd2           # pipe stdout
```

## Experiment

1. Explore `/proc` — read `/proc/self/status`, `/proc/cpuinfo`, `/proc/meminfo`. These aren't real files — the kernel generates them on read.
2. Write a Dockerfile that containerizes a simple HTTP server. Build it. Run it. Exec into it and look at `/proc/1/status` — that's your app as PID 1.
3. Write a POSIX shell script that builds and deploys the container. Make it idempotent.

## Connections

- [Cloud and Distributed Systems](/infrastructure/cloud) — containers at scale, orchestration
- [Networking](/TODO) — how containers get network access (bridge networks, overlay networks)
- [Security](/TODO) — VM escapes, container escapes, privilege escalation
