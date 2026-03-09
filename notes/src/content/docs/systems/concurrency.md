---
title: Concurrency and Parallelism
description: Multiple things happening — structurally and physically.
sidebar:
  order: 3
---

These two concepts are constantly conflated. They are not the same thing. Confusing them leads to architectures that are either overcomplicated or fundamentally broken.

## Concurrency vs parallelism

**Concurrency** is structure — dealing with multiple things at once. Your program is organized to handle multiple tasks, but it might only work on one at any given instant.

**Parallelism** is execution — doing multiple things at once. Multiple CPU cores executing instructions simultaneously.

```
Concurrency without parallelism:
  Single core, time-sliced. One thread runs, gets interrupted,
  another thread runs. They APPEAR simultaneous. They are not.

Parallelism without concurrency:
  SIMD — one instruction, multiple data. The CPU executes a single
  add instruction on 8 floats at once. No concurrent "tasks" exist.
  Just raw parallel execution.

Both:
  Multiple threads on multiple cores, each handling different work.
```

A web server handling 10,000 connections on a single thread (epoll/kqueue event loop) is concurrent but not parallel. A GPU shader computing 1024 pixels is parallel but not concurrent (every lane runs the same instruction). A multithreaded server on a multicore CPU is both.

## Threads

A thread is an independent execution context within a process. Every thread in a process shares the same address space (heap, global variables, file descriptors). Each thread gets its own stack and its own register state (saved/restored on context switch).

Why threads exist: a web server needs to handle 1000 clients. Without threads, you process one client at a time — everyone waits. One thread per client = concurrent handling. The OS schedules them across available cores.

```c
#include <pthread.h>
#include <stdio.h>

void *worker(void *arg) {
    int id = *(int *)arg;
    printf("Thread %d running on the CPU\n", id);
    return NULL;
}

int main(void) {
    pthread_t threads[4];
    int ids[4] = {0, 1, 2, 3};

    for (int i = 0; i < 4; i++)
        pthread_create(&threads[i], NULL, worker, &ids[i]);

    for (int i = 0; i < 4; i++)
        pthread_join(threads[i], NULL);  // wait for each thread to finish

    return 0;
}
```

`pthread_create` allocates a stack (~8MB default on Linux), creates a new kernel thread (`clone()` syscall), and begins executing the function. `pthread_join` blocks until the thread exits. Each thread is independently scheduled by the kernel — you have no control over execution order.

:::note[Thread cost]
Creating a thread is not free. On Linux, `clone()` allocates a `task_struct`, sets up a stack, and updates the scheduler. This costs ~10-50 microseconds — 30,000-150,000 cycles. If you're creating threads per request, you're wasting enormous time. Use a thread pool.
:::

## The fundamental problem: shared mutable state

When two threads access the same memory and at least one writes, you have a **data race**. The result depends on timing — nondeterministic bugs that are nearly impossible to reproduce.

```c
#include <pthread.h>
#include <stdio.h>

int counter = 0;  // shared, mutable

void *increment(void *arg) {
    for (int i = 0; i < 1000000; i++)
        counter++;  // NOT atomic
    return NULL;
}

int main(void) {
    pthread_t t1, t2;
    pthread_create(&t1, NULL, increment, NULL);
    pthread_create(&t2, NULL, increment, NULL);
    pthread_join(t1, NULL);
    pthread_join(t2, NULL);
    printf("counter = %d\n", counter);  // NOT 2000000
    return 0;
}
```

Run this 10 times. You'll get a different number each time. Never 2,000,000.

Why: `counter++` compiles to three operations:

```
1. Load counter from memory into register   (mov eax, [counter])
2. Increment the register                   (inc eax)
3. Store register back to memory            (mov [counter], eax)
```

If Thread A loads `counter = 42`, then Thread B loads `counter = 42`, both increment to 43, both store 43. One increment is lost. This happens millions of times across 1,000,000 iterations. The result is chaos.

:::danger[This is not theoretical]
Race conditions cause real-world disasters. Therac-25 (radiation overdose, 3 deaths). Northeast blackout of 2003 (race condition in alarm system). These bugs hide in testing and kill in production because timing changes under load.
:::

## Synchronization primitives

### Mutexes

Mutual exclusion. Only one thread holds the lock at a time. Others block (the kernel puts them to sleep) until the holder releases it.

```c
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

void *increment(void *arg) {
    for (int i = 0; i < 1000000; i++) {
        pthread_mutex_lock(&lock);
        counter++;  // safe — only one thread at a time
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}
```

Now `counter` will be exactly 2,000,000. The cost: every lock/unlock is a syscall (`futex` on Linux). If contended, the waiting thread context-switches to sleep and back. That's ~1-10 microseconds per contention event. Don't hold locks longer than you must.

### Spinlocks

Instead of sleeping, the thread busy-waits — it loops, checking the lock in a tight loop:

```c
while (!__sync_bool_compare_and_swap(&lock, 0, 1))
    ;  // spin, burning CPU cycles
// critical section
lock = 0;
```

Good when the critical section is tiny (tens of nanoseconds) and you expect the lock to be released before a context switch would complete. Bad when the section is long — you burn a full CPU core doing nothing.

:::caution[Spinlocks on single-core]
A spinlock on a single-core system is a guaranteed deadlock. The spinning thread holds the CPU. The thread holding the lock can never be scheduled to release it. Always use mutexes on single-core. On multicore, only spinlock when you've measured that it's faster.
:::

### Semaphores

A counter. `sem_wait()` decrements (blocks if the count is zero). `sem_post()` increments (wakes a waiting thread if any).

```c
#include <semaphore.h>

sem_t sem;
sem_init(&sem, 0, 3);  // allow up to 3 concurrent threads

void *worker(void *arg) {
    sem_wait(&sem);     // decrement; block if 0
    // ... at most 3 threads here at once ...
    sem_post(&sem);     // increment; wake a waiter
    return NULL;
}
```

Binary semaphore (initialized to 1) = mutex. Counting semaphore = limit concurrent access to N. Use case: connection pool with N database connections.

### Condition variables

"Wait until a condition is true." A thread sleeps on the condition variable. Another thread signals it when the condition changes.

```c
pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;
pthread_cond_t cond = PTHREAD_COND_INITIALIZER;
int data_ready = 0;

// Consumer
pthread_mutex_lock(&mutex);
while (!data_ready)                    // must be a WHILE loop, not if
    pthread_cond_wait(&cond, &mutex);  // atomically unlock + sleep
// data_ready is true, mutex is held
process(data);
pthread_mutex_unlock(&mutex);

// Producer
pthread_mutex_lock(&mutex);
data_ready = 1;
pthread_cond_signal(&cond);  // wake one waiting thread
pthread_mutex_unlock(&mutex);
```

:::tip[Why while, not if]
Spurious wakeups. The kernel can wake a thread on a condition variable without anyone calling `signal()`. POSIX allows this for implementation efficiency. Always re-check the condition after waking.
:::

### Read-write locks

Multiple readers OR one writer. Readers don't block each other. Writers get exclusive access.

```c
pthread_rwlock_t rwlock = PTHREAD_RWLOCK_INITIALIZER;

// Readers (many can hold simultaneously)
pthread_rwlock_rdlock(&rwlock);
read_shared_data();
pthread_rwlock_unlock(&rwlock);

// Writer (exclusive)
pthread_rwlock_wrlock(&rwlock);
modify_shared_data();
pthread_rwlock_unlock(&rwlock);
```

Useful when reads vastly outnumber writes (configuration, caches, lookup tables). If writes are frequent, the overhead of the rwlock exceeds a simple mutex.

## Atomics

Hardware-level atomic operations. The CPU guarantees the operation completes without interruption. No lock, no kernel involvement, no context switch.

```c
#include <stdatomic.h>

atomic_int counter = 0;

void *increment(void *arg) {
    for (int i = 0; i < 1000000; i++)
        atomic_fetch_add(&counter, 1);
    return NULL;
}
// counter is EXACTLY 2000000. Every time.
```

How it works at the hardware level:

- **x86-64**: `lock xadd` instruction. The `lock` prefix activates the cache coherency protocol — the core acquires exclusive ownership of the cache line via MESI before modifying it. Other cores see the update atomically.
- **ARM64**: `ldxr`/`stxr` (load-exclusive/store-exclusive). Load the value exclusively, modify, attempt store. If another core touched the cache line, the store fails and you retry.

### Compare-and-swap (CAS)

The foundation of lock-free programming. "If the value is what I expect, replace it atomically. Otherwise, do nothing and tell me it failed."

```c
int expected = 42;
int desired = 43;
// If counter == 42, set counter = 43 and return true
// If counter != 42, set expected = counter and return false
atomic_compare_exchange_strong(&counter, &expected, desired);
```

Every lock-free data structure (lock-free queue, lock-free stack, lock-free hash map) is built on CAS loops. The pattern: read current state, compute new state, CAS to install it, retry if someone else changed it first.

:::note[CAS vs locks]
CAS avoids kernel overhead entirely — no syscalls, no sleeping, no context switches. But under high contention, CAS loops can waste cycles retrying. Locks are more predictable under contention. Atomics win when contention is low.
:::

## Deadlocks

Thread A holds lock 1, waits for lock 2. Thread B holds lock 2, waits for lock 1. Both wait forever. The program hangs silently — no crash, no error, just frozen.

```c
// Thread A                    // Thread B
pthread_mutex_lock(&lock1);    pthread_mutex_lock(&lock2);
pthread_mutex_lock(&lock2);    pthread_mutex_lock(&lock1);  // DEADLOCK
```

Four conditions must ALL hold for deadlock:

1. **Mutual exclusion** — the resource can't be shared
2. **Hold and wait** — a thread holds one resource while waiting for another
3. **No preemption** — resources can't be forcibly taken
4. **Circular wait** — A waits for B, B waits for A

Break any one condition and deadlock is impossible. The practical strategy: **always acquire locks in the same global order**. If every thread acquires `lock1` before `lock2`, circular wait can't happen.

## Async/event-driven

Alternative to threads: a single thread with an event loop. Instead of blocking on I/O, register interest in an event and continue processing other work.

```
Traditional (thread per connection):
  Thread 1: read(client_1) ← blocks until data arrives
  Thread 2: read(client_2) ← blocks until data arrives
  ...1000 threads, 1000 stacks, constant context switching

Event-driven (single thread):
  epoll_wait() → "client 7 has data, client 42 has data"
  process(client_7)
  process(client_42)
  epoll_wait() → ...
```

No shared state = no race conditions. One thread = no synchronization needed. This is how nginx handles 10,000+ connections on a single thread. Node.js, libuv, macOS Grand Central Dispatch, io_uring — all event-driven at their core.

The limitation: CPU-bound work blocks the event loop. If `process(client_7)` takes 100ms of computation, all other clients wait. Solutions: worker threads for CPU-bound tasks, or multiple event loop processes.

:::tip[When to use which]
I/O-bound work (network servers, file processing): event-driven. One thread handles thousands of connections.
CPU-bound work (compression, encryption, simulation): threads/processes. One per core, doing real computation in parallel.
Both: event-driven I/O with a thread pool for CPU work. This is what every high-performance server does.
:::

## Memory ordering

Compilers and CPUs reorder instructions for performance. In single-threaded code, this is invisible — the program behaves as-if the instructions ran in order. In multi-threaded code, it creates impossible bugs.

```c
// Thread A                    // Thread B
data = 42;                     while (!ready) ;  // spin
ready = 1;                     printf("%d\n", data);
```

You'd expect Thread B to print `42`. But the compiler might reorder Thread A to set `ready = 1` before `data = 42` (both are independent stores from the compiler's perspective). Or the CPU might reorder the stores in its write buffer. Thread B sees `ready = 1` but reads stale `data`.

Memory barriers (fences) prevent reordering:

```c
data = 42;
__atomic_thread_fence(__ATOMIC_RELEASE);  // everything before this is visible
ready = 1;

// Thread B
while (!ready) ;
__atomic_thread_fence(__ATOMIC_ACQUIRE);  // everything after this sees Thread A's writes
printf("%d\n", data);  // guaranteed 42
```

`atomic` operations include implicit barriers. `atomic_store` with `memory_order_release` and `atomic_load` with `memory_order_acquire` are the correct way to handle this.

:::danger[volatile is NOT thread-safe]
`volatile` in C means "don't optimize away this read/write." It does NOT mean "make this atomic" or "add memory barriers." Using `volatile` for thread synchronization is a bug. Always use `<stdatomic.h>` or explicit fences.
:::

## Experiment

```c
// race.c — Demonstrate and fix a race condition
// Compile: gcc -pthread -o race race.c
#include <pthread.h>
#include <stdio.h>
#include <stdatomic.h>
#include <time.h>

#define ITERATIONS 10000000

// Approach 1: No synchronization (broken)
int counter_unsafe = 0;
void *inc_unsafe(void *arg) {
    for (int i = 0; i < ITERATIONS; i++) counter_unsafe++;
    return NULL;
}

// Approach 2: Mutex
int counter_mutex = 0;
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
void *inc_mutex(void *arg) {
    for (int i = 0; i < ITERATIONS; i++) {
        pthread_mutex_lock(&lock);
        counter_mutex++;
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}

// Approach 3: Atomic
atomic_int counter_atomic = 0;
void *inc_atomic(void *arg) {
    for (int i = 0; i < ITERATIONS; i++)
        atomic_fetch_add(&counter_atomic, 1);
    return NULL;
}

void bench(const char *name, void *(*fn)(void *), int *result) {
    struct timespec start, end;
    pthread_t t1, t2;
    clock_gettime(CLOCK_MONOTONIC, &start);
    pthread_create(&t1, NULL, fn, NULL);
    pthread_create(&t2, NULL, fn, NULL);
    pthread_join(t1, NULL);
    pthread_join(t2, NULL);
    clock_gettime(CLOCK_MONOTONIC, &end);
    double ms = (end.tv_sec - start.tv_sec) * 1000.0
              + (end.tv_nsec - start.tv_nsec) / 1e6;
    printf("%-10s result=%d (expected %d) time=%.1fms\n",
           name, *result, ITERATIONS * 2, ms);
}

int main(void) {
    bench("unsafe", inc_unsafe, &counter_unsafe);
    bench("mutex", inc_mutex, &counter_mutex);
    bench("atomic", inc_atomic, (int *)&counter_atomic);
    return 0;
}
```

Compile and run. Observe: unsafe gives wrong results, mutex is correct but slow, atomic is correct and fast. Measure the difference on your hardware.

## Connections

- **[Processes](/systems/processes/)** — threads live inside processes; `fork()` vs `pthread_create()` is the fundamental choice
- **[Virtual Memory](/systems/memory/)** — threads share the process address space; understanding what's shared vs private is essential
- **[Hardware](/foundations/hardware/)** — cache coherency (MESI protocol) is what makes atomics work; false sharing destroys performance when two cores fight over the same cache line
- **[Reverse Engineering](/security/reverse-engineering/)** — recognizing synchronization primitives in disassembly
