---
title: Operating System Concepts
description: What an OS does, why it exists, and how it manages your hardware.
sidebar:
  order: 1
---

Without an operating system, every program would need to know how to talk to every piece of hardware. Every program would need to manage its own memory. And when two programs wanted the same resource — the CPU, a file, a network port — they'd corrupt each other.

The OS solves all of this. It's a resource manager that creates the illusion of simplicity on top of complex, shared hardware.

## The four resources

Everything the OS manages falls into four categories:

```
┌──────────────────────────────────────────────┐
│                  The OS manages:              │
│                                               │
│  CPU time      → Scheduling                   │
│  Memory        → Virtual memory, paging       │
│  Storage       → File systems                 │
│  I/O devices   → Drivers, device abstraction  │
└──────────────────────────────────────────────┘
```

Each process thinks it has the entire machine to itself. It has its own address space, its own file descriptors, its own CPU time. None of this is real. It's all an illusion maintained by the kernel.

## Processes

A process is a running instance of a program. More precisely, it's the kernel's bookkeeping structure about a running program — see [Processes](/systems/processes/) for the full story.

The key illusion: each process believes it has the entire CPU and entire memory. The OS maintains this illusion through two mechanisms:

1. **CPU scheduling** — rapidly switching which process runs on the CPU
2. **Virtual memory** — giving each process its own address space

## CPU scheduling

Multiple processes. One CPU per core. The scheduler decides who runs when.

```
Time ──────────────────────────────────►

CPU:  [  Process A  ][  B  ][   C   ][ A ][ B ]...
      ◄── time ────► ◄────► ◄──────►
          slice        slice  slice
```

Each process gets a time slice (typically 1-10ms). When the slice expires, the kernel interrupts the process, saves its state, and loads the next process. This happens so fast (~1000 switches/second) that it looks simultaneous.

### Common scheduling algorithms

**Round Robin** — Each process gets an equal time slice. Simple, fair, but ignores priority.

**Priority scheduling** — Higher-priority processes run first. Risk: low-priority processes starve.

**CFS (Completely Fair Scheduler)** — Linux default. Tracks "virtual runtime" — how much CPU time each process has consumed. The process with the least virtual runtime runs next. Naturally fair: if a process sleeps (waiting for I/O), its virtual runtime falls behind, so it gets priority when it wakes up.

### Context switching

When the scheduler switches from process A to process B:

```
1. Timer interrupt fires (or A blocks on I/O)
2. CPU traps to kernel mode
3. Save A's registers (PC, SP, general-purpose) to A's task_struct
4. Load B's registers from B's task_struct
5. Switch page tables (A's virtual memory → B's virtual memory)
6. Return to user mode — now running B's code
```

This takes ~1-10 microseconds. At 3GHz, that's 3,000-30,000 cycles. Not free, but cheap enough to do thousands of times per second.

## Kernel mode vs user mode

The CPU has privilege levels. This is a hardware feature, not a software convention.

- **Kernel mode** (ring 0): full hardware access. Can execute any instruction, access any memory address, control any device.
- **User mode** (ring 3): restricted. Cannot access hardware directly, cannot access other processes' memory, cannot execute privileged instructions.

```
User Space:     Your program, libraries, shell
                        │ system call (trap)
────────────────────────┼──────────────────────
Kernel Space:    Scheduler, memory manager,
                 file system, device drivers
                        │
────────────────────────┼──────────────────────
Hardware:        CPU, RAM, disk, NIC
```

Your programs run in user mode. When they need OS services — open a file, allocate memory, send a network packet — they make a **system call**.

:::caution
A user-mode process cannot access kernel memory, talk to hardware directly, or modify page tables. If it tries, the CPU raises a fault and the kernel kills the process. This is the fundamental security boundary of the entire system. Everything — process isolation, file permissions, network security — rests on this hardware-enforced division.
:::

## System calls

The narrow, controlled gateway between your program and the kernel.

When your program calls `open()`, here's what actually happens:

```
1. Your program puts syscall number in a register (e.g., rax = 2 for open)
2. Puts arguments in designated registers (rdi = filename, rsi = flags)
3. Executes the SYSCALL instruction (x86-64) or SVC (ARM)
4. CPU switches to kernel mode
5. Kernel looks up handler for syscall #2
6. Kernel's sys_open() runs: validates path, checks permissions,
   allocates file descriptor, updates process's fd table
7. Kernel puts return value in rax (fd number or error)
8. SYSRET/ERET — back to user mode
9. Your program continues with the return value
```

The essential system calls:

| Syscall | Purpose |
|---------|---------|
| `open` | Open a file, get a file descriptor |
| `read` | Read bytes from an fd |
| `write` | Write bytes to an fd |
| `close` | Release an fd |
| `mmap` | Map memory (files or anonymous) |
| `fork` | Clone the current process |
| `exec` | Replace current process with a new program |
| `exit` | Terminate the process |

:::tip
Every C library function that touches the outside world eventually calls a syscall. `printf` calls `write`. `fopen` calls `open`. `malloc` calls `mmap` or `brk`. The C library is a convenience layer. The syscalls are the real interface.
:::

## Virtual memory and paging

Each process has its own address space — a private view of memory that maps virtual addresses to physical RAM via page tables. A process cannot see or access another process's memory.

The details live in [Virtual Memory](/systems/memory/). The key insight: when the scheduler switches processes, it also switches page tables, so the new process sees its own memory, not the old process's.

```
Process A                      Physical RAM
┌───────────┐                  ┌──────────┐
│ 0x1000: x │──── page table ──►│ 0x8000: x│
└───────────┘       A           └──────────┘

Process B                      Physical RAM
┌───────────┐                  ┌──────────┐
│ 0x1000: y │──── page table ──►│ 0xC000: y│
└───────────┘       B           └──────────┘

Same virtual address (0x1000), different physical pages.
```

## File systems

The OS abstracts persistent storage into a hierarchy of files and directories.

**Everything is a file** — the Unix philosophy. Regular files, directories, devices (`/dev/sda`), pipes, sockets — all accessed through the same `open/read/write/close` interface.

**File descriptors** — when you open a file, the kernel returns a small integer (the fd). This integer indexes into the process's file descriptor table in kernel memory. Three are pre-opened: 0 (stdin), 1 (stdout), 2 (stderr).

```
Process fd table:
0 → stdin  (terminal input)
1 → stdout (terminal output)
2 → stderr (terminal errors)
3 → /home/user/data.txt (you opened this)
4 → socket to 10.0.0.1:80 (network connection)
```

**Directories** are files that contain a list of (name, inode number) pairs. An inode stores metadata: size, permissions, timestamps, and pointers to the actual data blocks on disk. The filename is just a label in the parent directory — the inode is the real identity.

## Experiment

```bash
# See system calls a program makes
# Linux:
strace ls
# macOS (requires SIP disabled):
sudo dtruss ls 2>&1 | head -30

# Count system calls by type
# Linux:
strace -c ls /tmp

# See running processes and their states
ps aux | head -20

# See a process's open file descriptors
# Linux:
ls -la /proc/$$/fd
# macOS:
lsof -p $$

# See virtual memory regions
# Linux:
cat /proc/$$/maps
# macOS:
vmmap $$

# See context switch counts
# Linux:
cat /proc/$$/status | grep ctxt
# macOS:
ps -o pid,csw -p $$
```

Run `strace` (or `dtruss`) on a simple program like `ls`. Every line is a system call. Count how many `read` and `write` calls happen for a simple directory listing. It's more than you think.

## Connections

- [Processes](/systems/processes/) — the kernel's representation of a running program
- [Virtual Memory](/systems/memory/) — how the OS virtualizes the address space
- [From Transistors to Programs](/foundations/hardware/) — the hardware underneath all of this
- [Memory Layout](/foundations/memory-layout/) — how a process's virtual address space is organized
- [Functions and Program Flow](/c/functions-and-flow/) — how function calls become syscalls at the boundary
