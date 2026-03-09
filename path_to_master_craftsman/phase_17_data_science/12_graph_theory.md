# Graph Theory

## What's Actually Happening

A graph is nodes connected by edges. Networks, dependency trees, call graphs, social connections, infrastructure maps --- all are graphs. Graph algorithms extract structure from relationships. In security: mapping attack paths, analyzing communication networks, detecting botnet clusters, understanding code dependencies.

```python
import numpy as np
import networkx as nx
```

## Graph Types (12.1a-d)

### Undirected Graph (12.1a)

Edges have no direction. If A connects to B, B connects to A. Example: mutual communication, physical links.

```python
G = nx.Graph()
G.add_edges_from([(0, 1), (1, 2), (2, 3), (3, 0), (0, 2)])
print(f"Nodes: {G.number_of_nodes()}, Edges: {G.number_of_edges()}")
```

### Directed Graph (12.1b)

Edges have direction. A → B does not imply B → A. Example: network flows, function calls, dependencies.

```python
D = nx.DiGraph()
D.add_edges_from([(0, 1), (1, 2), (2, 0), (1, 3)])
print(f"In-degree of 1: {D.in_degree(1)}, Out-degree: {D.out_degree(1)}")
```

### Multigraph (12.1c)

Multiple edges between the same pair of nodes. Example: multiple communication channels between two hosts.

```python
M = nx.MultiGraph()
M.add_edge(0, 1, protocol='TCP')
M.add_edge(0, 1, protocol='UDP')
M.add_edge(0, 1, protocol='ICMP')
print(f"Edges between 0-1: {M.number_of_edges(0, 1)}")  # 3
```

### Hypergraph (12.1d)

An edge connects any number of nodes (not just two). Example: a shared resource accessed by multiple processes. No native networkx support --- use the `hypernetx` library or represent as bipartite graph.

```python
# Represent hyperedge as a set of nodes
hyperedges = [
    {0, 1, 2},    # edge connecting nodes 0, 1, 2
    {2, 3, 4},    # edge connecting nodes 2, 3, 4
    {0, 4}
]
# Convert to bipartite: one node type for vertices, one for hyperedges
B = nx.Graph()
for i, he in enumerate(hyperedges):
    he_node = f'e{i}'
    for v in he:
        B.add_edge(v, he_node)
```

## Representations (12.2a-e)

### Adjacency Matrix (12.2a)

N x N matrix where entry (i, j) = 1 if edge exists (or edge weight). Symmetric for undirected graphs.

```python
G = nx.karate_club_graph()
A = nx.adjacency_matrix(G).toarray()  # sparse → dense
print(f"Shape: {A.shape}")             # (34, 34)
print(f"Edge (0,1): {A[0, 1]}")       # 1 (connected)
```

### Adjacency List (12.2b)

Each node stores a list of its neighbors. Memory efficient for sparse graphs.

```python
adj_list = {node: list(G.neighbors(node)) for node in G.nodes()}
# {0: [1, 2, 3, ...], 1: [0, 2, 3, ...], ...}
```

### Incidence Matrix (12.2c)

N x E matrix where entry (i, j) = 1 if node i is in edge j. For directed graphs: +1 for tail, -1 for head.

```python
I = nx.incidence_matrix(G).toarray()
print(f"Shape: {I.shape}")  # (n_nodes, n_edges)
```

### Sparse vs Dense (12.2d)

Real-world graphs are almost always sparse: E << N^2. A social network with 1M users has billions of possible edges but only millions of actual edges. Use sparse representations (adjacency list, scipy sparse matrix).

```python
from scipy.sparse import csr_matrix

A_sparse = nx.adjacency_matrix(G)  # returns scipy sparse matrix
print(f"Density: {A_sparse.nnz / (A_sparse.shape[0]**2):.4f}")
# Karate club: ~0.14 density. Most real graphs: <0.01.
```

### Node/Edge Attributes (12.2e)

```python
G = nx.Graph()
G.add_node(0, ip='192.168.1.1', role='server')
G.add_node(1, ip='192.168.1.2', role='client')
G.add_edge(0, 1, weight=100, protocol='TCP')
print(G.nodes[0])         # {'ip': '192.168.1.1', 'role': 'server'}
print(G.edges[0, 1])      # {'weight': 100, 'protocol': 'TCP'}
```

## Centrality Measures (12.3a-c)

Centrality answers: which nodes are most important?

### Degree Centrality (12.3a)

Number of connections normalized by maximum possible. Simple but effective. High degree = hub.

```python
G = nx.karate_club_graph()
deg = nx.degree_centrality(G)
top_nodes = sorted(deg, key=deg.get, reverse=True)[:5]
for n in top_nodes:
    print(f"Node {n}: degree centrality = {deg[n]:.3f}")
```

### Eigenvalue Centrality (12.3b)

A node is important if it connects to other important nodes. The dominant eigenvector of the adjacency matrix. Google's PageRank is a variant.

```python
eigen = nx.eigenvector_centrality(G, max_iter=1000)
top_eigen = sorted(eigen, key=eigen.get, reverse=True)[:5]
for n in top_eigen:
    print(f"Node {n}: eigenvector centrality = {eigen[n]:.3f}")
```

### Betweenness Centrality (12.3c)

Fraction of shortest paths between all pairs that pass through a node. High betweenness = bridge, gatekeeper, bottleneck.

```python
between = nx.betweenness_centrality(G)
top_between = sorted(between, key=between.get, reverse=True)[:5]
for n in top_between:
    print(f"Node {n}: betweenness centrality = {between[n]:.3f}")

# In network security: high-betweenness nodes are critical infrastructure.
# Compromising them gives maximum control over traffic flow.
```

## Graph Algorithms (12.4a-c)

### PageRank (12.4a)

Random surfer model: a random walker follows edges with probability d, jumps to a random node with probability (1-d). PageRank is the stationary distribution of this Markov chain.

```python
pr = nx.pagerank(G, alpha=0.85)
top_pr = sorted(pr, key=pr.get, reverse=True)[:5]
for n in top_pr:
    print(f"Node {n}: PageRank = {pr[n]:.4f}")

# From scratch: power iteration
def pagerank(A, alpha=0.85, max_iter=100, tol=1e-6):
    n = A.shape[0]
    # Normalize columns (transition matrix)
    col_sums = A.sum(axis=0)
    col_sums[col_sums == 0] = 1  # handle dangling nodes
    M = A / col_sums
    r = np.ones(n) / n

    for _ in range(max_iter):
        r_new = alpha * M @ r + (1 - alpha) / n
        if np.linalg.norm(r_new - r, 1) < tol:
            break
        r = r_new

    return r / r.sum()
```

### Graph Embeddings (12.4b)

Map nodes to low-dimensional vectors where graph structure is preserved. Similar nodes (close in graph) get similar embeddings.

```python
# Node2Vec: biased random walks + Word2Vec on walk sequences
# pip install node2vec
from node2vec import Node2Vec

n2v = Node2Vec(G, dimensions=64, walk_length=30, num_walks=200, quiet=True)
model = n2v.fit(window=10, min_count=1)

# Node embeddings
embedding_0 = model.wv[str(0)]   # 64-dim vector for node 0
similar = model.wv.most_similar(str(0))  # nodes most similar to 0

# Use embeddings as features for node classification, link prediction, etc.
```

Spectral embeddings: use eigenvectors of the graph Laplacian. Laplacian L = D - A where D is degree matrix. The smallest non-trivial eigenvectors capture community structure.

```python
# Spectral embedding
from sklearn.manifold import spectral_embedding

A_sparse = nx.adjacency_matrix(G)
embeddings = spectral_embedding(A_sparse, n_components=2)
# Each row is a 2D coordinate for a node. Clusters in this space = communities.
```

### Community Detection (12.4c)

Find groups of densely connected nodes with sparse connections between groups.

```python
# Greedy modularity optimization
from networkx.algorithms.community import greedy_modularity_communities

communities = list(greedy_modularity_communities(G))
print(f"Found {len(communities)} communities")
for i, comm in enumerate(communities):
    print(f"  Community {i}: {sorted(comm)}")

# Louvain method: fast, hierarchical
from networkx.algorithms.community import louvain_communities
communities_louvain = louvain_communities(G, seed=42)

# Modularity score: quality of partition. Range [-0.5, 1]. Higher = better.
from networkx.algorithms.community import modularity
Q = modularity(G, communities)
print(f"Modularity: {Q:.3f}")
```

## Implementation: Community Detection from Scratch (12.5a)

Label propagation: each node adopts the label most common among its neighbors. Fast, simple, no need to specify number of communities.

```python
def label_propagation(G):
    """Detect communities via label propagation."""
    # Initialize: each node is its own community
    labels = {node: node for node in G.nodes()}

    max_iter = 100
    for iteration in range(max_iter):
        changed = False
        nodes = list(G.nodes())
        np.random.shuffle(nodes)

        for node in nodes:
            if G.degree(node) == 0:
                continue

            # Count neighbor labels
            neighbor_labels = {}
            for neighbor in G.neighbors(node):
                lbl = labels[neighbor]
                neighbor_labels[lbl] = neighbor_labels.get(lbl, 0) + 1

            # Adopt the most common neighbor label
            max_count = max(neighbor_labels.values())
            candidates = [l for l, c in neighbor_labels.items() if c == max_count]
            new_label = np.random.choice(candidates)

            if labels[node] != new_label:
                labels[node] = new_label
                changed = True

        if not changed:
            break

    # Group nodes by label
    communities = {}
    for node, label in labels.items():
        communities.setdefault(label, set()).add(node)

    return list(communities.values())

# Test on karate club
G = nx.karate_club_graph()
comms = label_propagation(G)
print(f"Found {len(comms)} communities")
for i, c in enumerate(comms):
    print(f"  Community {i}: size={len(c)}, nodes={sorted(c)}")

# Compare with ground truth
ground_truth = [
    {n for n in G.nodes() if G.nodes[n]['club'] == 'Mr. Hi'},
    {n for n in G.nodes() if G.nodes[n]['club'] == 'Officer'}
]

# Evaluate with NMI
from sklearn.metrics import normalized_mutual_info_score
pred_labels = np.zeros(G.number_of_nodes(), dtype=int)
for i, comm in enumerate(comms):
    for node in comm:
        pred_labels[node] = i

true_labels = np.array([0 if G.nodes[n]['club'] == 'Mr. Hi' else 1 for n in G.nodes()])
nmi = normalized_mutual_info_score(true_labels, pred_labels)
print(f"NMI with ground truth: {nmi:.3f}")
```

Label propagation is O(E) per iteration and converges fast. It's non-deterministic (random tie-breaking) so results vary between runs. For deterministic results, use Louvain or spectral methods.

## When to Use What

- **Small, dense graphs** (<1000 nodes): any algorithm works. Use adjacency matrix.
- **Large, sparse graphs** (>10K nodes): adjacency list, sparse matrices. Louvain for communities.
- **Feature-rich nodes**: graph neural networks (GCN, GAT, GraphSAGE) learn node representations that incorporate both structure and features.
- **Dynamic graphs**: streaming community detection, temporal motifs, evolving centrality.

Graphs are the natural representation for any data with relationships. If your data has entities and connections, think graph first.
