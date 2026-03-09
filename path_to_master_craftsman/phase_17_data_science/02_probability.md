# Probability

## What's Actually Happening

Probability quantifies uncertainty. Every ML prediction is a probability statement. Every loss function encodes probabilistic assumptions. Every generative model samples from a probability distribution. If you can't think in distributions, you can't think in ML.

## Probability Formulas (4.1a-d)

### Conditional Probability (4.1a)

P(A|B) = P(A and B) / P(B). The probability of A given that B happened. This is the foundation --- Bayes' rule, likelihood, and every classifier output are conditional probabilities.

```python
import numpy as np

# Given: P(spam) = 0.3, P(contains "free" | spam) = 0.8,
#         P(contains "free" | not spam) = 0.1
# What's P(spam | contains "free")?

p_spam = 0.3
p_free_given_spam = 0.8
p_free_given_not_spam = 0.1
p_free = p_free_given_spam * p_spam + p_free_given_not_spam * (1 - p_spam)
p_spam_given_free = (p_free_given_spam * p_spam) / p_free  # 0.774
```

### Joint Probability (4.1b)

P(A and B) = P(A|B) * P(B). For independent events: P(A and B) = P(A) * P(B).

```python
# Two independent fair dice
p_six = 1/6
p_double_six = p_six * p_six  # 1/36 ≈ 0.0278

# Dependent: drawing cards without replacement
p_first_ace = 4/52
p_second_ace_given_first = 3/51
p_two_aces = p_first_ace * p_second_ace_given_first  # 0.00452
```

### Independence (4.1c)

Events A and B are independent if P(A|B) = P(A). Knowing B happened tells you nothing about A. Equivalently: P(A,B) = P(A)P(B).

Independence is an assumption you make, not a property you observe directly. Most real-world features are NOT independent --- Naive Bayes works despite this because the independence assumption, while wrong, produces decision boundaries that are "good enough."

### Bayes' Rule (4.1d)

```
P(θ|D) = P(D|θ) × P(θ) / P(D)
```

Read it as: posterior = likelihood * prior / evidence. This is conditional probability rearranged, but the interpretation changes everything. You update beliefs with evidence.

```python
# Disease testing: prevalence 1%, test sensitivity 95%, specificity 90%
prevalence = 0.01
sensitivity = 0.95  # P(positive | disease)
specificity = 0.90  # P(negative | no disease)
false_pos_rate = 1 - specificity

p_positive = sensitivity * prevalence + false_pos_rate * (1 - prevalence)
p_disease_given_positive = (sensitivity * prevalence) / p_positive
# ≈ 0.088 --- only 8.8%! Even with a positive test.
# This is the base rate fallacy. Low prevalence dominates.
```

## Distributions (4.2a-e)

A probability distribution maps outcomes to probabilities. Discrete distributions assign probabilities to countable outcomes. Continuous distributions assign probability density --- the probability of an exact value is 0; you integrate density over intervals.

### Gaussian / Normal (4.2a)

```python
from scipy import stats
import matplotlib.pyplot as plt

# N(mu, sigma^2): the bell curve
mu, sigma = 0, 1
x = np.linspace(-4, 4, 200)
pdf = stats.norm.pdf(x, mu, sigma)

# Why it's everywhere: CLT. Sums of independent random variables → normal.
# Also: maximum entropy distribution for given mean and variance.
samples = stats.norm.rvs(mu, sigma, size=10_000)
```

### Beta Distribution (4.2b)

```python
# Beta(a, b): distribution over probabilities [0, 1].
# Conjugate prior for Bernoulli/Binomial likelihood.
# a=b=1 → uniform. a=b=large → peaked at 0.5.
x = np.linspace(0, 1, 200)
for a, b in [(1,1), (2,5), (5,2), (10,10)]:
    plt.plot(x, stats.beta.pdf(x, a, b), label=f'Beta({a},{b})')
```

### Poisson Distribution (4.2c)

```python
# Models count of events in a fixed interval. Parameter: lambda (rate).
# P(k) = λ^k * e^(-λ) / k!
lam = 5  # average 5 events per interval
k = np.arange(0, 15)
pmf = stats.poisson.pmf(k, lam)
# Used for: network packet arrivals, rare event counts, queuing models.
```

### Bernoulli Distribution (4.2d)

```python
# Single binary trial with probability p.
# P(1) = p, P(0) = 1-p. Mean = p, Variance = p(1-p).
p = 0.7
samples = stats.bernoulli.rvs(p, size=1000)
# Binomial(n, p) = sum of n independent Bernoulli(p) trials.
```

### Uniform Distribution (4.2e)

```python
# Every value in [a, b] equally likely. Maximum ignorance.
a, b = 0, 10
samples = stats.uniform.rvs(loc=a, scale=b-a, size=1000)
# Discrete uniform: np.random.randint(a, b+1, size=1000)
```

## Sampling Methods (4.3a-c)

### Probability Sampling (4.3a)

Every element in the population has a known, non-zero probability of selection. Without this, your sample is biased and statistics don't generalize.

```python
population = np.arange(1000)

# Simple random sampling
sample = np.random.choice(population, size=100, replace=False)

# Stratified sampling: maintain proportions of subgroups
groups = np.random.choice(['A','B','C'], size=1000, p=[0.5, 0.3, 0.2])
stratified = []
for g in ['A', 'B', 'C']:
    group_idx = np.where(groups == g)[0]
    n_sample = int(100 * len(group_idx) / len(population))
    stratified.extend(np.random.choice(group_idx, n_sample, replace=False))
```

### Monte Carlo Sampling (4.3b)

Use random sampling to estimate quantities that are hard to compute analytically.

```python
# Estimate pi: ratio of circle area to square area
n = 1_000_000
x = np.random.uniform(-1, 1, n)
y = np.random.uniform(-1, 1, n)
inside = (x**2 + y**2) <= 1
pi_estimate = 4 * np.mean(inside)  # ≈ 3.1416

# Monte Carlo integration: estimate integral of f(x) over [a,b]
def f(x): return np.sin(x) ** 2
a, b, n = 0, np.pi, 100_000
x = np.random.uniform(a, b, n)
integral = (b - a) * np.mean(f(x))  # ≈ pi/2 ≈ 1.5708
```

### Resampling / Bootstrap (4.3c)

Estimate the sampling distribution of a statistic by sampling with replacement from your data.

```python
data = np.random.exponential(5, size=50)

# Bootstrap: estimate confidence interval of the median
n_boot = 10_000
boot_medians = np.array([
    np.median(np.random.choice(data, size=len(data), replace=True))
    for _ in range(n_boot)
])
ci_95 = np.percentile(boot_medians, [2.5, 97.5])
# No distributional assumptions needed. Works for any statistic.
```

## Information Theory (4.4a-c)

### Entropy (4.4a)

Entropy measures uncertainty / information content. High entropy = more surprise = more information per observation.

```python
def entropy(probs):
    """Shannon entropy in bits."""
    probs = np.array(probs)
    probs = probs[probs > 0]  # 0 * log(0) = 0 by convention
    return -np.sum(probs * np.log2(probs))

# Fair coin: maximum uncertainty for 2 outcomes
entropy([0.5, 0.5])       # 1.0 bit

# Loaded coin: less uncertainty
entropy([0.99, 0.01])     # 0.081 bits

# Fair die: log2(6) ≈ 2.585 bits
entropy([1/6]*6)
```

Cross-entropy is the loss function for classification: H(p, q) = -sum(p * log(q)). When q = p, cross-entropy equals entropy. The excess is KL divergence.

### KL Divergence (4.4c)

Measures how one distribution differs from another. Not symmetric --- D_KL(P||Q) != D_KL(Q||P).

```python
def kl_divergence(p, q):
    """KL divergence D_KL(P || Q)."""
    p, q = np.array(p), np.array(q)
    mask = p > 0
    return np.sum(p[mask] * np.log2(p[mask] / q[mask]))

p = [0.5, 0.3, 0.2]
q = [0.33, 0.33, 0.34]
kl_divergence(p, q)  # how many extra bits if you use q to encode data from p
```

### Mutual Information (4.4b)

How much knowing X tells you about Y. Mutual information I(X;Y) = H(X) + H(Y) - H(X,Y). It's zero if and only if X and Y are independent.

```python
from sklearn.metrics import mutual_info_score

# Discrete MI between two categorical variables
x = np.random.choice([0, 1, 2], size=1000, p=[0.5, 0.3, 0.2])
y = x + np.random.choice([0, 1], size=1000, p=[0.8, 0.2])  # y depends on x
mi = mutual_info_score(x, y)
# MI > 0 because y carries information about x.
# Used in feature selection: pick features with highest MI to the target.
```

Entropy, KL divergence, and mutual information connect probability to information. Cross-entropy loss in neural networks IS the KL divergence between true labels and predictions, plus a constant. Minimizing cross-entropy = minimizing KL divergence = making your model's distribution match reality.
