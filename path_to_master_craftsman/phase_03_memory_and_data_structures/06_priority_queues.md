# Priority Queues and Heaps

## The Problem

A regular queue processes items in arrival order. But not all items are equal. An emergency room does not treat patients first-come-first-served --- the heart attack goes before the sprained ankle. A CPU scheduler does not run processes in order of creation --- high-priority system tasks preempt background work.

A priority queue is an abstract data type: insert items with priorities, always extract the highest-priority item. The question is what data structure to use underneath.

## Naive Implementations and Their Costs

**Sorted linked list**: insert in sorted position O(n), extract max O(1). Every insert walks the list.

**Unsorted linked list**: insert at head O(1), extract max O(n). Every extract scans the list.

**Binary search tree**: insert O(log n), extract max O(log n). Good, but carries the overhead of tree nodes and potential imbalance.

**Binary heap**: insert O(log n), extract max O(log n). Stored in a flat array. Cache-friendly. Minimal overhead. This is what you use.

## The Binary Heap

A binary heap is a complete binary tree stored in an array. "Complete" means every level is filled except possibly the last, which is filled left-to-right. This completeness guarantees the tree can be stored without pointers.

### Array-to-Tree Mapping

For a node at index `i` (0-based):
- Parent: `(i - 1) / 2`
- Left child: `2 * i + 1`
- Right child: `2 * i + 2`

```
Array:  [90, 70, 80, 30, 50, 60, 40, 10, 20]
Index:    0   1   2   3   4   5   6   7   8

Tree:
            90 (0)
           /      \
        70 (1)    80 (2)
       /    \     /    \
    30 (3) 50(4) 60(5) 40(6)
    /  \
 10(7) 20(8)
```

No pointers. No node allocations. Just an array with arithmetic to find neighbors. This is why heaps are fast --- the data is contiguous in memory, cache lines load entire subtree levels.

### Heap Property

**Max-heap**: every parent >= both children. The root is always the maximum.

**Min-heap**: every parent <= both children. The root is always the minimum.

We implement a max-heap. To get a min-heap, flip the comparator.

## Full Implementation

```c
/* pqueue.h */
#ifndef PQUEUE_H
#define PQUEUE_H

#include <stddef.h>

typedef int (*cmp_fn)(const void *a, const void *b);
typedef void (*free_fn)(void *data);

typedef struct pqueue {
    void  **data;       /* dynamic array of void* */
    size_t  count;
    size_t  capacity;
    cmp_fn  cmp;        /* returns >0 if a has higher priority than b */
} pqueue_t;

pqueue_t *pq_create(cmp_fn cmp);
int       pq_insert(pqueue_t *pq, void *item);
void     *pq_extract(pqueue_t *pq);
void     *pq_peek(const pqueue_t *pq);
int       pq_is_empty(const pqueue_t *pq);
size_t    pq_size(const pqueue_t *pq);
void      pq_destroy(pqueue_t *pq, free_fn ff);

#endif
```

```c
/* pqueue.c */
#include <stdlib.h>
#include "pqueue.h"

#define INITIAL_CAP 16

static void swap(void **a, void **b) {
    void *tmp = *a;
    *a = *b;
    *b = tmp;
}

/* 8.6a: Create priority queue (not fixed size - grows as needed) */
pqueue_t *pq_create(cmp_fn cmp) {
    pqueue_t *pq = malloc(sizeof(pqueue_t));
    pq->data     = malloc(INITIAL_CAP * sizeof(void *));
    pq->count    = 0;
    pq->capacity = INITIAL_CAP;
    pq->cmp      = cmp;
    return pq;
}

/* Grow the backing array when full */
static int pq_grow(pqueue_t *pq) {
    size_t new_cap = pq->capacity * 2;
    void **new_data = realloc(pq->data, new_cap * sizeof(void *));
    if (!new_data) return -1;
    pq->data = new_data;
    pq->capacity = new_cap;
    return 0;
}

/* Restore heap property upward after insertion */
static void sift_up(pqueue_t *pq, size_t idx) {
    while (idx > 0) {
        size_t parent = (idx - 1) / 2;
        if (pq->cmp(pq->data[idx], pq->data[parent]) > 0) {
            swap(&pq->data[idx], &pq->data[parent]);
            idx = parent;
        } else {
            break;
        }
    }
}

/* Restore heap property downward after extraction */
static void sift_down(pqueue_t *pq, size_t idx) {
    while (1) {
        size_t largest = idx;
        size_t left    = 2 * idx + 1;
        size_t right   = 2 * idx + 2;

        if (left < pq->count &&
            pq->cmp(pq->data[left], pq->data[largest]) > 0)
            largest = left;

        if (right < pq->count &&
            pq->cmp(pq->data[right], pq->data[largest]) > 0)
            largest = right;

        if (largest == idx) break;

        swap(&pq->data[idx], &pq->data[largest]);
        idx = largest;
    }
}

/* 8.6c: Insert item with its natural priority (determined by cmp) */
int pq_insert(pqueue_t *pq, void *item) {
    if (pq->count >= pq->capacity) {
        if (pq_grow(pq) != 0) return -1;
    }

    pq->data[pq->count] = item;
    sift_up(pq, pq->count);
    pq->count++;
    return 0;
}

/* 8.6d: Remove and return highest-priority item */
void *pq_extract(pqueue_t *pq) {
    if (pq->count == 0) return NULL;

    void *top = pq->data[0];
    pq->count--;
    pq->data[0] = pq->data[pq->count];
    sift_down(pq, 0);
    return top;
}

void *pq_peek(const pqueue_t *pq) {
    return pq->count > 0 ? pq->data[0] : NULL;
}

int pq_is_empty(const pqueue_t *pq) {
    return pq->count == 0;
}

size_t pq_size(const pqueue_t *pq) {
    return pq->count;
}

/* 8.6e: Destroy */
void pq_destroy(pqueue_t *pq, free_fn ff) {
    if (ff) {
        for (size_t i = 0; i < pq->count; i++)
            ff(pq->data[i]);
    }
    free(pq->data);
    free(pq);
}
```

### Using It

```c
/* pq_demo.c */
#include <stdio.h>
#include <stdlib.h>
#include "pqueue.h"

typedef struct task {
    int   priority;
    char  name[32];
} task_t;

/* 8.6b: Priority assignment - higher number = higher priority */
int task_cmp(const void *a, const void *b) {
    const task_t *ta = a;
    const task_t *tb = b;
    return ta->priority - tb->priority;
}

int main(void) {
    pqueue_t *pq = pq_create(task_cmp);

    task_t tasks[] = {
        {3,  "write report"},
        {10, "server on fire"},
        {1,  "clean desk"},
        {7,  "deploy hotfix"},
        {5,  "code review"},
    };

    for (int i = 0; i < 5; i++) {
        pq_insert(pq, &tasks[i]);
        printf("Inserted: [%2d] %s\n", tasks[i].priority, tasks[i].name);
    }

    printf("\nExtraction order (highest priority first):\n");
    while (!pq_is_empty(pq)) {
        task_t *t = pq_extract(pq);
        printf("  [%2d] %s\n", t->priority, t->name);
    }

    pq_destroy(pq, NULL);
    return 0;
}
```

Output:
```
Inserted: [ 3] write report
Inserted: [10] server on fire
Inserted: [ 1] clean desk
Inserted: [ 7] deploy hotfix
Inserted: [ 5] code review

Extraction order (highest priority first):
  [10] server on fire
  [ 7] deploy hotfix
  [ 5] code review
  [ 3] write report
  [ 1] clean desk
```

## How Sift-Up and Sift-Down Work

**Sift-up** (after insert): the new element is placed at the end of the array (bottom of the tree). If it is larger than its parent, swap them. Repeat up the tree until the heap property is restored. At most h swaps, where h = floor(log2(n)).

```
Insert 95 into [90, 70, 80, 30, 50]:

Step 0: [90, 70, 80, 30, 50, 95]   95 at index 5, parent is 80 at index 2
Step 1: [90, 70, 95, 30, 50, 80]   swap 95 and 80. Parent is 90 at index 0
Step 2: [95, 70, 90, 30, 50, 80]   swap 95 and 90. Now at root. Done.
```

**Sift-down** (after extract): the root (max) is removed and replaced with the last element. This element is likely too small for the root, so swap it with its largest child. Repeat down the tree.

```
Extract from [95, 70, 90, 30, 50, 80]:

Remove 95, move 80 to root: [80, 70, 90, 30, 50]
Step 1: 80 vs children 70, 90. 90 > 80, swap: [90, 70, 80, 30, 50]
Step 2: 80 vs children 30, 50. 80 > both. Done.
```

## Applications

**CPU scheduling**: processes have priority levels. The scheduler always runs the highest-priority ready process. O(log n) to pick the next process.

**Dijkstra's shortest path**: the algorithm repeatedly extracts the unvisited node with the smallest tentative distance. A min-heap priority queue makes this O((V + E) log V) instead of O(V^2).

**Event-driven simulation**: events are scheduled at future times. The next event to process is always the one with the earliest timestamp. A min-heap ordered by timestamp gives O(log n) next-event lookup.

**Huffman coding**: build the optimal prefix code by repeatedly merging the two lowest-frequency symbols. A min-heap gives O(n log n) tree construction.

**Merge k sorted lists**: maintain a min-heap of k elements (one from each list). Extract-min gives the next element; insert the next element from that list. O(n log k) total.

## Complexity

| Operation   | Binary Heap  |
|-------------|-------------|
| Insert      | O(log n)    |
| Extract max | O(log n)    |
| Peek max    | O(1)        |
| Build heap  | O(n)        |
| Space       | O(n)        |

Build-heap is O(n), not O(n log n), because sift-down from the bottom half costs less than sift-down from the top. The math works out to O(n) total.

The backing array doubles on overflow (amortized O(1) per insert for the reallocation cost). No linked list nodes, no tree pointers, no per-element malloc. Just a contiguous array and index arithmetic.

---

**You should now be able to:**

- [ ] Explain why a binary heap is preferred over sorted/unsorted lists for priority queues
- [ ] Implement a priority queue using a dynamically-sized array-backed binary heap
- [ ] Compute parent, left child, and right child indices from a node index
- [ ] Implement sift-up and sift-down and explain when each is used
- [ ] Insert items and extract the maximum in O(log n)
- [ ] Switch between max-heap and min-heap by changing the comparator
- [ ] Name four real-world applications of priority queues: scheduling, Dijkstra's, events, Huffman
- [ ] State why build-heap is O(n) and not O(n log n)
