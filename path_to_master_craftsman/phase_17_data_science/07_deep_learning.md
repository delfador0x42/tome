# Deep Learning

## What's Actually Happening

A neural network is a chain of matrix multiplications interleaved with nonlinear functions. Each layer transforms its input into a representation more useful for the task. "Deep" means many layers. Depth lets the network learn hierarchical features: edges → textures → parts → objects.

At the hardware level: forward pass multiplies large matrices (GPU-parallel), loss function measures error, backpropagation computes gradients via chain rule (reverse-mode autodiff), optimizer updates weights. Repeat billions of times.

```python
import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, TensorDataset
import numpy as np
```

## The Foundation: A Training Loop

Every deep learning model follows this pattern. Memorize it.

```python
def train(model, train_loader, criterion, optimizer, epochs=10):
    model.train()
    for epoch in range(epochs):
        total_loss = 0
        for X_batch, y_batch in train_loader:
            optimizer.zero_grad()          # reset gradients
            output = model(X_batch)        # forward pass
            loss = criterion(output, y_batch)  # compute loss
            loss.backward()                # backpropagation
            optimizer.step()               # update weights
            total_loss += loss.item()
        print(f"Epoch {epoch+1}: loss={total_loss/len(train_loader):.4f}")

def evaluate(model, test_loader):
    model.eval()
    correct, total = 0, 0
    with torch.no_grad():  # no gradient computation during eval
        for X_batch, y_batch in test_loader:
            output = model(X_batch)
            preds = output.argmax(dim=1)
            correct += (preds == y_batch).sum().item()
            total += len(y_batch)
    return correct / total
```

## Dense (Fully Connected) Networks

The simplest architecture. Every neuron connects to every neuron in the next layer.

```python
class DenseNet(nn.Module):
    def __init__(self, input_dim, hidden_dim, num_classes):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(hidden_dim // 2, num_classes)
        )

    def forward(self, x):
        return self.net(x)

# Usage
model = DenseNet(input_dim=784, hidden_dim=256, num_classes=10)
criterion = nn.CrossEntropyLoss()
optimizer = optim.Adam(model.parameters(), lr=1e-3)
```

Key components:
- **ReLU**: f(x) = max(0, x). Cheap, sparse activation. Avoids vanishing gradients. Default choice.
- **Dropout**: randomly zero out neurons during training. Prevents co-adaptation. A form of ensemble averaging.
- **CrossEntropyLoss**: combines LogSoftmax + NLLLoss. Standard for classification.

## Convolutional Neural Networks (9.1a, 9.2a)

Exploit spatial structure. A convolution slides a small filter across the input, computing dot products. Local connectivity + weight sharing = parameter efficient + translation invariant.

```python
class CNN(nn.Module):
    def __init__(self, num_classes=10):
        super().__init__()
        self.features = nn.Sequential(
            # Conv2d(in_channels, out_channels, kernel_size)
            nn.Conv2d(1, 32, 3, padding=1),   # 28x28 → 28x28, 32 filters
            nn.ReLU(),
            nn.MaxPool2d(2),                    # 28x28 → 14x14
            nn.Conv2d(32, 64, 3, padding=1),   # 14x14 → 14x14, 64 filters
            nn.ReLU(),
            nn.MaxPool2d(2),                    # 14x14 → 7x7
        )
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Linear(64 * 7 * 7, 128),
            nn.ReLU(),
            nn.Dropout(0.5),
            nn.Linear(128, num_classes)
        )

    def forward(self, x):
        x = self.features(x)
        return self.classifier(x)

# For 28x28 grayscale images (MNIST-style)
model = CNN()
# Input shape: (batch, channels, height, width) = (64, 1, 28, 28)
```

What each layer learns (approximately):
- Layer 1: edges, gradients
- Layer 2: textures, corners, simple shapes
- Layer 3+: parts, object components
- Final layers: class-specific patterns

```python
# 1D convolution for sequence data (network packets, logs)
class Conv1DClassifier(nn.Module):
    def __init__(self, input_channels, seq_len, num_classes):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv1d(input_channels, 64, kernel_size=5, padding=2),
            nn.ReLU(),
            nn.MaxPool1d(2),
            nn.Conv1d(64, 128, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.AdaptiveAvgPool1d(1)
        )
        self.fc = nn.Linear(128, num_classes)

    def forward(self, x):
        x = self.conv(x).squeeze(-1)
        return self.fc(x)
```

## Recurrent Neural Networks (9.1b, 9.2b)

Process sequences one step at a time, maintaining hidden state. The hidden state is a compressed summary of everything seen so far.

```python
# Vanilla RNN: h_t = tanh(W_hh * h_{t-1} + W_xh * x_t + b)
# Problem: gradient vanishes/explodes over long sequences.
```

### LSTM

Long Short-Term Memory. Adds a cell state with gating mechanisms that control what to remember, forget, and output. Solves vanishing gradient for sequences up to ~200 steps.

```python
class LSTMClassifier(nn.Module):
    def __init__(self, input_dim, hidden_dim, num_classes, num_layers=2):
        super().__init__()
        self.lstm = nn.LSTM(input_dim, hidden_dim, num_layers=num_layers,
                            batch_first=True, dropout=0.3)
        self.fc = nn.Linear(hidden_dim, num_classes)

    def forward(self, x):
        # x: (batch, seq_len, input_dim)
        lstm_out, (h_n, c_n) = self.lstm(x)
        # Use final hidden state for classification
        return self.fc(h_n[-1])

# Sequence of 100 timesteps, 16 features each
model = LSTMClassifier(input_dim=16, hidden_dim=64, num_classes=5)
# Input: (batch=32, seq_len=100, features=16)
```

LSTM gates:
- **Forget gate**: what to discard from cell state
- **Input gate**: what new information to store
- **Output gate**: what to expose as hidden state

Each gate is a sigmoid (0-1), element-wise multiplied with candidates. Three gates = three learned linear transformations.

### Seq2Seq

Encoder LSTM reads input sequence into a fixed-length context vector. Decoder LSTM generates output sequence from that vector. Used for translation, summarization, any sequence-to-sequence mapping.

```python
class Seq2Seq(nn.Module):
    def __init__(self, input_dim, hidden_dim, output_dim):
        super().__init__()
        self.encoder = nn.LSTM(input_dim, hidden_dim, batch_first=True)
        self.decoder = nn.LSTM(output_dim, hidden_dim, batch_first=True)
        self.fc = nn.Linear(hidden_dim, output_dim)

    def forward(self, src, tgt):
        _, (h, c) = self.encoder(src)
        dec_out, _ = self.decoder(tgt, (h, c))
        return self.fc(dec_out)
```

Modern alternative: Transformers use self-attention instead of recurrence. Parallel computation, better long-range dependencies, but more memory. Transformers have largely replaced LSTMs for NLP.

## Deep Generative Models (9.1c, 9.2c)

### Autoencoders

Compress input to low-dimensional bottleneck, reconstruct. The bottleneck forces the network to learn efficient representations.

```python
class Autoencoder(nn.Module):
    def __init__(self, input_dim, latent_dim):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(input_dim, 128), nn.ReLU(),
            nn.Linear(128, 64), nn.ReLU(),
            nn.Linear(64, latent_dim)
        )
        self.decoder = nn.Sequential(
            nn.Linear(latent_dim, 64), nn.ReLU(),
            nn.Linear(64, 128), nn.ReLU(),
            nn.Linear(128, input_dim), nn.Sigmoid()
        )

    def forward(self, x):
        z = self.encoder(x)
        return self.decoder(z)

# Train with reconstruction loss
criterion = nn.MSELoss()
# loss = criterion(model(x), x)  --- reconstruct input
```

Use cases: anomaly detection (high reconstruction error = anomaly), denoising (train on corrupted input, reconstruct clean), pretraining (encoder weights transfer to supervised task).

### Variational Autoencoders (VAE)

Autoencoder with a probabilistic latent space. Encoder outputs mean and variance of a Gaussian; sample from it; decode. The loss has two terms: reconstruction + KL divergence (regularizes latent space to be smooth).

```python
class VAE(nn.Module):
    def __init__(self, input_dim, latent_dim):
        super().__init__()
        self.enc = nn.Sequential(nn.Linear(input_dim, 128), nn.ReLU())
        self.mu = nn.Linear(128, latent_dim)
        self.logvar = nn.Linear(128, latent_dim)
        self.dec = nn.Sequential(
            nn.Linear(latent_dim, 128), nn.ReLU(),
            nn.Linear(128, input_dim), nn.Sigmoid()
        )

    def encode(self, x):
        h = self.enc(x)
        return self.mu(h), self.logvar(h)

    def reparameterize(self, mu, logvar):
        std = torch.exp(0.5 * logvar)
        eps = torch.randn_like(std)
        return mu + eps * std  # differentiable sampling

    def forward(self, x):
        mu, logvar = self.encode(x)
        z = self.reparameterize(mu, logvar)
        return self.dec(z), mu, logvar

def vae_loss(recon, x, mu, logvar):
    recon_loss = nn.functional.binary_cross_entropy(recon, x, reduction='sum')
    kl = -0.5 * torch.sum(1 + logvar - mu.pow(2) - logvar.exp())
    return recon_loss + kl
```

VAEs generate smooth, continuous latent spaces. Interpolate between two points in latent space → smooth transition between data points.

### Generative Adversarial Networks (GAN)

Two networks competing: Generator creates fake data. Discriminator tries to distinguish real from fake. Both improve through adversarial training.

```python
class Generator(nn.Module):
    def __init__(self, latent_dim, output_dim):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(latent_dim, 128), nn.ReLU(),
            nn.Linear(128, 256), nn.ReLU(),
            nn.Linear(256, output_dim), nn.Tanh()
        )

    def forward(self, z):
        return self.net(z)

class Discriminator(nn.Module):
    def __init__(self, input_dim):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 256), nn.LeakyReLU(0.2),
            nn.Linear(256, 128), nn.LeakyReLU(0.2),
            nn.Linear(128, 1), nn.Sigmoid()
        )

    def forward(self, x):
        return self.net(x)

# Training: alternate between discriminator and generator updates
# D: maximize log(D(real)) + log(1 - D(G(z)))
# G: minimize log(1 - D(G(z)))  --- or maximize log(D(G(z)))
```

GANs produce sharp, realistic samples but are notoriously hard to train: mode collapse (generator only produces one type of output), training instability, no good stopping criterion. Wasserstein GAN and spectral normalization help stability.
