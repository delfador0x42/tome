---
title: Deep Learning and NLP
description: Neural network architectures, graph theory, and natural language processing from scratch.
sidebar:
  order: 3
---

Deep learning is representation learning. Instead of hand-crafting features, let the network learn them. Each layer learns increasingly abstract representations: pixels → edges → shapes → objects. This page covers the architectures, the math of graphs, and how machines process language.

## Deep Learning

### Why Depth Works

A shallow network (one hidden layer) can approximate any function — that's the universal approximation theorem. But it might need exponentially many neurons. Deep networks learn hierarchical features efficiently: each layer builds on the previous one.

Layer 1 of an image network learns edges. Layer 2 learns corners and textures from combinations of edges. Layer 3 learns parts (eyes, wheels). Layer 4 learns objects. This hierarchy is why deep beats wide.

### Convolutional Neural Networks (CNNs)

Designed for spatial data. The key insight: local patterns matter (an edge is an edge regardless of where in the image it appears). Two operations:

**Convolution**: slide a small filter (3×3, 5×5) across the input. At each position, compute dot product between filter and input patch. Output: a feature map showing where the pattern was detected. Learn many filters = detect many patterns.

**Pooling**: downsample feature maps. Max pooling takes the maximum value in each patch. Reduces size, makes representation invariant to small translations.

```
Input Image (224×224×3)
    → Conv 3×3, 64 filters → ReLU → MaxPool 2×2   (112×112×64)
    → Conv 3×3, 128 filters → ReLU → MaxPool 2×2  (56×56×128)
    → Conv 3×3, 256 filters → ReLU → MaxPool 2×2  (28×28×256)
    → Flatten (200704)
    → Dense 512 → ReLU
    → Dense num_classes → Softmax
    → Output
```

```python
import torch
import torch.nn as nn

class SimpleCNN(nn.Module):
    def __init__(self, num_classes=10):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 32, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),
            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),
            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.MaxPool2d(2),
        )
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Linear(128 * 4 * 4, 256),
            nn.ReLU(),
            nn.Dropout(0.5),
            nn.Linear(256, num_classes),
        )

    def forward(self, x):
        x = self.features(x)
        x = self.classifier(x)
        return x
```

**Key hyperparameters**: filter size (3×3 is standard), number of filters (increases with depth), stride (step size), padding (preserve spatial dimensions).

:::tip
In practice, use pretrained models (ResNet, EfficientNet) and fine-tune. Training a CNN from scratch requires millions of images. Transfer learning needs hundreds.
:::

### Recurrent Neural Networks (RNNs)

Designed for sequential data. The key insight: maintain a hidden state that carries information from previous time steps.

At each time step t:
$$h_t = \tanh(W_{hh} h_{t-1} + W_{xh} x_t + b)$$

The hidden state h_t is a compressed summary of everything the network has seen so far.

**Problem**: vanishing gradients. When backpropagating through many time steps, gradients shrink exponentially. The network can't learn long-range dependencies. "The cat, which had been sitting on the mat for hours, finally ___." By the time we reach the blank, the gradient from "cat" has vanished.

### LSTM — Long Short-Term Memory

Solves vanishing gradients with a gated architecture. Three gates control information flow:

**Forget gate**: what to discard from cell state. "Is the previous subject still relevant?"
**Input gate**: what new information to add. "Is this new word important?"
**Output gate**: what to expose as hidden state. "What's relevant for the next prediction?"

```python
class SimpleLSTM(nn.Module):
    def __init__(self, vocab_size, embed_dim, hidden_dim, num_classes):
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embed_dim)
        self.lstm = nn.LSTM(embed_dim, hidden_dim, batch_first=True,
                            num_layers=2, dropout=0.3)
        self.fc = nn.Linear(hidden_dim, num_classes)

    def forward(self, x):
        x = self.embedding(x)           # (batch, seq_len, embed_dim)
        _, (hidden, _) = self.lstm(x)    # hidden: (num_layers, batch, hidden_dim)
        out = self.fc(hidden[-1])        # use last layer's hidden state
        return out
```

**Intuition**: the cell state is a conveyor belt running through time. Gates add or remove information. Gradients flow along the belt without vanishing because addition (not multiplication) preserves gradient magnitude.

### Seq2Seq

Encoder-decoder architecture. Encoder LSTM reads input sequence, compresses it into a context vector (final hidden state). Decoder LSTM generates output sequence from the context vector, one token at a time.

Used for: machine translation, text summarization, chatbots.

**Attention mechanism**: instead of compressing the entire input into one vector, let the decoder look at all encoder states and focus on the most relevant ones at each decoding step. This is the foundation of Transformers (which replaced RNNs entirely).

```
Encoder:  [x₁, x₂, x₃] → h₁, h₂, h₃ → context vector
Decoder:  context → [y₁, y₂, y₃, y₄]
```

:::note
Transformers (BERT, GPT) have largely replaced RNNs/LSTMs. They process all positions in parallel (faster training) and use self-attention to capture dependencies at any distance. But understanding RNNs/LSTMs gives you the conceptual foundation for why attention was invented.
:::

### Autoencoders

Compress input to a small representation (bottleneck), then reconstruct. The bottleneck forces the network to learn the most important features.

```
Input (784) → Encoder → Latent (32) → Decoder → Output (784)
```

```python
class Autoencoder(nn.Module):
    def __init__(self, input_dim=784, latent_dim=32):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(input_dim, 256),
            nn.ReLU(),
            nn.Linear(256, latent_dim),
        )
        self.decoder = nn.Sequential(
            nn.Linear(latent_dim, 256),
            nn.ReLU(),
            nn.Linear(256, input_dim),
            nn.Sigmoid(),
        )

    def forward(self, x):
        z = self.encoder(x)
        return self.decoder(z)
```

Uses: dimensionality reduction, denoising (train on noisy input, reconstruct clean), anomaly detection (high reconstruction error = anomaly).

### Variational Autoencoders (VAEs)

Autoencoders learn a compressed representation but the latent space is unstructured — you can't sample from it to generate new data. VAEs fix this by making the encoder output a distribution (mean and variance) instead of a point. Sample from this distribution, decode. The loss has two terms:

1. **Reconstruction loss**: decoded output should match input
2. **KL divergence**: latent distribution should be close to standard normal

This forces the latent space to be smooth and continuous. Nearby points in latent space decode to similar outputs. You can interpolate, sample, and generate.

```python
class VAE(nn.Module):
    def __init__(self, input_dim=784, latent_dim=32):
        super().__init__()
        self.encoder = nn.Linear(input_dim, 256)
        self.fc_mu = nn.Linear(256, latent_dim)
        self.fc_logvar = nn.Linear(256, latent_dim)
        self.decoder = nn.Sequential(
            nn.Linear(latent_dim, 256),
            nn.ReLU(),
            nn.Linear(256, input_dim),
            nn.Sigmoid(),
        )

    def encode(self, x):
        h = torch.relu(self.encoder(x))
        return self.fc_mu(h), self.fc_logvar(h)

    def reparameterize(self, mu, logvar):
        std = torch.exp(0.5 * logvar)
        eps = torch.randn_like(std)
        return mu + eps * std

    def forward(self, x):
        mu, logvar = self.encode(x)
        z = self.reparameterize(mu, logvar)
        return self.decoder(z), mu, logvar
```

### GANs — Generative Adversarial Networks

Two networks in competition:
- **Generator G**: takes random noise, produces fake data
- **Discriminator D**: tries to distinguish real from fake

Training: D gets better at detecting fakes → G gets better at producing fakes → both improve. At convergence, G produces data indistinguishable from real.

```python
class Generator(nn.Module):
    def __init__(self, latent_dim=100, output_dim=784):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(latent_dim, 256),
            nn.LeakyReLU(0.2),
            nn.Linear(256, 512),
            nn.LeakyReLU(0.2),
            nn.Linear(512, output_dim),
            nn.Tanh(),
        )

    def forward(self, z):
        return self.net(z)

class Discriminator(nn.Module):
    def __init__(self, input_dim=784):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 512),
            nn.LeakyReLU(0.2),
            nn.Linear(512, 256),
            nn.LeakyReLU(0.2),
            nn.Linear(256, 1),
            nn.Sigmoid(),
        )

    def forward(self, x):
        return self.net(x)

# Training loop (simplified)
for epoch in range(epochs):
    for real_data in dataloader:
        # Train discriminator
        z = torch.randn(batch_size, latent_dim)
        fake = generator(z).detach()
        d_loss = -torch.mean(torch.log(discriminator(real_data))
                             + torch.log(1 - discriminator(fake)))
        d_loss.backward()
        d_optimizer.step()

        # Train generator
        z = torch.randn(batch_size, latent_dim)
        fake = generator(z)
        g_loss = -torch.mean(torch.log(discriminator(fake)))
        g_loss.backward()
        g_optimizer.step()
```

:::caution
GANs are notoriously hard to train. Mode collapse (generator produces limited variety), training instability, and no convergence guarantee. Techniques like Wasserstein loss, spectral normalization, and progressive growing help.
:::

## Graph Theory and Network Science

Graphs model relationships: social networks, web pages, molecules, road maps.

### Graph Types

**Undirected**: edges have no direction. Friendship — if A is friends with B, B is friends with A.

**Directed**: edges have direction. Twitter follows — A follows B doesn't mean B follows A.

**Weighted**: edges have numeric values. Road network — edge weight = distance.

**Multigraph**: multiple edges between the same pair of nodes. Two cities connected by a highway and a train route.

**Hypergraph**: edges can connect more than two nodes. A paper authored by three researchers — one hyperedge connects all three.

### Representations

**Adjacency matrix**: N×N matrix. Entry (i,j) = 1 if edge from i to j, 0 otherwise. For weighted graphs, store the weight instead of 1.

```python
import numpy as np

# 4 nodes, edges: 0-1, 0-2, 1-3, 2-3
adj_matrix = np.array([
    [0, 1, 1, 0],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [0, 1, 1, 0],
])
```

Space: O(N²). Good for dense graphs. Edge lookup: O(1).

**Adjacency list**: each node stores its neighbors. Space: O(N + E). Good for sparse graphs (most real-world graphs).

```python
adj_list = {
    0: [1, 2],
    1: [0, 3],
    2: [0, 3],
    3: [1, 2],
}
```

**Incidence matrix**: N×E matrix. Entry (i,j) = 1 if node i is an endpoint of edge j.

### Centrality — Who's Important?

**Degree centrality**: number of connections. Simple. The person with the most friends.

**Betweenness centrality**: fraction of all shortest paths that pass through this node. High betweenness = bridge between communities. Remove this node and the network fractures.

**Eigenvalue centrality**: connected to important nodes makes you important. Recursive definition. Solved as an eigenvector problem on the adjacency matrix.

```python
import networkx as nx

G = nx.karate_club_graph()

degree = nx.degree_centrality(G)
between = nx.betweenness_centrality(G)
eigen = nx.eigenvector_centrality(G)

# Top 3 by each metric
for name, metric in [('Degree', degree), ('Betweenness', between),
                     ('Eigenvector', eigen)]:
    top = sorted(metric.items(), key=lambda x: -x[1])[:3]
    print(f"{name}: {[(n, f'{v:.3f}') for n, v in top]}")
```

### PageRank

Google's original algorithm. A page is important if important pages link to it.

$$PR(p) = \frac{1-d}{N} + d \sum_{q \in B_p} \frac{PR(q)}{L(q)}$$

Where d is the damping factor (~0.85), B_p is the set of pages linking to p, and L(q) is the number of outgoing links from q.

**Intuition**: imagine a random surfer clicking links. With probability d, they follow a random link on the current page. With probability (1-d), they jump to a random page. PageRank is the fraction of time spent on each page at equilibrium — the stationary distribution of this random walk.

```python
G = nx.DiGraph()
G.add_edges_from([(0,1), (0,2), (1,2), (2,0), (2,3), (3,2)])

pr = nx.pagerank(G, alpha=0.85)
for node, rank in sorted(pr.items(), key=lambda x: -x[1]):
    print(f"Node {node}: {rank:.4f}")
```

### Community Detection

Find clusters of densely connected nodes within a larger network.

**Louvain algorithm**: greedily optimize modularity (density of edges within communities vs. between communities). Fast, hierarchical, widely used.

```python
from community import community_louvain  # python-louvain package

G = nx.karate_club_graph()
partition = community_louvain.best_partition(G)

# Visualize
import matplotlib.pyplot as plt
pos = nx.spring_layout(G)
nx.draw(G, pos, node_color=[partition[n] for n in G.nodes()],
        cmap=plt.cm.Set3, node_size=300, with_labels=True)
plt.show()
```

### Graph Embeddings

Represent nodes as dense vectors in low-dimensional space, preserving graph structure. Then use standard ML on the vectors.

**DeepWalk**: random walks on the graph → treat walks as "sentences" → apply Word2Vec.

**Node2Vec**: biased random walks with parameters controlling breadth-first vs. depth-first exploration.

**Intuition**: nodes that appear in similar contexts (random walk neighborhoods) get similar embeddings. Same idea as word embeddings — "you shall know a node by the company it keeps."

```python
from node2vec import Node2Vec

node2vec = Node2Vec(G, dimensions=64, walk_length=30,
                     num_walks=200, workers=4)
model = node2vec.fit(window=10, min_count=1)

# Get embedding for node 0
vector = model.wv['0']

# Find similar nodes
similar = model.wv.most_similar('0')
```

## Natural Language Processing

Teaching machines to work with text. The fundamental challenge: text is unstructured, ambiguous, and context-dependent.

### Preprocessing Pipeline

Raw text is messy. Clean it systematically.

**1. Tokenization**: split text into tokens. Seems simple — it's not. "New York" is one concept. "don't" is "do" + "not". Subword tokenization (BPE, WordPiece) handles unknown words by splitting into common subwords.

```python
# Simple whitespace tokenization
text = "I can't believe it's not butter!"
tokens_simple = text.split()  # ["I", "can't", "believe", ...]

# Better: use a tokenizer
import nltk
nltk.download('punkt_tab')
tokens = nltk.word_tokenize(text)
# ["I", "ca", "n't", "believe", "it", "'s", "not", "butter", "!"]
```

**2. Stop word removal**: remove high-frequency, low-information words ("the", "is", "at", "and"). Reduces dimensionality. But be careful — "not" is a stop word that changes meaning entirely.

```python
from nltk.corpus import stopwords
nltk.download('stopwords')

stop_words = set(stopwords.words('english'))
filtered = [w for w in tokens if w.lower() not in stop_words]
```

**3. Stemming**: chop words to root form by removing suffixes. Fast, sometimes wrong.

```python
from nltk.stem import PorterStemmer

stemmer = PorterStemmer()
print(stemmer.stem("running"))   # "run"
print(stemmer.stem("better"))    # "better" (correct: "good")
print(stemmer.stem("studies"))   # "studi" (ugly but consistent)
```

**4. Lemmatization**: reduce to dictionary form using morphological analysis. Slower, more accurate.

```python
from nltk.stem import WordNetLemmatizer
nltk.download('wordnet')

lemmatizer = WordNetLemmatizer()
print(lemmatizer.lemmatize("better", pos='a'))  # "good"
print(lemmatizer.lemmatize("studies"))           # "study"
print(lemmatizer.lemmatize("running", pos='v'))  # "run"
```

### Text Representations

How to convert text to numbers that models can work with.

**Bag of Words (BoW)**: count word occurrences. Each document is a vector of word counts. Ignores order ("dog bites man" = "man bites dog"). Simple baseline.

```python
from sklearn.feature_extraction.text import CountVectorizer

corpus = [
    "the cat sat on the mat",
    "the dog sat on the log",
    "cats and dogs are friends",
]
vectorizer = CountVectorizer()
X = vectorizer.fit_transform(corpus)
print(vectorizer.get_feature_names_out())
print(X.toarray())
```

**TF-IDF**: Term Frequency × Inverse Document Frequency. Words that appear often in ONE document but rarely across ALL documents get high scores. Common words ("the") get low scores. Rare, distinctive words get high scores.

$$\text{TF-IDF}(t,d) = \text{TF}(t,d) \times \log\frac{N}{\text{DF}(t)}$$

```python
from sklearn.feature_extraction.text import TfidfVectorizer

tfidf = TfidfVectorizer()
X_tfidf = tfidf.fit_transform(corpus)

# Build TF-IDF from scratch to understand it
import numpy as np
from collections import Counter

def tfidf_from_scratch(corpus):
    # Tokenize
    docs = [doc.lower().split() for doc in corpus]
    vocab = sorted(set(w for doc in docs for w in doc))
    N = len(docs)

    # Document frequency: how many documents contain each word
    df = Counter()
    for doc in docs:
        for word in set(doc):
            df[word] += 1

    # Compute TF-IDF matrix
    matrix = np.zeros((N, len(vocab)))
    for i, doc in enumerate(docs):
        tf = Counter(doc)
        for j, word in enumerate(vocab):
            if word in tf:
                matrix[i, j] = tf[word] * np.log(N / df[word])
    return matrix, vocab

X_manual, vocab = tfidf_from_scratch(corpus)
```

**Text embeddings**: dense vectors learned by neural networks. Each word (or subword) gets a vector that captures semantic meaning. Words with similar meanings have similar vectors.

**Word2Vec**: train a neural network to predict a word from its neighbors (CBOW) or neighbors from a word (Skip-gram). The hidden layer weights ARE the word embeddings.

The famous result: king - man + woman ≈ queen. The vector arithmetic captures semantic relationships.

```python
from gensim.models import Word2Vec

sentences = [doc.split() for doc in corpus]
model = Word2Vec(sentences, vector_size=100, window=5,
                  min_count=1, workers=4)
vector = model.wv['cat']
similar = model.wv.most_similar('cat')
```

:::note
Modern NLP uses contextual embeddings (BERT, GPT) where the same word gets different vectors depending on context. "Bank" in "river bank" vs "bank account" gets different representations. Word2Vec gives the same vector regardless of context.
:::

### NLP Tasks

**Text classification**: assign a category to text. Spam detection, sentiment analysis, topic classification.

```python
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

# TF-IDF + Logistic Regression: strong baseline for text classification
text_clf = Pipeline([
    ('tfidf', TfidfVectorizer(max_features=10000, ngram_range=(1, 2))),
    ('clf', LogisticRegression(max_iter=1000)),
])
text_clf.fit(train_texts, train_labels)
accuracy = text_clf.score(test_texts, test_labels)
```

**Named Entity Recognition (NER)**: identify entities in text — people, places, organizations, dates.

```python
import spacy
nlp = spacy.load("en_core_web_sm")

doc = nlp("Apple was founded by Steve Jobs in Cupertino, California.")
for ent in doc.ents:
    print(f"{ent.text}: {ent.label_}")
# Apple: ORG
# Steve Jobs: PERSON
# Cupertino: GPE
# California: GPE
```

**Part of Speech (POS) tagging**: label each word with its grammatical role.

```python
doc = nlp("The quick brown fox jumps over the lazy dog")
for token in doc:
    print(f"{token.text}: {token.pos_}")
# The: DET, quick: ADJ, brown: ADJ, fox: NOUN, jumps: VERB, ...
```

**Topic modeling**: discover themes in a collection of documents. LDA (Latent Dirichlet Allocation) assumes each document is a mixture of topics, each topic is a distribution over words.

```python
from sklearn.decomposition import LatentDirichletAllocation
from sklearn.feature_extraction.text import CountVectorizer

vectorizer = CountVectorizer(max_features=1000, stop_words='english')
X = vectorizer.fit_transform(documents)

lda = LatentDirichletAllocation(n_components=5, random_state=42)
lda.fit(X)

# Top words per topic
feature_names = vectorizer.get_feature_names_out()
for i, topic in enumerate(lda.components_):
    top_words = [feature_names[j] for j in topic.argsort()[-10:]]
    print(f"Topic {i}: {', '.join(top_words)}")
```

**Intuition**: LDA is like a soft clustering of documents into topics AND words into topics simultaneously. Each document is a mixture — a news article might be 60% politics, 30% economics, 10% sports. Evaluate with topic coherence score (do the top words for each topic make sense together?).

**Text summarization**:
- **Extractive**: select the most important sentences from the original text. Score sentences by TF-IDF, position, word overlap with title.
- **Abstractive**: generate a new summary (may contain words not in the original). Requires seq2seq or transformer models.

Evaluation: **ROUGE score** — measures overlap between generated summary and reference summary. ROUGE-1 (unigram overlap), ROUGE-2 (bigram overlap), ROUGE-L (longest common subsequence).

## Experiment

Build a text classifier from scratch, then with sklearn. Compare TF-IDF + logistic regression against a simple LSTM.

```python
import numpy as np
import torch
import torch.nn as nn
from sklearn.datasets import fetch_20newsgroups
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from torch.utils.data import DataLoader, TensorDataset
from collections import Counter

# Load data (use 4 categories for speed)
categories = ['sci.med', 'sci.space', 'rec.sport.baseball', 'talk.politics.guns']
train = fetch_20newsgroups(subset='train', categories=categories)
test = fetch_20newsgroups(subset='test', categories=categories)

# --- Approach 1: TF-IDF + Logistic Regression ---
tfidf = TfidfVectorizer(max_features=5000, stop_words='english')
X_train_tfidf = tfidf.fit_transform(train.data)
X_test_tfidf = tfidf.transform(test.data)

lr = LogisticRegression(max_iter=1000)
lr.fit(X_train_tfidf, train.target)
y_pred_lr = lr.predict(X_test_tfidf)
print("=== TF-IDF + Logistic Regression ===")
print(classification_report(test.target, y_pred_lr,
                             target_names=train.target_names))

# --- Approach 2: Simple LSTM ---
# Build vocabulary
word_counts = Counter()
for doc in train.data:
    word_counts.update(doc.lower().split())
vocab = {w: i+2 for i, (w, _) in enumerate(word_counts.most_common(5000))}
vocab['<PAD>'] = 0
vocab['<UNK>'] = 1

def encode_text(text, vocab, max_len=200):
    tokens = text.lower().split()[:max_len]
    ids = [vocab.get(t, 1) for t in tokens]
    ids += [0] * (max_len - len(ids))  # pad
    return ids

X_train_seq = torch.tensor([encode_text(t, vocab) for t in train.data])
X_test_seq = torch.tensor([encode_text(t, vocab) for t in test.data])
y_train_t = torch.tensor(train.target)
y_test_t = torch.tensor(test.target)

class TextLSTM(nn.Module):
    def __init__(self, vocab_size, embed_dim=64, hidden_dim=64,
                 num_classes=4):
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embed_dim, padding_idx=0)
        self.lstm = nn.LSTM(embed_dim, hidden_dim, batch_first=True)
        self.fc = nn.Linear(hidden_dim, num_classes)

    def forward(self, x):
        x = self.embedding(x)
        _, (h, _) = self.lstm(x)
        return self.fc(h.squeeze(0))

model = TextLSTM(len(vocab) + 2, num_classes=len(categories))
optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
criterion = nn.CrossEntropyLoss()

train_loader = DataLoader(TensorDataset(X_train_seq, y_train_t),
                           batch_size=32, shuffle=True)

for epoch in range(5):
    model.train()
    total_loss = 0
    for X_batch, y_batch in train_loader:
        optimizer.zero_grad()
        out = model(X_batch)
        loss = criterion(out, y_batch)
        loss.backward()
        optimizer.step()
        total_loss += loss.item()
    print(f"Epoch {epoch+1}, Loss: {total_loss/len(train_loader):.4f}")

model.eval()
with torch.no_grad():
    y_pred_lstm = model(X_test_seq).argmax(dim=1).numpy()

print("\n=== Simple LSTM ===")
print(classification_report(test.target, y_pred_lstm,
                             target_names=train.target_names))
```

:::tip
TF-IDF + logistic regression is a surprisingly strong baseline for text classification. It often matches or beats simple neural networks and trains in seconds vs. minutes. Always try it first.
:::

## Connections

- [Data Science Foundations](/data-science/foundations/) — statistics and preprocessing that feed into everything here
- [Machine Learning](/data-science/learning/) — classical algorithms, optimization, and evaluation
- [Python](/python/) — implementation language for all examples
- [Algorithms](/algorithms/) — graph algorithms, computational complexity
