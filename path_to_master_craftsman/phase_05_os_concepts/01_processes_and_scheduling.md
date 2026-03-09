# Processes and CPU Scheduling

## What a Process Is

A process is a running program. Not the binary on disk --- the live instance in memory. It consists of:

1. **Address space.** The virtual memory layout: text (code), data (globals), heap (dynamic allocation), stack (local variables, call frames). Each process gets its own address space. Process A's address 0x4000 is not the same physical memory as process B's address 0x4000.

2. **Thread of execution.** A program counter pointing to the current instruction. A stack pointer. A set of CPU registers. This is the state that makes a process "alive" --- without it, the address space is just inert bytes.

3. **Kernel metadata.** Process ID (PID), parent PID, file descriptor table, signal handlers, credentials (UID/GID), resource limits, scheduling priority. The kernel maintains this in a process control block (PCB) / task_struct (Linux).

A process is the OS's unit of **isolation**. One process cannot read another's memory, corrupt another's file descriptors, or steal another's CPU time --- unless the OS explicitly allows it.

## Process States

A process is always in one of these states:

```
                    ┌──────────┐
    fork/exec  ──>  │  READY   │ <── I/O complete / signal
                    └────┬─────┘
                         │ scheduler picks this process
                         v
                    ┌──────────┐
                    │ RUNNING  │
                    └──┬───┬───┘
        time slice     │   │ I/O request / wait
        expires        │   v
                       │ ┌──────────┐
                       │ │ BLOCKED  │
                       │ └──────────┘
                       v
                  (back to READY)
```

- **Ready:** has everything it needs to run, waiting for the CPU.
- **Running:** currently executing instructions on a CPU core.
- **Blocked (waiting):** waiting for something external --- disk I/O, network data, a mutex, a child process. Cannot run even if CPU is free.

On a single-core machine, exactly one process is RUNNING at any time. On a multi-core machine, one per core.

## Context Switching

When the OS switches from process A to process B:

1. Save A's registers (PC, SP, general-purpose registers, FPU state) into A's PCB.
2. Save A's memory mapping state (page table pointer).
3. Load B's registers from B's PCB.
4. Load B's page table pointer.
5. Resume execution at B's saved program counter.

This takes roughly 1-10 microseconds on modern hardware. The direct cost is saving/restoring registers. The indirect cost is far worse: B's data is not in cache. The first few hundred memory accesses after a context switch miss the cache, each costing ~100ns instead of ~1ns. This "cache pollution" is why excessive context switching kills performance.

## Time Slices and Preemption

**Cooperative multitasking:** a process runs until it voluntarily yields (calls a blocking syscall or explicitly yields). If it never yields, nothing else runs. This is what early Mac OS and Windows 3.1 did. One buggy program freezes the system.

**Preemptive multitasking:** the OS sets a hardware timer. When the timer fires (typically every 1-10ms), the CPU generates an interrupt. The interrupt handler runs the scheduler, which can preempt the running process and switch to another. The process has no say in the matter.

Every modern OS uses preemptive multitasking. The timer interrupt is the heartbeat of the system.

## CPU Scheduling Algorithms

The scheduler answers: which READY process runs next?

### First Come, First Served (FCFS)

Run processes in the order they arrive. Simple FIFO queue.

Problem: **convoy effect.** One CPU-bound process holds the CPU for seconds while short interactive processes wait. A 10-second computation blocks a 1ms keystroke handler.

### Shortest Job First (SJF)

Run the process with the shortest expected CPU burst next. Optimal for minimizing average wait time (provably).

Problem: you do not know how long a process will run. You can estimate based on past behavior (exponential averaging), but the estimate is often wrong. Also: long jobs can starve indefinitely.

### Round Robin (RR)

Each process gets a fixed time quantum (e.g., 10ms). When the quantum expires, preempt and move to the back of the ready queue.

```
Time quantum = 10ms
Queue: [P1, P2, P3]

0-10ms:   P1 runs
10-20ms:  P2 runs
20-30ms:  P3 runs
30-40ms:  P1 runs (if not finished)
...
```

Round robin is fair --- no starvation. Response time is bounded: with n processes and quantum q, worst-case wait is (n-1)*q. But if q is too small, you spend all your time context switching. Too large, it degenerates to FCFS.

Typical quantum: 1-10ms on Linux. The kernel's Completely Fair Scheduler (CFS) uses a red-black tree of processes sorted by "virtual runtime" --- the process that has consumed the least CPU time runs next. This is a weighted round robin where higher-priority processes accumulate virtual runtime more slowly.

### Priority Scheduling

Each process has a priority number. Highest priority (lowest number) runs first. Preemptive: a higher-priority process arriving preempts the current one.

Problem: **starvation.** Low-priority processes may never run if high-priority processes keep arriving. Solution: **aging** --- gradually increase the priority of waiting processes.

Unix nice values: -20 (highest priority) to +19 (lowest). Real-time priorities exist above all nice values.

### Multi-Level Feedback Queue (MLFQ)

Combine priority with round robin. Multiple queues at different priority levels. New processes start at the highest priority. If a process uses its full quantum (CPU-bound), drop it to a lower queue. If it blocks before the quantum expires (I/O-bound), keep it at the same level or boost it.

Result: interactive processes (which block for I/O quickly) stay at high priority and get responsive scheduling. CPU-bound batch jobs sink to lower priority but still make progress. Periodic boost prevents starvation.

This is what most real OSes do. Linux CFS is essentially a sophisticated MLFQ with dynamic priority adjustment.

## Seeing It in Practice

```c
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main(void) {
    pid_t pid = fork();

    if (pid == 0) {
        /* Child process: separate address space, same code */
        printf("child PID=%d, parent PID=%d\n", getpid(), getppid());
        _exit(0);
    }

    /* Parent process */
    printf("parent PID=%d, child PID=%d\n", getpid(), pid);
    waitpid(pid, NULL, 0);  /* block until child exits */

    return 0;
}
```

After `fork()`, two processes exist with identical address spaces (copy-on-write). The scheduler decides which runs first. You cannot predict the output order. That unpredictability is the entire point --- the OS virtualizes the CPU so both processes believe they have it to themselves.

---

**You should now be able to:**

- [ ] Define a process: address space + execution context + kernel metadata
- [ ] Draw the process state diagram: ready, running, blocked
- [ ] Explain what happens during a context switch and why cache pollution matters
- [ ] Describe round robin, SJF, priority scheduling, and MLFQ
- [ ] Explain preemptive vs cooperative multitasking
- [ ] Explain the convoy effect, starvation, and aging
- [ ] Use fork() and waitpid() in C
