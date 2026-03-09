# Metrics, Regularization, and Transfer Learning

## ML Theory (1.1a-d)

### Curse of Dimensionality (1.1a)

As dimensions increase, data becomes sparse. In 10D space, 1000 points are spread thin. Distances become meaningless --- the ratio of nearest to farthest neighbor approaches 1. KNN breaks. Density estimation breaks. Everything distance-based breaks.

```python
import numpy as np

# Demonstrate: as dimensions grow, distances converge
for d in [2, 10, 50, 200, 1000]:
    points = np.random.randn(100, d)
    dists = np.linalg.norm(points[0] - points[1:], axis=1)
    ratio = dists.max() / dists.min()
    print(f"d={d:4d}: max/min distance ratio = {ratio:.2f}")
    # Ratio shrinks toward 1 as d increases --- distances become meaningless
```

Solutions: dimensionality reduction (PCA, feature selection), regularization, or algorithms that handle high dimensions natively (trees, random forests).

### No Free Lunch Theorem (1.1b)

No algorithm is universally best across all possible problems. Any algorithm that excels on one class of problems must perform worse on another. In practice: try multiple algorithms, evaluate on your specific data, don't dogmatically prefer one approach.

### Bias-Variance Tradeoff (1.1c)

```
Total Error = Bias² + Variance + Irreducible Noise
```

- **Bias**: error from wrong assumptions (underfitting). Linear model on nonlinear data.
- **Variance**: error from sensitivity to training data (overfitting). Deep tree memorizing noise.

```python
from sklearn.model_selection import cross_val_score
from sklearn.tree import DecisionTreeClassifier
from sklearn.datasets import make_classification

X, y = make_classification(n_samples=500, n_features=20, random_state=42)

# High bias (underfitting): very shallow tree
shallow = DecisionTreeClassifier(max_depth=1)
scores_shallow = cross_val_score(shallow, X, y, cv=5)

# High variance (overfitting): unlimited depth
deep = DecisionTreeClassifier(max_depth=None)
scores_deep = cross_val_score(deep, X, y, cv=5)

# Sweet spot: controlled depth
balanced = DecisionTreeClassifier(max_depth=5)
scores_balanced = cross_val_score(balanced, X, y, cv=5)

for name, scores in [("Shallow", scores_shallow), ("Deep", scores_deep),
                      ("Balanced", scores_balanced)]:
    print(f"{name:10s}: {scores.mean():.3f} +/- {scores.std():.3f}")
```

If training accuracy is high but test accuracy is low: high variance → regularize, get more data, simplify model. If both are low: high bias → more features, more complex model, less regularization.

### Maximum Likelihood Estimation (1.1d)

Find the parameters that maximize the probability of observing the data you have. MLE is the foundation of most ML loss functions.

```python
from scipy.optimize import minimize
from scipy.stats import norm

# MLE for Gaussian parameters
data = np.random.normal(5, 2, 100)

def neg_log_likelihood(params):
    mu, sigma = params
    if sigma <= 0:
        return np.inf
    return -np.sum(norm.logpdf(data, mu, sigma))

result = minimize(neg_log_likelihood, x0=[0, 1], method='Nelder-Mead')
mu_mle, sigma_mle = result.x
# mu_mle ≈ 5.0, sigma_mle ≈ 2.0

# Minimizing cross-entropy loss = maximizing log-likelihood of Bernoulli model.
# Minimizing MSE loss = maximizing log-likelihood of Gaussian model.
```

## Regularization (11.1a, 11.2a)

Add a penalty term to the loss to discourage complex models. Reduces variance at the cost of slightly more bias.

```python
from sklearn.linear_model import Ridge, Lasso, ElasticNet

# L2 regularization (Ridge): penalizes sum of squared weights.
# Shrinks weights toward zero but doesn't eliminate any.
ridge = Ridge(alpha=1.0)
ridge.fit(X_train, y_train)

# L1 regularization (Lasso): penalizes sum of absolute weights.
# Drives some weights to exactly zero → built-in feature selection.
lasso = Lasso(alpha=0.1)
lasso.fit(X_train, y_train)
n_nonzero = np.sum(lasso.coef_ != 0)
print(f"Lasso kept {n_nonzero} of {X_train.shape[1]} features")

# ElasticNet: L1 + L2 combined.
elastic = ElasticNet(alpha=0.1, l1_ratio=0.5)

# Neural network regularization:
# - Dropout: randomly zero out neurons during training
# - Weight decay: L2 penalty on all weights (same as Ridge)
# - Early stopping: stop training when validation loss increases
# - Data augmentation: effectively increases dataset size
```

## Cross-Validation (11.1b, 11.2b)

Estimate generalization performance without a separate test set. Split data into k folds, train on k-1, evaluate on 1. Rotate. Average the scores.

```python
from sklearn.model_selection import (cross_val_score, StratifiedKFold,
                                      LeaveOneOut, TimeSeriesSplit)
from sklearn.ensemble import RandomForestClassifier

clf = RandomForestClassifier(n_estimators=100)

# k-Fold: standard
scores = cross_val_score(clf, X, y, cv=5, scoring='accuracy')
print(f"5-fold CV: {scores.mean():.3f} +/- {scores.std():.3f}")

# Stratified k-Fold: preserves class proportions in each fold
skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
scores = cross_val_score(clf, X, y, cv=skf)

# Leave-One-Out: k = n. Maximum use of data but expensive.
loo = LeaveOneOut()
# scores = cross_val_score(clf, X, y, cv=loo)  # slow for large n

# Time series: can't shuffle. Train on past, test on future.
tscv = TimeSeriesSplit(n_splits=5)
# scores = cross_val_score(clf, X, y, cv=tscv)
```

Never use the test set for model selection. Use CV on training data for hyperparameter tuning, then evaluate the final model on the test set exactly once.

## Hyperparameter Tuning (11.1c, 11.2c)

```python
from sklearn.model_selection import GridSearchCV, RandomizedSearchCV
from scipy.stats import randint, uniform

# Grid search: exhaustive. Good for small search spaces.
param_grid = {
    'n_estimators': [50, 100, 200],
    'max_depth': [5, 10, 20, None],
    'min_samples_leaf': [1, 5, 10]
}
grid = GridSearchCV(RandomForestClassifier(), param_grid, cv=5, scoring='accuracy', n_jobs=-1)
grid.fit(X_train, y_train)
print(f"Best params: {grid.best_params_}")
print(f"Best CV score: {grid.best_score_:.3f}")

# Random search: sample randomly from distributions. Better for large spaces.
param_dist = {
    'n_estimators': randint(50, 500),
    'max_depth': randint(3, 30),
    'min_samples_leaf': randint(1, 20),
    'max_features': uniform(0.1, 0.9)
}
random_search = RandomizedSearchCV(RandomForestClassifier(), param_dist,
                                    n_iter=50, cv=5, random_state=42, n_jobs=-1)
random_search.fit(X_train, y_train)
```

Random search is almost always better than grid search. It covers more of the space with the same budget. Bergstra & Bengio (2012) proved this theoretically.

## Evaluation Metrics (11.1d, 11.2d)

### Confusion Matrix

```python
from sklearn.metrics import (confusion_matrix, classification_report,
                              roc_auc_score, roc_curve)

y_pred = grid.predict(X_test)

# Confusion matrix:
#              Predicted Neg  Predicted Pos
# Actual Neg:      TN            FP          (Type I error = FP)
# Actual Pos:      FN            TP          (Type II error = FN)

cm = confusion_matrix(y_test, y_pred)
tn, fp, fn, tp = cm.ravel()

precision = tp / (tp + fp)     # of predicted positives, how many are correct?
recall = tp / (tp + fn)        # of actual positives, how many did we catch?
f1 = 2 * precision * recall / (precision + recall)

print(classification_report(y_test, y_pred))
```

### Type I and Type II Errors

- **Type I (False Positive)**: alert when nothing's wrong. Cost: analyst fatigue, wasted time.
- **Type II (False Negative)**: miss when something IS wrong. Cost: undetected breach.

In security, Type II errors are usually worse. Tune your threshold to favor recall over precision when missing an attack is costlier than investigating a false alarm.

### AUC-ROC

Area Under the Receiver Operating Characteristic curve. Plots true positive rate vs false positive rate at all threshold values. AUC = 1.0 is perfect, 0.5 is random guessing.

```python
y_prob = grid.predict_proba(X_test)[:, 1]
auc = roc_auc_score(y_test, y_prob)
fpr, tpr, thresholds = roc_curve(y_test, y_prob)
print(f"AUC: {auc:.3f}")

# Pick threshold for desired operating point
# e.g., find threshold where recall >= 0.95
idx = np.argmax(tpr >= 0.95)
chosen_threshold = thresholds[idx]
```

### Validation Accuracy vs Training Accuracy

Track both during training. Divergence = overfitting. Convergence at low value = underfitting.

```python
from sklearn.model_selection import learning_curve

train_sizes, train_scores, val_scores = learning_curve(
    RandomForestClassifier(n_estimators=100), X, y, cv=5,
    train_sizes=np.linspace(0.1, 1.0, 10), scoring='accuracy')

# Plot train_scores.mean(axis=1) and val_scores.mean(axis=1) vs train_sizes
# Gap between curves = overfitting. Both low = underfitting.
```

## Transfer Learning (10.1, 10.2)

Take a model trained on a large dataset (source domain), reuse its learned representations for a different task (target domain) with limited data.

Why it works: early layers learn general features (edges, textures, common patterns). These transfer across tasks. Only the final layers need task-specific tuning.

```python
import torch
import torch.nn as nn
from torchvision import models

# Load pretrained ResNet (trained on ImageNet: 1M images, 1000 classes)
base_model = models.resnet18(weights='IMAGENET1K_V1')

# Freeze all layers: don't update pretrained weights
for param in base_model.parameters():
    param.requires_grad = False

# Replace the final classification layer for your task
num_classes = 5  # your task has 5 classes
base_model.fc = nn.Linear(base_model.fc.in_features, num_classes)
# Only base_model.fc will be trained

# Fine-tuning: unfreeze last few layers for better adaptation
for param in base_model.layer4.parameters():
    param.requires_grad = True

# Train with small learning rate (don't destroy pretrained features)
optimizer = torch.optim.Adam([
    {'params': base_model.fc.parameters(), 'lr': 1e-3},
    {'params': base_model.layer4.parameters(), 'lr': 1e-4}  # lower lr for pretrained
])
```

### When Transfer Learning Wins

- **Limited target data**: you have 500 labeled samples instead of 50,000. A pretrained model provides the feature extraction that your small dataset can't learn.
- **Related domains**: ImageNet features transfer to medical imaging. BERT embeddings transfer to security text classification.
- **Faster convergence**: pretrained weights are a good initialization. Training starts from a useful point instead of random.

### When It Doesn't

- Source and target domains are very different (natural images → spectrograms).
- Target dataset is large enough to train from scratch.
- Pretrained model is biased in ways that hurt your task.

Transfer learning is the single most impactful technique for achieving strong results with limited data. Use pretrained models as your starting point, not as a last resort.
