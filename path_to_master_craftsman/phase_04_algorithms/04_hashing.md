# Hashing Algorithms

## The Core Idea

A hash function maps arbitrary-sized input to fixed-sized output. The goal: distribute inputs uniformly across the output range so that lookups, insertions, and deletions are O(1) on average.

You built a hash table in Phase 3. Now we look at what makes the hash function itself good or bad, and what happens when it fails.

## Data Distribution

A perfect hash function distributes n keys uniformly across m buckets. Each bucket holds n/m keys. If m = n, each bucket holds ~1 key and lookup is O(1).

A bad hash function clusters keys into a few buckets. The worst case: every key lands in one bucket. Your hash table degenerates into a linked list. O(n) lookup. Your O(1) promise is broken.

The quality of a hash function is measured by how close to uniform its distribution is. Test it: hash a million keys, count how many land in each bucket, check the standard deviation against the expected value for uniform distribution.

## Hash Function Efficiency

A hash function must be fast. If hashing costs more than the operation it enables, you have gained nothing. For a hash table, the hash function runs on every insert, lookup, and delete. It should be O(k) where k is the key size --- one pass through the key bytes.

Properties of a good hash function:
1. **Deterministic.** Same input always produces same output.
2. **Uniform distribution.** Every output value equally likely for random inputs.
3. **Avalanche effect.** Changing one input bit flips ~50% of output bits.
4. **Fast.** One pass through the input, simple arithmetic per byte.

## Hash Collisions

Two different keys mapping to the same bucket. Inevitable when the key space exceeds the bucket count (pigeonhole principle). The question is not whether collisions happen, but how you handle them.

### Chaining (Separate Chaining)

Each bucket holds a linked list. Colliding keys are appended to the list.

```c
#define TABLE_SIZE 1024

typedef struct entry {
    char *key;
    void *value;
    struct entry *next;
} entry_t;

typedef struct {
    entry_t *buckets[TABLE_SIZE];
} hashtable_t;

void ht_insert(hashtable_t *ht, char *key, void *val) {
    uint32_t idx = hash(key) % TABLE_SIZE;
    entry_t *e = malloc(sizeof(entry_t));
    e->key = key;
    e->value = val;
    e->next = ht->buckets[idx];
    ht->buckets[idx] = e;
}
```

**Load factor** alpha = n/m (keys / buckets). Expected chain length = alpha. Keep alpha < 1.0 (resize when it exceeds). With alpha = 0.75, average lookup examines ~1.75 entries.

### Open Addressing

No linked lists. All entries live in the table array itself. On collision, probe for the next empty slot.

**Linear probing:** Try slot h, h+1, h+2, ... Clustering problem: runs of occupied slots grow, making future collisions more likely.

**Quadratic probing:** Try slot h, h+1, h+4, h+9, ... Reduces primary clustering but can fail to find empty slots if table is more than half full.

**Double hashing:** Try slot h1, h1+h2, h1+2*h2, ... where h2 is a second hash function. Best distribution, but two hash computations.

```c
/* Open addressing with linear probing */
int ht_find(hashtable_t *ht, char *key) {
    uint32_t idx = hash(key) % TABLE_SIZE;
    for (int i = 0; i < TABLE_SIZE; i++) {
        uint32_t probe = (idx + i) % TABLE_SIZE;
        if (ht->buckets[probe] == NULL) return -1;    /* empty: not found */
        if (strcmp(ht->buckets[probe]->key, key) == 0) return probe;
    }
    return -1;  /* table full */
}
```

Open addressing is cache-friendly (sequential memory access) but requires careful deletion (tombstones) and degrades badly above ~70% load factor.

## Good Hash Functions

### djb2

Dan Bernstein's hash. Simple, fast, decent distribution. Widely used as a starting point.

```c
uint32_t djb2(const char *str) {
    uint32_t hash = 5381;
    int c;
    while ((c = *str++))
        hash = ((hash << 5) + hash) + c;  /* hash * 33 + c */
    return hash;
}
```

### FNV-1a

Fowler-Noll-Vo. Slightly better distribution than djb2. Good for general use.

```c
uint32_t fnv1a(const void *data, size_t len) {
    const uint8_t *p = data;
    uint32_t hash = 0x811c9dc5;  /* FNV offset basis */
    for (size_t i = 0; i < len; i++) {
        hash ^= p[i];
        hash *= 0x01000193;      /* FNV prime */
    }
    return hash;
}
```

### MurmurHash3

Austin Appleby's hash. Excellent distribution, very fast. Used in production systems (Redis, Cassandra, Hadoop). Processes 4 bytes at a time with bit mixing.

```c
uint32_t murmur3_32(const void *key, size_t len, uint32_t seed) {
    const uint8_t *data = key;
    uint32_t h = seed;

    /* Process 4-byte blocks */
    size_t nblocks = len / 4;
    for (size_t i = 0; i < nblocks; i++) {
        uint32_t k;
        memcpy(&k, data + i * 4, 4);
        k *= 0xcc9e2d51;
        k = (k << 15) | (k >> 17);
        k *= 0x1b873593;
        h ^= k;
        h = (h << 13) | (h >> 19);
        h = h * 5 + 0xe6546b64;
    }

    /* Process remaining bytes */
    const uint8_t *tail = data + nblocks * 4;
    uint32_t k = 0;
    switch (len & 3) {
        case 3: k ^= tail[2] << 16; /* fallthrough */
        case 2: k ^= tail[1] << 8;  /* fallthrough */
        case 1: k ^= tail[0];
                k *= 0xcc9e2d51;
                k = (k << 15) | (k >> 17);
                k *= 0x1b873593;
                h ^= k;
    }

    /* Finalization mix */
    h ^= len;
    h ^= h >> 16;
    h *= 0x85ebca6b;
    h ^= h >> 13;
    h *= 0xc2b2ae35;
    h ^= h >> 16;
    return h;
}
```

The finalization step is what gives MurmurHash its avalanche properties. Without it, similar inputs produce similar outputs.

### When to Use What

- **Prototype / simple hash table:** djb2 or FNV-1a. Fast to type, good enough.
- **Production hash table:** MurmurHash3 or xxHash. Excellent distribution and speed.
- **Cryptographic use (integrity, signatures):** SHA-256. Completely different design goals --- preimage resistance, collision resistance. Orders of magnitude slower.

Never use a cryptographic hash where you need speed (hash tables). Never use a fast hash where you need security (password storage, file integrity).

---

**You should now be able to:**

- [ ] Explain why uniform distribution matters for hash table performance
- [ ] Implement chaining and open addressing collision resolution
- [ ] Define load factor and explain when to resize
- [ ] Implement djb2 and FNV-1a hash functions
- [ ] Explain the avalanche effect and why finalization mixing matters
- [ ] Know when to use a fast hash vs a cryptographic hash
