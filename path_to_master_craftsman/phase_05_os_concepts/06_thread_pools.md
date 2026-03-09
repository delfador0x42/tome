# Thread Pools and Condition Variables

## Why Thread Pools

Creating a thread per task is wasteful. `pthread_create` allocates a stack (~2 MB default), sets up kernel structures, and enters the scheduler. If your server handles 10,000 requests per second and each spawns a thread, you are creating and destroying 10,000 threads per second. The overhead dominates the actual work.

A **thread pool** creates a fixed number of worker threads at startup. Tasks are submitted to a shared **work queue**. Workers pull tasks from the queue and execute them. When a task finishes, the worker loops back and grabs the next one. No thread creation, no thread destruction --- just reuse.

```
Main thread              Work Queue              Worker threads
    │                   ┌─────────┐               ┌──────────┐
    ├── submit(task1) ──>│ task1   │<── dequeue ───│ worker 0 │
    ├── submit(task2) ──>│ task2   │<── dequeue ───│ worker 1 │
    ├── submit(task3) ──>│ task3   │<── dequeue ───│ worker 2 │
    │                   │ task4   │<── dequeue ───│ worker 3 │
    │                   └─────────┘               └──────────┘
```

## The Components

1. **Work queue.** A thread-safe queue holding pending tasks. Protected by a mutex.
2. **Condition variable.** Workers sleep on this when the queue is empty. The submitter signals it when a task is added.
3. **Shutdown flag.** Tells workers to exit their loops cleanly.
4. **Worker function.** An infinite loop: lock, wait for work, dequeue, unlock, execute.

## Complete Working Implementation

```c
#include <pthread.h>
#include <stdlib.h>
#include <stdio.h>
#include <stdbool.h>

/* --- Task definition --- */
typedef void (*task_fn)(void *arg);

typedef struct task {
    task_fn      func;
    void        *arg;
    struct task  *next;
} task_t;

/* --- Thread pool --- */
typedef struct {
    task_t         *head;       /* queue head */
    task_t         *tail;       /* queue tail */
    pthread_mutex_t lock;
    pthread_cond_t  notify;     /* "new work available" */
    pthread_t      *threads;
    int             thread_count;
    int             queue_size;
    bool            shutdown;
} threadpool_t;

/* Worker function: runs in each pool thread */
static void *worker(void *arg) {
    threadpool_t *pool = arg;

    for (;;) {
        pthread_mutex_lock(&pool->lock);

        /* Wait until there is work or shutdown is signaled */
        while (pool->head == NULL && !pool->shutdown)
            pthread_cond_wait(&pool->notify, &pool->lock);

        if (pool->shutdown && pool->head == NULL) {
            pthread_mutex_unlock(&pool->lock);
            break;
        }

        /* Dequeue a task */
        task_t *task = pool->head;
        pool->head = task->next;
        if (pool->head == NULL)
            pool->tail = NULL;
        pool->queue_size--;

        pthread_mutex_unlock(&pool->lock);

        /* Execute outside the lock */
        task->func(task->arg);
        free(task);
    }

    return NULL;
}

/* Create a thread pool with n worker threads */
threadpool_t *threadpool_create(int num_threads) {
    threadpool_t *pool = calloc(1, sizeof(threadpool_t));

    pthread_mutex_init(&pool->lock, NULL);
    pthread_cond_init(&pool->notify, NULL);

    pool->threads = malloc(num_threads * sizeof(pthread_t));
    pool->thread_count = num_threads;

    for (int i = 0; i < num_threads; i++)
        pthread_create(&pool->threads[i], NULL, worker, pool);

    return pool;
}

/* Submit a task to the pool */
int threadpool_submit(threadpool_t *pool, task_fn func, void *arg) {
    task_t *task = malloc(sizeof(task_t));
    if (!task) return -1;

    task->func = func;
    task->arg  = arg;
    task->next = NULL;

    pthread_mutex_lock(&pool->lock);

    if (pool->shutdown) {
        pthread_mutex_unlock(&pool->lock);
        free(task);
        return -1;
    }

    /* Enqueue */
    if (pool->tail)
        pool->tail->next = task;
    else
        pool->head = task;
    pool->tail = task;
    pool->queue_size++;

    pthread_cond_signal(&pool->notify);
    pthread_mutex_unlock(&pool->lock);

    return 0;
}

/* Graceful shutdown: finish pending tasks, then exit */
void threadpool_destroy(threadpool_t *pool) {
    pthread_mutex_lock(&pool->lock);
    pool->shutdown = true;
    pthread_cond_broadcast(&pool->notify);  /* wake all workers */
    pthread_mutex_unlock(&pool->lock);

    /* Wait for all workers to finish */
    for (int i = 0; i < pool->thread_count; i++)
        pthread_join(pool->threads[i], NULL);

    /* Free any remaining tasks (shouldn't be any if we */
    /* waited, but drain defensively) */
    task_t *task = pool->head;
    while (task) {
        task_t *next = task->next;
        free(task);
        task = next;
    }

    pthread_mutex_destroy(&pool->lock);
    pthread_cond_destroy(&pool->notify);
    free(pool->threads);
    free(pool);
}
```

## Using the Thread Pool

```c
void do_work(void *arg) {
    int id = *(int *)arg;
    printf("task %d executed by thread %lu\n",
           id, (unsigned long)pthread_self());
    free(arg);  /* caller allocated, we free */
}

int main(void) {
    threadpool_t *pool = threadpool_create(4);

    /* Submit 20 tasks */
    for (int i = 0; i < 20; i++) {
        int *id = malloc(sizeof(int));
        *id = i;
        threadpool_submit(pool, do_work, id);
    }

    /* Let tasks finish, then shut down */
    threadpool_destroy(pool);
    printf("all tasks complete\n");
    return 0;
}
```

Compile: `gcc -pthread -o pool pool.c`

## Anatomy of the Shutdown

Graceful shutdown is the hardest part. Here is what `threadpool_destroy` does and why each step matters:

1. **Lock and set shutdown flag.** Workers check this flag in their loop condition.
2. **Broadcast on the condition variable.** Workers sleeping in `pthread_cond_wait` wake up. Without broadcast, sleeping workers never see the shutdown flag and `pthread_join` blocks forever.
3. **Unlock.** Workers can now acquire the lock, see `shutdown == true`, and exit.
4. **Join all threads.** Wait for each worker to finish its current task and exit. This ensures no thread is still running when we free the pool.
5. **Free remaining tasks.** Any tasks that were queued but not started are freed without execution. (In the implementation above, workers drain all tasks before checking shutdown again --- adjust based on your needs.)
6. **Destroy synchronization primitives.** `pthread_mutex_destroy` and `pthread_cond_destroy`. Destroying a locked mutex or a cond with waiters is undefined behavior --- that is why we join first.
7. **Free memory.** The thread array and the pool itself.

**The order matters.** If you free the pool before joining, workers access freed memory. If you destroy the mutex before waking workers, they deadlock. If you forget broadcast, sleeping workers never wake.

## Memory Leak Checklist

- Every `malloc`'d task must be `free`'d --- either by the worker after execution, or by `threadpool_destroy` for unexecuted tasks.
- Every `malloc`'d task argument must be freed by someone. Convention: the task function frees its own argument, or the caller retains ownership. Pick one and be consistent.
- The thread array (`pool->threads`) must be freed.
- The pool struct itself must be freed.
- Run under Valgrind to verify: `valgrind --leak-check=full ./pool`

## Sizing the Pool

**CPU-bound tasks:** number of threads = number of CPU cores. More threads than cores means context switches with no benefit.

**I/O-bound tasks:** number of threads > number of cores. While one thread waits on I/O, another can use the CPU. Typical: 2x-10x core count, tuned by measurement.

**Mixed:** separate pools for CPU-bound and I/O-bound work.

---

**You should now be able to:**

- [ ] Explain why thread pools exist and when to use them
- [ ] Implement a thread pool with a work queue, mutex, and condition variable
- [ ] Submit tasks to a thread pool and have them execute asynchronously
- [ ] Implement graceful shutdown: signal workers, join threads, free all memory
- [ ] Verify no memory leaks with Valgrind
- [ ] Choose an appropriate pool size based on workload type (CPU-bound vs I/O-bound)
