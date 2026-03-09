---
title: Machine Learning
description: Supervised, unsupervised, and reinforcement learning — algorithms, optimization, and evaluation.
sidebar:
  order: 2
---

Machine learning is function approximation. You have inputs X and outputs y. You want a function f such that f(X) ≈ y. The choice of f, how you train it, and how you evaluate it — that's this entire page.

## The Three Types of Learning

**Supervised**: you have labeled data (input-output pairs). The model learns the mapping. Classification (discrete output) or regression (continuous output).

**Unsupervised**: you have only inputs. The model finds structure — clusters, patterns, compressed representations. No "right answer" to check against.

**Reinforcement**: an agent takes actions in an environment, receives rewards. Learns a policy (state → action) that maximizes cumulative reward over time.

## Supervised Learning

For each algorithm: what it does, how it works, when to use it.

### Linear Regression

Fit a line (or hyperplane) to data. Minimize the sum of squared errors between predictions and true values.

$$\hat{y} = w^T x + b$$

$$\text{Loss} = \sum_{i=1}^{n} (y_i - \hat{y}_i)^2$$

**Intuition**: find the line where the total squared distance from all points to the line is minimized. Closed-form solution exists (normal equation), but gradient descent is used for large datasets.

```python
from sklearn.linear_model import LinearRegression
import numpy as np

X = np.array([[1], [2], [3], [4], [5]])
y = np.array([2.1, 4.0, 5.8, 8.1, 9.9])

model = LinearRegression()
model.fit(X, y)
print(f"y = {model.coef_[0]:.2f}x + {model.intercept_:.2f}")
# Approximately y = 2x + 0
```

**When to use**: linear relationship, interpretable model needed, baseline.
**Limitation**: can only model linear relationships.

### Logistic Regression

Despite the name, it's classification. Take linear output, squash through sigmoid function to get probability in [0, 1].

$$P(y=1|x) = \sigma(w^T x + b) = \frac{1}{1 + e^{-(w^T x + b)}}$$

**Intuition**: the sigmoid converts any real number to a probability. The decision boundary is where P = 0.5, which is a line (or hyperplane) in feature space.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split

X, y = load_breast_cancer(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2)

model = LogisticRegression(max_iter=10000)
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")
```

**When to use**: binary classification, need probabilities, need interpretability (coefficients = feature importance).

### K-Nearest Neighbors (KNN)

No training phase. Store all data. To predict: find the K closest data points, take majority vote (classification) or average (regression).

**Intuition**: "you are the average of your K closest friends." Simple, powerful, but scales poorly — prediction requires scanning all training data.

```python
from sklearn.neighbors import KNeighborsClassifier

model = KNeighborsClassifier(n_neighbors=5)
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")
```

**When to use**: small datasets, non-linear boundaries, as a baseline.
**Limitations**: slow at prediction time O(n), sensitive to feature scale (normalize first), curse of dimensionality kills it in high dimensions.

:::tip
Always normalize features before KNN. A feature measured in thousands will dominate one measured in decimals, regardless of actual importance.
:::

### Decision Trees

Build a tree of if-then rules. At each node, split on the feature and threshold that best separates the data. "Best" = maximizes information gain (reduction in entropy) or Gini impurity.

```
            [petal_length < 2.5?]
            /                    \
        Setosa            [petal_width < 1.75?]
                          /                   \
                    Versicolor            Virginica
```

```python
from sklearn.tree import DecisionTreeClassifier, export_text

model = DecisionTreeClassifier(max_depth=3)
model.fit(X_train, y_train)
print(export_text(model, feature_names=list(feature_names)))
```

**When to use**: need interpretability, non-linear relationships, mixed feature types.
**Limitation**: overfit aggressively without pruning (max_depth, min_samples_leaf). High variance — small data changes can produce completely different trees.

### Random Forests

Ensemble of decision trees. Each tree trained on a random subset of data (bagging) AND a random subset of features. Final prediction: majority vote across all trees.

**Intuition**: one tree is noisy and overfits. Average many noisy trees → cancels out the noise. Variance drops, bias stays roughly the same.

```python
from sklearn.ensemble import RandomForestClassifier

model = RandomForestClassifier(n_estimators=100, max_depth=10)
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")

# Feature importance
importances = model.feature_importances_
for name, imp in sorted(zip(feature_names, importances),
                         key=lambda x: -x[1])[:5]:
    print(f"  {name}: {imp:.3f}")
```

**When to use**: almost always a strong baseline. Works out of the box. Handles non-linearity, mixed types, missing values (some implementations). Gives feature importance for free.

### Support Vector Machines (SVM)

Find the hyperplane that maximizes the margin — the distance between the decision boundary and the nearest data points (support vectors).

**Intuition**: instead of just finding ANY separating line, find the one with the widest "street" between classes. Wider margin = more confident = better generalization.

**Kernel trick**: data not linearly separable? Map to higher dimensions where it IS separable. The kernel trick does this implicitly (never actually computes the high-dimensional coordinates). Common kernels: RBF (Gaussian), polynomial.

```python
from sklearn.svm import SVC

# Linear SVM
model = SVC(kernel='linear')
model.fit(X_train, y_train)

# RBF kernel for non-linear boundaries
model = SVC(kernel='rbf', C=1.0, gamma='scale')
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")
```

**When to use**: high-dimensional data, clear margin of separation, text classification.
**Limitation**: slow on large datasets O(n² to n³), hard to interpret.

### Naive Bayes

Apply Bayes' rule assuming features are conditionally independent given the class. "Naive" because this assumption is almost always wrong — but it works surprisingly well.

$$P(y|x_1,...,x_n) \propto P(y) \prod_{i=1}^{n} P(x_i|y)$$

**Intuition**: to classify an email as spam, compute P(spam | these words) ∝ P(spam) × P(word₁|spam) × P(word₂|spam) × ... The independence assumption makes this tractable.

```python
from sklearn.naive_bayes import GaussianNB

model = GaussianNB()
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")
```

**When to use**: text classification, small datasets, need fast training, many features. Good baseline for NLP.

### Neural Networks

Layers of connected nodes. Each connection has a weight. Input flows forward through layers, each applying: output = activation(weights · input + bias). Learn by adjusting weights via backpropagation.

```python
from sklearn.neural_network import MLPClassifier

model = MLPClassifier(hidden_layer_sizes=(64, 32), max_iter=500,
                       activation='relu', solver='adam')
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")
```

**Universal approximation theorem**: a neural network with one hidden layer can approximate ANY continuous function, given enough neurons. But deeper networks learn hierarchical features more efficiently.

Covered in depth in [Deep Learning and NLP](/data-science/deep-learning-and-nlp/).

### Ensembles

Combine multiple models. Almost always better than any single model.

**Bagging** (Bootstrap AGGregating): train models on random subsets of data IN PARALLEL. Average predictions. Reduces variance. Random Forest is bagging with decision trees.

**Boosting**: train models SEQUENTIALLY. Each model focuses on the errors of the previous one. Reduces bias. AdaBoost, Gradient Boosting, XGBoost, LightGBM.

```python
from sklearn.ensemble import GradientBoostingClassifier, AdaBoostClassifier

# Gradient Boosting — usually the strongest off-the-shelf model
model = GradientBoostingClassifier(n_estimators=100, learning_rate=0.1,
                                    max_depth=3)
model.fit(X_train, y_train)
print(f"Accuracy: {model.score(X_test, y_test):.3f}")
```

**Stacking**: train several base models, then train a meta-model on their predictions. First layer: logistic regression, random forest, SVM. Second layer: logistic regression that learns how to combine them.

:::note
In Kaggle competitions, gradient boosting (XGBoost, LightGBM) wins most tabular data competitions. For tabular data, try these before neural networks.
:::

### Bayesian Inference for ML

Instead of finding a single best parameter (MLE), maintain a distribution over parameters. Predictions integrate over all plausible parameter values, weighted by how likely each is given the data.

Advantage: natural uncertainty quantification. The model tells you not just the prediction but how confident it is. Computationally expensive — typically use approximations (variational inference, MCMC).

## Unsupervised Learning

No labels. Find structure.

### K-Means Clustering

Partition data into K clusters by minimizing within-cluster sum of squared distances.

Algorithm:
1. Initialize K centroids (randomly or with k-means++)
2. Assign each point to nearest centroid
3. Move centroids to mean of assigned points
4. Repeat 2-3 until convergence

```python
from sklearn.cluster import KMeans
import matplotlib.pyplot as plt

# Choose K with elbow method
inertias = []
for k in range(1, 11):
    km = KMeans(n_clusters=k, n_init=10)
    km.fit(X)
    inertias.append(km.inertia_)

plt.plot(range(1, 11), inertias, 'o-')
plt.xlabel('K')
plt.ylabel('Inertia')
plt.title('Elbow Method')
plt.show()

# Fit with chosen K
kmeans = KMeans(n_clusters=3, n_init=10)
labels = kmeans.fit_predict(X)
```

**Limitation**: assumes spherical clusters, must specify K, sensitive to initialization.

### Agglomerative Clustering

Bottom-up. Start with each point as its own cluster. Repeatedly merge the two closest clusters. Stop at K clusters.

**Intuition**: build a hierarchy (dendrogram). Cut at desired level to get clusters. No need to specify K upfront — cut the dendrogram wherever it makes sense.

```python
from sklearn.cluster import AgglomerativeClustering
from scipy.cluster.hierarchy import dendrogram, linkage

# Dendrogram to visualize hierarchy
Z = linkage(X, method='ward')
dendrogram(Z)
plt.show()

model = AgglomerativeClustering(n_clusters=3)
labels = model.fit_predict(X)
```

### Spectral Clustering

Build a similarity graph. Compute eigenvalues of the graph Laplacian. Cluster in eigenspace. Good for non-convex clusters (e.g., concentric circles) where K-means fails.

```python
from sklearn.cluster import SpectralClustering

model = SpectralClustering(n_clusters=3, affinity='rbf')
labels = model.fit_predict(X)
```

### Gaussian Mixture Models (GMM)

Model data as a mixture of K Gaussians. Each point has a probability of belonging to each cluster (soft assignment, unlike K-means which is hard assignment).

```python
from sklearn.mixture import GaussianMixture

gmm = GaussianMixture(n_components=3, covariance_type='full')
gmm.fit(X)
labels = gmm.predict(X)
probabilities = gmm.predict_proba(X)  # soft assignment
```

**Intuition**: K-means says "this point belongs to cluster 2." GMM says "this point is 80% cluster 2, 15% cluster 1, 5% cluster 3."

### Feature Selection

Not all features help. Some are noise, some are redundant.

```python
from sklearn.feature_selection import mutual_info_classif, SelectKBest

# Mutual information: how much each feature tells us about the target
mi = mutual_info_classif(X, y)
for name, score in sorted(zip(feature_names, mi), key=lambda x: -x[1]):
    print(f"  {name}: {score:.3f}")

# Select top K features
selector = SelectKBest(mutual_info_classif, k=5)
X_selected = selector.fit_transform(X, y)
```

### Generative Models

Learn the underlying data distribution to generate new samples. Autoencoders, VAEs, GANs — covered in [Deep Learning and NLP](/data-science/deep-learning-and-nlp/).

## Reinforcement Learning

An agent interacts with an environment. Takes actions, receives rewards, learns a policy.

### Markov Decision Process (MDP)

The formal framework. Defined by:
- **States S**: where the agent can be
- **Actions A**: what the agent can do
- **Transition function T(s,a,s')**: probability of reaching s' from s via action a
- **Reward function R(s,a)**: immediate reward for action a in state s
- **Discount factor γ**: how much to value future vs. immediate rewards (0 to 1)

**Markov property**: the future depends only on the current state, not the history.

### Value Functions

**State value V(s)**: expected total reward starting from state s, following policy π.

$$V^\pi(s) = E\left[\sum_{t=0}^{\infty} \gamma^t r_t \mid s_0 = s\right]$$

**Action value Q(s,a)**: expected total reward taking action a in state s, then following π.

### Dynamic Programming

Requires knowing the full MDP (transition probabilities, rewards).

**Value Iteration**: compute V(s) for all states iteratively using the Bellman equation:

$$V(s) \leftarrow \max_a \sum_{s'} T(s,a,s')[R(s,a,s') + \gamma V(s')]$$

Repeat until convergence. Then extract policy: π(s) = argmax_a Q(s,a).

**Policy Iteration**: start with a random policy. Alternate between:
1. Policy evaluation: compute V(s) for current policy
2. Policy improvement: update policy to be greedy w.r.t. V(s)

Converges in fewer iterations than value iteration, but each iteration is more expensive.

```python
import numpy as np

# Simple gridworld value iteration
n_states = 16  # 4x4 grid
n_actions = 4  # up, down, left, right
gamma = 0.99

V = np.zeros(n_states)
# T[s, a, s'] = transition probability
# R[s, a] = reward

for _ in range(1000):  # iterate until convergence
    V_new = np.zeros(n_states)
    for s in range(n_states):
        values = []
        for a in range(n_actions):
            q = sum(T[s, a, s_next] * (R[s, a] + gamma * V[s_next])
                    for s_next in range(n_states))
            values.append(q)
        V_new[s] = max(values)
    if np.max(np.abs(V_new - V)) < 1e-6:
        break
    V = V_new

# Extract policy
policy = np.zeros(n_states, dtype=int)
for s in range(n_states):
    policy[s] = np.argmax([
        sum(T[s, a, s_next] * (R[s, a] + gamma * V[s_next])
            for s_next in range(n_states))
        for a in range(n_actions)
    ])
```

:::caution
Dynamic programming needs the full model (all transition probabilities). Real-world problems rarely have this. Model-free methods (Q-learning, policy gradient) learn from interaction without knowing the MDP.
:::

## Optimization

How models learn. Every training procedure is an optimization problem: minimize a loss function.

### Cost/Loss Functions

Measures how wrong the model is. Different tasks use different losses:

- **MSE** (Mean Squared Error): regression. Penalizes large errors quadratically.
- **Cross-entropy**: classification. Measures distance between predicted probabilities and true labels.
- **Hinge loss**: SVM. Only penalizes predictions on the wrong side of the margin.

```python
# MSE
mse = np.mean((y_pred - y_true) ** 2)

# Binary cross-entropy
bce = -np.mean(y_true * np.log(y_pred) + (1 - y_true) * np.log(1 - y_pred))
```

### Gradient Descent

Compute the gradient (direction of steepest increase) of the loss. Step in the opposite direction.

$$\theta_{t+1} = \theta_t - \eta \nabla L(\theta_t)$$

Learning rate η controls step size. Too large → overshooting, divergence. Too small → slow convergence, stuck in local minima.

**Batch GD**: compute gradient over entire dataset. Precise but slow.
**Stochastic GD (SGD)**: compute gradient on one random sample. Noisy but fast. Noise helps escape local minima.
**Mini-batch GD**: compromise. Gradient over a small batch (32-256 samples). Standard practice.

### SGD Variants

**Momentum**: accumulate velocity from past gradients. Accelerates in consistent directions, dampens oscillations.

$$v_t = \beta v_{t-1} + \nabla L(\theta_t)$$
$$\theta_{t+1} = \theta_t - \eta v_t$$

**Adam** (Adaptive Moment Estimation): per-parameter learning rate. Combines momentum with RMSProp. Adapts learning rate based on first and second moments of gradients. **Default choice for most problems.**

```python
import torch.optim as optim

# In PyTorch
optimizer = optim.Adam(model.parameters(), lr=0.001)

# Training loop
for epoch in range(epochs):
    for X_batch, y_batch in dataloader:
        optimizer.zero_grad()
        loss = criterion(model(X_batch), y_batch)
        loss.backward()       # compute gradients (backpropagation)
        optimizer.step()      # update parameters
```

### Backpropagation

Chain rule applied recursively through neural network layers. Computes ∂Loss/∂weight for every weight in the network. This is how neural networks learn.

**Intuition**: for each weight, ask "if I nudge this weight slightly, how does the loss change?" The answer is the gradient. Nudge all weights in the direction that decreases loss.

### Randomized Optimization

When gradient descent doesn't apply (non-differentiable objectives):

**Hill climbing**: evaluate neighbors, move to the best one. Greedy. Gets stuck in local optima.

**Simulated annealing**: like hill climbing, but occasionally accept worse solutions. Acceptance probability decreases over time (temperature cools). Escapes local optima early, converges to local optimum later.

**Genetic algorithms**: maintain a population of solutions. Select the fittest, crossover (combine pairs), mutate (random changes). Repeat. Good for combinatorial optimization.

```python
# Simulated annealing sketch
import random, math

def simulated_annealing(objective, initial, T=1.0, cooling=0.995,
                         iterations=10000):
    current = initial
    best = current
    for i in range(iterations):
        neighbor = perturb(current)
        delta = objective(neighbor) - objective(current)
        if delta < 0 or random.random() < math.exp(-delta / T):
            current = neighbor
        if objective(current) < objective(best):
            best = current
        T *= cooling
    return best
```

## Evaluation

A model is only as good as its evaluation. Train on one set, evaluate on another.

### Train/Test Split

Never evaluate on training data. That measures memorization, not learning.

```python
from sklearn.model_selection import train_test_split

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)
# stratify ensures class proportions are preserved
```

### Cross Validation

K-fold: split data into K parts. Train on K-1, test on 1. Rotate K times. Average the scores. More reliable than a single train/test split.

```python
from sklearn.model_selection import cross_val_score

scores = cross_val_score(model, X, y, cv=5, scoring='accuracy')
print(f"Accuracy: {scores.mean():.3f} ± {scores.std():.3f}")
```

### Confusion Matrix

|                | Predicted Positive | Predicted Negative |
|----------------|--------------------|--------------------|
| Actually Positive | True Positive (TP) | False Negative (FN) |
| Actually Negative | False Positive (FP) | True Negative (TN) |

- **Precision** = TP / (TP + FP) — "of those I predicted positive, how many were right?"
- **Recall** = TP / (TP + FN) — "of all actual positives, how many did I catch?"
- **F1** = 2 × (Precision × Recall) / (Precision + Recall) — harmonic mean

```python
from sklearn.metrics import (confusion_matrix, classification_report,
                              roc_auc_score, roc_curve)

y_pred = model.predict(X_test)
print(confusion_matrix(y_test, y_pred))
print(classification_report(y_test, y_pred))
```

### Type 1 and Type 2 Errors

**Type 1 (False Positive)**: alarm when there's no fire. Reject a true null hypothesis.
**Type 2 (False Negative)**: no alarm when there IS fire. Fail to reject a false null hypothesis.

Which matters more depends on context. Cancer screening: Type 2 is worse (missing cancer). Spam filter: Type 1 is worse (losing important email).

### AUC-ROC

ROC curve plots True Positive Rate vs. False Positive Rate at every classification threshold. AUC = area under this curve.

- AUC = 1.0: perfect classifier
- AUC = 0.5: random guessing
- AUC < 0.5: worse than random (flip your predictions)

```python
y_prob = model.predict_proba(X_test)[:, 1]
auc = roc_auc_score(y_test, y_prob)
print(f"AUC: {auc:.3f}")

fpr, tpr, thresholds = roc_curve(y_test, y_prob)
plt.plot(fpr, tpr, label=f'AUC = {auc:.3f}')
plt.plot([0, 1], [0, 1], 'k--', label='Random')
plt.xlabel('False Positive Rate')
plt.ylabel('True Positive Rate')
plt.legend()
plt.show()
```

### Regularization

Penalize model complexity to prevent overfitting.

**L1 (Lasso)**: penalty = sum of absolute values of weights. Drives some weights to exactly 0 → feature selection.

**L2 (Ridge)**: penalty = sum of squared weights. Shrinks all weights toward 0 but rarely exactly 0.

**Elastic Net**: combination of L1 and L2.

```python
from sklearn.linear_model import Ridge, Lasso, ElasticNet

# L2
ridge = Ridge(alpha=1.0)
ridge.fit(X_train, y_train)

# L1 — note some coefficients become exactly 0
lasso = Lasso(alpha=0.1)
lasso.fit(X_train, y_train)
print(f"Non-zero features: {np.sum(lasso.coef_ != 0)} / {X_train.shape[1]}")
```

:::tip
Regularization strength (alpha/lambda) is a hyperparameter. Too much → underfitting. Too little → overfitting. Tune with cross-validation.
:::

### Hyperparameter Tuning

**Grid search**: try all combinations of specified hyperparameter values. Exhaustive but expensive.

**Random search**: sample random combinations. Often finds good parameters faster than grid search because not all hyperparameters are equally important.

```python
from sklearn.model_selection import GridSearchCV, RandomizedSearchCV

param_grid = {
    'n_estimators': [50, 100, 200],
    'max_depth': [3, 5, 10, None],
    'min_samples_split': [2, 5, 10]
}

grid = GridSearchCV(RandomForestClassifier(), param_grid,
                     cv=5, scoring='accuracy', n_jobs=-1)
grid.fit(X_train, y_train)
print(f"Best params: {grid.best_params_}")
print(f"Best CV score: {grid.best_score_:.3f}")
```

### Transfer Learning

Take a model trained on one task (usually with massive data), fine-tune it for your specific task (usually with limited data). Works because early layers learn general features (edges, textures for images; word semantics for text) that transfer across tasks.

```python
# Conceptual example with a pretrained image model
from torchvision import models

# Load pretrained ResNet
model = models.resnet18(pretrained=True)

# Freeze early layers (general features)
for param in model.parameters():
    param.requires_grad = False

# Replace final layer for your task
model.fc = torch.nn.Linear(512, num_classes)
# Only train the new layer
```

:::note
Transfer learning is why you can build a strong image classifier with 100 images. The pretrained model already knows what edges, shapes, and textures are. You just teach it your specific categories.
:::

## Experiment

Train and compare models on a real dataset. Full pipeline.

```python
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import confusion_matrix, ConfusionMatrixDisplay

# Load data
X, y = load_breast_cancer(return_X_y=True)
feature_names = load_breast_cancer().feature_names
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

# Define models (pipeline ensures scaling is done correctly)
models = {
    'Logistic Regression': Pipeline([
        ('scaler', StandardScaler()),
        ('clf', LogisticRegression(max_iter=10000))
    ]),
    'Random Forest': Pipeline([
        ('clf', RandomForestClassifier(n_estimators=100))
    ]),
    'Neural Network': Pipeline([
        ('scaler', StandardScaler()),
        ('clf', MLPClassifier(hidden_layer_sizes=(64, 32),
                               max_iter=500, random_state=42))
    ]),
}

# Cross-validate each
for name, model in models.items():
    scores = cross_val_score(model, X_train, y_train, cv=5,
                              scoring='accuracy')
    print(f"{name}: {scores.mean():.3f} ± {scores.std():.3f}")

# Train best model on full training set, evaluate on test
best_model = models['Logistic Regression']
best_model.fit(X_train, y_train)
y_pred = best_model.predict(X_test)

# Confusion matrix
cm = confusion_matrix(y_test, y_pred)
disp = ConfusionMatrixDisplay(cm, display_labels=['Malignant', 'Benign'])
disp.plot(cmap='Blues')
plt.title('Logistic Regression — Confusion Matrix')
plt.show()
```

## Connections

- [Data Science Foundations](/data-science/foundations/) — statistics and preprocessing that feed into ML
- [Deep Learning and NLP](/data-science/deep-learning-and-nlp/) — neural networks go deeper
- [Python](/python/) — implementation language
- [Algorithms](/algorithms/) — computational complexity of these methods
