# Graph Traversal: BFS and DFS

## The Setup

You built graphs in Phase 3. Now you traverse them. A graph is vertices and edges. The fundamental question: how do you systematically visit every reachable vertex from a starting point?

There are exactly two strategies: go deep first, or go wide first. Everything else is built on these.

We will use an adjacency list representation:

```c
#define MAX_VERTS 256

typedef struct edge {
    int dest;
    int weight;
    struct edge *next;
} edge_t;

typedef struct {
    edge_t *adj[MAX_VERTS];  /* adjacency lists */
    int n;                    /* vertex count */
} graph_t;

void graph_add_edge(graph_t *g, int src, int dst, int weight) {
    edge_t *e = malloc(sizeof(edge_t));
    e->dest = dst;
    e->weight = weight;
    e->next = g->adj[src];
    g->adj[src] = e;
}
```

## Depth-First Search (DFS)

Explore as deep as possible along each branch before backtracking. Uses a **stack** --- either the call stack (recursion) or an explicit stack.

### Recursive DFS

```c
void dfs_visit(graph_t *g, int v, int *visited) {
    visited[v] = 1;
    printf("visit %d\n", v);

    for (edge_t *e = g->adj[v]; e; e = e->next) {
        if (!visited[e->dest])
            dfs_visit(g, e->dest, visited);
    }
}

void dfs(graph_t *g, int start) {
    int visited[MAX_VERTS] = {0};
    dfs_visit(g, start, visited);
}
```

### Iterative DFS (explicit stack)

```c
void dfs_iterative(graph_t *g, int start) {
    int visited[MAX_VERTS] = {0};
    int stack[MAX_VERTS];
    int top = 0;

    stack[top++] = start;

    while (top > 0) {
        int v = stack[--top];
        if (visited[v]) continue;
        visited[v] = 1;
        printf("visit %d\n", v);

        for (edge_t *e = g->adj[v]; e; e = e->next)
            if (!visited[e->dest])
                stack[top++] = e->dest;
    }
}
```

**Time:** O(V + E). Visit each vertex once, examine each edge once.
**Space:** O(V) for the visited array and stack.

DFS naturally finds paths and cycles. It is the basis of topological sort, strongly connected components (Tarjan's), and maze solving.

## Breadth-First Search (BFS)

Explore all neighbors at the current depth before moving deeper. Uses a **queue**.

```c
void bfs(graph_t *g, int start) {
    int visited[MAX_VERTS] = {0};
    int queue[MAX_VERTS];
    int head = 0, tail = 0;

    visited[start] = 1;
    queue[tail++] = start;

    while (head < tail) {
        int v = queue[head++];
        printf("visit %d\n", v);

        for (edge_t *e = g->adj[v]; e; e = e->next) {
            if (!visited[e->dest]) {
                visited[e->dest] = 1;
                queue[tail++] = e->dest;
            }
        }
    }
}
```

**Time:** O(V + E). Same as DFS.
**Space:** O(V).

BFS finds the **shortest path** in unweighted graphs. The first time BFS reaches a vertex, that path has the fewest edges. To recover the actual path, track predecessors:

```c
void bfs_shortest(graph_t *g, int start, int *dist, int *prev) {
    int visited[MAX_VERTS] = {0};
    int queue[MAX_VERTS];
    int head = 0, tail = 0;

    for (int i = 0; i < g->n; i++) {
        dist[i] = -1;
        prev[i] = -1;
    }

    visited[start] = 1;
    dist[start] = 0;
    queue[tail++] = start;

    while (head < tail) {
        int v = queue[head++];
        for (edge_t *e = g->adj[v]; e; e = e->next) {
            if (!visited[e->dest]) {
                visited[e->dest] = 1;
                dist[e->dest] = dist[v] + 1;
                prev[e->dest] = v;
                queue[tail++] = e->dest;
            }
        }
    }
}
```

## DFS vs BFS

| Property              | DFS              | BFS              |
|-----------------------|------------------|------------------|
| Data structure        | Stack            | Queue            |
| Path found            | Any path         | Shortest (unweighted) |
| Memory                | O(depth)         | O(branching^depth) |
| Cycle detection       | Yes (back edges) | Yes              |
| Topological sort      | Yes              | No (use Kahn's)  |
| Connected components  | Yes              | Yes              |

## Weighted Path Cost

When edges have weights, the cost of a path is the sum of its edge weights. BFS does not find shortest weighted paths --- it finds fewest-edge paths.

```c
/* Calculate total cost of a path stored as vertex sequence */
int path_cost(graph_t *g, int *path, int path_len) {
    int cost = 0;
    for (int i = 0; i < path_len - 1; i++) {
        for (edge_t *e = g->adj[path[i]]; e; e = e->next) {
            if (e->dest == path[i + 1]) {
                cost += e->weight;
                break;
            }
        }
    }
    return cost;
}
```

## Dijkstra's Algorithm

Find the shortest weighted path from a source to all other vertices. Requirement: **no negative edge weights**.

Idea: maintain a set of finalized vertices. Repeatedly pick the unfinalized vertex with the smallest known distance, finalize it, and update its neighbors.

```c
#include <limits.h>

void dijkstra(graph_t *g, int src, int *dist, int *prev) {
    int finalized[MAX_VERTS] = {0};

    for (int i = 0; i < g->n; i++) {
        dist[i] = INT_MAX;
        prev[i] = -1;
    }
    dist[src] = 0;

    for (int count = 0; count < g->n; count++) {
        /* Find unfinalized vertex with minimum distance */
        int u = -1;
        for (int i = 0; i < g->n; i++)
            if (!finalized[i] && (u == -1 || dist[i] < dist[u]))
                u = i;

        if (u == -1 || dist[u] == INT_MAX) break;
        finalized[u] = 1;

        /* Relax all neighbors */
        for (edge_t *e = g->adj[u]; e; e = e->next) {
            int v = e->dest;
            if (!finalized[v] && dist[u] + e->weight < dist[v]) {
                dist[v] = dist[u] + e->weight;
                prev[v] = u;
            }
        }
    }
}

/* Reconstruct path from src to dst using prev[] */
void print_path(int *prev, int dst) {
    if (prev[dst] != -1)
        print_path(prev, prev[dst]);
    printf("%d ", dst);
}
```

**Time:** O(V^2) with the linear scan for minimum. O((V + E) log V) with a binary heap (priority queue). O(V log V + E) with a fibonacci heap.

The linear scan version above is fine for dense graphs (E ~ V^2). For sparse graphs, use a min-heap:

```c
/* Priority queue version sketch:
   1. Insert (src, 0) into min-heap
   2. While heap not empty:
      a. Extract minimum (u, d)
      b. If d > dist[u], skip (stale entry)
      c. For each neighbor v of u:
         if dist[u] + weight(u,v) < dist[v]:
           dist[v] = dist[u] + weight(u,v)
           prev[v] = u
           insert (v, dist[v]) into heap
*/
```

**Why no negative weights?** Dijkstra finalizes a vertex and never revisits it. If a negative edge could provide a shorter path through an already-finalized vertex, the algorithm produces wrong results. For negative weights, use Bellman-Ford (O(V*E)).

---

**You should now be able to:**

- [ ] Implement DFS recursively and iteratively
- [ ] Implement BFS with a queue
- [ ] Explain when BFS finds shortest paths and when it does not
- [ ] Calculate weighted path costs
- [ ] Implement Dijkstra's algorithm
- [ ] Explain why Dijkstra fails with negative edge weights
- [ ] State the time complexity of DFS, BFS, and Dijkstra
