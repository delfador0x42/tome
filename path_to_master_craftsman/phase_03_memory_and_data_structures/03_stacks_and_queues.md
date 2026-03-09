# Stacks and Queues

## Two Access Patterns, One Underlying Structure

A stack and a queue are not complex data structures. They are linked lists with restricted access. A stack only allows push/pop at one end (LIFO). A queue only allows enqueue at one end and dequeue at the other (FIFO). The restriction is the point --- it prevents misuse and guarantees ordering properties.

## LIFO: Last In, First Out

The stack. You push items onto the top. You pop items from the top. The most recently pushed item is always the one returned.

Real uses: function call stack (Phase 3, File 1), expression evaluation, undo systems, DFS traversal, backtracking algorithms.

## FIFO: First In, First Out

The queue. You enqueue at the back. You dequeue from the front. Items are processed in the order they arrived.

Real uses: task scheduling, print queues, BFS traversal, buffered I/O, message passing between threads.

## Stack Implementation: Linked List, Not Array

A fixed-size array stack is trivial but useless in practice --- you either waste memory (too large) or overflow (too small). A linked-list stack grows and shrinks with demand. Zero wasted space.

```c
/* stack.h */
#ifndef STACK_H
#define STACK_H

#include <stddef.h>

typedef struct snode {
    void         *data;
    struct snode *next;
} snode_t;

typedef struct stack {
    snode_t *top;
    size_t   count;
    size_t   max_size;   /* 0 = unlimited */
} stack_t;

typedef void (*free_fn)(void *data);

stack_t *stack_create(size_t max_size);
int      stack_push(stack_t *s, void *data);
void    *stack_pop(stack_t *s);
void    *stack_peek(const stack_t *s);
int      stack_pop_n(stack_t *s, size_t n, free_fn ff);
void     stack_remove_all(stack_t *s, free_fn ff);
void     stack_destroy(stack_t *s, free_fn ff);
int      stack_is_empty(const stack_t *s);
int      stack_is_full(const stack_t *s);

#endif
```

```c
/* stack.c */
#include <stdlib.h>
#include "stack.h"

/* 8.5a: Create stack. max_size=0 means unlimited. */
stack_t *stack_create(size_t max_size) {
    stack_t *s = calloc(1, sizeof(stack_t));
    s->max_size = max_size;
    return s;
}

/* 8.5f: Prevent overrun by checking max_size before push */
int stack_is_full(const stack_t *s) {
    return s->max_size > 0 && s->count >= s->max_size;
}

int stack_is_empty(const stack_t *s) {
    return s->count == 0;
}

/* 8.5b: Push - enforces FILO (same as LIFO). Returns 0 on success, -1 if full. */
int stack_push(stack_t *s, void *data) {
    if (stack_is_full(s))
        return -1;  /* 8.5f: prevent overrun */

    snode_t *node = malloc(sizeof(snode_t));
    if (!node) return -1;

    node->data = data;
    node->next = s->top;
    s->top = node;
    s->count++;
    return 0;
}

/* 8.5c (single): Pop top item. Returns data pointer or NULL if empty. */
void *stack_pop(stack_t *s) {
    if (!s->top) return NULL;

    snode_t *node = s->top;
    void *data = node->data;
    s->top = node->next;
    free(node);
    s->count--;
    return data;
}

/* Peek without removing */
void *stack_peek(const stack_t *s) {
    return s->top ? s->top->data : NULL;
}

/* 8.5c: Pop n items, freeing their data with ff (if provided) */
int stack_pop_n(stack_t *s, size_t n, free_fn ff) {
    size_t popped = 0;
    while (popped < n && s->top) {
        void *data = stack_pop(s);
        if (ff) ff(data);
        popped++;
    }
    return (int)popped;
}

/* 8.5d: Remove all items (stack remains usable) */
void stack_remove_all(stack_t *s, free_fn ff) {
    while (s->top) {
        snode_t *next = s->top->next;
        if (ff) ff(s->top->data);
        free(s->top);
        s->top = next;
    }
    s->count = 0;
}

/* 8.5e: Destroy stack entirely */
void stack_destroy(stack_t *s, free_fn ff) {
    stack_remove_all(s, ff);
    free(s);
}
```

### Using It

```c
/* stack_demo.c */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "stack.h"

int main(void) {
    stack_t *s = stack_create(0);  /* unlimited size */

    /* Push integers (heap-allocated so they outlive this scope) */
    for (int i = 1; i <= 5; i++) {
        int *val = malloc(sizeof(int));
        *val = i * 10;
        stack_push(s, val);
        printf("Pushed %d\n", *val);
    }

    printf("\nPop order (LIFO):\n");
    while (!stack_is_empty(s)) {
        int *val = stack_pop(s);
        printf("  Popped %d\n", *val);
        free(val);
    }

    /* Demonstrate overrun prevention */
    stack_t *bounded = stack_create(3);
    int a = 1, b = 2, c = 3, d = 4;

    printf("\nBounded stack (max 3):\n");
    printf("  push 1: %s\n", stack_push(bounded, &a) == 0 ? "ok" : "full");
    printf("  push 2: %s\n", stack_push(bounded, &b) == 0 ? "ok" : "full");
    printf("  push 3: %s\n", stack_push(bounded, &c) == 0 ? "ok" : "full");
    printf("  push 4: %s\n", stack_push(bounded, &d) == 0 ? "ok" : "full");

    stack_destroy(bounded, NULL);
    stack_destroy(s, NULL);
    return 0;
}
```

Output:
```
Pushed 10
Pushed 20
Pushed 30
Pushed 40
Pushed 50

Pop order (LIFO):
  Popped 50
  Popped 40
  Popped 30
  Popped 20
  Popped 10

Bounded stack (max 3):
  push 1: ok
  push 2: ok
  push 3: ok
  push 4: full
```

## Queue Implementation

A queue needs O(1) enqueue and O(1) dequeue. With a singly linked list, maintain both `head` (dequeue end) and `tail` (enqueue end).

```c
/* queue.h */
#ifndef QUEUE_H
#define QUEUE_H

#include <stddef.h>

typedef struct qnode {
    void         *data;
    struct qnode *next;
} qnode_t;

typedef struct queue {
    qnode_t *head;   /* dequeue from here */
    qnode_t *tail;   /* enqueue here */
    size_t   count;
} queue_t;

typedef void (*free_fn)(void *data);

queue_t *queue_create(void);
void     queue_enqueue(queue_t *q, void *data);
void    *queue_dequeue(queue_t *q);
void    *queue_peek(const queue_t *q);
int      queue_is_empty(const queue_t *q);
void     queue_destroy(queue_t *q, free_fn ff);

#endif
```

```c
/* queue.c */
#include <stdlib.h>
#include "queue.h"

queue_t *queue_create(void) {
    return calloc(1, sizeof(queue_t));
}

void queue_enqueue(queue_t *q, void *data) {
    qnode_t *node = malloc(sizeof(qnode_t));
    node->data = data;
    node->next = NULL;

    if (q->tail)
        q->tail->next = node;
    else
        q->head = node;

    q->tail = node;
    q->count++;
}

void *queue_dequeue(queue_t *q) {
    if (!q->head) return NULL;

    qnode_t *node = q->head;
    void *data = node->data;
    q->head = node->next;

    if (!q->head)
        q->tail = NULL;  /* queue is now empty */

    free(node);
    q->count--;
    return data;
}

void *queue_peek(const queue_t *q) {
    return q->head ? q->head->data : NULL;
}

int queue_is_empty(const queue_t *q) {
    return q->count == 0;
}

void queue_destroy(queue_t *q, free_fn ff) {
    while (q->head) {
        qnode_t *next = q->head->next;
        if (ff) ff(q->head->data);
        free(q->head);
        q->head = next;
    }
    free(q);
}
```

### Using It

```c
#include <stdio.h>
#include "queue.h"

int main(void) {
    queue_t *q = queue_create();

    int vals[] = {10, 20, 30, 40, 50};
    for (int i = 0; i < 5; i++) {
        queue_enqueue(q, &vals[i]);
        printf("Enqueued %d\n", vals[i]);
    }

    printf("\nDequeue order (FIFO):\n");
    while (!queue_is_empty(q)) {
        int *val = queue_dequeue(q);
        printf("  Dequeued %d\n", *val);
    }

    queue_destroy(q, NULL);
    return 0;
}
```

Output:
```
Enqueued 10
Enqueued 20
Enqueued 30
Enqueued 40
Enqueued 50

Dequeue order (FIFO):
  Dequeued 10
  Dequeued 20
  Dequeued 30
  Dequeued 40
  Dequeued 50
```

## Priority Queue: Concept

A priority queue is not FIFO. Every item has a priority. Dequeue always returns the highest-priority item, regardless of insertion order. The underlying structure can be a sorted list, an unsorted list, or a binary heap. The binary heap gives the best performance (O(log n) insert and remove). Full implementation is in File 6.

## Stack vs Queue: When to Use Which

| Scenario                    | Structure | Why                                  |
|-----------------------------|-----------|--------------------------------------|
| Function call tracking      | Stack     | Last called = first to return        |
| Undo/redo                   | Stack     | Most recent action undone first      |
| Expression parsing          | Stack     | Operators resolved innermost-first   |
| DFS graph traversal         | Stack     | Explore deepest path first           |
| Task scheduling             | Queue     | First submitted = first executed     |
| BFS graph traversal         | Queue     | Explore nearest neighbors first      |
| Print spooling              | Queue     | First document sent prints first     |
| Interrupt handling          | Queue     | Service in order of arrival          |
| Emergency room triage       | Priority Queue | Severity, not arrival order     |

## Complexity

| Operation    | Stack (linked list) | Queue (linked list) |
|--------------|--------------------|--------------------|
| Push/Enqueue | O(1)               | O(1)               |
| Pop/Dequeue  | O(1)               | O(1)               |
| Peek         | O(1)               | O(1)               |
| Search       | O(n)               | O(n)               |
| Space        | O(n)               | O(n)               |

Both are O(1) for their core operations because we never search --- we only touch the top (stack) or front/back (queue).

---

**You should now be able to:**

- [ ] Implement a stack using a linked list (not a fixed-size array)
- [ ] Implement a queue using a linked list with head and tail pointers
- [ ] Push, pop, peek, and destroy a stack with proper memory management
- [ ] Enqueue, dequeue, peek, and destroy a queue with proper memory management
- [ ] Enforce a maximum stack size to prevent overrun
- [ ] Explain the difference between LIFO and FIFO with concrete examples
- [ ] State when to use a stack vs a queue vs a priority queue
- [ ] Use void* to make both structures type-generic
