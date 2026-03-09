---
title: Data Structures
description: The fundamental ways to organize data in memory, and when to use each.
sidebar:
  order: 1
---

Every program does two things: stores data and operates on it. Data structures determine how data is stored. The choice of structure determines what operations are fast, what operations are slow, and what operations are possible at all.

This isn't about memorizing definitions. It's about understanding *why* each structure exists — what problem it solves that no other structure solves as well.

## Arrays

Contiguous block of memory. Elements stored side by side, accessed by index.

```
Memory:  [10][20][30][40][50]
Index:    0    1    2    3    4
Address: 0x00 0x04 0x08 0x0C 0x10
```

To find element `i`, the CPU computes `base_address + i * element_size`. One multiplication, one addition. Done.

| Operation | Time |
|-----------|------|
| Access by index | O(1) |
| Search (unsorted) | O(n) |
| Insert/delete at end | O(1) |
| Insert/delete at middle | O(n) — must shift elements |

:::tip
Arrays are cache-friendly. Sequential elements live in the same cache line (64 bytes = 16 ints). Iterating an array is fast not because of algorithmic complexity but because of hardware: the CPU prefetcher detects the pattern and loads the next cache line before you need it. See [Cache Hierarchy](/performance/cache-hierarchy/).
:::

Arrays are the foundation. Most other structures are built on top of them.

## Linked lists

Nodes scattered across memory, connected by pointers. Each node holds a value and a pointer to the next node.

```
Single linked list:
[10|*]──►[20|*]──►[30|*]──►[40|NULL]

Double linked list:
NULL◄──[*|10|*]◄──►[*|20|*]◄──►[*|30|*]──►NULL

Circular linked list:
[10|*]──►[20|*]──►[30|*]──┐
  ▲                        │
  └────────────────────────┘
```

| Operation | Time |
|-----------|------|
| Access by index | O(n) — must walk from head |
| Insert/delete at known position | O(1) — pointer rewiring |
| Search | O(n) |

The tradeoff is clear: you give up random access for cheap insertion and deletion. Arrays must shift elements when you insert in the middle. Linked lists just rewire two pointers.

:::caution[Common pitfalls]
- **Losing the head pointer**: if you overwrite `head` during traversal, the entire list is lost. Always use a separate traversal pointer.
- **Forgetting prev/next updates in doubly linked lists**: updating `next` without updating the other node's `prev` creates a broken chain.
- **Infinite loops in circular lists**: your traversal must check for the cycle. Comparing against `head` works; checking for `NULL` does not.
:::

Linked lists are NOT cache-friendly. Each node is a separate allocation, scattered across the heap. Every traversal step is a potential cache miss. For small lists, an array is almost always faster despite worse algorithmic complexity.

## Stacks

Last In, First Out (LIFO). Two operations: push (add to top) and pop (remove from top).

```
Push 10, Push 20, Push 30:

    ┌────┐
    │ 30 │  ← top (last in, first out)
    ├────┤
    │ 20 │
    ├────┤
    │ 10 │
    └────┘

Pop → returns 30
Pop → returns 20
Pop → returns 10
```

| Operation | Time |
|-----------|------|
| Push | O(1) |
| Pop | O(1) |
| Peek (look at top) | O(1) |
| Search | O(n) |

The CPU's function call stack is literally a stack. When you call a function, a frame is pushed. When it returns, the frame is popped. This is why local variables vanish when a function returns. See [Memory Layout](/foundations/memory-layout/).

Real-world uses: undo systems (push every action, pop to undo), expression parsing (compilers use stacks to handle operator precedence), DFS traversal (explicit stack or recursion, which uses the call stack).

## Queues

First In, First Out (FIFO). Two operations: enqueue (add to back) and dequeue (remove from front).

```
Enqueue 10, Enqueue 20, Enqueue 30:

Front ──► [10][20][30] ◄── Back

Dequeue → returns 10
Dequeue → returns 20
Dequeue → returns 30
```

| Operation | Time |
|-----------|------|
| Enqueue | O(1) |
| Dequeue | O(1) |
| Peek | O(1) |
| Search | O(n) |

BFS uses a queue. Task schedulers use queues. Print spoolers use queues. Anything that processes items in arrival order is a queue.

### Priority queue

A queue where each element has a priority. The highest-priority element is dequeued first, regardless of insertion order.

```
Insert: (priority=3, "low"), (priority=1, "high"), (priority=2, "med")
Dequeue: "high" (priority 1), then "med" (2), then "low" (3)
```

Implemented with a **heap** — a complete binary tree where every parent's priority is higher than its children's. Insert and extract are both O(log n).

:::note
FIFO vs LIFO — the two fundamental ordering disciplines. Stacks are LIFO: the most recent item comes out first. Queues are FIFO: the oldest item comes out first. Every buffer, every scheduler, every undo system is one of these two patterns.
:::

## Hash tables

The fastest lookup structure for unordered data. Maps keys to values in O(1) average time.

How it works:
1. Take a key (e.g., `"hello"`)
2. Run it through a hash function → produces an integer (e.g., `42`)
3. Use the integer as an index into an array
4. Store/retrieve the value at that index

```
Key: "hello"  → hash("hello") → 42  → Array[42] = value
Key: "world"  → hash("world") → 17  → Array[17] = value
Key: "foo"    → hash("foo")   → 42  → COLLISION!
```

### Collision handling

Two keys can hash to the same index. This is inevitable (infinite keys, finite array). Two strategies:

**Chaining** — each slot holds a linked list. Collisions append to the list.
```
Array[42] → ["hello":val1] → ["foo":val2] → NULL
Array[17] → ["world":val3] → NULL
```

**Open addressing** — on collision, probe for the next empty slot. Linear probing: check slot+1, slot+2, etc.
```
Array[42] = "hello":val1
Array[43] = "foo":val2   ← probed to next slot
```

| Operation | Average | Worst |
|-----------|---------|-------|
| Insert | O(1) | O(n) |
| Lookup | O(1) | O(n) |
| Delete | O(1) | O(n) |

The worst case happens when everything hashes to the same slot. A good hash function and a reasonable load factor (number of elements / array size) prevent this. Most implementations resize when the load factor exceeds ~0.75.

:::danger
Hash table performance depends entirely on the hash function. A bad hash function clusters keys into a few slots, degrading to O(n). A good hash function distributes keys uniformly across the array. Never write your own hash function for production unless you understand avalanche properties and collision statistics.
:::

## Trees

Hierarchical data. A root node with children, each of which may have children.

### Binary tree

Each node has at most two children (left and right). No ordering constraint.

### Binary Search Tree (BST)

A binary tree with a rule: for every node, all values in the left subtree are less, all values in the right subtree are greater.

```
       8
      / \
     3   10
    / \    \
   1   6    14
      / \
     4   7
```

Searching for `6`: start at `8`, go left (6 < 8), arrive at `3`, go right (6 > 3), found `6`. Three comparisons instead of scanning every element.

| Operation | Balanced | Unbalanced (worst) |
|-----------|----------|-------------------|
| Search | O(log n) | O(n) |
| Insert | O(log n) | O(n) |
| Delete | O(log n) | O(n) |

:::caution
An unbalanced BST degrades to a linked list. Insert sorted data `1, 2, 3, 4, 5` into a BST:
```
1
 \
  2
   \
    3
     \
      4
       \
        5
```
Every operation is now O(n). Self-balancing trees (AVL, Red-Black) prevent this by rebalancing after insertions and deletions, guaranteeing O(log n).
:::

## Graphs

Nodes (vertices) connected by edges. The most general relationship structure.

```
Directed graph:          Weighted graph:
A ──► B                  A ──5──► B
│     │                  │        │
▼     ▼                  3        2
C ──► D                  ▼        ▼
                         C ──4──► D
```

**Directed vs undirected**: edges have direction, or they don't.
**Weighted vs unweighted**: edges have costs, or they don't.

### Representation

**Adjacency list** — each node stores a list of its neighbors. Space-efficient for sparse graphs.
```
A: [B, C]
B: [D]
C: [D]
D: []
```

**Adjacency matrix** — a 2D array where `matrix[i][j] = 1` if edge exists. Fast lookup, wastes space on sparse graphs.
```
    A  B  C  D
A [ 0  1  1  0 ]
B [ 0  0  0  1 ]
C [ 0  0  0  1 ]
D [ 0  0  0  0 ]
```

Real-world graphs: road networks, social networks, dependency trees, the internet itself.

## Choosing the right structure

| Need | Use | Why |
|------|-----|-----|
| Fast lookup by key | Hash table | O(1) average |
| Ordered data with fast search | BST / sorted array | O(log n) search |
| LIFO behavior | Stack | O(1) push/pop |
| FIFO behavior | Queue | O(1) enqueue/dequeue |
| Priority-based processing | Priority queue (heap) | O(log n) insert/extract |
| Fast insert/delete, no random access needed | Linked list | O(1) at known position |
| Relationships between entities | Graph | Models any connection |
| Sequential, cache-friendly access | Array | Hardware loves it |

The right structure is the one that makes your most frequent operation fast. Profile your access patterns, then choose.

## Experiment

Implement a hash table from scratch in C. It's just an array of linked lists with a hash function.

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define TABLE_SIZE 64

typedef struct Entry {
    char *key;
    int value;
    struct Entry *next;
} Entry;

Entry *table[TABLE_SIZE];

unsigned int hash(const char *key) {
    unsigned int h = 0;
    while (*key) h = h * 31 + *key++;
    return h % TABLE_SIZE;
}

void put(const char *key, int value) {
    unsigned int idx = hash(key);
    Entry *e = malloc(sizeof *e);
    e->key = strdup(key);
    e->value = value;
    e->next = table[idx];
    table[idx] = e;
}

int get(const char *key) {
    unsigned int idx = hash(key);
    for (Entry *e = table[idx]; e; e = e->next)
        if (strcmp(e->key, key) == 0) return e->value;
    return -1;
}

int main(void) {
    put("hello", 42);
    put("world", 99);
    printf("hello = %d\n", get("hello"));
    printf("world = %d\n", get("world"));
    printf("missing = %d\n", get("missing"));
    return 0;
}
```

Compile, run, then intentionally create collisions. Add printing inside `put` to see which slot each key lands in. Watch chaining happen.

## Connections

- [Memory Layout](/foundations/memory-layout/) — where each structure lives in memory (stack vs heap)
- [Cache Hierarchy](/performance/cache-hierarchy/) — why arrays beat linked lists in practice despite similar Big-O
- [Algorithms and Traversal](/algorithms/traversal/) — how to search and sort these structures
- [Functions and Program Flow](/c/functions-and-flow/) — the call stack is literally a stack
