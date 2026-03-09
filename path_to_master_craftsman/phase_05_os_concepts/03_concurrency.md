# Concurrency: Threads, Locks, Atomics

## Threads vs Processes

A **process** has its own address space. Forking duplicates everything: memory, file descriptors, signal handlers. Communication between processes requires explicit IPC (pipes, shared memory, sockets). Isolation is strong but expensive.

A **thread** shares the address space of its parent process. Multiple threads within a process share code, data, heap, and file descriptors. Each thread has its own: stack, program counter, register set, and thread ID. Communication is trivial (shared memory), but so is corruption (shared memory).

```
Process:
┌─────────────────────────────────┐
│ Code │ Data │ Heap │ Files      │  <- shared by all threads
├──────┼──────┼──────┤            │
│Stack1│Stack2│Stack3│            │  <- one per thread
│ PC1  │ PC2  │ PC3  │            │  <- one per thread
└─────────────────────────────────┘
```

Why threads? Creating a thread is ~10x faster than forking a process (no address space duplication). Sharing data is zero-cost (it is the same memory). Context switching between threads of the same process is cheaper (no TLB flush, same page tables).

The cost: shared memory means every piece of mutable shared state is a potential race condition.

## POSIX Threads (pthreads)

### Create and Join

```c
#include <pthread.h>
#include <stdio.h>

void *worker(void *arg) {
    int id = *(int *)arg;
    printf("thread %d running\n", id);
    return NULL;
}

int main(void) {
    pthread_t threads[4];
    int ids[4];

    for (int i = 0; i < 4; i++) {
        ids[i] = i;
        pthread_create(&threads[i], NULL, worker, &ids[i]);
    }

    for (int i = 0; i < 4; i++)
        pthread_join(threads[i], NULL);  /* wait for thread to finish */

    return 0;
}
```

Compile with: `gcc -pthread program.c`

### Thread Lifecycle

- **pthread_create:** spawn a new thread. Starts executing the function pointer immediately.
- **pthread_join:** block the calling thread until the target thread exits. Retrieves the return value. Like waitpid() for threads.
- **pthread_exit:** terminate the calling thread. Other threads continue.
- **pthread_detach:** mark a thread as detached. It will clean up its own resources on exit. You cannot join a detached thread.
- **pthread_self:** returns the calling thread's ID. Useful for debugging and thread-local lookups.

```c
/* Detached thread: fire and forget */
pthread_t t;
pthread_create(&t, NULL, worker, NULL);
pthread_detach(t);
/* Cannot join t. It cleans up when it exits. */

/* Thread ID */
printf("my tid: %lu\n", (unsigned long)pthread_self());
```

## Race Conditions

When two threads access shared state and at least one writes, the result depends on the interleaving of their operations. This is a **race condition**.

```c
int counter = 0;  /* shared between threads */

void *increment(void *arg) {
    for (int i = 0; i < 1000000; i++)
        counter++;  /* NOT atomic: load, add, store */
    return NULL;
}

/* Two threads each increment 1,000,000 times.
   Expected: counter = 2,000,000
   Actual:   counter = ~1,200,000 (varies each run) */
```

`counter++` compiles to three instructions: load counter into register, add 1, store back. Two threads can interleave these instructions:

```
Thread A: load counter (0)
Thread B: load counter (0)
Thread A: add 1 -> 1, store (counter = 1)
Thread B: add 1 -> 1, store (counter = 1)
/* Two increments, but counter is 1, not 2 */
```

## Mutex (Mutual Exclusion)

A mutex ensures only one thread executes a critical section at a time.

```c
#include <pthread.h>

pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
int counter = 0;

void *increment(void *arg) {
    for (int i = 0; i < 1000000; i++) {
        pthread_mutex_lock(&lock);
        counter++;
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}
/* Now counter = 2,000,000 every time */
```

**Lock granularity matters.** Locking around every single increment (fine-grained) is correct but slow --- the lock/unlock overhead dwarfs the addition. Locking around the entire loop (coarse-grained) is fast but serializes threads completely:

```c
/* Coarse-grained: fast but serial */
void *increment(void *arg) {
    pthread_mutex_lock(&lock);
    for (int i = 0; i < 1000000; i++)
        counter++;
    pthread_mutex_unlock(&lock);
    return NULL;
}
```

The art is finding the right granularity. Lock only what must be locked, for as short as possible.

## Semaphores

A mutex is a binary semaphore (count = 1). A **counting semaphore** allows up to N threads to hold it simultaneously.

```c
#include <semaphore.h>

sem_t sem;
sem_init(&sem, 0, 3);  /* allow 3 concurrent holders */

sem_wait(&sem);   /* decrement; block if count == 0 */
/* ... critical section ... */
sem_post(&sem);   /* increment; wake a waiter if any */
```

Use cases: limiting concurrent access to a resource pool (database connections, file descriptors).

## Deadlocks

A deadlock occurs when two or more threads wait for each other to release locks, and none can proceed.

```c
/* Thread A */                    /* Thread B */
pthread_mutex_lock(&lock1);      pthread_mutex_lock(&lock2);
pthread_mutex_lock(&lock2);      pthread_mutex_lock(&lock1);
/* A holds lock1, waits lock2 */ /* B holds lock2, waits lock1 */
/* Neither can proceed. Deadlock. */
```

**The four necessary conditions (all must hold):**
1. **Mutual exclusion.** At least one resource is non-shareable.
2. **Hold and wait.** A thread holds one resource while waiting for another.
3. **No preemption.** Resources cannot be forcibly taken from a thread.
4. **Circular wait.** A cycle exists in the wait graph.

**Prevention:** break any one condition. Most practical: impose a global ordering on locks. Always acquire lock1 before lock2. No cycles possible.

## Thread Safety

A function is **thread-safe** if it can be called from multiple threads simultaneously without producing incorrect results.

Not thread-safe: functions using static/global mutable state (strtok, localtime, gethostbyname). Thread-safe alternatives: strtok_r, localtime_r, getaddrinfo.

Making code thread-safe:
- Use no shared mutable state (best option).
- Protect shared state with locks.
- Use thread-local storage (`__thread` or `pthread_key_create`).
- Use atomic operations.

## Condition Variables

A condition variable lets a thread sleep until some condition becomes true, without spinning.

```c
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
pthread_cond_t  cond = PTHREAD_COND_INITIALIZER;
int data_ready = 0;

/* Producer */
void *producer(void *arg) {
    pthread_mutex_lock(&lock);
    data_ready = 1;
    pthread_cond_signal(&cond);   /* wake one waiting thread */
    pthread_mutex_unlock(&lock);
    return NULL;
}

/* Consumer */
void *consumer(void *arg) {
    pthread_mutex_lock(&lock);
    while (!data_ready)                  /* always use while, not if */
        pthread_cond_wait(&cond, &lock); /* atomically unlock + sleep */
    /* data_ready is true, lock is held */
    printf("got data\n");
    pthread_mutex_unlock(&lock);
    return NULL;
}
```

**Why `while` not `if`?** Spurious wakeups. The POSIX spec allows `pthread_cond_wait` to return even if no one signaled. The `while` loop re-checks the actual condition.

`pthread_cond_wait` atomically: (1) releases the mutex, (2) puts the thread to sleep. When woken, it reacquires the mutex before returning. This atomicity prevents the "lost wakeup" problem --- if signal happened between unlock and sleep, the signal would be lost.

`pthread_cond_signal`: wake one waiter. `pthread_cond_broadcast`: wake all waiters.

## Atomics

For simple operations (increment, compare-and-swap), locks are overkill. Atomic operations execute indivisibly at the hardware level.

```c
#include <stdatomic.h>

atomic_int counter = 0;

void *increment(void *arg) {
    for (int i = 0; i < 1000000; i++)
        atomic_fetch_add(&counter, 1);
    return NULL;
}
/* counter = 2,000,000. No locks needed. */
```

Key atomic operations:
- `atomic_load` / `atomic_store`: read/write with ordering guarantees.
- `atomic_fetch_add` / `atomic_fetch_sub`: add/subtract and return old value.
- `atomic_compare_exchange_strong`: CAS (compare-and-swap). The foundation of lock-free data structures.

```c
/* Compare-and-swap: atomically set *obj = desired if *obj == expected */
int expected = 5;
int desired  = 10;
/* Returns true and sets counter=10 if counter was 5 */
atomic_compare_exchange_strong(&counter, &expected, desired);
```

Atomics are faster than mutexes for simple operations but insufficient for complex multi-step critical sections. They also require careful understanding of memory ordering (sequential consistency, acquire/release, relaxed). Use `memory_order_seq_cst` (the default) unless you are certain you need weaker ordering.

## Complete Example: Producer-Consumer Queue

```c
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>

#define QUEUE_SIZE 16

typedef struct {
    int buf[QUEUE_SIZE];
    int head, tail, count;
    pthread_mutex_t lock;
    pthread_cond_t  not_empty;
    pthread_cond_t  not_full;
} queue_t;

void queue_init(queue_t *q) {
    q->head = q->tail = q->count = 0;
    pthread_mutex_init(&q->lock, NULL);
    pthread_cond_init(&q->not_empty, NULL);
    pthread_cond_init(&q->not_full, NULL);
}

void queue_push(queue_t *q, int val) {
    pthread_mutex_lock(&q->lock);
    while (q->count == QUEUE_SIZE)
        pthread_cond_wait(&q->not_full, &q->lock);
    q->buf[q->tail] = val;
    q->tail = (q->tail + 1) % QUEUE_SIZE;
    q->count++;
    pthread_cond_signal(&q->not_empty);
    pthread_mutex_unlock(&q->lock);
}

int queue_pop(queue_t *q) {
    pthread_mutex_lock(&q->lock);
    while (q->count == 0)
        pthread_cond_wait(&q->not_empty, &q->lock);
    int val = q->buf[q->head];
    q->head = (q->head + 1) % QUEUE_SIZE;
    q->count--;
    pthread_cond_signal(&q->not_full);
    pthread_mutex_unlock(&q->lock);
    return val;
}

void *producer(void *arg) {
    queue_t *q = arg;
    for (int i = 0; i < 100; i++)
        queue_push(q, i);
    return NULL;
}

void *consumer(void *arg) {
    queue_t *q = arg;
    for (int i = 0; i < 100; i++)
        printf("consumed: %d\n", queue_pop(q));
    return NULL;
}

int main(void) {
    queue_t q;
    queue_init(&q);

    pthread_t prod, cons;
    pthread_create(&prod, NULL, producer, &q);
    pthread_create(&cons, NULL, consumer, &q);
    pthread_join(prod, NULL);
    pthread_join(cons, NULL);
    return 0;
}
```

This is the canonical concurrency pattern. Every work queue, every message passing system, every thread pool is a variation of this.

---

**You should now be able to:**

- [ ] Explain the difference between threads and processes
- [ ] Create, join, detach, and exit pthreads
- [ ] Identify race conditions in code with shared mutable state
- [ ] Use mutexes to protect critical sections
- [ ] State the four conditions for deadlock and how to prevent it
- [ ] Use condition variables with the while-loop pattern
- [ ] Explain why `pthread_cond_wait` must be called with the mutex held
- [ ] Use C11 atomics for simple shared counters
- [ ] Implement a thread-safe producer-consumer queue
- [ ] Define thread safety and name non-thread-safe standard library functions
