# Graphs

## Beyond Trees

A tree is a restricted graph: connected, acyclic, one root. Remove those restrictions and you get a graph --- the most general-purpose data structure for representing relationships. Networks, maps, dependencies, social connections, state machines, attack surfaces. If you can draw it as nodes and edges, it is a graph.

Formal definition: a graph G = (V, E) where V is a set of vertices (nodes) and E is a set of edges connecting pairs of vertices.

**Directed graph (digraph)**: edges have direction. An edge (u, v) goes from u to v. u can reach v, but v cannot necessarily reach u.

**Undirected graph**: edges have no direction. An edge {u, v} connects u and v in both directions.

**Weighted graph**: each edge has a numeric cost (distance, latency, bandwidth, capacity). Shortest path algorithms operate on weighted graphs.

**Weighted directed graph**: the structure you encounter most in practice. Network routing, dependency resolution, workflow systems.

## Two Representations

### Adjacency Matrix

A 2D array where `matrix[i][j]` holds the weight of the edge from vertex i to vertex j. Zero or a sentinel (e.g., `INT_MAX`) means no edge.

```
Vertices: A=0, B=1, C=2, D=3

Edges: A→B(4), A→C(2), B→D(3), C→B(1), C→D(5)

Matrix:
     A   B   C   D
A  [ 0   4   2   0 ]
B  [ 0   0   0   3 ]
C  [ 0   1   0   5 ]
D  [ 0   0   0   0 ]
```

**Pros**: O(1) edge lookup ("is there an edge from A to C?"). Simple to implement.

**Cons**: O(V^2) space regardless of edge count. Iterating over a vertex's neighbors requires scanning the entire row --- O(V) even if it has 2 edges.

Use when: the graph is dense (many edges relative to vertices), or you need constant-time edge existence checks.

### Adjacency List

Each vertex stores a list of its outgoing edges. Only existing edges consume memory.

```
A → [(B,4), (C,2)]
B → [(D,3)]
C → [(B,1), (D,5)]
D → []
```

**Pros**: O(V + E) space. Iterating over a vertex's neighbors is O(degree).

**Cons**: checking if a specific edge exists requires scanning the neighbor list --- O(degree).

Use when: the graph is sparse (most vertices connect to few others). Most real-world graphs are sparse.

## Full Implementation: Weighted Directed Graph (Adjacency List)

```c
/* graph.h */
#ifndef GRAPH_H
#define GRAPH_H

#include <stddef.h>

typedef struct edge {
    size_t       dest;     /* index of destination vertex */
    double       weight;
    struct edge *next;     /* linked list of edges from same source */
} edge_t;

typedef struct vertex {
    char    *label;        /* optional human-readable name */
    edge_t  *edges;        /* head of edge list */
} vertex_t;

typedef struct graph {
    vertex_t *vertices;
    size_t    n_vertices;
    size_t    n_edges;
} graph_t;

typedef void (*vertex_fn)(size_t idx, const char *label, void *ctx);

graph_t *graph_create(size_t n_vertices);
void     graph_set_label(graph_t *g, size_t idx, const char *label);
int      graph_add_edge(graph_t *g, size_t src, size_t dst, double weight);
int      graph_has_edge(graph_t *g, size_t src, size_t dst);
double   graph_edge_weight(graph_t *g, size_t src, size_t dst);
int      graph_remove_edge(graph_t *g, size_t src, size_t dst);
void     graph_print(const graph_t *g);
void     graph_destroy(graph_t *g);

/* Traversal stubs (full implementation in Phase 4) */
void     graph_bfs(graph_t *g, size_t start, vertex_fn fn, void *ctx);
void     graph_dfs(graph_t *g, size_t start, vertex_fn fn, void *ctx);

#endif
```

```c
/* graph.c */
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "graph.h"

graph_t *graph_create(size_t n_vertices) {
    graph_t *g = malloc(sizeof(graph_t));
    g->vertices = calloc(n_vertices, sizeof(vertex_t));
    g->n_vertices = n_vertices;
    g->n_edges = 0;
    return g;
}

void graph_set_label(graph_t *g, size_t idx, const char *label) {
    if (idx >= g->n_vertices) return;
    free(g->vertices[idx].label);
    g->vertices[idx].label = strdup(label);
}

int graph_add_edge(graph_t *g, size_t src, size_t dst, double weight) {
    if (src >= g->n_vertices || dst >= g->n_vertices)
        return -1;

    /* Check for duplicate */
    edge_t *cur = g->vertices[src].edges;
    while (cur) {
        if (cur->dest == dst) {
            cur->weight = weight;  /* update weight */
            return 0;
        }
        cur = cur->next;
    }

    /* Insert at head of edge list */
    edge_t *e = malloc(sizeof(edge_t));
    e->dest   = dst;
    e->weight = weight;
    e->next   = g->vertices[src].edges;
    g->vertices[src].edges = e;
    g->n_edges++;
    return 0;
}

int graph_has_edge(graph_t *g, size_t src, size_t dst) {
    if (src >= g->n_vertices) return 0;
    edge_t *cur = g->vertices[src].edges;
    while (cur) {
        if (cur->dest == dst) return 1;
        cur = cur->next;
    }
    return 0;
}

double graph_edge_weight(graph_t *g, size_t src, size_t dst) {
    if (src >= g->n_vertices) return -1.0;
    edge_t *cur = g->vertices[src].edges;
    while (cur) {
        if (cur->dest == dst) return cur->weight;
        cur = cur->next;
    }
    return -1.0;  /* no edge */
}

int graph_remove_edge(graph_t *g, size_t src, size_t dst) {
    if (src >= g->n_vertices) return -1;

    edge_t *cur  = g->vertices[src].edges;
    edge_t *prev = NULL;

    while (cur) {
        if (cur->dest == dst) {
            if (prev)
                prev->next = cur->next;
            else
                g->vertices[src].edges = cur->next;
            free(cur);
            g->n_edges--;
            return 0;
        }
        prev = cur;
        cur  = cur->next;
    }
    return -1;
}

void graph_print(const graph_t *g) {
    for (size_t i = 0; i < g->n_vertices; i++) {
        const char *label = g->vertices[i].label;
        printf("[%zu%s%s]", i, label ? " " : "", label ? label : "");

        edge_t *e = g->vertices[i].edges;
        if (e) printf(" ->");
        while (e) {
            const char *dlabel = g->vertices[e->dest].label;
            printf(" (%zu%s%s, w=%.1f)",
                   e->dest,
                   dlabel ? " " : "",
                   dlabel ? dlabel : "",
                   e->weight);
            e = e->next;
            if (e) printf(",");
        }
        printf("\n");
    }
    printf("Vertices: %zu, Edges: %zu\n", g->n_vertices, g->n_edges);
}

void graph_destroy(graph_t *g) {
    for (size_t i = 0; i < g->n_vertices; i++) {
        free(g->vertices[i].label);
        edge_t *e = g->vertices[i].edges;
        while (e) {
            edge_t *next = e->next;
            free(e);
            e = next;
        }
    }
    free(g->vertices);
    free(g);
}
```

### Traversals: BFS and DFS (Preview)

These are covered fully in Phase 4 (Algorithms, File 3). Here is the structure so you see how graph traversal uses the stacks and queues from File 3.

```c
/* graph_traversal.c - preview, uses queue.h and stack from file 3 */
#include <stdlib.h>
#include <string.h>
#include "graph.h"

/* BFS: uses a queue. Visits vertices level by level (nearest first). */
void graph_bfs(graph_t *g, size_t start, vertex_fn fn, void *ctx) {
    if (start >= g->n_vertices) return;

    int *visited = calloc(g->n_vertices, sizeof(int));
    size_t *queue = malloc(g->n_vertices * sizeof(size_t));
    size_t head = 0, tail = 0;

    visited[start] = 1;
    queue[tail++] = start;

    while (head < tail) {
        size_t v = queue[head++];
        fn(v, g->vertices[v].label, ctx);

        edge_t *e = g->vertices[v].edges;
        while (e) {
            if (!visited[e->dest]) {
                visited[e->dest] = 1;
                queue[tail++] = e->dest;
            }
            e = e->next;
        }
    }

    free(visited);
    free(queue);
}

/* DFS: uses a stack. Explores as deep as possible before backtracking. */
void graph_dfs(graph_t *g, size_t start, vertex_fn fn, void *ctx) {
    if (start >= g->n_vertices) return;

    int *visited = calloc(g->n_vertices, sizeof(int));
    size_t *stack = malloc(g->n_vertices * sizeof(size_t));
    size_t top = 0;

    stack[top++] = start;

    while (top > 0) {
        size_t v = stack[--top];
        if (visited[v]) continue;
        visited[v] = 1;
        fn(v, g->vertices[v].label, ctx);

        edge_t *e = g->vertices[v].edges;
        while (e) {
            if (!visited[e->dest])
                stack[top++] = e->dest;
            e = e->next;
        }
    }

    free(visited);
    free(stack);
}
```

Notice: BFS uses a queue (FIFO) --- it processes vertices in order of their distance from the start. DFS uses a stack (LIFO) --- it dives deep before backtracking. The only structural difference between BFS and DFS is the container.

### Using It

```c
/* graph_demo.c */
#include <stdio.h>
#include "graph.h"

void print_visit(size_t idx, const char *label, void *ctx) {
    (void)ctx;
    printf("  %s(%zu)", label ? label : "?", idx);
}

int main(void) {
    /*
     * Build this graph:
     *
     *     A --4--> B --3--> D
     *     |        ^        ^
     *     2        1        5
     *     |        |        |
     *     v        |        |
     *     C -------+--------+
     */
    graph_t *g = graph_create(4);
    graph_set_label(g, 0, "A");
    graph_set_label(g, 1, "B");
    graph_set_label(g, 2, "C");
    graph_set_label(g, 3, "D");

    graph_add_edge(g, 0, 1, 4.0);   /* A→B weight 4 */
    graph_add_edge(g, 0, 2, 2.0);   /* A→C weight 2 */
    graph_add_edge(g, 1, 3, 3.0);   /* B→D weight 3 */
    graph_add_edge(g, 2, 1, 1.0);   /* C→B weight 1 */
    graph_add_edge(g, 2, 3, 5.0);   /* C→D weight 5 */

    printf("Graph structure:\n");
    graph_print(g);

    printf("\nBFS from A:");
    graph_bfs(g, 0, print_visit, NULL);
    printf("\n");

    printf("DFS from A:");
    graph_dfs(g, 0, print_visit, NULL);
    printf("\n");

    /* Edge operations */
    printf("\nA→B exists: %s (weight %.1f)\n",
           graph_has_edge(g, 0, 1) ? "yes" : "no",
           graph_edge_weight(g, 0, 1));

    graph_remove_edge(g, 0, 1);
    printf("After removing A→B:\n");
    graph_print(g);

    graph_destroy(g);
    return 0;
}
```

## Common Pitfalls

**Cycles**: unlike trees, graphs can have cycles. A naive recursive traversal without a `visited` array will loop forever. Always track visited vertices.

**Disconnected components**: BFS/DFS from a single start vertex only reaches vertices in the same connected component. To visit all vertices, iterate over all vertices and start a traversal from each unvisited one.

**Memory management with adjacency lists**: each edge is a separate allocation. Destroying the graph requires iterating every vertex's edge list and freeing every edge node. Missing one is a leak.

**Directed vs undirected confusion**: for an undirected graph using adjacency lists, every edge must be added twice (u→v and v→u). Adding only one direction creates a directed graph that looks undirected in diagrams.

**Weight sentinel values**: when using 0 to mean "no edge" in an adjacency matrix, you cannot represent edges with weight 0. Use `INT_MAX` or `-1` as the sentinel instead.

## Complexity

| Operation              | Adjacency List | Adjacency Matrix |
|------------------------|---------------|-----------------|
| Space                  | O(V + E)      | O(V^2)          |
| Add edge               | O(1)          | O(1)            |
| Remove edge            | O(degree)     | O(1)            |
| Check edge exists      | O(degree)     | O(1)            |
| Iterate vertex's edges | O(degree)     | O(V)            |
| BFS/DFS                | O(V + E)      | O(V^2)          |

For sparse graphs (E << V^2), adjacency lists win on space and traversal. For dense graphs (E ~ V^2), the matrix is simpler and the space difference vanishes.

## What Comes Next

Phase 4 (Algorithms) covers graph algorithms in depth: BFS, DFS, Dijkstra's shortest path, topological sort. All of them operate on this same graph structure. The priority queue from File 6 drives Dijkstra's. The stack and queue from File 3 drive DFS and BFS. Everything in this phase connects.

---

**You should now be able to:**

- [ ] Explain the difference between directed, undirected, weighted, and unweighted graphs
- [ ] Implement a weighted directed graph using adjacency lists in C
- [ ] Add, remove, and query edges with their weights
- [ ] Print and destroy a graph with proper memory management
- [ ] Explain the tradeoffs between adjacency matrix and adjacency list representations
- [ ] State when to use each representation (dense vs sparse)
- [ ] Implement basic BFS (with queue) and DFS (with stack) traversals
- [ ] Identify the common graph pitfalls: cycles, disconnected components, directed vs undirected
