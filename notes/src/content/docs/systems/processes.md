---
title: Processes
description: What a process actually is at the kernel level.
sidebar:
  order: 2
---

A process is not your program. It's the kernel's bookkeeping structure *about* your program. Understanding the difference is the first step to understanding everything the OS does.

## The `task_struct`

On Linux, every process is represented by a `task_struct` — a ~6KB structure in kernel memory containing everything the kernel needs to manage that process:

- **PID** — unique identifier
- **Memory map** — pointer to the page table (see [Virtual Memory](/systems/memory/))
- **File descriptors** — open files, sockets, pipes
- **Signal handlers** — what happens on SIGTERM, SIGSEGV, etc.
- **Scheduling state** — priority, CPU time consumed, which CPU it's on
- **Credentials** — UID, GID, capabilities

When you call `fork()`, the kernel copies this structure (with copy-on-write for memory pages). When you call `exec()`, it replaces the memory map and resets the file descriptors.

## States

A process is always in exactly one state:

```
         ┌──────────┐
    ┌───►│ RUNNING  │◄───┐
    │    └────┬─────┘    │
    │         │          │
schedule   preempt    wake up
    │         │          │
    │    ┌────▼─────┐    │
    │    │  READY   │    │
    │    └──────────┘    │
    │                    │
    │    ┌──────────┐    │
    └────┤ SLEEPING ├────┘
         └──────────┘
```

- **Running** — currently executing on a CPU core
- **Ready** — runnable but waiting for a CPU
- **Sleeping** — waiting for I/O, a timer, or a signal

:::caution[Zombie processes]
When a process exits but its parent hasn't called `wait()`, it becomes a **zombie** — the `task_struct` persists so the exit code is available. Zombies consume no CPU or memory, but they do consume a PID slot. Too many zombies = no new processes.
:::

## Experiment: observe the kernel's view

```bash
# See the full kernel view of a process
cat /proc/$PID/status

# On macOS, the equivalent
ps -p $PID -o pid,ppid,stat,rss,vsz,command
```

## Connections

- **[Virtual Memory](/systems/memory/)** — every process has its own page table, fork() uses COW
- **Syscalls** — the interface between your process and the kernel
- **Scheduling** — how the kernel decides which process runs next
