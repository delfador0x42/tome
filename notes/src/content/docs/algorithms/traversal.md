---
title: Algorithms and Traversal
description: How to search, sort, and find paths through data structures.
sidebar:
  order: 2
---

You have data in a structure. Now you need to find something in it, sort it, or find a path through it. These are the fundamental algorithms — the verbs that act on data structure nouns.

## Big-O notation

Before the algorithms, you need the language for talking about them.

Big-O describes how an algorithm scales with input size. Not how fast it runs on 10 elements — how it behaves when you go from 1,000 to 1,000,000.

```
O(1)       Constant    — hash table lookup. Input size irrelevant.
O(log n)   Logarithmic — binary search. Halving the problem each step.
O(n)       Linear      — scanning an array. Touch every element once.
O(n log n) Linearithmic — merge sort. Best possible comparison sort.
O(n²)      Quadratic   — bubble sort. Nested loops over input.
O(2^n)     Exponential — brute force subsets. Unusable at scale.
```

```
Time
 ▲
 │                                    . O(2^n)
 │                               .
 │                          .
 │                     . . O(n²)
 │                .  .
 │           .  .
 │       . .            . . . . . . O(n log n)
 │    . .        . . .
 │  ..     . . .
 │ .  . .                             O(n)
 │.. .          . . . . . . . . . .   O(log n)
 │. . . . . . . . . . . . . . . . .   O(1)
 └──────────────────────────────────► n
```

:::note
Big-O ignores constants and lower-order terms. O(3n + 5) is O(n). O(n² + n) is O(n²). This matters: an O(n) algorithm with a huge constant can be slower than O(n log n) for small inputs. Big-O tells you about scaling behavior, not absolute speed. Always measure on your actual data.
:::

## Depth-First Search (DFS)

Go as deep as possible down one path, then backtrack and try the next.

Uses a **stack** — either the call stack (recursion) or an explicit stack.

```
Graph:                 DFS from A (visit order):
A ──► B ──► D
│           │          A → B → D → E → C
▼           ▼
C           E          Go deep on B's branch before visiting C
```

### Recursive DFS (uses the call stack)

```c
#define MAX_NODES 100
int visited[MAX_NODES];
int adj[MAX_NODES][MAX_NODES];
int n; /* number of nodes */

void dfs(int node) {
    visited[node] = 1;
    printf("Visit: %d\n", node);
    for (int i = 0; i < n; i++) {
        if (adj[node][i] && !visited[i])
            dfs(i);
    }
}
```

### Iterative DFS (explicit stack)

```c
void dfs_iterative(int start) {
    int stack[MAX_NODES];
    int top = 0;
    stack[top++] = start;

    while (top > 0) {
        int node = stack[--top];
        if (visited[node]) continue;
        visited[node] = 1;
        printf("Visit: %d\n", node);
        for (int i = n - 1; i >= 0; i--) {
            if (adj[node][i] && !visited[i])
                stack[top++] = i;
        }
    }
}
```

The iterative version makes the stack explicit. Same algorithm, but you control the stack size (no risk of stack overflow on deep graphs).

DFS is good for: finding if a path exists, detecting cycles, topological sorting, solving mazes, exploring all possibilities.

## Breadth-First Search (BFS)

Visit all neighbors first, then their neighbors. Explores outward in layers.

Uses a **queue**.

```
Graph:                 BFS from A (visit order):
A ──► B ──► D
│           │          A → B → C → D → E
▼           ▼
C           E          All of A's neighbors first, then theirs
```

```c
void bfs(int start) {
    int queue[MAX_NODES];
    int front = 0, back = 0;
    queue[back++] = start;
    visited[start] = 1;

    while (front < back) {
        int node = queue[front++];
        printf("Visit: %d\n", node);
        for (int i = 0; i < n; i++) {
            if (adj[node][i] && !visited[i]) {
                visited[i] = 1;
                queue[back++] = i;
            }
        }
    }
}
```

:::tip
BFS finds the shortest path in unweighted graphs. Because it explores level by level, the first time it reaches a node is guaranteed to be via the shortest path (fewest edges). DFS makes no such guarantee — it might find a long path first.
:::

## DFS vs BFS

| | DFS | BFS |
|-|-----|-----|
| Data structure | Stack | Queue |
| Explores | Depth first | Breadth first |
| Shortest path (unweighted)? | No | Yes |
| Memory | O(max depth) | O(max width) |
| Good for | All paths, cycles, topo sort | Nearest target, shortest path |
| Implementation | Recursion or explicit stack | Queue |

The data structure determines the algorithm. Replace a stack with a queue and DFS becomes BFS. That's the entire difference.

## Weighted graphs and Dijkstra's algorithm

When edges have weights (costs, distances), BFS fails. A path with more edges might have lower total weight.

```
        2
   A ──────► B
   │         │
   5         1
   │         │
   ▼         ▼
   C ──────► D
        1

BFS: A → B → C → D  (finds B first, but doesn't consider weights)
Dijkstra's: A → B → D (cost 3) beats A → C → D (cost 6)
```

Dijkstra's algorithm uses a **priority queue**. At each step, it processes the unvisited node with the lowest known distance.

```
1. Set distance[start] = 0, all others = infinity
2. Add start to priority queue
3. While queue not empty:
   a. Extract node with minimum distance
   b. For each neighbor:
      new_dist = distance[node] + edge_weight
      If new_dist < distance[neighbor]:
         distance[neighbor] = new_dist
         Add neighbor to queue
```

Walking through the example above:

```
Step 0: dist = {A:0, B:inf, C:inf, D:inf}    Queue: [A]
Step 1: Process A → update B=2, C=5           Queue: [B, C]
Step 2: Process B (dist=2) → update D=2+1=3   Queue: [C, D]
Step 3: Process D (dist=3) → no updates       Queue: [C]
Step 4: Process C (dist=5) → D=5+1=6, but 6>3 so no update
Done. Shortest: A→D = 3 (via B)
```

:::caution
Dijkstra's fails with negative edge weights. If an edge can reduce cost after a node is processed, the algorithm misses it. For negative weights, use Bellman-Ford (slower, O(VE), but handles negatives).
:::

## Sorting

Three sorts to understand deeply. After these, you understand every sort.

### Bubble sort — O(n²)

Compare adjacent pairs. Swap if wrong order. Repeat until no swaps needed.

```
[5, 3, 8, 1, 2]
 ^  ^           → swap → [3, 5, 8, 1, 2]
    ^  ^        → ok   → [3, 5, 8, 1, 2]
       ^  ^     → swap → [3, 5, 1, 8, 2]
          ^  ^  → swap → [3, 5, 1, 2, 8]
... repeat until sorted
```

Simple. Slow. O(n²) comparisons, O(n²) swaps. The only value of bubble sort is understanding it so you understand why better sorts exist.

### Merge sort — O(n log n)

Divide and conquer. Split array in half, recursively sort each half, merge the two sorted halves.

```
[5, 3, 8, 1, 2, 7, 4, 6]
          split
[5, 3, 8, 1]  [2, 7, 4, 6]
    split           split
[5,3] [8,1]   [2,7] [4,6]
 split  split  split  split
[5][3] [8][1]  [2][7] [4][6]
 merge  merge   merge  merge
[3,5]  [1,8]  [2,7]  [4,6]
   merge          merge
[1,3,5,8]     [2,4,6,7]
        merge
[1,2,3,4,5,6,7,8]
```

The merge step walks both halves simultaneously, always picking the smaller element. Each level does O(n) work, and there are O(log n) levels. Total: O(n log n).

Merge sort is **stable** (equal elements keep their original order) and **predictable** (always O(n log n), never degrades). It needs O(n) extra space for the merge buffer.

### Quick sort — O(n log n) average

Pick a pivot element. Partition: everything less than pivot goes left, everything greater goes right. Recurse on each side.

```
[5, 3, 8, 1, 2, 7, 4, 6]   pivot = 5
Partition:
[3, 1, 2, 4]  [5]  [8, 7, 6]
   recurse          recurse
[1, 2, 3, 4]  [5]  [6, 7, 8]
```

Average case O(n log n). Worst case O(n²) — happens when the pivot is always the smallest or largest element (sorted input with naive pivot selection). Mitigated by random pivot or median-of-three.

Quick sort is fast in practice because it's **in-place** (no extra array) and **cache-friendly** (operates on contiguous memory). On modern hardware, quick sort typically beats merge sort despite the same Big-O.

### Comparison

| | Bubble | Merge | Quick |
|-|--------|-------|-------|
| Average | O(n²) | O(n log n) | O(n log n) |
| Worst | O(n²) | O(n log n) | O(n²) |
| Space | O(1) | O(n) | O(log n) |
| Stable? | Yes | Yes | No |
| Cache-friendly? | Yes | No (merge buffer) | Yes |

## Tree traversals

Three ways to visit every node in a binary tree:

```
       8
      / \
     3   10
    / \
   1   6

In-order   (Left, Root, Right):  1, 3, 6, 8, 10  ← sorted order for BST
Pre-order  (Root, Left, Right):  8, 3, 1, 6, 10  ← copy the tree
Post-order (Left, Right, Root):  1, 6, 3, 10, 8  ← delete the tree
```

In-order traversal of a BST gives elements in sorted order. This is not a coincidence — it follows directly from the BST property (left < root < right).

## Experiment

Build a small graph and run both DFS and BFS on it. Then time bubble sort vs merge sort:

```c
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

void bubble_sort(int *a, int n) {
    for (int i = 0; i < n - 1; i++)
        for (int j = 0; j < n - i - 1; j++)
            if (a[j] > a[j+1]) {
                int t = a[j]; a[j] = a[j+1]; a[j+1] = t;
            }
}

void merge(int *a, int l, int m, int r) {
    int n = r - l + 1;
    int *tmp = malloc(sizeof(int) * n);
    int i = l, j = m + 1, k = 0;
    while (i <= m && j <= r)
        tmp[k++] = (a[i] <= a[j]) ? a[i++] : a[j++];
    while (i <= m) tmp[k++] = a[i++];
    while (j <= r) tmp[k++] = a[j++];
    for (int x = 0; x < n; x++) a[l + x] = tmp[x];
    free(tmp);
}

void merge_sort(int *a, int l, int r) {
    if (l >= r) return;
    int m = l + (r - l) / 2;
    merge_sort(a, l, m);
    merge_sort(a, m + 1, r);
    merge(a, l, m, r);
}

int main(void) {
    int sizes[] = {1000, 5000, 10000, 50000};
    for (int s = 0; s < 4; s++) {
        int n = sizes[s];
        int *a = malloc(sizeof(int) * n);
        int *b = malloc(sizeof(int) * n);
        for (int i = 0; i < n; i++)
            a[i] = b[i] = rand() % n;

        clock_t t0 = clock();
        bubble_sort(a, n);
        double bubble_ms = (double)(clock() - t0) / CLOCKS_PER_SEC * 1000;

        t0 = clock();
        merge_sort(b, 0, n - 1);
        double merge_ms = (double)(clock() - t0) / CLOCKS_PER_SEC * 1000;

        printf("n=%5d  bubble=%7.2fms  merge=%7.2fms  ratio=%.0fx\n",
               n, bubble_ms, merge_ms,
               bubble_ms / (merge_ms > 0 ? merge_ms : 1));
        free(a); free(b);
    }
    return 0;
}
```

Watch the ratio explode as `n` grows. At n=50000, bubble sort takes thousands of times longer than merge sort. That's O(n²) vs O(n log n) made visceral.

## Connections

- [Data Structures](/algorithms/data-structures/) — the structures these algorithms operate on
- [Cache Hierarchy](/performance/cache-hierarchy/) — why quick sort beats merge sort in practice
- [Functions and Program Flow](/c/functions-and-flow/) — recursion and the call stack
- [Memory Layout](/foundations/memory-layout/) — where the sort's temporary arrays live
