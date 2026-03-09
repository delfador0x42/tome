---
title: Data Science Foundations
description: Statistics, probability, data preprocessing, and the theory underneath machine learning.
sidebar:
  order: 1
---

Data science is pattern recognition at scale. You have data, you want predictions. Three pillars hold this up: **statistics** (understanding data), **machine learning** (making predictions), and **domain knowledge** (knowing what matters). Without all three, you're either building castles in the air or solving the wrong problem.

This page covers the mathematical and procedural foundations. Everything here is prerequisite to training your first model.

## Statistics Essentials

Statistics answers: "What does this data tell me?" Every concept below is a tool for compressing a dataset into something your brain can hold.

### Measures of Center

**Mean** — the center of gravity. Sum all values, divide by count. Every data point pulls the mean toward itself, weighted equally.

```python
import numpy as np

data = [2, 4, 4, 4, 5, 5, 7, 9]
mean = np.mean(data)  # 5.0
```

**Median** — the middle value when sorted. Half the data is above, half below. Robust to outliers: adding a billionaire to a room of teachers changes the mean salary dramatically but barely moves the median.

```python
median = np.median(data)  # 4.5 (average of two middle values)
```

**Mode** — most frequent value. Useful for categorical data where mean is meaningless (what's the average of "red", "blue", "red"?).

```python
from scipy import stats
mode = stats.mode(data, keepdims=False)  # 4
```

:::tip
When mean ≈ median, your distribution is roughly symmetric. When mean >> median, you have a right skew (long tail of large values — income distribution, home prices).
:::

### Measures of Spread

**Variance** — average squared distance from the mean. Squaring does two things: makes all distances positive, and punishes large deviations more than small ones.

$$\sigma^2 = \frac{1}{n}\sum_{i=1}^{n}(x_i - \mu)^2$$

**Intuition**: if every value equals the mean, variance is 0. The more spread out, the higher.

**Standard deviation** — square root of variance. Back in the original units. If your data is in meters, variance is in meters², std dev is in meters.

```python
variance = np.var(data)         # 3.5
std_dev = np.std(data)          # 1.87
# Use ddof=1 for sample (not population) statistics
sample_std = np.std(data, ddof=1)  # 2.0
```

**Covariance** — do two variables move together? Positive covariance: when X goes up, Y tends to go up. Negative: they move in opposite directions. Zero: no linear relationship.

$$\text{cov}(X,Y) = \frac{1}{n}\sum(x_i - \mu_x)(y_i - \mu_y)$$

Problem: covariance magnitude depends on the scale of your variables. Fix: **correlation** = covariance normalized to [-1, 1].

```python
x = [1, 2, 3, 4, 5]
y = [2, 4, 5, 4, 5]
cov_matrix = np.cov(x, y)        # covariance matrix
correlation = np.corrcoef(x, y)  # normalized to [-1, 1]
```

**Quantiles** — divide sorted data into equal-sized groups. Median = 50th percentile. Quartiles split into four groups. The IQR (interquartile range, Q3 - Q1) is a robust measure of spread.

```python
q25, q50, q75 = np.percentile(data, [25, 50, 75])
iqr = q75 - q25
```

**Z-score** — how many standard deviations from the mean. z = (x - μ) / σ. A z-score of 2 means "2 standard deviations above average." Useful for comparing values from different distributions and detecting outliers.

```python
z_scores = (data - np.mean(data)) / np.std(data)
outliers = np.abs(z_scores) > 3  # common threshold
```

### Distributions

A distribution describes the probability of every possible outcome.

**Gaussian (Normal)** — the bell curve. Defined by mean μ and standard deviation σ. ~68% of data within 1σ, ~95% within 2σ, ~99.7% within 3σ. Appears everywhere in nature because of the Central Limit Theorem.

```python
from scipy.stats import norm
# P(X < 1.96) for standard normal
norm.cdf(1.96)  # 0.975 — that's why 1.96 appears in 95% CIs
```

**Poisson** — count of events in a fixed interval. "How many customers arrive per hour?" Defined by rate λ (average count). Variance = mean = λ.

**Bernoulli** — single coin flip. Outcome is 0 or 1 with probability p. The simplest distribution.

**Binomial** — N coin flips. "How many heads in 10 flips?" Sum of N Bernoulli trials.

**Beta** — probability of a probability. Values between 0 and 1. Prior distribution for Bayesian inference on proportions. Parameters α, β shape the curve: α=β=1 is uniform, α=β=10 is tight around 0.5.

**Uniform** — all values equally likely in a range. Rolling a fair die. Maximum entropy for a bounded distribution.

```python
from scipy.stats import poisson, bernoulli, beta, uniform

# Poisson: probability of exactly 3 events when average is 5
poisson.pmf(3, mu=5)  # 0.14

# Beta: prior for coin fairness
x = np.linspace(0, 1, 100)
# After 8 heads, 2 tails: Beta(9, 3)
pdf = beta.pdf(x, 9, 3)
```

### Central Limit Theorem

The most important theorem in statistics.

Take ANY distribution (doesn't matter what shape). Draw random samples of size n. Compute the mean of each sample. Plot those means. As n grows, the distribution of sample means approaches a Gaussian — regardless of the original distribution.

This is why the bell curve appears everywhere. Heights, test scores, measurement errors — all are sums or averages of many small effects.

```python
# Demonstration: sample from a highly skewed distribution
from scipy.stats import expon
import matplotlib.pyplot as plt

sample_means = []
for _ in range(10000):
    sample = expon.rvs(size=30)  # exponential is very skewed
    sample_means.append(np.mean(sample))

plt.hist(sample_means, bins=50)  # looks Gaussian!
plt.title("CLT: means of exponential samples → Gaussian")
```

:::note
CLT tells you the distribution of the sample mean, not the data itself. Individual data points can follow any distribution. But averages of enough samples are always approximately normal.
:::

### Law of Large Numbers

More samples → sample mean converges to true mean. This is why polls work (with enough respondents), why casinos always win (enough games), and why you should collect more data.

Formally: as n → ∞, the sample mean X̄ₙ → μ (the population mean) with probability 1.

## Probability

Probability quantifies uncertainty. P(A) = 0 means impossible, P(A) = 1 means certain.

### Rules

**Conditional probability** — P(A|B): probability of A given that B happened. "What's the probability it's raining, given the ground is wet?" Not the same as P(B|A).

$$P(A|B) = \frac{P(A \cap B)}{P(B)}$$

**Joint probability** — P(A,B) or P(A∩B): probability that both A and B happen.

**Independence** — knowing A tells you nothing about B. P(A|B) = P(A). Equivalently, P(A,B) = P(A)·P(B). Most real-world events are NOT independent.

**Bayes' Rule** — the engine of learning from evidence:

$$P(A|B) = \frac{P(B|A) \cdot P(A)}{P(B)}$$

**Intuition**: you have a prior belief P(A). You observe evidence B. Bayes tells you how to update your belief to P(A|B). The likelihood P(B|A) measures how well the evidence fits your hypothesis.

```python
# Medical test example
# Disease prevalence: 1% (prior)
# Test sensitivity: 99% (P(positive|disease))
# Test specificity: 95% (P(negative|no disease))

p_disease = 0.01
p_pos_given_disease = 0.99
p_pos_given_no_disease = 0.05

# P(positive) = P(pos|disease)*P(disease) + P(pos|no disease)*P(no disease)
p_positive = p_pos_given_disease * p_disease + p_pos_given_no_disease * (1 - p_disease)

# Bayes: P(disease|positive)
p_disease_given_pos = (p_pos_given_disease * p_disease) / p_positive
print(f"{p_disease_given_pos:.2%}")  # ~16.7% — surprisingly low!
```

:::caution
The base rate fallacy. Even with a 99% accurate test, a positive result only means ~17% chance of disease when prevalence is 1%. The low prior dominates. This is why screening tests need confirmation.
:::

### Information Theory

**Entropy** — measures uncertainty. How surprised are you by an outcome?

$$H(X) = -\sum P(x) \log_2 P(x)$$

Fair coin: H = 1 bit (maximum uncertainty for binary). Biased coin (99% heads): H ≈ 0.08 bits (very predictable).

**Intuition**: entropy measures the average number of yes/no questions you need to identify the outcome.

**KL Divergence** — measures how different two distributions are. D_KL(P || Q) = how much extra information you need if you use distribution Q when the true distribution is P. Not symmetric: D_KL(P||Q) ≠ D_KL(Q||P).

$$D_{KL}(P \| Q) = \sum P(x) \log \frac{P(x)}{Q(x)}$$

**Mutual Information** — how much knowing X reduces uncertainty about Y. I(X;Y) = H(X) - H(X|Y). Zero if X and Y are independent.

```python
from scipy.stats import entropy

p = [0.5, 0.5]          # fair coin
q = [0.99, 0.01]        # very biased coin

print(entropy(p, base=2))  # 1.0 bits
print(entropy(q, base=2))  # 0.08 bits

# KL divergence
print(entropy(p, q, base=2))  # D_KL(P || Q)
```

## Hypothesis Testing

You have a claim about data. Is the evidence strong enough to support it?

### The Framework

1. **Null hypothesis (H₀)**: the default — "nothing interesting is happening" (e.g., "the drug has no effect")
2. **Alternative hypothesis (H₁)**: what you're trying to show (e.g., "the drug works")
3. **Test statistic**: a number computed from data that measures evidence against H₀
4. **P-value**: probability of seeing a test statistic this extreme IF H₀ is true
5. **Decision**: if p-value < α (typically 0.05), reject H₀

:::danger
P-value is NOT the probability that H₀ is true. It's the probability of seeing data this extreme assuming H₀ is true. Subtle but critical distinction.
:::

### Common Tests

**t-test** — compare means of two groups. "Do users click more on the red button or the blue button?"

```python
from scipy.stats import ttest_ind

group_a = [23, 25, 28, 22, 26, 24, 27]  # blue button clicks
group_b = [30, 32, 28, 35, 29, 31, 33]  # red button clicks

t_stat, p_value = ttest_ind(group_a, group_b)
print(f"t={t_stat:.2f}, p={p_value:.4f}")
# p < 0.05 → red button gets significantly more clicks
```

**Chi-squared test** — test relationship between categorical variables. "Is there an association between gender and product preference?"

```python
from scipy.stats import chi2_contingency

# Observed counts: rows=gender, cols=product preference
observed = np.array([[30, 10, 60],   # male: A, B, C
                     [35, 25, 40]])  # female: A, B, C

chi2, p_value, dof, expected = chi2_contingency(observed)
print(f"chi2={chi2:.2f}, p={p_value:.4f}")
```

**A/B test** — controlled experiment. Show version A to one group, version B to another. Measure the metric you care about. Use a t-test (continuous metric) or chi-squared (proportions) to determine if the difference is statistically significant or just noise.

**Confidence intervals** — range that contains the true parameter with X% confidence. A 95% CI means: if you repeated this experiment many times, 95% of the intervals would contain the true value.

```python
from scipy.stats import sem, t

data = [23, 25, 28, 22, 26, 24, 27, 25, 23, 26]
mean = np.mean(data)
se = sem(data)
ci_95 = t.interval(0.95, df=len(data)-1, loc=mean, scale=se)
print(f"Mean: {mean:.1f}, 95% CI: ({ci_95[0]:.1f}, {ci_95[1]:.1f})")
```

### Bayesian Statistics

Frequentist: probability = long-run frequency. Parameters are fixed, data is random.
Bayesian: probability = degree of belief. Parameters are random, data is fixed.

**Prior** × **Likelihood** → **Posterior**

```python
# Bayesian coin estimation
# Prior: Beta(2, 2) — slight belief coin is fair
# Data: 7 heads out of 10 flips
# Posterior: Beta(2+7, 2+3) = Beta(9, 5)

alpha_prior, beta_prior = 2, 2
heads, tails = 7, 3

alpha_post = alpha_prior + heads  # 9
beta_post = beta_prior + tails    # 5

# Posterior mean (our updated estimate of P(heads))
posterior_mean = alpha_post / (alpha_post + beta_post)
print(f"Posterior mean: {posterior_mean:.3f}")  # 0.643
# Pulled toward 0.5 by the prior — regularization!
```

:::tip
Bayesian inference is regularization. The prior prevents extreme conclusions from small data. As data grows, the prior's influence shrinks. With infinite data, Bayesian and frequentist give the same answer.
:::

## Data Preprocessing

Real data is never clean. A significant chunk of any data science project is getting data into shape.

### Missing Values

Three strategies, each with tradeoffs:

```python
import pandas as pd

df = pd.DataFrame({
    'age': [25, 30, np.nan, 45, np.nan],
    'income': [50000, 60000, 55000, np.nan, 70000],
    'city': ['NYC', 'LA', 'NYC', 'LA', None]
})

# 1. Drop rows with missing values (loses data)
df_dropped = df.dropna()

# 2. Impute with statistics
df['age'].fillna(df['age'].median(), inplace=True)       # median for skewed
df['income'].fillna(df['income'].mean(), inplace=True)    # mean for symmetric
df['city'].fillna(df['city'].mode()[0], inplace=True)     # mode for categorical

# 3. Flag missingness (sometimes missingness IS information)
df['income_missing'] = df['income'].isna().astype(int)
```

### Outliers

Detect with z-score (>3 std devs) or IQR (below Q1−1.5·IQR or above Q3+1.5·IQR). Then decide: remove (if data entry error), cap (winsorize), or keep (if genuinely extreme values matter).

```python
from scipy.stats import zscore

z = np.abs(zscore(df['income'].dropna()))
outliers = z > 3

# IQR method
q1, q3 = df['income'].quantile([0.25, 0.75])
iqr = q3 - q1
lower = q1 - 1.5 * iqr
upper = q3 + 1.5 * iqr
df_clean = df[(df['income'] >= lower) & (df['income'] <= upper)]
```

### Normalization and Scaling

Different features have different scales. Height in cm (100-200) vs. income in dollars (30000-200000). Models that use distances (KNN, SVM, neural nets) are sensitive to scale. Tree-based models are not.

```python
from sklearn.preprocessing import StandardScaler, MinMaxScaler

# Z-score normalization: mean=0, std=1
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# Min-max scaling: range [0, 1]
scaler = MinMaxScaler()
X_minmax = scaler.fit_transform(X)
```

:::note
Always fit the scaler on training data only. Apply the same transformation to test data. Never peek at test data during preprocessing — that's data leakage.
:::

### Encoding

Machine learning models work with numbers. Categorical data needs conversion.

```python
# One-hot encoding: category → binary columns
# "color" = {red, blue, green} → 3 binary columns
df_encoded = pd.get_dummies(df, columns=['city'])

# Binarization: continuous → 0/1 based on threshold
from sklearn.preprocessing import Binarizer
binarizer = Binarizer(threshold=50000)
df['high_income'] = binarizer.transform(df[['income']])

# Discretization: continuous → bins
df['age_group'] = pd.cut(df['age'], bins=[0, 25, 45, 100],
                          labels=['young', 'middle', 'senior'])
```

### Feature Engineering

Create new features from existing ones. Often the most impactful step.

```python
# Ratios
df['income_per_year_age'] = df['income'] / df['age']

# Interactions
df['age_x_income'] = df['age'] * df['income']

# Transformations (reduce skew)
df['log_income'] = np.log1p(df['income'])  # log1p handles 0s

# Time features
df['day_of_week'] = df['date'].dt.dayofweek
df['is_weekend'] = df['day_of_week'].isin([5, 6]).astype(int)
```

### ETL

**Extract** — get data from source (database, API, file, web scrape).
**Transform** — clean, reshape, aggregate, join.
**Load** — put into the target system (data warehouse, analysis tool, model input).

In practice, this is a pipeline you run repeatedly. Tools: pandas for small data, Spark/Dask for big data, Airflow/Prefect for orchestration.

### Database Joins

```python
# SQL-style joins in pandas
left = pd.DataFrame({'id': [1,2,3], 'name': ['A','B','C']})
right = pd.DataFrame({'id': [2,3,4], 'score': [90,85,70]})

inner = pd.merge(left, right, on='id', how='inner')  # only id 2,3
left_j = pd.merge(left, right, on='id', how='left')  # all from left, NaN for missing
right_j = pd.merge(left, right, on='id', how='right') # all from right
outer = pd.merge(left, right, on='id', how='outer')  # everything, NaN where missing
```

### Wide vs Narrow Data

**Wide**: one row per entity, many columns. Good for modeling.

| user_id | age | income | score |
|---------|-----|--------|-------|
| 1       | 25  | 50000  | 85    |

**Narrow** (tidy/long): one row per observation. Good for aggregation and visualization.

| user_id | metric | value |
|---------|--------|-------|
| 1       | age    | 25    |
| 1       | income | 50000 |
| 1       | score  | 85    |

```python
# Wide to narrow
narrow = pd.melt(wide_df, id_vars=['user_id'],
                 var_name='metric', value_name='value')

# Narrow to wide
wide = narrow.pivot(index='user_id', columns='metric', values='value')
```

### EDA Workflow

Exploratory Data Analysis — understand your data before modeling.

1. Shape and types: `df.shape`, `df.dtypes`, `df.info()`
2. Summary stats: `df.describe()`
3. Missing values: `df.isnull().sum()`
4. Distributions: histograms for numeric, value counts for categorical
5. Relationships: correlation matrix, scatter plots
6. Outliers: box plots, z-scores

```python
import matplotlib.pyplot as plt
import seaborn as sns

# Quick EDA
print(df.describe())
print(df.isnull().sum())

# Correlation heatmap
sns.heatmap(df.corr(), annot=True, cmap='coolwarm')
plt.show()

# Distribution of each numeric column
df.hist(figsize=(12, 8), bins=30)
plt.tight_layout()
plt.show()
```

## Dimensionality Reduction

### The Curse of Dimensionality

In high dimensions, distance becomes meaningless. Consider: in 1D, 10 evenly spaced points cover the space well. In 10D, you need 10^10 points for the same coverage. With real datasets (hundreds of features), your data is sparse — every point is far from every other point. KNN breaks. Models overfit.

Solutions: reduce dimensions while preserving the information that matters.

### PCA — Principal Component Analysis

Find the directions of maximum variance. Project data onto the top k directions.

**Intuition**: imagine a 3D cloud of data points that's shaped like a pancake. PCA finds the two directions that capture the pancake's spread and throws away the thin direction. You lose almost no information but go from 3D to 2D.

```python
from sklearn.decomposition import PCA

pca = PCA(n_components=2)
X_reduced = pca.fit_transform(X)

# How much variance each component explains
print(pca.explained_variance_ratio_)
# e.g., [0.72, 0.23] — first two components capture 95% of variance

# Choose n_components to retain 95% variance
pca = PCA(n_components=0.95)
X_reduced = pca.fit_transform(X)
print(f"Reduced to {pca.n_components_} dimensions")
```

### SVD — Singular Value Decomposition

Matrix factorization: A = UΣVᵀ. PCA is built on SVD internally. Also used for recommendation systems (decompose user-item matrix), text analysis (Latent Semantic Analysis), and data compression.

### ICA — Independent Component Analysis

Find statistically independent components. The cocktail party problem: multiple microphones record mixed audio from multiple speakers. ICA separates the original signals. Unlike PCA (maximizes variance), ICA maximizes statistical independence.

### LDA — Linear Discriminant Analysis

Like PCA but supervised. Finds directions that maximize class separation, not just variance. Projects data onto axes that make classes most distinguishable.

```python
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis

lda = LinearDiscriminantAnalysis(n_components=2)
X_lda = lda.fit_transform(X, y)  # needs labels
```

### Random Projections

Project onto random lower-dimensional space using random matrix. Johnson-Lindenstrauss lemma guarantees that with enough dimensions, pairwise distances are approximately preserved. Surprisingly effective and very fast.

```python
from sklearn.random_projection import GaussianRandomProjection

rp = GaussianRandomProjection(n_components=50)
X_projected = rp.fit_transform(X)
```

## The ML Theory You Need

### Bias-Variance Tradeoff

Every model's error decomposes into: **bias** (systematic error from wrong assumptions) + **variance** (sensitivity to training data) + **irreducible noise**.

- High bias → underfitting. Model too simple. Misses patterns. (Linear model on curved data.)
- High variance → overfitting. Model too complex. Memorizes noise. (Degree-20 polynomial on 10 points.)

The sweet spot is in between. Regularization, cross-validation, and ensembles all manage this tradeoff.

```
Error
  │ \
  │  \ Total Error
  │   \___________/
  │   /           \
  │  / Variance    \
  │ /               \
  │/    ___----------
  │ Bias
  └──────────────────── Model Complexity
```

### No Free Lunch Theorem

No single algorithm is best for all problems. A model that's great on one dataset can be terrible on another. Implication: always try multiple approaches. Don't marry an algorithm.

### Maximum Likelihood Estimation (MLE)

Find the parameters θ that make the observed data most probable.

$$\hat{\theta}_{MLE} = \arg\max_\theta P(\text{data} | \theta)$$

**Intuition**: you see data. You ask "what parameters would make this data most likely to occur?" Those are your MLE estimates.

Example: you flip a coin 10 times, get 7 heads. MLE estimate of P(heads) = 7/10 = 0.7. It's the value that maximizes the probability of observing exactly 7 heads in 10 flips.

In practice, we maximize log-likelihood (same answer, avoids numerical underflow from multiplying many small probabilities). Most ML training is MLE under the hood.

### Curse of Dimensionality (Revisited)

As dimensions increase:
- Volume grows exponentially — data becomes sparse
- Distance between any two points approaches the same value — nearest neighbors become meaningless
- You need exponentially more data to maintain the same density
- Models have more parameters to fit — overfitting risk increases

Rule of thumb: you need at least 5-10 samples per feature. 1000 features? You need 5000-10000 samples minimum.

## Experiment

Full pipeline: load data, EDA, clean, normalize, reduce dimensions, compute statistics.

```python
import numpy as np
import pandas as pd
from sklearn.datasets import load_iris
from sklearn.preprocessing import StandardScaler
from sklearn.decomposition import PCA
from scipy import stats
import matplotlib.pyplot as plt

# Load
iris = load_iris()
df = pd.DataFrame(iris.data, columns=iris.feature_names)
df['target'] = iris.target

# EDA
print("Shape:", df.shape)
print("\n", df.describe())
print("\nMissing values:\n", df.isnull().sum())
print("\nCorrelation:\n", df.corr().round(2))

# Statistics
for col in iris.feature_names:
    values = df[col]
    ci = stats.t.interval(0.95, df=len(values)-1,
                          loc=values.mean(), scale=stats.sem(values))
    print(f"\n{col}:")
    print(f"  Mean={values.mean():.2f}, Median={values.median():.2f}")
    print(f"  Std={values.std():.2f}, Var={values.var():.2f}")
    print(f"  95% CI: ({ci[0]:.2f}, {ci[1]:.2f})")

# Normalize
scaler = StandardScaler()
X_scaled = scaler.fit_transform(df[iris.feature_names])

# PCA
pca = PCA(n_components=2)
X_pca = pca.fit_transform(X_scaled)

print(f"\nPCA variance explained: {pca.explained_variance_ratio_}")
print(f"Total variance captured: {sum(pca.explained_variance_ratio_):.1%}")

# Visualize
plt.figure(figsize=(8, 6))
for target in [0, 1, 2]:
    mask = df['target'] == target
    plt.scatter(X_pca[mask, 0], X_pca[mask, 1],
                label=iris.target_names[target], alpha=0.7)
plt.xlabel(f"PC1 ({pca.explained_variance_ratio_[0]:.1%} variance)")
plt.ylabel(f"PC2 ({pca.explained_variance_ratio_[1]:.1%} variance)")
plt.legend()
plt.title("Iris Dataset — PCA")
plt.show()
```

## Connections

- [Python](/python/) — the language you'll use for all of this
- [Machine Learning](/data-science/learning/) — build on these foundations to train models
- [Deep Learning and NLP](/data-science/deep-learning-and-nlp/) — neural networks and language processing
- [Algorithms](/algorithms/) — the computational thinking underneath
