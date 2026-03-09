# Supervised Learning

## What's Actually Happening

You have labeled data: inputs X and known outputs y. You learn a function f(X) ≈ y by minimizing a loss. Regression predicts continuous values. Classification predicts discrete classes. Every supervised algorithm is a different way to parameterize and optimize f.

```python
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.datasets import make_classification, make_regression
from sklearn.metrics import accuracy_score, mean_squared_error

# Standard workflow for every algorithm below
X, y = make_classification(n_samples=1000, n_features=20, random_state=42)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
```

## Regression vs Classification (6.1a, 6.2a)

**Regression**: y is continuous. Predict house prices, network latency, signal strength. Loss: MSE, MAE, Huber.

**Classification**: y is discrete. Predict malware/benign, protocol type, attack class. Loss: cross-entropy, hinge loss.

The same algorithm often does both. Linear regression → logistic regression. Regression tree → classification tree. The difference is the loss function and the output interpretation.

## Linear Regression (6.1b)

Find weights w that minimize sum of squared errors: ||Xw - y||^2.

```python
from sklearn.linear_model import LinearRegression

X_reg, y_reg = make_regression(n_samples=500, n_features=5, noise=10, random_state=42)
X_tr, X_te, y_tr, y_te = train_test_split(X_reg, y_reg, test_size=0.2)

model = LinearRegression()
model.fit(X_tr, y_tr)
y_pred = model.predict(X_te)
print(f"MSE: {mean_squared_error(y_te, y_pred):.2f}")
print(f"Coefficients: {model.coef_}")

# From scratch: closed-form solution w = (X^T X)^{-1} X^T y
X_b = np.c_[np.ones(X_tr.shape[0]), X_tr]  # add bias column
w = np.linalg.pinv(X_b.T @ X_b) @ X_b.T @ y_tr
```

Linear regression has an exact solution. No iterations, no hyperparameters. If the relationship is truly linear, nothing beats it. Assumptions: linear relationship, independent errors, homoscedastic errors, normally distributed errors.

## Logistic Regression (6.2b)

Linear model with sigmoid output for binary classification. Despite the name, it's a classifier.

```python
from sklearn.linear_model import LogisticRegression

clf = LogisticRegression(max_iter=1000)
clf.fit(X_train, y_train)
y_pred = clf.predict(X_test)
y_prob = clf.predict_proba(X_test)[:, 1]  # probability of class 1
print(f"Accuracy: {accuracy_score(y_test, y_pred):.3f}")

# The model: P(y=1|x) = sigmoid(w^T x + b) = 1 / (1 + exp(-(w^T x + b)))
# Decision boundary is where w^T x + b = 0 --- a hyperplane.
```

Logistic regression is the baseline for binary classification. Fast, interpretable, well-calibrated probabilities. Start here. If it works well enough, stop.

## K-Nearest Neighbors (6.1c, 6.2c)

No training phase. At prediction time, find the k closest training points and vote (classification) or average (regression).

```python
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import StandardScaler

# KNN is distance-based: MUST normalize features
scaler = StandardScaler()
X_tr_s = scaler.fit_transform(X_train)
X_te_s = scaler.transform(X_test)

knn = KNeighborsClassifier(n_neighbors=5)
knn.fit(X_tr_s, y_train)
print(f"Accuracy: {knn.score(X_te_s, y_test):.3f}")

# k=1: memorizes training data (overfits). k=N: predicts majority class (underfits).
# Typical: k=sqrt(N), odd k for binary classification.
```

Strengths: no assumptions about data distribution, handles nonlinear boundaries. Weaknesses: O(n*d) at prediction time, cursed by high dimensions, requires feature scaling.

## Decision Trees (6.1d, 6.2d)

Recursively split feature space along axis-aligned boundaries. At each node, pick the split that maximizes information gain (classification) or minimizes MSE (regression).

```python
from sklearn.tree import DecisionTreeClassifier, export_text

tree = DecisionTreeClassifier(max_depth=5, min_samples_leaf=10)
tree.fit(X_train, y_train)
print(f"Accuracy: {tree.score(X_test, y_test):.3f}")

# Readable rules
print(export_text(tree, feature_names=[f'f{i}' for i in range(X_train.shape[1])]))
```

Trees are interpretable, handle mixed feature types, need no scaling, and naturally capture interactions. But they overfit aggressively --- a deep tree memorizes the training data. Control depth, minimum leaf size, and pruning.

## Support Vector Machines (6.1e, 6.2e)

Find the hyperplane that maximizes the margin between classes. The kernel trick maps data to higher dimensions where linear separation is possible.

```python
from sklearn.svm import SVC

# Linear SVM
svm_lin = SVC(kernel='linear', C=1.0)
svm_lin.fit(X_tr_s, y_train)

# RBF kernel: implicit infinite-dimensional mapping
svm_rbf = SVC(kernel='rbf', C=10.0, gamma='scale')
svm_rbf.fit(X_tr_s, y_train)
print(f"RBF SVM accuracy: {svm_rbf.score(X_te_s, y_test):.3f}")

# C: regularization. Low C = wide margin, more misclassifications.
# gamma: RBF bandwidth. High gamma = tight fit, more overfitting.
```

SVMs work well in high dimensions, even when dimensions > samples. Weakness: O(n^2) to O(n^3) training time, doesn't scale past ~100k samples.

## Neural Networks (6.1f, 6.2f)

Stack layers of linear transformations with nonlinear activations. Universal approximators --- given enough neurons, can fit any function.

```python
from sklearn.neural_network import MLPClassifier

mlp = MLPClassifier(hidden_layer_sizes=(64, 32), activation='relu',
                    max_iter=500, random_state=42)
mlp.fit(X_tr_s, y_train)
print(f"MLP accuracy: {mlp.score(X_te_s, y_test):.3f}")

# Architecture: input(20) → dense(64) → relu → dense(32) → relu → output(2)
# Each layer: y = activation(Wx + b)
# Training: backpropagation + gradient descent on cross-entropy loss
```

sklearn's MLP is a toy. For real neural networks, see the deep learning chapter. The key insight: depth (many layers) lets networks learn hierarchical representations --- low-level features combine into high-level concepts.

## Naive Bayes (6.1g, 6.2g)

Applies Bayes' rule with the naive assumption that features are conditionally independent given the class.

```python
from sklearn.naive_bayes import GaussianNB, MultinomialNB

# GaussianNB: assumes features are normally distributed within each class
gnb = GaussianNB()
gnb.fit(X_train, y_train)
print(f"GaussianNB accuracy: {gnb.score(X_test, y_test):.3f}")

# P(class|features) ∝ P(class) × ∏ P(feature_i|class)
# The independence assumption is almost always wrong.
# Yet it works surprisingly well, especially for text classification.
# Fast training: O(n*d). Fast prediction: O(d*k).
```

MultinomialNB is the standard for text (word counts). BernoulliNB for binary features. GaussianNB for continuous features. Naive Bayes is the speed champion --- when you need fast classification with decent accuracy and interpretable class probabilities.

## Ensemble Methods (6.1h, 6.2h)

Combine multiple weak learners into a strong learner. Three strategies:

### Bagging (Bootstrap Aggregating)

Train multiple models on bootstrap samples (random subsets with replacement). Average their predictions. Reduces variance.

```python
from sklearn.ensemble import BaggingClassifier

bag = BaggingClassifier(n_estimators=50, random_state=42)
bag.fit(X_train, y_train)
print(f"Bagging accuracy: {bag.score(X_test, y_test):.3f}")
```

### Random Forest

Bagging + random feature subsets at each split. Decorrelates trees further.

```python
from sklearn.ensemble import RandomForestClassifier

rf = RandomForestClassifier(n_estimators=100, max_depth=10, random_state=42)
rf.fit(X_train, y_train)
print(f"RF accuracy: {rf.score(X_test, y_test):.3f}")

# Feature importance: which features contribute most?
importances = rf.feature_importances_
for i in np.argsort(importances)[::-1][:5]:
    print(f"  Feature {i}: {importances[i]:.3f}")
```

Random forests are the workhorse of ML. Hard to mess up: few hyperparameters, robust to overfitting, handles mixed types, provides feature importance. Start here for tabular data.

### Boosting

Train models sequentially, each correcting the previous one's errors. Reduces bias.

```python
from sklearn.ensemble import GradientBoostingClassifier

gb = GradientBoostingClassifier(n_estimators=200, learning_rate=0.1,
                                 max_depth=3, random_state=42)
gb.fit(X_train, y_train)
print(f"GBM accuracy: {gb.score(X_test, y_test):.3f}")

# XGBoost/LightGBM are faster, production-grade implementations
# pip install xgboost lightgbm
```

### Stacking

Train multiple diverse models, then train a meta-model on their predictions.

```python
from sklearn.ensemble import StackingClassifier

estimators = [
    ('rf', RandomForestClassifier(n_estimators=50)),
    ('svm', SVC(probability=True)),
    ('knn', KNeighborsClassifier())
]
stack = StackingClassifier(estimators=estimators,
                           final_estimator=LogisticRegression())
stack.fit(X_tr_s, y_train)
print(f"Stacking accuracy: {stack.score(X_te_s, y_test):.3f}")
```

## Bayesian Inference (6.1i, 6.2i)

Instead of point estimates for model parameters, maintain full posterior distributions. Get uncertainty estimates for free.

```python
# Bayesian linear regression: posterior over weights
# Prior: w ~ N(0, alpha^{-1} I)
# Likelihood: y ~ N(Xw, beta^{-1} I)
# Posterior: w|X,y ~ N(m, S)
#   S = (alpha*I + beta*X^T X)^{-1}
#   m = beta * S @ X^T @ y

alpha = 1.0   # prior precision
beta = 25.0   # noise precision
X_b = np.c_[np.ones(X_tr.shape[0]), X_tr]

S_inv = alpha * np.eye(X_b.shape[1]) + beta * X_b.T @ X_b
S = np.linalg.inv(S_inv)
m = beta * S @ X_b.T @ y_tr

# Prediction with uncertainty
X_te_b = np.c_[np.ones(X_te.shape[0]), X_te]
y_pred_mean = X_te_b @ m
y_pred_var = 1/beta + np.sum(X_te_b @ S * X_te_b, axis=1)
# y_pred_var gives uncertainty per prediction --- wider bars = less confident
```

Bayesian approaches shine when data is scarce, when you need calibrated uncertainty, or when prior knowledge is available. The cost: computational complexity. Exact inference is often intractable; approximations (MCMC, variational inference) are needed.
