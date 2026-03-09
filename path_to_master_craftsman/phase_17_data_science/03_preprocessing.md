# Data Preprocessing

## What's Actually Happening

Raw data is messy. Missing values, mixed scales, categorical strings, redundant features. ML algorithms see numbers in matrices. Preprocessing transforms raw observations into clean numerical matrices that algorithms can learn from. Garbage in, garbage out --- most ML failures are data failures, not model failures.

## Data Schema / Common Information Model (2.1)

A schema defines what columns exist, their types, valid ranges, and relationships. Without one, you're flying blind.

```python
import pandas as pd
import numpy as np

# Define expected schema
schema = {
    'user_id': 'int64',
    'timestamp': 'datetime64[ns]',
    'src_ip': 'str',
    'dst_port': 'int32',
    'bytes_sent': 'float64',
    'protocol': 'category',
    'label': 'category'
}

df = pd.read_csv('network_logs.csv')

# Validate and enforce schema
for col, dtype in schema.items():
    if col in df.columns:
        df[col] = df[col].astype(dtype)

# Quick profile: shape, types, nulls, distributions
print(df.shape)
print(df.dtypes)
print(df.isnull().sum())
print(df.describe())
```

A Common Information Model (CIM) standardizes field names across different data sources. If firewall logs call it `src_addr` and netflow calls it `source_ip`, your CIM maps both to `src_ip`. Without CIM, joining data sources is a nightmare.

## Normalization and Rescaling (2.2-2.3)

Features on different scales cause problems. Gradient descent oscillates. Distance-based algorithms (KNN, SVM) get dominated by large-scale features.

```python
from sklearn.preprocessing import StandardScaler, MinMaxScaler

data = np.array([[1, 1000], [2, 2000], [3, 1500], [4, 3000]])

# Z-score normalization: mean=0, std=1. Use when data is ~Gaussian.
scaler = StandardScaler()
z_normed = scaler.fit_transform(data)
# Manually: (x - mean) / std

# Min-max scaling: squash to [0, 1]. Use when you need bounded values.
mm = MinMaxScaler()
mm_scaled = mm.fit_transform(data)
# Manually: (x - min) / (max - min)

# CRITICAL: fit on training data only. Transform test data with training params.
# Otherwise you leak test set statistics into training.
scaler.fit(X_train)
X_train_scaled = scaler.transform(X_train)
X_test_scaled = scaler.transform(X_test)
```

## Encoding Categorical Variables (2.4a-c, 2.5a-c)

### One-Hot Encoding (2.4a)

```python
from sklearn.preprocessing import OneHotEncoder

protocols = np.array(['TCP', 'UDP', 'ICMP', 'TCP', 'UDP']).reshape(-1, 1)
enc = OneHotEncoder(sparse_output=False)
onehot = enc.fit_transform(protocols)
# [[1, 0, 0],   # TCP → [1,0,0]
#  [0, 0, 1],   # UDP → [0,0,1]
#  [0, 1, 0],   # ICMP → [0,1,0]
#  ...]

# pandas shortcut
df_encoded = pd.get_dummies(df, columns=['protocol'], drop_first=True)
```

One-hot is correct when categories have no ordinal relationship. Problem: high-cardinality features (1000 categories = 1000 columns). Use embeddings or hashing for those.

### Binarization (2.4b)

```python
from sklearn.preprocessing import Binarizer

# Threshold: above → 1, below → 0
binarizer = Binarizer(threshold=500.0)
binary = binarizer.transform(df[['bytes_sent']])
```

### Discretization / Binning (2.4c)

```python
# Convert continuous to categorical by binning
df['bytes_bin'] = pd.cut(df['bytes_sent'], bins=[0, 100, 1000, 10000, np.inf],
                         labels=['tiny', 'small', 'medium', 'large'])

# Equal-width vs equal-frequency binning
pd.cut(data, bins=5)            # equal width
pd.qcut(data, q=5)              # equal frequency (quantile-based)
```

## Dimensionality Reduction (2.6a-e, 2.7a-e)

High-dimensional data is sparse, slow, and prone to overfitting. Reduce dimensions while preserving useful structure.

### PCA (2.6a)

Finds orthogonal directions of maximum variance. Projects data onto top-k directions.

```python
from sklearn.decomposition import PCA

X = np.random.randn(1000, 50)  # 1000 samples, 50 features
pca = PCA(n_components=10)
X_reduced = pca.fit_transform(X)  # now 1000 x 10

# How much variance is retained?
print(f"Explained variance: {pca.explained_variance_ratio_.sum():.2%}")
# Rule of thumb: keep components until cumulative variance > 95%
cumvar = np.cumsum(pca.explained_variance_ratio_)
n_keep = np.argmax(cumvar >= 0.95) + 1
```

### SVD (2.6d)

PCA is computed via SVD internally. SVD factorizes any matrix X = U * S * V^T. Truncated SVD works on sparse matrices where PCA doesn't.

```python
from sklearn.decomposition import TruncatedSVD

# For sparse data (e.g., TF-IDF matrices)
svd = TruncatedSVD(n_components=20)
X_svd = svd.fit_transform(X_sparse)
```

### Random Projections (2.6b)

Johnson-Lindenstrauss lemma: random projections approximately preserve pairwise distances. Much faster than PCA for very high dimensions.

```python
from sklearn.random_projection import GaussianRandomProjection

rp = GaussianRandomProjection(n_components=20)
X_rp = rp.fit_transform(X)
```

### ICA (2.6c)

Finds statistically independent components. Used for blind source separation (unmixing signals). Unlike PCA, components are not orthogonal.

```python
from sklearn.decomposition import FastICA

ica = FastICA(n_components=5)
X_ica = ica.fit_transform(X)
```

### LDA (2.6e)

Linear Discriminant Analysis: supervised dimensionality reduction. Finds directions that maximize class separation.

```python
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis

lda = LinearDiscriminantAnalysis(n_components=2)
X_lda = lda.fit_transform(X, y)  # needs labels
```

## Data Cleaning (2.8a-d)

### Missing Values (2.8a)

```python
# Detect
print(df.isnull().sum())

# Strategies:
# 1. Drop rows with missing values (only if few)
df_clean = df.dropna()

# 2. Impute with mean/median/mode
from sklearn.impute import SimpleImputer
imp = SimpleImputer(strategy='median')
df[['bytes_sent']] = imp.fit_transform(df[['bytes_sent']])

# 3. Flag missingness as a feature (missingness itself can be informative)
df['bytes_missing'] = df['bytes_sent'].isnull().astype(int)
```

### Outliers (2.8b)

```python
# IQR method
q1, q3 = df['bytes_sent'].quantile([0.25, 0.75])
iqr = q3 - q1
lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
outliers = df[(df['bytes_sent'] < lower) | (df['bytes_sent'] > upper)]

# Z-score method: flag values > 3 std from mean
z = np.abs((df['bytes_sent'] - df['bytes_sent'].mean()) / df['bytes_sent'].std())
outliers_z = df[z > 3]

# Decision: remove, cap (winsorize), or keep.
# In security data, outliers are often the signal, not noise.
```

### Feature Enrichment (2.8c)

```python
# Derive new features from existing ones
df['hour'] = df['timestamp'].dt.hour
df['is_weekend'] = df['timestamp'].dt.dayofweek >= 5
df['log_bytes'] = np.log1p(df['bytes_sent'])
df['bytes_per_second'] = df['bytes_sent'] / df['duration']
```

### Transformations (2.8d)

```python
# Log transform: reduce skew in right-skewed distributions
df['log_bytes'] = np.log1p(df['bytes_sent'])

# Box-Cox: optimal power transform to approximate normality
from sklearn.preprocessing import PowerTransformer
pt = PowerTransformer(method='box-cox')  # requires positive data
df[['bytes_norm']] = pt.fit_transform(df[['bytes_sent']] + 1)
```

## ETL Process (2.13)

Extract-Transform-Load. The pipeline that moves raw data into analysis-ready form.

```python
# Extract: read from source
raw = pd.read_csv('raw_logs.csv')
# or: pd.read_json(), pd.read_sql(), pd.read_parquet()

# Transform: clean, encode, engineer features
raw['timestamp'] = pd.to_datetime(raw['timestamp'])
raw = raw.dropna(subset=['src_ip'])
raw['protocol'] = raw['protocol'].astype('category')

# Load: write to destination
raw.to_parquet('clean_logs.parquet', index=False)
# Parquet: columnar, compressed, typed. Superior to CSV for analytics.
```

## Join Methods (2.14a-d, 2.15a-d)

Combining datasets on shared keys. Know these cold.

```python
users = pd.DataFrame({'user_id': [1, 2, 3], 'name': ['A', 'B', 'C']})
events = pd.DataFrame({'user_id': [2, 3, 4], 'action': ['click', 'view', 'click']})

# Inner: only matching keys in both
inner = pd.merge(users, events, on='user_id', how='inner')   # users 2, 3

# Left: all keys from left, matching from right (nulls if no match)
left = pd.merge(users, events, on='user_id', how='left')     # users 1, 2, 3

# Right: all keys from right, matching from left
right = pd.merge(users, events, on='user_id', how='right')   # users 2, 3, 4

# Outer: all keys from both
outer = pd.merge(users, events, on='user_id', how='outer')   # users 1, 2, 3, 4
```

Inner is the most restrictive (least rows). Outer is the most permissive (most rows, most nulls). Left join is the most common --- keep all records from your primary table, enrich with secondary data.

## Wide vs Narrow Data (2.16)

```python
# Wide: one row per entity, features as columns
#   user_id | login_count | bytes_avg | alert_count
# Narrow (tidy/long): one row per observation
#   user_id | metric      | value
#   1       | login_count | 42
#   1       | bytes_avg   | 1500

# Wide → Narrow
narrow = pd.melt(wide_df, id_vars=['user_id'],
                 var_name='metric', value_name='value')

# Narrow → Wide
wide = narrow.pivot_table(index='user_id', columns='metric',
                          values='value', aggfunc='first')
```

Wide format is what ML algorithms want (feature matrix). Narrow format is what databases store and what visualization tools prefer.

## EDA Workflow (2.17)

Exploratory Data Analysis: understand your data before modeling.

```python
# 1. Shape and types
print(df.shape, df.dtypes)

# 2. Summary statistics
print(df.describe(include='all'))

# 3. Missing values
print(df.isnull().sum().sort_values(ascending=False))

# 4. Value distributions
for col in df.select_dtypes(include='number').columns:
    print(f"{col}: skew={df[col].skew():.2f}, kurtosis={df[col].kurtosis():.2f}")

# 5. Correlations
corr = df.select_dtypes(include='number').corr()

# 6. Target variable distribution (classification)
print(df['label'].value_counts(normalize=True))

# 7. Feature-target relationships
for col in feature_cols:
    print(df.groupby('label')[col].mean())
```

EDA is not optional. It catches data quality issues, reveals class imbalance, identifies redundant features, and shapes your modeling decisions. Skip it and you'll spend days debugging a model that was doomed by bad data.
