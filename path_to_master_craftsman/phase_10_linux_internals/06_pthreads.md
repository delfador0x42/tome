# 06 -- Pthreads and Concurrency

Threads share address space. That sharing is both the point and the danger.

## How Mutexes Work at the System Level (5.1)

A mutex is fundamentally an integer in memory plus a wait queue in the kernel.

On Linux, `pthread_mutex_t` uses **futexes** (fast userspace mutexes). The fast path never enters the kernel:

```
Lock (uncontended):
  1. Atomic compare-and-swap: 0 -> 1
  2. If CAS succeeds: locked. No syscall. ~25 nanoseconds.

Lock (contended):
  1. CAS fails (value is already 1)
  2. Set value to 2 (meaning "contended, waiters exist")
  3. syscall: futex(FUTEX_WAIT, addr, 2)  -- sleep until value changes
  4. Kernel puts thread on the futex wait queue
  5. When unlock happens, kernel wakes one waiter

Unlock:
  1. Atomic store: value = 0
  2. If old value was 2 (contended): futex(FUTEX_WAKE, addr, 1)
  3. Kernel wakes one thread from the wait queue
```

The key insight: in the common case (no contention), a lock/unlock pair is just two atomic instructions. No syscall. The kernel is only involved when threads actually have to wait.

The atomic operations use the `LOCK` prefix on x86, which locks the cache line in the CPU's L1 cache via the MESI protocol. Other cores see the update via cache coherence.

## pthread API (5.2b)

### Thread Creation and Lifecycle

```c
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>

void *worker(void *arg) {
    int id = *(int *)arg;
    printf("thread %d running\n", id);
    int *result = malloc(sizeof(int));
    *result = id * 10;
    return result;  // returned to pthread_join
}

int main(void) {
    pthread_t threads[4];
    int ids[4];

    for (int i = 0; i < 4; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, worker, &ids[i]);
    }
    for (int i = 0; i < 4; i++) {
        void *retval;
        pthread_join(threads[i], &retval);  // blocks until thread exits
        printf("thread %d returned %d\n", i, *(int *)retval);
        free(retval);
    }
}
```

```bash
gcc -pthread -o threads threads.c
```

### pthread_cancel

Requests cancellation. The target thread is terminated at the next **cancellation point** (most blocking calls: read, write, sleep, pthread_cond_wait, etc.).

```c
pthread_cancel(thread);  // request cancellation
// Thread dies at next cancellation point
// Cleanup handlers run in reverse order
```

### pthread_detach

A detached thread's resources are automatically reclaimed on exit. No join needed, no join possible.

```c
pthread_detach(thread);   // after creation
// or: thread detaches itself:
pthread_detach(pthread_self());
```

### Cleanup Handlers

```c
void cleanup(void *arg) {
    printf("cleanup: freeing %p\n", arg);
    free(arg);
}

void *worker(void *arg) {
    char *buf = malloc(4096);
    pthread_cleanup_push(cleanup, buf);
    // ... work that might get cancelled ...
    pthread_cleanup_pop(1);  // 1 = execute handler, 0 = don't
    return NULL;
}
```

`pthread_cleanup_push/pop` must be paired in the same scope. They are implemented as macros that open/close a brace. The handler runs on cancellation, `pthread_exit`, or if `pop` is called with nonzero argument.

## Memory Management in Multithreaded Programs (5.2a)

Each thread has its own stack (default 8MB on Linux, check with `ulimit -s`). The heap is shared. Global/static variables are shared.

```
Thread 1 stack   Thread 2 stack   Thread N stack
[  8MB  ]        [  8MB  ]        [  8MB  ]
     \               |                /
      \              |               /
       --------- SHARED HEAP --------
       --------- SHARED .data -------
       --------- SHARED .bss --------
```

Thread-local storage: each thread gets its own copy.

```c
_Thread_local int counter = 0;     // C11
__thread int counter = 0;          // GCC extension (same thing)

// Or dynamically:
pthread_key_t key;
pthread_key_create(&key, free);    // free = destructor
pthread_setspecific(key, ptr);
void *val = pthread_getspecific(key);
```

Under the hood, `__thread` variables are stored in a segment pointed to by the `fs` register (on x86_64). Each thread has its own `fs` base. Access is `mov rax, fs:[offset]` --- fast, no function call.

## Concurrency Bugs (5.3a-f)

### Data Race (5.3a)

Two threads access the same memory, at least one writes, no synchronization. Undefined behavior in C11.

```c
int counter = 0;
// Thread 1:           // Thread 2:
counter++;             counter++;
// Both read 0, both write 1. Counter is 1, should be 2.
```

Fix: mutex, atomic, or redesign to avoid sharing.

```c
#include <stdatomic.h>
atomic_int counter = 0;
atomic_fetch_add(&counter, 1);  // guaranteed atomic
```

### Atomicity Violation (5.3b)

A sequence of operations that should be atomic is interrupted.

```c
// Thread 1:                    // Thread 2:
if (ptr != NULL) {              ptr = NULL;  // between check and use
    use(ptr);  // BOOM: ptr is now NULL
}
```

Fix: hold a lock for the entire check-then-act sequence.

### Order Violation (5.3c)

Assumption that A happens before B, but no enforcement.

```c
// Thread 1:              // Thread 2:
buf = malloc(4096);       process(buf);  // may run before malloc
ready = 1;
```

Fix: condition variable, barrier, or `acquire`/`release` atomics.

```c
atomic_store_explicit(&ready, 1, memory_order_release);  // Thread 1
while (!atomic_load_explicit(&ready, memory_order_acquire)) ;  // Thread 2
```

### Starvation (5.3d)

A thread can never acquire a resource because others always get it first. Common with unfair locks or priority inversion.

### Deadlock (5.3e)

Four conditions (all must hold --- Coffman conditions):
1. **Mutual exclusion**: resource is held exclusively
2. **Hold and wait**: thread holds one resource, waits for another
3. **No preemption**: resources can't be forcibly taken
4. **Circular wait**: A waits for B, B waits for A

```c
// Thread 1:              // Thread 2:
lock(A);                  lock(B);
lock(B);  // waits        lock(A);  // waits -- DEADLOCK
```

Fix: consistent lock ordering (always lock A before B), try-lock with backoff, or lock hierarchies.

```c
// Always acquire in order: A then B
// Both threads:
lock(A);
lock(B);
// ... critical section ...
unlock(B);
unlock(A);
```

### Livelock (5.3f)

Threads are not blocked but make no progress. Each keeps reacting to the other.

```
Thread 1: try_lock(A) ok, try_lock(B) fail, release A, retry
Thread 2: try_lock(B) ok, try_lock(A) fail, release B, retry
// Both keep retrying forever, never making progress
```

Fix: randomized backoff (like Ethernet CSMA/CD). Add jitter to retry delays.

## Synchronization Primitives

```c
// Mutex: mutual exclusion
pthread_mutex_t mtx = PTHREAD_MUTEX_INITIALIZER;
pthread_mutex_lock(&mtx);
// critical section
pthread_mutex_unlock(&mtx);

// Condition variable: wait for a predicate
pthread_cond_t cond = PTHREAD_COND_INITIALIZER;
pthread_mutex_lock(&mtx);
while (!predicate)                    // always loop (spurious wakeups)
    pthread_cond_wait(&cond, &mtx);   // atomically unlock + sleep
// predicate is true, mutex is held
pthread_mutex_unlock(&mtx);

// Signal one waiter:
pthread_cond_signal(&cond);
// Signal all waiters:
pthread_cond_broadcast(&cond);

// Read-write lock: multiple readers OR one writer
pthread_rwlock_t rwl = PTHREAD_RWLOCK_INITIALIZER;
pthread_rwlock_rdlock(&rwl);  // shared
pthread_rwlock_wrlock(&rwl);  // exclusive

// Barrier: all N threads must reach this point before any proceed
pthread_barrier_t bar;
pthread_barrier_init(&bar, NULL, N);
pthread_barrier_wait(&bar);  // blocks until N threads call wait
```

---

**You should now be able to:**

- [ ] Explain how futexes avoid syscalls in the uncontended case
- [ ] Create threads, join them, and handle return values
- [ ] Use cleanup handlers to prevent resource leaks on cancellation
- [ ] Explain where thread stacks and shared data live in memory
- [ ] Identify and fix data races, atomicity violations, and order violations
- [ ] State the four Coffman conditions for deadlock
- [ ] Distinguish deadlock from livelock and starvation
- [ ] Use mutexes, condition variables, rwlocks, and barriers correctly
