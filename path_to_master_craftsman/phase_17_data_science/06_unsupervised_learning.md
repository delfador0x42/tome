# Unsupervised Learning

## What's Actually Happening

No labels. You have data X and want to find structure: groups, patterns, compressed representations. Unsupervised learning discovers what the data "wants to be organized as" without being told the answer.

In security: clustering network flows to find anomalous behavior, reducing dimensions to visualize threat landscapes, learning normal behavior profiles for anomaly detection.

## Clustering (2.10a, 2.11a, 2.12a)

### K-Means

Partition n points into k clusters by iterating: assign each point to nearest centroid, recompute centroids. Converges to a local minimum of within-cluster sum of squares.

```python
import numpy as np
from sklearn.cluster import KMeans
from sklearn.datasets import make_blobs
from sklearn.metrics import silhouette_score

X, y_true = make_blobs(n_samples=500, centers=4, cluster_std=1.0, random_state=42)

# Fit
km = KMeans(n_clusters=4, n_init=10, random_state=42)
labels = km.fit_predict(X)
centroids = km.cluster_centers_

# Evaluate: silhouette score [-1, 1]. Higher = tighter, more separated clusters.
print(f"Silhouette: {silhouette_score(X, labels):.3f}")
print(f"Inertia: {km.inertia_:.1f}")  # within-cluster sum of squares

# Elbow method: plot inertia vs k, look for the "elbow"
inertias = []
for k in range(2, 10):
    inertias.append(KMeans(n_clusters=k, n_init=10).fit(X).inertia_)
```

K-means assumes spherical, equally-sized clusters. It's fast (O(nkd) per iteration) but you must choose k. Sensitive to initialization --- use `n_init=10` to run multiple times. Does not handle non-convex shapes.

### From Scratch

```python
def kmeans(X, k, max_iter=100):
    # Random initialization
    idx = np.random.choice(len(X), k, replace=False)
    centroids = X[idx].copy()

    for _ in range(max_iter):
        # Assign each point to nearest centroid
        dists = np.linalg.norm(X[:, None] - centroids[None], axis=2)
        labels = np.argmin(dists, axis=1)

        # Recompute centroids
        new_centroids = np.array([X[labels == i].mean(axis=0) for i in range(k)])
        if np.allclose(centroids, new_centroids):
            break
        centroids = new_centroids

    return labels, centroids
```

### Agglomerative (Hierarchical) Clustering

Bottom-up: start with each point as its own cluster, merge the two closest clusters at each step. Produces a dendrogram. No need to specify k upfront --- cut the dendrogram at desired level.

```python
from sklearn.cluster import AgglomerativeClustering
from scipy.cluster.hierarchy import dendrogram, linkage

# Fit
agg = AgglomerativeClustering(n_clusters=4, linkage='ward')
labels = agg.fit_predict(X)

# Dendrogram: visualize the merge hierarchy
Z = linkage(X, method='ward')
# dendrogram(Z) --- call plt.show() after this
```

Linkage methods: `ward` (minimizes variance increase), `complete` (max distance), `average`, `single` (min distance). Ward works best for compact clusters. Single linkage handles elongated shapes but is noise-sensitive.

### Spectral Clustering

Build a similarity graph, then cluster using the eigenvectors of the graph Laplacian. Handles non-convex shapes that K-means cannot.

```python
from sklearn.cluster import SpectralClustering
from sklearn.datasets import make_moons

X_moons, _ = make_moons(n_samples=300, noise=0.05)
# K-means fails on crescents. Spectral nails it.
spec = SpectralClustering(n_clusters=2, affinity='nearest_neighbors', n_neighbors=10)
labels = spec.fit_predict(X_moons)
```

### Gaussian Mixture Models (GMM)

Soft clustering: each point has a probability of belonging to each cluster. Each cluster is a Gaussian with its own mean and covariance. Fit via Expectation-Maximization.

```python
from sklearn.mixture import GaussianMixture

gmm = GaussianMixture(n_components=4, covariance_type='full', random_state=42)
gmm.fit(X)
labels = gmm.predict(X)
probs = gmm.predict_proba(X)    # soft assignments
log_likelihood = gmm.score(X)   # average log-likelihood

# Model selection: BIC or AIC (lower is better)
bics = []
for k in range(2, 10):
    gm = GaussianMixture(n_components=k).fit(X)
    bics.append(gm.bic(X))
best_k = np.argmin(bics) + 2
```

GMM is K-means generalized: K-means is GMM with spherical, equal-variance clusters and hard assignments. GMM handles elliptical clusters of different sizes and gives calibrated probabilities.

## Generative Models (2.10b, 2.11b, 2.12b)

Generative models learn the data distribution P(X) and can sample new data points. GMM is a simple generative model. More powerful ones:

```python
# Sample new points from fitted GMM
X_new, _ = gmm.sample(100)  # 100 synthetic data points

# Kernel Density Estimation: non-parametric generative model
from sklearn.neighbors import KernelDensity
kde = KernelDensity(kernel='gaussian', bandwidth=0.5)
kde.fit(X)
X_sampled = kde.sample(100)

# Evaluate: log-likelihood of held-out data
log_dens = kde.score_samples(X_test)
```

Generative models answer: "is this data point normal?" Low probability under the model = anomaly. This is the foundation of anomaly detection.

## Representation Learning (2.10c, 2.11c, 2.12c)

Learn a new representation (embedding) of the data that captures essential structure in fewer dimensions.

```python
# t-SNE: nonlinear dimensionality reduction for visualization
from sklearn.manifold import TSNE

tsne = TSNE(n_components=2, perplexity=30, random_state=42)
X_2d = tsne.fit_transform(X)
# Good for visualization only. Not stable across runs.
# Do NOT use t-SNE coordinates as features for downstream ML.

# UMAP: faster, preserves more global structure
# pip install umap-learn
import umap
reducer = umap.UMAP(n_components=2, n_neighbors=15, min_dist=0.1)
X_umap = reducer.fit_transform(X)
```

### Autoencoders (preview --- detailed in deep learning)

Neural network that compresses input to a bottleneck then reconstructs it. The bottleneck IS the learned representation.

```python
import torch
import torch.nn as nn

class Autoencoder(nn.Module):
    def __init__(self, input_dim, latent_dim):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(input_dim, 64), nn.ReLU(),
            nn.Linear(64, latent_dim)
        )
        self.decoder = nn.Sequential(
            nn.Linear(latent_dim, 64), nn.ReLU(),
            nn.Linear(64, input_dim)
        )

    def forward(self, x):
        z = self.encoder(x)
        return self.decoder(z), z
```

## Feature Selection and Transformation (2.10d, 2.11d, 2.12d)

Unsupervised feature selection: find the most informative features without labels.

```python
# Variance threshold: remove low-variance features (near-constant)
from sklearn.feature_selection import VarianceThreshold
sel = VarianceThreshold(threshold=0.01)
X_selected = sel.fit_transform(X)

# Correlation-based: remove highly correlated features (redundant)
import pandas as pd
corr_matrix = pd.DataFrame(X).corr().abs()
upper = corr_matrix.where(np.triu(np.ones(corr_matrix.shape), k=1).astype(bool))
to_drop = [col for col in upper.columns if any(upper[col] > 0.95)]

# Mutual information: unsupervised feature ranking
from sklearn.feature_selection import mutual_info_classif
# When you DO have labels, rank features by MI with target
mi = mutual_info_classif(X, y)
top_features = np.argsort(mi)[::-1][:10]
```

## Evaluation Without Labels

The fundamental challenge: no ground truth. Methods:

```python
# Silhouette score: [-1, 1]. Cohesion vs separation.
from sklearn.metrics import silhouette_score, calinski_harabasz_score
print(f"Silhouette: {silhouette_score(X, labels):.3f}")

# Calinski-Harabasz: ratio of between-cluster to within-cluster variance. Higher = better.
print(f"CH index: {calinski_harabasz_score(X, labels):.1f}")

# Davies-Bouldin: average similarity between clusters. Lower = better.
from sklearn.metrics import davies_bouldin_score
print(f"DB index: {davies_bouldin_score(X, labels):.3f}")

# When you DO have ground truth (for evaluation only):
from sklearn.metrics import adjusted_rand_score, normalized_mutual_info_score
print(f"ARI: {adjusted_rand_score(y_true, labels):.3f}")
print(f"NMI: {normalized_mutual_info_score(y_true, labels):.3f}")
```

The best evaluation is domain-specific: do the clusters correspond to meaningful groups? Does the representation improve downstream task performance? Does the generative model produce realistic samples? Numbers are guides, but human judgment decides.
