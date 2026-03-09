# Visualization

## What's Actually Happening

A plot is a compressed representation of data that exploits human visual cortex. Your eyes detect patterns --- clusters, trends, outliers, distributions --- faster than any summary statistic. The right visualization reveals structure. The wrong one hides it.

Matplotlib is the low-level engine. Seaborn is the statistical layer on top. Know both.

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
```

## Scatter Plots (3.1a, 3.2a)

Two continuous variables, one point per observation. Reveals correlation, clusters, and outliers.

```python
np.random.seed(42)
x = np.random.normal(0, 1, 200)
y = 0.8 * x + np.random.normal(0, 0.5, 200)
labels = (x + y > 1).astype(int)

# Matplotlib
fig, ax = plt.subplots(figsize=(8, 6))
ax.scatter(x[labels==0], y[labels==0], alpha=0.6, label='Class 0', s=20)
ax.scatter(x[labels==1], y[labels==1], alpha=0.6, label='Class 1', s=20)
ax.set_xlabel('Feature 1')
ax.set_ylabel('Feature 2')
ax.legend()
plt.tight_layout()
plt.savefig('scatter.png', dpi=150)

# Seaborn: adds regression line automatically
sns.lmplot(x='f1', y='f2', hue='label',
           data=pd.DataFrame({'f1': x, 'f2': y, 'label': labels}),
           height=6, scatter_kws={'alpha': 0.5, 's': 20})
```

Use scatter when you want to see relationships between two continuous variables. Color/size/shape can encode additional dimensions.

## Line Plots (3.1b, 3.2b)

Ordered data --- usually time series.

```python
t = np.arange(0, 100)
signal = np.sin(t * 0.1) + 0.3 * np.random.randn(100)

fig, ax = plt.subplots(figsize=(10, 4))
ax.plot(t, signal, linewidth=0.8, color='steelblue')

# Moving average overlay
window = 10
ma = np.convolve(signal, np.ones(window)/window, mode='valid')
ax.plot(t[window-1:], ma, linewidth=2, color='red', label=f'{window}-pt MA')
ax.set_xlabel('Time')
ax.set_ylabel('Value')
ax.legend()
```

## Box / Whisker Plots (3.1c, 3.2c)

Visualize distribution: median, quartiles, whiskers (1.5*IQR), and outliers.

```python
data = [np.random.normal(mu, 2, 100) for mu in [10, 12, 15, 11]]

fig, ax = plt.subplots(figsize=(8, 5))
ax.boxplot(data, labels=['A', 'B', 'C', 'D'])
ax.set_ylabel('Value')

# Seaborn version with raw points
df = pd.DataFrame({
    'group': np.repeat(['A','B','C','D'], 100),
    'value': np.concatenate(data)
})
sns.boxplot(x='group', y='value', data=df)
sns.stripplot(x='group', y='value', data=df, size=2, alpha=0.3, color='black')
```

Box plots compress an entire distribution into five numbers. Compare distributions across categories at a glance. Add strip/swarm plot for sample size visibility.

## Histograms (3.1d, 3.2d)

Show the shape of a single variable's distribution.

```python
data = np.concatenate([np.random.normal(5, 1, 500),
                       np.random.normal(10, 2, 300)])

fig, axes = plt.subplots(1, 2, figsize=(12, 4))

# Histogram: counts per bin
axes[0].hist(data, bins=50, edgecolor='black', alpha=0.7)
axes[0].set_title('Histogram')

# KDE: smoothed density estimate
sns.kdeplot(data, ax=axes[1], fill=True)
axes[1].set_title('KDE')
```

Bin width matters. Too few bins: you lose structure. Too many: you see noise. Use `bins='auto'` or Sturges'/Freedman-Diaconis rules.

## Bar Plots (3.1e, 3.2e)

Categorical data. Heights represent counts or aggregated values.

```python
categories = ['TCP', 'UDP', 'ICMP', 'DNS', 'HTTP']
counts = [4500, 2100, 800, 3200, 5100]

fig, ax = plt.subplots(figsize=(8, 5))
ax.bar(categories, counts, color='steelblue', edgecolor='black')
ax.set_ylabel('Count')

# Horizontal bar for long labels
ax.barh(categories, counts)

# Seaborn: automatic counting from raw data
sns.countplot(x='protocol', data=df, order=df['protocol'].value_counts().index)
```

## Contour / Heatmaps (3.1f, 3.2f)

Visualize 2D density or matrix data.

```python
# 2D density contour
x = np.random.multivariate_normal([0, 0], [[1, 0.5], [0.5, 1]], 1000)
fig, axes = plt.subplots(1, 2, figsize=(12, 5))

# Contour plot
sns.kdeplot(x=x[:,0], y=x[:,1], ax=axes[0], levels=10, fill=True, cmap='viridis')
axes[0].set_title('2D KDE Contour')

# Heatmap: correlation matrix
corr = pd.DataFrame(np.random.randn(100, 6), columns=list('ABCDEF')).corr()
sns.heatmap(corr, annot=True, fmt='.2f', cmap='coolwarm',
            center=0, ax=axes[1], square=True)
axes[1].set_title('Correlation Heatmap')
```

## Faceted Plots (3.1g, 3.2g)

Same plot repeated for subsets of data. Compare patterns across categories.

```python
df = pd.DataFrame({
    'value': np.random.randn(600),
    'group': np.repeat(['A', 'B', 'C'], 200),
    'type': np.tile(['X', 'Y'], 300)
})

g = sns.FacetGrid(df, col='group', row='type', height=3, aspect=1.2)
g.map(plt.hist, 'value', bins=20, edgecolor='black', alpha=0.7)

# Or use catplot / relplot for integrated faceting
sns.catplot(x='group', y='value', hue='type', kind='box', data=df)
```

## Correlation (3.3-3.4)

```python
# Pearson: linear correlation [-1, 1]
# Spearman: monotonic relationship (rank-based)
# Kendall: concordance of pairs

df_num = df.select_dtypes(include='number')
pearson = df_num.corr(method='pearson')
spearman = df_num.corr(method='spearman')

# Pair plot: scatter matrix of all feature pairs
sns.pairplot(df_num, diag_kind='kde', plot_kws={'alpha': 0.3, 's': 10})
```

Correlation does not imply causation. Two variables can be highly correlated because they share a common cause, or by pure coincidence in small samples. Always think about the causal mechanism.

## Measures of Centrality (3.5-3.6)

Visualize where the data centers and how it spreads.

```python
data = np.random.gamma(2, 3, 1000)

fig, ax = plt.subplots(figsize=(8, 4))
ax.hist(data, bins=40, density=True, alpha=0.6, edgecolor='black')

# Overlay central tendency markers
ax.axvline(np.mean(data), color='red', linestyle='-', linewidth=2, label='Mean')
ax.axvline(np.median(data), color='blue', linestyle='--', linewidth=2, label='Median')
from scipy.stats import mode as sp_mode
mode_val = sp_mode(np.round(data, 0), keepdims=True).mode[0]
ax.axvline(mode_val, color='green', linestyle=':', linewidth=2, label='Mode')
ax.legend()
# Right-skewed: mean > median > mode. This pattern tells you the skew direction.
```

## Network Visualization (3.7)

```python
import networkx as nx

# Build a graph
G = nx.karate_club_graph()

fig, ax = plt.subplots(figsize=(10, 8))
pos = nx.spring_layout(G, seed=42)

# Node size by degree centrality
centrality = nx.degree_centrality(G)
node_sizes = [centrality[n] * 3000 for n in G.nodes()]

# Color by community
from networkx.algorithms.community import greedy_modularity_communities
communities = list(greedy_modularity_communities(G))
color_map = {}
for i, comm in enumerate(communities):
    for node in comm:
        color_map[node] = i
colors = [color_map[n] for n in G.nodes()]

nx.draw(G, pos, ax=ax, node_size=node_sizes, node_color=colors,
        cmap=plt.cm.Set2, with_labels=True, font_size=8,
        edge_color='gray', alpha=0.8, width=0.5)
```

Network visualization works for small graphs (under ~500 nodes). Beyond that, use aggregated views: degree distributions, community-level graphs, or adjacency matrix heatmaps.

## Design Principles

1. **One message per plot.** If you need to squint, simplify.
2. **Label everything.** Axes, units, title, legend. Unlabeled plots are useless.
3. **Color is a dimension.** Use it intentionally. Colorblind-safe palettes: `viridis`, `cividis`.
4. **Aspect ratio matters.** Wide for time series, square for scatter/heatmap.
5. **Show the data.** Don't just show summaries. Add jitter, strip plots, raw points when feasible.
6. **Avoid 3D.** Almost always worse than 2D alternatives. Use color or facets for the third dimension.
