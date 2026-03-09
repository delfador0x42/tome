# Cryptography Fundamentals

Cryptography is not security. It is a tool that security systems use. A perfectly encrypted message sent to the wrong recipient is perfectly compromised. Understand what each primitive does, what it does not do, and when to use it.

## Symmetric Encryption

One key encrypts and decrypts. The sender and receiver share the same secret.

**AES (Advanced Encryption Standard)** --- block cipher. Operates on 16-byte blocks. Key sizes: 128, 192, or 256 bits. AES itself is a permutation of a single block. To encrypt more than 16 bytes, you need a mode of operation.

**Modes of operation:**
- **ECB** (Electronic Codebook) --- each block encrypted independently. Identical plaintext blocks produce identical ciphertext blocks. Never use ECB. The famous penguin image demonstrates this: encrypt a bitmap with ECB and you can still see the penguin.
- **CBC** (Cipher Block Chaining) --- each block XORed with previous ciphertext block before encryption. Requires an IV (initialization vector). Vulnerable to padding oracle attacks if error messages differ for bad padding vs bad data.
- **CTR** (Counter) --- turns AES into a stream cipher. Encrypts a counter to produce a keystream, XORs with plaintext. Parallelizable. Nonce must never repeat with the same key.
- **GCM** (Galois/Counter Mode) --- CTR mode plus authentication tag. Provides both confidentiality and integrity. This is the default choice for new designs.

**ChaCha20-Poly1305** --- stream cipher plus authenticator. Designed by Dan Bernstein. Faster than AES on platforms without AES hardware instructions (ARM without ARMv8 crypto extensions). Simpler to implement correctly. Used by WireGuard, TLS 1.3, and SSH.

### When to use what

- Data at rest (files, databases): AES-256-GCM or ChaCha20-Poly1305
- Data in transit: TLS handles this; internally it uses AES-GCM or ChaCha20-Poly1305
- Constrained devices with AES-NI: AES-GCM
- Constrained devices without AES-NI: ChaCha20-Poly1305
- **Never** roll your own mode. Use authenticated encryption (GCM or Poly1305).

## Asymmetric Encryption

Two keys: public and private. Encrypt with public, decrypt with private. Or: sign with private, verify with public.

**RSA** --- based on the difficulty of factoring the product of two large primes. Key sizes: 2048-bit minimum, 4096-bit recommended. Slow compared to symmetric. Used for key exchange and signatures, not bulk encryption. RSA encryption must use OAEP padding. PKCS#1 v1.5 padding has known chosen-ciphertext attacks.

**ECDH (Elliptic Curve Diffie-Hellman)** --- key agreement protocol. Two parties each generate an ephemeral key pair on an elliptic curve, exchange public keys, and derive a shared secret. The shared secret is then used as a symmetric key. Common curves: X25519 (Curve25519), P-256 (NIST).

**ECDSA / EdDSA** --- signature algorithms on elliptic curves. EdDSA (Ed25519) is deterministic --- it does not require a random nonce, eliminating an entire class of catastrophic implementation bugs (Sony PS3 ECDSA nonce reuse).

### Key exchange pattern

```
Alice                              Bob
generate ephemeral key pair        generate ephemeral key pair
  (a_priv, a_pub)                    (b_priv, b_pub)
             ---- a_pub ---->
             <---- b_pub ----
shared = ECDH(a_priv, b_pub)      shared = ECDH(b_priv, a_pub)
  (both compute the same value)
key = KDF(shared)                  key = KDF(shared)
  (derive symmetric key)
```

This gives forward secrecy: even if long-term keys are later compromised, past sessions remain secure because the ephemeral keys were destroyed.

## Hash Functions

A hash function maps arbitrary-length input to fixed-length output. Cryptographic hash functions have three properties:
1. **Pre-image resistance** --- given `h`, infeasible to find `m` such that `H(m) = h`
2. **Second pre-image resistance** --- given `m1`, infeasible to find `m2 != m1` such that `H(m1) = H(m2)`
3. **Collision resistance** --- infeasible to find any `m1 != m2` such that `H(m1) = H(m2)`

**SHA-256** --- 256-bit output. Part of the SHA-2 family. Standard choice. Fast on modern CPUs. Adequate security margin against known attacks.

**SHA-3 (Keccak)** --- 256-bit output (SHA3-256). Different internal structure from SHA-2 (sponge construction vs Merkle-Damgard). Use if you need diversity from SHA-2 or if specified by a standard.

**Hashes are NOT for passwords.** SHA-256 is fast. Attackers can compute billions of hashes per second on GPUs. Use bcrypt, scrypt, or Argon2 for password hashing --- they are intentionally slow and memory-hard.

## Encrypt and Decrypt: C with OpenSSL

### Symmetric encryption: AES-256-GCM

```c
#include <openssl/evp.h>
#include <string.h>

/* Returns ciphertext length, or -1 on error.
   Output buffer: ciphertext || 16-byte tag */
int aes_gcm_encrypt(const uint8_t *key,       /* 32 bytes */
                    const uint8_t *iv,        /* 12 bytes */
                    const uint8_t *plaintext, size_t pt_len,
                    uint8_t *out, uint8_t *tag) {
    EVP_CIPHER_CTX *ctx = EVP_CIPHER_CTX_new();
    if (!ctx) return -1;

    int len, ct_len;

    if (EVP_EncryptInit_ex(ctx, EVP_aes_256_gcm(), NULL, key, iv) != 1)
        goto fail;
    if (EVP_EncryptUpdate(ctx, out, &len, plaintext, pt_len) != 1)
        goto fail;
    ct_len = len;
    if (EVP_EncryptFinal_ex(ctx, out + len, &len) != 1)
        goto fail;
    ct_len += len;
    if (EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_GET_TAG, 16, tag) != 1)
        goto fail;

    EVP_CIPHER_CTX_free(ctx);
    return ct_len;

fail:
    EVP_CIPHER_CTX_free(ctx);
    return -1;
}

int aes_gcm_decrypt(const uint8_t *key, const uint8_t *iv,
                    const uint8_t *ciphertext, size_t ct_len,
                    const uint8_t *tag, uint8_t *out) {
    EVP_CIPHER_CTX *ctx = EVP_CIPHER_CTX_new();
    if (!ctx) return -1;

    int len, pt_len;

    if (EVP_EncryptInit_ex(ctx, EVP_aes_256_gcm(), NULL, key, iv) != 1)
        goto fail;
    if (EVP_DecryptUpdate(ctx, out, &len, ciphertext, ct_len) != 1)
        goto fail;
    pt_len = len;
    /* Set expected tag before finalizing */
    if (EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_TAG, 16, (void *)tag) != 1)
        goto fail;
    /* Final returns 0 if tag verification fails */
    if (EVP_DecryptFinal_ex(ctx, out + len, &len) != 1)
        goto fail;
    pt_len += len;

    EVP_CIPHER_CTX_free(ctx);
    return pt_len;

fail:
    EVP_CIPHER_CTX_free(ctx);
    return -1;
}
```

Compile: `gcc -o crypto crypto.c -lcrypto`

Key points:
- The IV (nonce) must be unique for every encryption with the same key. 12 bytes for GCM.
- The tag is 16 bytes. It authenticates both the ciphertext and (optionally) additional associated data.
- Always check the tag on decryption. If `EVP_DecryptFinal_ex` returns 0, the ciphertext was tampered with. Do not use the output.
- Generate keys and IVs with `RAND_bytes()`, not `rand()`.

### Python: simpler API

```python
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import os

key = AESGCM.generate_key(bit_length=256)
nonce = os.urandom(12)
aesgcm = AESGCM(key)

ciphertext = aesgcm.encrypt(nonce, plaintext, associated_data=None)
plaintext = aesgcm.decrypt(nonce, ciphertext, associated_data=None)
# decrypt raises InvalidTag if tampered
```

### Hashing in C

```c
#include <openssl/evp.h>

int sha256(const uint8_t *data, size_t len, uint8_t *out) {
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    if (!ctx) return -1;
    if (EVP_DigestInit_ex(ctx, EVP_sha256(), NULL) != 1) goto fail;
    if (EVP_DigestUpdate(ctx, data, len) != 1) goto fail;
    unsigned int md_len;
    if (EVP_DigestFinal_ex(ctx, out, &md_len) != 1) goto fail;
    EVP_MD_CTX_free(ctx);
    return (int)md_len;  /* 32 for SHA-256 */
fail:
    EVP_MD_CTX_free(ctx);
    return -1;
}
```

### Hashing in Python

```python
import hashlib

digest = hashlib.sha256(data).digest()     # 32 bytes
hex_str = hashlib.sha256(data).hexdigest() # 64 hex chars
```

## System-Wide Crypto Patterns

When integrating cryptography into a system:

1. **Key management is the hard part.** The algorithm is not the weak link. Storing, rotating, and distributing keys is where systems fail. Never hardcode keys. Use a key derivation function (HKDF) to derive per-purpose keys from a master key.

2. **Encrypt-then-MAC** (or use AEAD). Always authenticate ciphertext. Unauthenticated encryption lets attackers modify ciphertext, which in many systems leads to plaintext recovery.

3. **Nonce discipline.** Nonce reuse in GCM catastrophically reveals the authentication key. Use a counter or random 96-bit nonce. If you cannot guarantee uniqueness, use XChaCha20 with its 192-bit nonce (collision probability negligible).

4. **Constant-time comparisons.** When verifying MACs or hashes, use `CRYPTO_memcmp` or `hmac.compare_digest`. Standard `memcmp` returns early on the first differing byte, leaking information about the correct value through timing.

```c
/* VULNERABLE: timing side channel */
if (memcmp(computed_mac, received_mac, 32) == 0) { ... }

/* SAFE: constant-time comparison */
if (CRYPTO_memcmp(computed_mac, received_mac, 32) == 0) { ... }
```

---

**You should now be able to:**

- [ ] Explain the difference between symmetric and asymmetric encryption
- [ ] Name two symmetric ciphers and when to prefer each (AES-GCM vs ChaCha20)
- [ ] Explain why ECB mode is insecure
- [ ] Describe the ECDH key exchange and why it provides forward secrecy
- [ ] State the three properties of cryptographic hash functions
- [ ] Explain why SHA-256 is unsuitable for password hashing
- [ ] Encrypt and decrypt data using AES-256-GCM with OpenSSL in C
- [ ] Encrypt and decrypt data using Python's cryptography library
- [ ] Use constant-time comparison for MAC verification
- [ ] Explain why nonce reuse is catastrophic for GCM
