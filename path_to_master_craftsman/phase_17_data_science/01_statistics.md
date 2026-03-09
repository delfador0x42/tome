# Statistics

## What's Actually Happening

Statistics compresses data into numbers that describe shape, spread, and confidence. Every ML model is a statistical machine --- it learns parameters from data by minimizing some statistical quantity. You can't debug a model if you can't read the stats underneath it.

## Measures of Central Tendency (5.1a-c)

Three ways to answer "what's the typical value?"

```python
import numpy as np

data = [2, 3, 3, 4, 5, 5, 5, 6, 7, 100]

# Mean: sum / count. Sensitive to outliers.
mean = sum(data) / len(data)               # 14.0 (pulled by 100)
assert mean == np.mean(data)

# Median: middle value when sorted. Robust to outliers.
sorted_d = sorted(data)
n = len(sorted_d)
median = (sorted_d[n//2 - 1] + sorted_d[n//2]) / 2 if n % 2 == 0 else sorted_d[n//2]
assert median == np.median(data)           # 5.0

# Mode: most frequent value. Can have multiple modes.
from collections import Counter
counts = Counter(data)
mode = counts.most_common(1)[0][0]         # 5
```

Mean is the balance point of the distribution. Median is the 50th percentile. Mode is the peak. For symmetric distributions they converge. For skewed data they diverge --- and the gap tells you about the skew.

## Spread (5.1d-g, 5.2d-g)

How far values deviate from center.

```python
data = np.array([4, 8, 6, 5, 3, 7, 8, 1, 9, 2])

# Variance: average squared deviation from mean.
# Population variance uses N; sample variance uses N-1 (Bessel's correction).
mean = data.mean()
variance_pop = np.sum((data - mean) ** 2) / len(data)
variance_sam = np.sum((data - mean) ** 2) / (len(data) - 1)
assert np.isclose(variance_sam, np.var(data, ddof=1))

# Standard deviation: sqrt of variance. Same units as data.
std = np.sqrt(variance_sam)
assert np.isclose(std, np.std(data, ddof=1))

# Quantiles: values that split sorted data into equal parts.
q25, q50, q75 = np.percentile(data, [25, 50, 75])
iqr = q75 - q25  # interquartile range --- robust spread measure

# Covariance: do two variables move together?
x = np.array([1, 2, 3, 4, 5])
y = np.array([2, 4, 5, 4, 5])
cov_xy = np.sum((x - x.mean()) * (y - y.mean())) / (len(x) - 1)
assert np.isclose(cov_xy, np.cov(x, y)[0, 1])

# Correlation: normalized covariance, range [-1, 1].
r = cov_xy / (np.std(x, ddof=1) * np.std(y, ddof=1))
assert np.isclose(r, np.corrcoef(x, y)[0, 1])
```

Variance squares the units (meters becomes meters-squared). Standard deviation fixes that. Covariance tells you direction of relationship; correlation tells you strength. A correlation of 0 means no *linear* relationship --- nonlinear relationships can still exist.

## Intervals and the Empirical Rule (5.3a-d)

```python
# Empirical rule (68-95-99.7): for NORMAL distributions only.
# ~68% of data within 1 std of mean
# ~95% within 2 std
# ~99.7% within 3 std

mu, sigma = 100, 15
samples = np.random.normal(mu, sigma, 100_000)

within_1 = np.mean(np.abs(samples - mu) < sigma)      # ~0.68
within_2 = np.mean(np.abs(samples - mu) < 2 * sigma)  # ~0.95
within_3 = np.mean(np.abs(samples - mu) < 3 * sigma)  # ~0.997
```

### Z-Scores (5.3b, 5.4b)

A Z-score says how many standard deviations a value is from the mean. It standardizes data to mean=0, std=1.

```python
def z_score(x, mu, sigma):
    return (x - mu) / sigma

# IQ of 130 with mu=100, sigma=15
z = z_score(130, 100, 15)  # 2.0 --- two standard deviations above mean

# Standardize an entire dataset
data = np.array([10, 20, 30, 40, 50])
z_data = (data - data.mean()) / data.std(ddof=1)
```

### Confidence Intervals (5.3c, 5.4c)

A 95% confidence interval means: if you repeated the experiment many times, 95% of the intervals would contain the true parameter. It does NOT mean there's a 95% probability the true value is in this specific interval.

```python
from scipy import stats

data = np.random.normal(50, 10, 100)
n = len(data)
mean = data.mean()
se = data.std(ddof=1) / np.sqrt(n)  # standard error

# 95% CI using t-distribution (small samples)
t_crit = stats.t.ppf(0.975, df=n-1)
ci_lower = mean - t_crit * se
ci_upper = mean + t_crit * se
# scipy shortcut:
ci = stats.t.interval(0.95, df=n-1, loc=mean, scale=se)
```

### Credible Intervals (5.3d, 5.4d)

Bayesian counterpart. A 95% credible interval means: given the observed data and prior, there's a 95% probability the parameter lies in this interval. This IS a probability statement about the parameter.

```python
# Beta-Binomial example: estimating a probability
# Prior: Beta(1,1) = uniform
# Data: 7 successes, 3 failures
a_prior, b_prior = 1, 1
successes, failures = 7, 3
a_post = a_prior + successes     # 8
b_post = b_prior + failures      # 4

# 95% credible interval from posterior Beta(8, 4)
ci_bayes = stats.beta.ppf([0.025, 0.975], a_post, b_post)
# ~[0.39, 0.89]
```

## Hypothesis Testing (5.5a-d, 5.6a-d)

### P-Values (5.5a)

The p-value is the probability of observing data at least as extreme as what you got, assuming the null hypothesis is true. Small p-value = data is unlikely under the null = evidence against the null.

It is NOT the probability the null is true. It is NOT the probability your result happened by chance. These are common misconceptions.

```python
# Is this coin fair? Observed: 65 heads in 100 flips.
from scipy.stats import binom_test, binomtest
result = binomtest(65, 100, 0.5, alternative='two-sided')
print(f"p-value: {result.pvalue:.4f}")  # ~0.0035 --- reject null at alpha=0.05
```

### T-Test (5.5c, 5.6c)

Compares means. Assumes approximately normal data.

```python
# Two-sample t-test: do these groups have different means?
group_a = np.random.normal(100, 15, 50)
group_b = np.random.normal(108, 15, 50)

t_stat, p_val = stats.ttest_ind(group_a, group_b)
# p < 0.05 → reject null that means are equal

# Paired t-test: before/after measurements on same subjects
before = np.random.normal(80, 10, 30)
after = before + np.random.normal(5, 3, 30)  # treatment effect ~5
t_stat, p_val = stats.ttest_rel(before, after)
```

### A/B Testing (5.5b, 5.6b)

An A/B test is just a two-sample hypothesis test applied to product metrics.

```python
# Control: 1000 users, 50 conversions. Treatment: 1000 users, 70 conversions.
from scipy.stats import chi2_contingency

observed = np.array([[50, 950], [70, 930]])  # [converted, not] for each group
chi2, p, dof, expected = chi2_contingency(observed)
print(f"Chi-squared: {chi2:.2f}, p-value: {p:.4f}")
```

### Chi-Squared Test (5.5d, 5.6d)

Tests whether observed categorical frequencies differ from expected.

```python
# Is a die fair? Roll it 600 times.
observed_rolls = np.array([110, 95, 105, 90, 100, 100])
expected_rolls = np.array([100, 100, 100, 100, 100, 100])
chi2, p = stats.chisquare(observed_rolls, expected_rolls)
```

## Bayesian Statistics (5.7a-d)

Frequentist stats: parameters are fixed, data varies. Bayesian stats: data is fixed (you observed it), parameters have probability distributions.

```
posterior ∝ likelihood × prior
P(θ|D) = P(D|θ) × P(θ) / P(D)
```

- **Prior** P(θ): what you believed before seeing data
- **Likelihood** P(D|θ): probability of observed data given parameter
- **Evidence** P(D): normalizing constant (often intractable)
- **Posterior** P(θ|D): updated belief after seeing data

```python
# Bayesian coin estimation with conjugate prior
# Prior: Beta(2, 2) --- slight belief toward fair
# Observe: 8 heads, 2 tails
import matplotlib.pyplot as plt

a_prior, b_prior = 2, 2
heads, tails = 8, 2
a_post = a_prior + heads   # 10
b_post = b_prior + tails   # 4

theta = np.linspace(0, 1, 200)
prior = stats.beta.pdf(theta, a_prior, b_prior)
posterior = stats.beta.pdf(theta, a_post, b_post)
# MAP estimate (mode of posterior)
map_estimate = (a_post - 1) / (a_post + b_post - 2)  # 0.75
```

The prior matters when data is scarce. With enough data, the likelihood dominates and different priors converge to the same posterior. This is why Bayesian and frequentist approaches agree in the large-sample limit.

### Quantifying Uncertainty (5.7d)

The posterior IS the uncertainty. You get a full distribution over the parameter, not a single point estimate. You can compute:
- Posterior mean: expected value of parameter
- MAP: mode of posterior (most probable value)
- Credible intervals: ranges containing parameter with specified probability
- Posterior predictive: distribution over future observations

## Central Limit Theorem (5.8a)

Take any distribution. Draw n samples, compute their mean. Repeat. The distribution of those means approaches a normal distribution as n grows --- regardless of the original distribution's shape.

```python
# CLT demonstration: sample means from an exponential distribution
from scipy.stats import expon

sample_sizes = [2, 5, 30, 100]
for n in sample_sizes:
    means = [np.mean(expon.rvs(size=n)) for _ in range(10_000)]
    print(f"n={n:3d}: mean={np.mean(means):.3f}, std={np.std(means):.3f}")
    # As n grows, the distribution of means becomes tighter and more normal
```

This is why so many statistical tests assume normality --- they operate on means, and CLT guarantees means are approximately normal even when individual observations are not. The approximation is good for n >= 30 for most distributions.

## Law of Large Numbers (5.8b)

As sample size grows, the sample mean converges to the population mean. The weak law says convergence in probability. The strong law says almost sure convergence.

```python
# LLN: rolling average of die rolls converges to 3.5
rolls = np.random.randint(1, 7, 100_000)
running_mean = np.cumsum(rolls) / np.arange(1, len(rolls) + 1)
# running_mean[-1] ≈ 3.500 --- converges to true mean

# This is WHY sampling works. Monte Carlo integration,
# opinion polls, A/B tests --- all depend on LLN.
```

CLT tells you the shape of the sampling distribution (normal). LLN tells you it centers on the true value. Together they justify all of frequentist statistics: take enough samples, compute the mean, and you have a reliable estimate with quantifiable uncertainty.
