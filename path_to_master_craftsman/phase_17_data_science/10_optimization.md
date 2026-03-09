# Optimization

## What's Actually Happening

Every ML model finds parameters by minimizing (or maximizing) an objective function. The objective measures how wrong the model is. Optimization is the engine that makes learning happen --- without it, a model is just an untrained function with random weights.

## Cost Functions (8.1a, 8.2a)

The cost function (loss function, objective) maps model parameters to a scalar measuring prediction error. Different losses encode different assumptions about your data and what errors matter.

```python
import numpy as np

# Mean Squared Error: regression. Penalizes large errors quadratically.
def mse(y_true, y_pred):
    return np.mean((y_true - y_pred) ** 2)

# Mean Absolute Error: regression. Robust to outliers (linear penalty).
def mae(y_true, y_pred):
    return np.mean(np.abs(y_true - y_pred))

# Huber loss: MSE for small errors, MAE for large. Best of both.
def huber(y_true, y_pred, delta=1.0):
    error = y_true - y_pred
    small = np.abs(error) <= delta
    return np.mean(np.where(small, 0.5 * error**2, delta * (np.abs(error) - 0.5 * delta)))

# Binary cross-entropy: classification. Measures KL divergence from true labels.
def binary_ce(y_true, y_pred):
    eps = 1e-15  # avoid log(0)
    y_pred = np.clip(y_pred, eps, 1 - eps)
    return -np.mean(y_true * np.log(y_pred) + (1 - y_true) * np.log(1 - y_pred))

# Hinge loss: SVM. Penalizes misclassified or low-margin predictions.
def hinge(y_true, y_pred):
    # y_true in {-1, +1}
    return np.mean(np.maximum(0, 1 - y_true * y_pred))
```

MSE assumes Gaussian noise. Cross-entropy assumes Bernoulli outcomes. Choosing the right loss is choosing the right probabilistic model for your errors.

## Stochastic Gradient Descent and Variants (8.1b, 8.2b)

Gradient descent: compute the gradient of the loss with respect to parameters, step in the opposite direction. Repeat.

```python
# Vanilla gradient descent: use ALL data per step
def gradient_descent(X, y, lr=0.01, epochs=1000):
    w = np.zeros(X.shape[1])
    b = 0.0

    for _ in range(epochs):
        y_pred = X @ w + b
        error = y_pred - y
        grad_w = (2 / len(y)) * X.T @ error
        grad_b = (2 / len(y)) * np.sum(error)
        w -= lr * grad_w
        b -= lr * grad_b

    return w, b
```

Full gradient descent is too slow for large datasets --- computing the gradient over millions of samples per step is wasteful. SGD uses one sample (or a mini-batch) per step.

```python
# Mini-batch SGD: use a random subset per step
def sgd(X, y, lr=0.01, epochs=100, batch_size=32):
    n = len(y)
    w = np.zeros(X.shape[1])
    b = 0.0

    for _ in range(epochs):
        indices = np.random.permutation(n)
        for start in range(0, n, batch_size):
            idx = indices[start:start + batch_size]
            Xb, yb = X[idx], y[idx]
            y_pred = Xb @ w + b
            error = y_pred - yb
            w -= lr * (2 / len(yb)) * Xb.T @ error
            b -= lr * (2 / len(yb)) * np.sum(error)

    return w, b
```

### SGD Variants

Each variant modifies how the gradient update is applied.

```python
# Momentum: accumulate velocity. Smooths oscillations, accelerates through narrow valleys.
# v_t = beta * v_{t-1} + lr * grad
# w_t = w_{t-1} - v_t

# Adam: adaptive learning rates per parameter. Combines momentum + RMSProp.
# Maintains running mean (m) and variance (v) of gradients.
# m_t = beta1 * m_{t-1} + (1 - beta1) * grad
# v_t = beta2 * v_{t-1} + (1 - beta2) * grad^2
# w_t = w_{t-1} - lr * m_hat / (sqrt(v_hat) + eps)

class Adam:
    def __init__(self, lr=0.001, beta1=0.9, beta2=0.999, eps=1e-8):
        self.lr, self.beta1, self.beta2, self.eps = lr, beta1, beta2, eps
        self.m, self.v, self.t = None, None, 0

    def step(self, w, grad):
        if self.m is None:
            self.m = np.zeros_like(w)
            self.v = np.zeros_like(w)
        self.t += 1
        self.m = self.beta1 * self.m + (1 - self.beta1) * grad
        self.v = self.beta2 * self.v + (1 - self.beta2) * grad**2
        m_hat = self.m / (1 - self.beta1**self.t)
        v_hat = self.v / (1 - self.beta2**self.t)
        return w - self.lr * m_hat / (np.sqrt(v_hat) + self.eps)
```

Adam is the default optimizer for deep learning. It adapts: parameters with large gradients get smaller effective learning rates, and vice versa. Works well out of the box with lr=1e-3.

## Linear Programming (8.1c, 8.2c)

Optimize a linear objective subject to linear inequality constraints. The feasible region is a convex polytope; the optimum is at a vertex.

```python
from scipy.optimize import linprog

# Minimize c^T x subject to A_ub @ x <= b_ub, A_eq @ x == b_eq, bounds
# Example: minimize -2x1 - 3x2
# subject to: x1 + x2 <= 4, x1 + 3x2 <= 6, x1 >= 0, x2 >= 0

c = [-2, -3]
A_ub = [[1, 1], [1, 3]]
b_ub = [4, 6]
bounds = [(0, None), (0, None)]

result = linprog(c, A_ub=A_ub, b_ub=b_ub, bounds=bounds, method='highs')
print(f"Optimal x: {result.x}")
print(f"Optimal value: {-result.fun}")  # negate because we minimized -objective
```

Linear programming solves resource allocation, scheduling, network flow, and assignment problems. The simplex algorithm visits vertices of the feasible polytope. Interior point methods cut through the interior. Both are efficient in practice.

## Randomized Optimization (8.1d, 8.2d)

When the objective is non-differentiable, non-convex, or has many local optima, gradient methods fail. Randomized search explores the landscape stochastically.

### Hill Climbing

Greedy local search. Move to a neighbor if it's better. Stop when no improvement.

```python
def hill_climb(f, x0, step_size=0.1, max_iter=10000):
    x = x0.copy()
    best = f(x)

    for _ in range(max_iter):
        # Random neighbor
        candidate = x + np.random.randn(len(x)) * step_size
        score = f(candidate)
        if score < best:  # minimizing
            x, best = candidate, score

    return x, best
```

Gets trapped in local optima. Random restarts help: run hill climbing from many random starting points, keep the best.

### Simulated Annealing

Like hill climbing but occasionally accepts worse solutions. Probability of accepting a worse move decreases over time (temperature schedule). Can escape local optima.

```python
def simulated_annealing(f, x0, T0=1.0, alpha=0.999, max_iter=100000):
    x = x0.copy()
    best_x, best_score = x.copy(), f(x)
    T = T0

    for i in range(max_iter):
        candidate = x + np.random.randn(len(x)) * T
        score = f(candidate)
        delta = score - f(x)

        # Accept if better, or with probability exp(-delta/T) if worse
        if delta < 0 or np.random.rand() < np.exp(-delta / T):
            x = candidate
            if score < best_score:
                best_x, best_score = candidate.copy(), score

        T *= alpha  # cool down

    return best_x, best_score
```

### Beam Search

Maintain k best candidates at each step. Explore neighbors of all k. Keep the top k. Broader than hill climbing, less memory than full search.

```python
def beam_search(f, dim, k=10, step_size=0.5, max_iter=1000):
    beams = [np.random.randn(dim) for _ in range(k)]

    for _ in range(max_iter):
        candidates = []
        for x in beams:
            for _ in range(5):  # expand each beam
                c = x + np.random.randn(dim) * step_size
                candidates.append((f(c), c))
        candidates.sort(key=lambda t: t[0])
        beams = [c for _, c in candidates[:k]]

    return beams[0], f(beams[0])
```

### Genetic Algorithms

Population-based. Selection (keep the fittest), crossover (combine two parents), mutation (random perturbation). Inspired by evolution.

```python
def genetic_algorithm(f, dim, pop_size=100, generations=500, mut_rate=0.1):
    # Initialize population
    pop = [np.random.randn(dim) for _ in range(pop_size)]

    for gen in range(generations):
        # Evaluate fitness (lower is better for minimization)
        scores = [(f(x), x) for x in pop]
        scores.sort(key=lambda t: t[0])

        # Selection: keep top half
        survivors = [x for _, x in scores[:pop_size // 2]]

        # Crossover: pair parents, blend their genes
        children = []
        while len(children) < pop_size - len(survivors):
            i, j = np.random.choice(len(survivors), 2, replace=False)
            alpha = np.random.rand(dim)
            child = alpha * survivors[i] + (1 - alpha) * survivors[j]
            # Mutation
            if np.random.rand() < mut_rate:
                child += np.random.randn(dim) * 0.1
            children.append(child)

        pop = survivors + children

    best = min(pop, key=f)
    return best, f(best)
```

## Backpropagation (8.1e, 8.2e)

Backprop is reverse-mode automatic differentiation applied to a computation graph. It computes the gradient of the loss with respect to every parameter in the network, layer by layer, from output to input, using the chain rule.

```python
# Manual backprop for a 2-layer network: input → hidden → output
# Forward: z1 = X @ W1 + b1, a1 = relu(z1), z2 = a1 @ W2 + b2, loss = MSE(z2, y)

def forward_backward(X, y, W1, b1, W2, b2):
    # Forward
    z1 = X @ W1 + b1
    a1 = np.maximum(0, z1)           # ReLU
    z2 = a1 @ W2 + b2
    loss = np.mean((z2 - y) ** 2)

    # Backward: chain rule from loss to each parameter
    n = len(y)
    dz2 = 2 * (z2 - y) / n           # dL/dz2
    dW2 = a1.T @ dz2                  # dL/dW2 = a1^T @ dL/dz2
    db2 = np.sum(dz2, axis=0)         # dL/db2

    da1 = dz2 @ W2.T                  # dL/da1
    dz1 = da1 * (z1 > 0)              # dL/dz1 (ReLU derivative)
    dW1 = X.T @ dz1                   # dL/dW1
    db1 = np.sum(dz1, axis=0)         # dL/db1

    return loss, dW1, db1, dW2, db2

# PyTorch does this automatically:
# loss.backward()  ← computes all gradients
# optimizer.step() ← updates all parameters
```

Backprop is O(n) in the number of operations in the forward pass. It's not "training the network" --- it's computing gradients. The optimizer uses those gradients to update weights. Backprop is exact (no approximation), efficient (one backward pass per forward pass), and the reason deep learning works at scale.
