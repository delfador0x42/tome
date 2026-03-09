# Natural Language Processing

## What's Actually Happening

Text is a sequence of symbols. Computers need numbers. NLP bridges the gap: convert text to numerical representations, then apply ML. The quality of your text representation determines everything downstream. Garbage encoding → garbage model.

In security: classifying log messages, extracting IOCs from reports, detecting phishing emails, topic modeling threat intelligence, summarizing vulnerability disclosures.

## Text Processing (13.1a-d, 13.2a-d)

### Tokenization (13.1a)

Split text into units. The choice of unit changes what the model can learn.

```python
import re
from collections import Counter

text = "The attacker exploited CVE-2023-1234 via a crafted HTTP request."

# Whitespace tokenization: crude but fast
tokens_ws = text.split()

# Regex tokenization: handle punctuation
tokens_re = re.findall(r'\b\w+\b', text.lower())
# ['the', 'attacker', 'exploited', 'cve', '2023', '1234', 'via', 'a', 'crafted', 'http', 'request']

# NLTK word tokenizer: handles contractions, edge cases
import nltk
tokens_nltk = nltk.word_tokenize(text)

# Subword tokenization (BPE): what modern models use
# Splits rare words into frequent subword units
# "exploited" → ["exploit", "ed"]
# Vocabulary is finite, handles unseen words.
```

### Stemming (13.1b)

Chop suffixes to reduce words to approximate roots. Fast, aggressive, sometimes wrong.

```python
from nltk.stem import PorterStemmer

stemmer = PorterStemmer()
words = ['running', 'runs', 'ran', 'runner', 'exploitation', 'exploited']
stems = [stemmer.stem(w) for w in words]
# ['run', 'run', 'ran', 'runner', 'exploit', 'exploit']
# Note: 'ran' → 'ran' (not 'run'). Stemming is heuristic, not linguistic.
```

### Lemmatization (13.1c)

Reduce words to their dictionary form (lemma) using morphological analysis. Slower but linguistically correct.

```python
from nltk.stem import WordNetLemmatizer
nltk.download('wordnet', quiet=True)

lemmatizer = WordNetLemmatizer()
print(lemmatizer.lemmatize('running', pos='v'))  # 'run'
print(lemmatizer.lemmatize('ran', pos='v'))       # 'run'
print(lemmatizer.lemmatize('better', pos='a'))    # 'good'
```

### Stop Words (13.1d)

High-frequency words with little semantic content: "the", "is", "at", "which". Remove them to reduce noise and dimensionality.

```python
from nltk.corpus import stopwords
nltk.download('stopwords', quiet=True)

stops = set(stopwords.words('english'))
tokens_filtered = [t for t in tokens_re if t not in stops]
# Removes: 'the', 'a', 'via'
# Keeps: 'attacker', 'exploited', 'cve', '2023', '1234', 'crafted', 'http', 'request'

# Caution: in some domains, stop words matter.
# "not malicious" vs "malicious" --- removing "not" changes meaning.
```

### Full Pipeline

```python
def preprocess(text):
    text = text.lower()
    tokens = re.findall(r'\b\w+\b', text)
    tokens = [t for t in tokens if t not in stops and len(t) > 2]
    lemmatizer = WordNetLemmatizer()
    tokens = [lemmatizer.lemmatize(t) for t in tokens]
    return tokens
```

## Text Representations (13.3a-c, 13.4a-c)

### Bag of Words (13.3a)

Each document becomes a vector of word counts. Loses word order entirely.

```python
from sklearn.feature_extraction.text import CountVectorizer

docs = [
    "malware detected in network traffic",
    "network traffic analysis report",
    "malware analysis and detection methods"
]

vectorizer = CountVectorizer()
X_bow = vectorizer.fit_transform(docs)
# Sparse matrix: (3, vocab_size). Each cell = count of that word in that doc.
print(vectorizer.get_feature_names_out())
print(X_bow.toarray())
```

### TF-IDF (13.3b)

Term Frequency * Inverse Document Frequency. Words that appear often in one document but rarely across documents get high weight. Common words get downweighted.

```python
from sklearn.feature_extraction.text import TfidfVectorizer

tfidf = TfidfVectorizer(max_features=5000, min_df=2, max_df=0.95)
X_tfidf = tfidf.fit_transform(docs)
# Each value: TF(word, doc) * log(N / DF(word))
# "malware" in a malware report → high TF, moderate IDF → moderate weight
# "the" everywhere → high TF, low IDF → low weight
```

TF-IDF is still the baseline for text classification. It works. Start here. n-grams extend it: `ngram_range=(1, 2)` captures bigrams like "buffer overflow" as single features.

### Word Embeddings (13.3c)

Dense, low-dimensional vectors where similar words are close. Captures semantic relationships.

```python
# Pre-trained Word2Vec / GloVe
import gensim.downloader as api
model = api.load('glove-wiki-gigaword-100')  # 100-dim GloVe vectors

# Semantic similarity
model.most_similar('exploit')
# [('vulnerability', 0.72), ('flaw', 0.68), ...]

# Semantic arithmetic
# king - man + woman ≈ queen
result = model.most_similar(positive=['king', 'woman'], negative=['man'])

# Document embedding: average word vectors
def doc_embedding(tokens, model, dim=100):
    vecs = [model[t] for t in tokens if t in model]
    if not vecs:
        return np.zeros(dim)
    return np.mean(vecs, axis=0)
```

Word2Vec (CBOW / Skip-gram) learns embeddings by predicting context words from target or vice versa. GloVe learns from global co-occurrence statistics. Both produce fixed vectors per word --- a word has the same embedding regardless of context. Contextual embeddings (BERT, GPT) solve this but require much more compute.

## NLP Applications (13.5a-e)

### Text Classification (13.5a)

```python
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score

# Standard pipeline: TF-IDF + classifier
pipe = Pipeline([
    ('tfidf', TfidfVectorizer(max_features=10000, ngram_range=(1, 2))),
    ('clf', LogisticRegression(max_iter=1000))
])

# texts = list of strings, labels = list of class labels
# scores = cross_val_score(pipe, texts, labels, cv=5, scoring='accuracy')
# print(f"CV accuracy: {scores.mean():.3f} ± {scores.std():.3f}")
```

For security: malware family classification from reports, phishing detection from email text, CVE severity prediction from descriptions.

### Named Entity Recognition (13.5b)

Extract structured entities from unstructured text: IP addresses, CVE IDs, malware names, file hashes.

```python
import spacy
nlp = spacy.load('en_core_web_sm')

text = "The APT28 group used CVE-2023-1234 to target systems at 192.168.1.1"
doc = nlp(text)

for ent in doc.ents:
    print(f"{ent.text:20s} → {ent.label_}")

# Custom patterns for security entities
from spacy.matcher import Matcher
matcher = Matcher(nlp.vocab)
# Match CVE patterns: CVE-YYYY-NNNN+
pattern = [{"TEXT": {"REGEX": r"CVE-\d{4}-\d{4,}"}}]
matcher.add("CVE", [pattern])
```

### POS Tagging (13.5c)

Part-of-speech tagging: label each word as noun, verb, adjective, etc.

```python
doc = nlp("The attacker exploited a critical vulnerability")
for token in doc:
    print(f"{token.text:15s} {token.pos_:6s} {token.dep_:10s}")
# attacker        NOUN   nsubj
# exploited       VERB   ROOT
# vulnerability   NOUN   dobj
```

POS tags feed into NER, dependency parsing, and information extraction pipelines.

### Topic Modeling (13.5d)

Discover latent topics across a corpus. Each document is a mixture of topics. Each topic is a distribution over words.

```python
from sklearn.decomposition import LatentDirichletAllocation

# Input: document-term matrix (TF or count)
vectorizer = CountVectorizer(max_features=5000, min_df=5, max_df=0.9)
X_counts = vectorizer.fit_transform(docs)

lda = LatentDirichletAllocation(n_components=10, random_state=42)
lda.fit(X_counts)

# Top words per topic
feature_names = vectorizer.get_feature_names_out()
for topic_idx, topic in enumerate(lda.components_):
    top_words = [feature_names[i] for i in topic.argsort()[-10:]]
    print(f"Topic {topic_idx}: {', '.join(top_words)}")

# Document-topic distribution
doc_topics = lda.transform(X_counts)  # (n_docs, n_topics)
```

### Text Summarization (13.5e)

**Extractive**: select the most important sentences from the original text.

```python
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

def extractive_summary(text, n_sentences=3):
    sentences = nltk.sent_tokenize(text)
    if len(sentences) <= n_sentences:
        return text

    tfidf = TfidfVectorizer()
    tfidf_matrix = tfidf.fit_transform(sentences)

    # Score each sentence by similarity to document centroid
    centroid = tfidf_matrix.mean(axis=0)
    scores = cosine_similarity(tfidf_matrix, centroid).flatten()

    top_idx = scores.argsort()[-n_sentences:]
    top_idx = sorted(top_idx)  # preserve original order
    return ' '.join([sentences[i] for i in top_idx])
```

**Abstractive**: generate new text that captures the meaning. Requires seq2seq or transformer models (BART, T5, GPT). Beyond sklearn --- use HuggingFace transformers library.

## Evaluation (13.6a-b)

### Topic Model Evaluation (13.6a)

```python
# Perplexity: lower is better. How well the model predicts held-out words.
perplexity = lda.perplexity(X_counts_test)

# Coherence: do top words in each topic actually co-occur?
# Higher coherence = more interpretable topics.
# Use gensim's CoherenceModel for proper computation.
from gensim.models.coherencemodel import CoherenceModel
# coherence_model = CoherenceModel(model=gensim_lda, texts=tokenized_docs,
#                                   dictionary=dictionary, coherence='c_v')
```

### Summarization Evaluation (13.6b)

```python
# ROUGE: overlap between generated and reference summaries
# ROUGE-1: unigram overlap, ROUGE-2: bigram, ROUGE-L: longest common subsequence
# pip install rouge-score
from rouge_score import rouge_scorer
scorer = rouge_scorer.RougeScorer(['rouge1', 'rouge2', 'rougeL'], use_stemmer=True)
scores = scorer.score("reference summary text here", "generated summary text here")
# scores['rouge1'].fmeasure, scores['rouge2'].fmeasure, etc.
```

## Implementation: Text Classification (13.7a)

Full pipeline from raw text to evaluated model.

```python
from sklearn.datasets import fetch_20newsgroups
from sklearn.pipeline import Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

# Load data
cats = ['comp.graphics', 'sci.med', 'rec.sport.baseball', 'talk.politics.misc']
data = fetch_20newsgroups(subset='all', categories=cats, remove=('headers', 'footers'))

X_train, X_test, y_train, y_test = train_test_split(
    data.data, data.target, test_size=0.2, random_state=42)

# Pipeline
pipe = Pipeline([
    ('tfidf', TfidfVectorizer(max_features=10000, ngram_range=(1, 2),
                               min_df=3, max_df=0.9)),
    ('clf', MultinomialNB(alpha=0.1))
])

pipe.fit(X_train, y_train)
y_pred = pipe.predict(X_test)
print(classification_report(y_test, y_pred, target_names=data.target_names))
```

## Implementation: Topic Modeling (13.7b)

```python
from sklearn.decomposition import NMF, LatentDirichletAllocation

vectorizer = TfidfVectorizer(max_features=5000, min_df=5, max_df=0.9)
X = vectorizer.fit_transform(data.data)
feature_names = vectorizer.get_feature_names_out()

# NMF: non-negative matrix factorization. Often sharper topics than LDA.
nmf = NMF(n_components=len(cats), random_state=42)
W = nmf.fit_transform(X)  # document-topic matrix
H = nmf.components_        # topic-word matrix

for i, topic in enumerate(H):
    top = [feature_names[j] for j in topic.argsort()[-8:]]
    print(f"Topic {i}: {', '.join(top)}")

# Assign dominant topic to each document
dominant_topic = W.argmax(axis=1)
```

NMF produces parts-based decompositions (additive, non-negative). LDA is probabilistic (proper generative model, can compute perplexity). In practice, NMF topics are often more interpretable and faster to compute.
