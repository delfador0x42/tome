---
title: Cryptography
description: Confidentiality, integrity, authentication — the primitives that secure everything.
sidebar:
  order: 10
---

Three goals. Every cryptographic system exists to achieve some combination of these:

- **Confidentiality** — only the intended recipient reads the message
- **Integrity** — the message hasn't been tampered with
- **Authentication** — the message is from who it claims to be

Every protocol you use — TLS, SSH, JWT, disk encryption, code signing — is a combination of these three.

## Symmetric Encryption

Same key encrypts and decrypts. Fast. Hardware-accelerated on modern CPUs (AES-NI instruction set).

### AES (Advanced Encryption Standard)

Block cipher. Operates on 128-bit (16-byte) blocks. Key sizes: 128, 192, or 256 bits. AES itself just transforms one block — the **mode of operation** determines how to handle messages longer than 16 bytes.

**ECB (Electronic Codebook)** — Encrypt each block independently. Identical plaintext blocks produce identical ciphertext blocks.

```
Plaintext:  [Block A] [Block B] [Block A] [Block C]
Ciphertext: [X1]      [X2]      [X1]      [X3]
                                  ^^^ same as first — pattern leaked
```

:::danger[Never use ECB]
ECB reveals patterns in the data. The classic demonstration: encrypt a bitmap image with ECB and the image is still recognizable in the ciphertext. This is not a theoretical weakness — it completely breaks confidentiality for structured data.
:::

**CBC (Cipher Block Chaining)** — XOR each plaintext block with the previous ciphertext block before encrypting. Requires an IV (initialization vector) for the first block. Better than ECB, but sequential — can't parallelize encryption.

**CTR (Counter)** — Turn the block cipher into a stream cipher. Encrypt a nonce + counter value, XOR the result with plaintext. Each block uses a different counter, so encryption is parallelizable. Decryption is the same operation.

**GCM (Galois/Counter Mode)** — CTR mode + an authentication tag computed via Galois field multiplication. Provides both encryption AND integrity verification in one pass. **This is the standard.** AES-256-GCM is what TLS 1.3 uses.

### ChaCha20-Poly1305

Alternative to AES-GCM. ChaCha20 is the cipher (stream cipher, not block cipher). Poly1305 computes the authentication tag. Faster in software on CPUs without AES hardware acceleration. Used by Google (HTTPS), WireGuard (VPN), SSH.

```python
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import os

# AES-256-GCM
key = AESGCM.generate_key(bit_length=256)  # 32 bytes
aead = AESGCM(key)
nonce = os.urandom(12)                      # 96-bit nonce

# Encrypt — associated data is authenticated but not encrypted
ct = aead.encrypt(nonce, b"secret data", b"associated data")

# Decrypt — fails if ciphertext OR associated data was modified
pt = aead.decrypt(nonce, ct, b"associated data")
```

:::danger[Nonce reuse kills you]
Never reuse a nonce with the same key. AES-GCM with a repeated nonce leaks the authentication key AND allows plaintext recovery. With two messages encrypted under the same (key, nonce), an attacker can XOR the ciphertexts to get the XOR of the plaintexts — and recover the Poly hash key. Generate a random 96-bit nonce for every encryption operation. At 2^48 messages with random nonces, collision probability reaches the danger zone — rotate keys before that.
:::

## Asymmetric Encryption

Two keys: public and private. Mathematically linked but computationally infeasible to derive the private key from the public key. Encrypt with public key, decrypt with private key. Or: sign with private key, verify with public key.

### RSA

Based on the difficulty of factoring the product of two large primes. Key sizes: 2048 bits minimum, 4096 for high security. Slow compared to symmetric encryption — RSA is ~1000x slower than AES. Used for key exchange and digital signatures, never for bulk data encryption.

```
Key generation:
1. Pick two large primes p, q
2. n = p × q                    (public modulus)
3. φ(n) = (p-1)(q-1)
4. Choose e (typically 65537)    (public exponent)
5. Compute d where e×d ≡ 1 mod φ(n)  (private exponent)

Public key:  (n, e)
Private key: (n, d)

Encrypt: c = m^e mod n
Decrypt: m = c^d mod n
```

### Elliptic Curve Cryptography (ECC)

Same asymmetric concept, different math. Points on an elliptic curve over a finite field. The hard problem: given points P and Q = kP, finding k (the discrete log) is infeasible.

Key advantage — **smaller keys for equivalent security**:

| Security Level | RSA Key Size | ECC Key Size |
|---------------|-------------|-------------|
| 128-bit | 3072 bits | 256 bits |
| 192-bit | 7680 bits | 384 bits |
| 256-bit | 15360 bits | 521 bits |

- **ECDHE** — Elliptic Curve Diffie-Hellman Ephemeral (key exchange)
- **ECDSA** — Elliptic Curve Digital Signature Algorithm
- **Ed25519** — EdDSA signature scheme using Curve25519. Fast, constant-time, no bad parameter choices. Modern preferred choice.

### Key Exchange (Diffie-Hellman)

Two parties agree on a shared secret over an insecure channel. Neither ever sends the secret.

```
Alice                              Bob
─────                              ───
Pick private: a                    Pick private: b
Compute: A = g^a mod p             Compute: B = g^b mod p

         A ──────────────────────►
         ◄────────────────────── B

Compute: s = B^a mod p             Compute: s = A^b mod p
       = (g^b)^a mod p                    = (g^a)^b mod p
       = g^(ab) mod p                     = g^(ab) mod p
         └───────── same secret ─────────┘

Eavesdropper sees: g, p, A, B
Computing s from these requires solving the discrete logarithm — infeasible for large p.
```

**ECDHE** — Same idea with elliptic curves. "Ephemeral" means a new key pair per session. This provides **forward secrecy**: if the server's long-term private key is compromised tomorrow, past sessions remain encrypted because each session used a unique ephemeral key that's already been discarded.

:::tip[Forward secrecy is non-negotiable]
Any TLS configuration without ECDHE is storing a ticking time bomb. An attacker can record encrypted traffic today and decrypt it years later if they ever obtain the server's private key. ECDHE makes each session independent.
:::

## Hashing

One-way function. Maps arbitrary-length data to a fixed-size output. Properties:

1. **Deterministic** — same input always produces the same hash
2. **One-way** — cannot recover input from hash
3. **Avalanche** — flipping one input bit changes ~50% of output bits
4. **Collision-resistant** — infeasible to find two inputs with the same hash

```python
import hashlib

# Same input, same hash — always
hashlib.sha256(b"hello").hexdigest()
# '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'

# One byte different, completely different hash
hashlib.sha256(b"hellp").hexdigest()
# '3a13e78e5fb67c4e1a17e14d645843e5ccb0ab2b0486ba4c1f760c054d09a20c'
```

**SHA-256** — 256-bit output. The workhorse. Used for integrity checks, digital signatures, Merkle trees, blockchain.

**SHA-3** — Different internal design (Keccak sponge construction). Not a replacement for SHA-2 — an alternative if SHA-2 is ever broken. Both are secure.

**BLAKE2 / BLAKE3** — Faster than SHA-2 in software, equally secure. BLAKE3 is parallelizable (uses a Merkle tree internally). Used in modern systems: Argon2 uses BLAKE2 internally, WireGuard uses BLAKE2s.

:::caution[Hashing is NOT password storage]
SHA-256 processes billions of hashes per second on a GPU. An attacker with a wordlist of 10 billion common passwords can hash all of them in seconds. Hashes are designed to be fast. Password storage needs to be slow. See the next section.
:::

## Password Hashing

Special-purpose functions designed to be slow and memory-intensive. The cost is configurable — increase it as hardware gets faster.

**bcrypt** — Based on the Blowfish cipher. Adjustable cost factor (rounds = 2^cost iterations). Industry standard for years. Cost factor 12 takes ~250ms — that's 250ms per password attempt for an attacker.

```python
import bcrypt

# Hash a password (salt is generated automatically)
hashed = bcrypt.hashpw(b"password", bcrypt.gensalt(rounds=12))
# b'$2b$12$LJ3m4ys3Lg.../...'

# Verify
valid = bcrypt.checkpw(b"password", hashed)    # True
wrong = bcrypt.checkpw(b"wrong", hashed)       # False
```

**scrypt** — Memory-hard. Requires large amounts of RAM in addition to CPU time. Defeats GPU/ASIC attacks because GPUs have limited memory per core.

**Argon2** — Winner of the 2015 Password Hashing Competition. Memory-hard AND time-hard. Three variants:
- **Argon2d** — data-dependent access pattern, faster, vulnerable to side-channel attacks
- **Argon2i** — data-independent access pattern, resistant to side-channel attacks
- **Argon2id** — hybrid, recommended for password hashing

**Salt** — Random bytes (16+ bytes) prepended to the password before hashing. Each password gets a unique salt, stored alongside the hash. Without salt, identical passwords produce identical hashes — and an attacker can precompute a rainbow table (password → hash mapping) once and crack all matching hashes instantly.

```
Without salt:
  hash("password") = 5e884898...     ← same for ALL users with this password

With salt:
  hash("password" + "a1b2c3") = 9f3e...   ← unique per user
  hash("password" + "d4e5f6") = 2c7b...   ← different salt, different hash
```

## Digital Signatures

Prove that a message came from the holder of a private key and hasn't been modified since signing.

```
Signing:
1. Hash the message:           h = SHA-256(message)
2. Encrypt hash with private key:  sig = Sign(h, private_key)
3. Send:                       (message, sig)

Verification:
1. Hash the message:           h = SHA-256(message)
2. Decrypt signature with public key:  h' = Verify(sig, public_key)
3. Compare:                    h == h'  →  authentic and unmodified
```

Where signatures are used:
- **TLS certificates** — CA signs the server's public key. Browser trusts the CA's public key. Chain of trust.
- **Code signing** — OS verifies software came from a known developer (Apple's codesign, Windows Authenticode)
- **Git commits** — `git commit -S` signs with GPG/SSH key. Proves the committer has the private key.
- **JWT tokens** — Server signs claims (user ID, roles). Stateless authentication — no database lookup needed to verify.
- **Software updates** — Package managers verify signatures before installing. Prevents supply chain attacks.

:::note
A digital signature does NOT encrypt the message. It only proves authenticity and integrity. If you need confidentiality too, encrypt separately. This is a common misconception.
:::

## TLS — Tying It All Together

TLS 1.3 uses every primitive covered above. Here's the handshake:

```
Client                                  Server
──────                                  ──────
ClientHello
  - supported cipher suites
  - client random
  - ECDHE key share (public)  ────────►
                                        ServerHello
                                          - chosen cipher suite
                                          - server random
                                          - ECDHE key share (public)
                                        Certificate
                                          - server's X.509 cert (contains public key)
                                          - signed by Certificate Authority
                                        CertificateVerify
                                          - signature over handshake transcript
                              ◄────────   (proves server holds the private key)

Both sides compute:
  shared_secret = ECDHE(client_private, server_public)
                = ECDHE(server_private, client_public)

Derive keys:
  HKDF(shared_secret + randoms) → client_write_key, server_write_key

All further traffic:
  AES-256-GCM(key, nonce, plaintext) ←→ encrypted application data
```

**What each primitive provides:**
- **ECDHE** — key exchange (forward secrecy)
- **Ed25519 / RSA** — server authentication (CertificateVerify)
- **X.509 certificate** — binds public key to domain name, signed by CA
- **AES-256-GCM** — symmetric encryption + integrity for all application data
- **HKDF** — key derivation from shared secret

:::tip[TLS 1.3 removed the bad stuff]
No RSA key exchange (no forward secrecy). No CBC mode (padding oracle attacks). No RC4, DES, 3DES. No renegotiation. Fewer round trips (1-RTT, sometimes 0-RTT). If your server supports TLS 1.0/1.1, disable them.
:::

## Common Mistakes

**Rolling your own crypto** — Don't. Cryptographic implementations have subtle requirements: constant-time comparisons, proper nonce generation, side-channel resistance. Use established libraries: libsodium, OpenSSL, the `cryptography` Python package.

**Using ECB mode** — Reveals patterns. Always use GCM or CTR+HMAC.

**Reusing nonces** — Catastrophic for AES-GCM and ChaCha20-Poly1305. Each (key, nonce) pair must be unique across all messages ever encrypted.

**Using MD5 or SHA-1** — Both have known collision attacks. MD5 collisions can be generated in seconds. SHA-1 was practically broken in 2017 (SHAttered). Use SHA-256 or SHA-3.

**Encrypt without authenticate** — Encryption without a MAC (message authentication code) produces malleable ciphertext — an attacker can modify the ciphertext and the recipient won't know. Always use authenticated encryption (AES-GCM, ChaCha20-Poly1305) or Encrypt-then-MAC.

**Timing attacks on hash comparison** — String `==` returns early on first mismatch. An attacker submitting forged MACs can determine the correct MAC one byte at a time by measuring response times. Always use constant-time comparison:

```python
import hmac
# WRONG — leaks timing information
if computed_mac == received_mac:
    pass

# RIGHT — constant-time comparison
if hmac.compare_digest(computed_mac, received_mac):
    pass
```

**Using raw RSA** — Textbook RSA (m^e mod n) is deterministic and vulnerable to chosen-plaintext attacks. Always use padding: OAEP for encryption, PSS for signatures.

## Experiment

```python
import hashlib
from cryptography.hazmat.primitives.asymmetric import rsa, padding, ec
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import os

# --- Hashing ---
data = b"measure this"
sha256 = hashlib.sha256(data).hexdigest()
print(f"SHA-256: {sha256}")

# Flip one bit, observe avalanche
data2 = b"measure thit"  # last byte changed
sha256_2 = hashlib.sha256(data2).hexdigest()
print(f"SHA-256: {sha256_2}")
# Count differing hex characters — roughly half will differ

# --- Symmetric encryption (AES-256-GCM) ---
key = AESGCM.generate_key(bit_length=256)
aead = AESGCM(key)
nonce = os.urandom(12)
ct = aead.encrypt(nonce, b"secret message", b"context")
pt = aead.decrypt(nonce, ct, b"context")
assert pt == b"secret message"

# Tamper with ciphertext — decryption will fail
try:
    tampered = ct[:-1] + bytes([ct[-1] ^ 1])
    aead.decrypt(nonce, tampered, b"context")
except Exception as e:
    print(f"Tamper detected: {e}")

# --- Asymmetric (RSA) ---
private_key = rsa.generate_private_key(
    public_exponent=65537,
    key_size=2048,
)
public_key = private_key.public_key()

# Sign
message = b"authenticate this"
signature = private_key.sign(
    message,
    padding.PSS(
        mgf=padding.MGF1(hashes.SHA256()),
        salt_length=padding.PSS.MAX_LENGTH
    ),
    hashes.SHA256()
)

# Verify
public_key.verify(
    signature,
    message,
    padding.PSS(
        mgf=padding.MGF1(hashes.SHA256()),
        salt_length=padding.PSS.MAX_LENGTH
    ),
    hashes.SHA256()
)
print("Signature valid")

# --- Asymmetric (Ed25519) ---
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
private_key = Ed25519PrivateKey.generate()
signature = private_key.sign(b"authenticate this")
private_key.public_key().verify(signature, b"authenticate this")
print("Ed25519 signature valid")
```

## Connections

- **Secure coding** — crypto is the mechanism, secure coding is the discipline. Knowing AES-GCM exists is useless if you hardcode the key or log the plaintext.
- **Binary protections** — code signing uses digital signatures. ASLR/DEP are orthogonal defenses, but secure boot chains depend on signature verification at every stage.
- **Networking** — TLS secures TCP streams. mTLS (mutual TLS) authenticates both sides. Certificate pinning prevents MITM with rogue CAs.
- **Infrastructure** — PKI (Public Key Infrastructure) manages certificates at scale. ACME/Let's Encrypt automates issuance. HashiCorp Vault manages secrets and encryption keys.
