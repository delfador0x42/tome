# Hash Tables

## The Problem

You have a million records. You need to find one by key. With a linked list, you scan all million --- O(n). With a sorted array and binary search, O(log n) = ~20 comparisons. With a hash table, O(1) average case. One lookup.

The trick: convert the key into an array index. The function that does this conversion is the **hash function**.

## How It Works

```
key  →  hash(key)  →  index  →  bucket[index]  →  value
```

1. Hash the key to produce a large integer
2. Modulo by the number of buckets to get an index
3. Go directly to that bucket
4. If multiple items hashed to the same bucket (collision), search the short chain

Average case: the chain is 1-2 items long. You find your value in O(1).

## Hash Function Design

A good hash function has three properties:

**Uniform distribution**: every bucket gets roughly equal traffic. A function that sends 90% of keys to bucket 0 is useless --- you have a linked list with extra steps.

**Efficiency**: the hash computation itself must be fast. If hashing takes longer than a linear search, you have gained nothing.

**Determinism**: the same key must always produce the same hash. (Obvious, but randomized hash functions exist for security --- different concern.)

### djb2: A Simple, Good Hash

```c
/* Daniel Bernstein's hash - simple, fast, good distribution */
unsigned long djb2(const char *str) {
    unsigned long hash = 5381;
    int c;
    while ((c = *str++))
        hash = ((hash << 5) + hash) + c;   /* hash * 33 + c */
    return hash;
}
```

Why 5381? It is prime. Why multiply by 33? Empirically gives good distribution for ASCII strings. The shift-and-add (`hash << 5 + hash`) avoids a multiply instruction on older hardware.

### FNV-1a: Another Solid Choice

```c
#include <stdint.h>
#include <stddef.h>

/* FNV-1a: works on arbitrary byte sequences, not just strings */
uint64_t fnv1a(const void *data, size_t len) {
    const uint8_t *bytes = data;
    uint64_t hash = 0xcbf29ce484222325ULL;  /* FNV offset basis */
    for (size_t i = 0; i < len; i++) {
        hash ^= bytes[i];
        hash *= 0x100000001b3ULL;            /* FNV prime */
    }
    return hash;
}
```

FNV-1a xors before multiplying (FNV-1 multiplies before xoring). The xor-first order gives slightly better avalanche --- changing one input bit flips many output bits.

### Collisions

Two different keys can hash to the same index. This is inevitable when mapping a large key space (all possible strings) to a small index space (e.g., 1024 buckets). The pigeonhole principle guarantees it.

Handling strategies:
- **Chaining**: each bucket is a linked list. Colliding items go in the same chain.
- **Open addressing**: on collision, probe the next bucket (linear, quadratic, or double-hashing).

We implement chaining. It is simpler, handles high load gracefully, and the linked list from File 2 gives us the building blocks.

## Full Implementation

```c
/* hashtable.h */
#ifndef HASHTABLE_H
#define HASHTABLE_H

#include <stddef.h>

typedef struct ht_entry {
    char            *key;      /* owned copy of the key */
    void            *value;    /* caller-owned data */
    struct ht_entry *next;     /* chaining for collisions */
} ht_entry_t;

typedef struct hashtable {
    ht_entry_t **buckets;      /* array of chain heads */
    size_t       n_buckets;
    size_t       count;        /* total entries */
} hashtable_t;

typedef void (*free_fn)(void *value);
typedef void (*iter_fn)(const char *key, void *value, void *ctx);

hashtable_t *ht_create(size_t n_buckets);
int          ht_insert(hashtable_t *ht, const char *key, void *value);
void        *ht_find(hashtable_t *ht, const char *key);
void        *ht_navigate(hashtable_t *ht, size_t n);
int          ht_remove(hashtable_t *ht, const char *key, free_fn ff);
void         ht_remove_all(hashtable_t *ht, free_fn ff);
void         ht_destroy(hashtable_t *ht, free_fn ff);
void         ht_iterate(hashtable_t *ht, iter_fn fn, void *ctx);
void         ht_print_stats(const hashtable_t *ht);

#endif
```

```c
/* hashtable.c */
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "hashtable.h"

static unsigned long hash_key(const char *key) {
    unsigned long h = 5381;
    int c;
    while ((c = *key++))
        h = ((h << 5) + h) + c;
    return h;
}

static size_t bucket_index(hashtable_t *ht, const char *key) {
    return hash_key(key) % ht->n_buckets;
}

/* 8.4a: Create hash table with n buckets */
hashtable_t *ht_create(size_t n_buckets) {
    if (n_buckets == 0) n_buckets = 16;

    hashtable_t *ht = malloc(sizeof(hashtable_t));
    ht->buckets = calloc(n_buckets, sizeof(ht_entry_t *));
    ht->n_buckets = n_buckets;
    ht->count = 0;
    return ht;
}

/* 8.4e: Insert key-value pair. Overwrites if key exists. */
int ht_insert(hashtable_t *ht, const char *key, void *value) {
    size_t idx = bucket_index(ht, key);

    /* Check if key already exists in chain */
    ht_entry_t *cur = ht->buckets[idx];
    while (cur) {
        if (strcmp(cur->key, key) == 0) {
            cur->value = value;  /* overwrite */
            return 0;
        }
        cur = cur->next;
    }

    /* 8.4f: New entry at head of chain (handles collisions) */
    ht_entry_t *entry = malloc(sizeof(ht_entry_t));
    if (!entry) return -1;

    entry->key = strdup(key);   /* own copy of key */
    entry->value = value;
    entry->next = ht->buckets[idx];
    ht->buckets[idx] = entry;
    ht->count++;
    return 0;
}

/* 8.4c: Find value by key. Returns NULL if not found. */
void *ht_find(hashtable_t *ht, const char *key) {
    size_t idx = bucket_index(ht, key);
    ht_entry_t *cur = ht->buckets[idx];

    while (cur) {
        if (strcmp(cur->key, key) == 0)
            return cur->value;
        cur = cur->next;
    }
    return NULL;
}

/* 8.4b: Navigate to nth item (iteration order, not insertion order) */
void *ht_navigate(hashtable_t *ht, size_t n) {
    size_t seen = 0;
    for (size_t i = 0; i < ht->n_buckets; i++) {
        ht_entry_t *cur = ht->buckets[i];
        while (cur) {
            if (seen == n)
                return cur->value;
            seen++;
            cur = cur->next;
        }
    }
    return NULL;  /* n >= count */
}

/* 8.4d: Remove entry by key. Returns 0 on success, -1 if not found. */
int ht_remove(hashtable_t *ht, const char *key, free_fn ff) {
    size_t idx = bucket_index(ht, key);
    ht_entry_t *cur  = ht->buckets[idx];
    ht_entry_t *prev = NULL;

    while (cur) {
        if (strcmp(cur->key, key) == 0) {
            if (prev)
                prev->next = cur->next;
            else
                ht->buckets[idx] = cur->next;

            if (ff) ff(cur->value);
            free(cur->key);
            free(cur);
            ht->count--;
            return 0;
        }
        prev = cur;
        cur  = cur->next;
    }
    return -1;
}

/* 8.4g: Remove all entries (table remains usable) */
void ht_remove_all(hashtable_t *ht, free_fn ff) {
    for (size_t i = 0; i < ht->n_buckets; i++) {
        ht_entry_t *cur = ht->buckets[i];
        while (cur) {
            ht_entry_t *next = cur->next;
            if (ff) ff(cur->value);
            free(cur->key);
            free(cur);
            cur = next;
        }
        ht->buckets[i] = NULL;
    }
    ht->count = 0;
}

/* Destroy the table entirely */
void ht_destroy(hashtable_t *ht, free_fn ff) {
    ht_remove_all(ht, ff);
    free(ht->buckets);
    free(ht);
}

/* Iterate all entries (order is not predictable) */
void ht_iterate(hashtable_t *ht, iter_fn fn, void *ctx) {
    for (size_t i = 0; i < ht->n_buckets; i++) {
        ht_entry_t *cur = ht->buckets[i];
        while (cur) {
            fn(cur->key, cur->value, ctx);
            cur = cur->next;
        }
    }
}

/* Print collision statistics */
void ht_print_stats(const hashtable_t *ht) {
    size_t empty = 0, max_chain = 0, total_depth = 0;
    for (size_t i = 0; i < ht->n_buckets; i++) {
        size_t depth = 0;
        ht_entry_t *cur = ht->buckets[i];
        while (cur) { depth++; cur = cur->next; }
        if (depth == 0) empty++;
        if (depth > max_chain) max_chain = depth;
        total_depth += depth;
    }
    printf("Buckets: %zu, Entries: %zu, Empty: %zu\n",
           ht->n_buckets, ht->count, empty);
    printf("Load factor: %.2f, Max chain: %zu, Avg chain: %.2f\n",
           (double)ht->count / ht->n_buckets, max_chain,
           ht->count > 0 ? (double)total_depth / (ht->n_buckets - empty) : 0.0);
}
```

### Using It

```c
/* ht_demo.c */
#include <stdio.h>
#include <stdlib.h>
#include "hashtable.h"

void print_entry(const char *key, void *value, void *ctx) {
    (void)ctx;
    printf("  %s -> %d\n", key, *(int *)value);
}

int main(void) {
    hashtable_t *ht = ht_create(8);  /* small bucket count to force collisions */

    int ages[] = {30, 25, 35, 28, 42, 31, 27, 33, 29, 38};
    const char *names[] = {
        "alice", "bob", "carol", "dave", "eve",
        "frank", "grace", "heidi", "ivan", "judy"
    };

    for (int i = 0; i < 10; i++)
        ht_insert(ht, names[i], &ages[i]);

    printf("All entries:\n");
    ht_iterate(ht, print_entry, NULL);

    printf("\nLookup 'carol': %d\n", *(int *)ht_find(ht, "carol"));
    printf("Lookup 'eve':   %d\n", *(int *)ht_find(ht, "eve"));

    printf("\nStats (8 buckets, 10 entries = guaranteed collisions):\n");
    ht_print_stats(ht);

    ht_remove(ht, "carol", NULL);
    printf("\nAfter removing 'carol', lookup: %s\n",
           ht_find(ht, "carol") ? "found" : "not found");

    ht_destroy(ht, NULL);
    return 0;
}
```

## Load Factor and Resizing

The **load factor** is `count / n_buckets`. As it grows past ~0.75, chains get long and O(1) degrades toward O(n). Production hash tables resize (double the bucket array, rehash all entries) when the load factor exceeds a threshold. This keeps average chain length near 1.

```c
/* Resize concept (not in the core implementation above for clarity) */
static void ht_resize(hashtable_t *ht, size_t new_n) {
    ht_entry_t **old_buckets = ht->buckets;
    size_t old_n = ht->n_buckets;

    ht->buckets = calloc(new_n, sizeof(ht_entry_t *));
    ht->n_buckets = new_n;
    ht->count = 0;

    for (size_t i = 0; i < old_n; i++) {
        ht_entry_t *cur = old_buckets[i];
        while (cur) {
            ht_entry_t *next = cur->next;
            /* Rehash into new bucket array */
            size_t idx = hash_key(cur->key) % new_n;
            cur->next = ht->buckets[idx];
            ht->buckets[idx] = cur;
            ht->count++;
            cur = next;
        }
    }
    free(old_buckets);
}
```

Resizing is O(n) but happens infrequently. Amortized over all insertions, the cost per insert remains O(1).

## Complexity

| Operation | Average | Worst (all keys collide) |
|-----------|---------|--------------------------|
| Insert    | O(1)    | O(n)                     |
| Find      | O(1)    | O(n)                     |
| Remove    | O(1)    | O(n)                     |
| Space     | O(n)    | O(n)                     |

The "worst case" is pathological: every key hashes to the same bucket. With a decent hash function and reasonable load factor, this does not happen in practice. For adversarial inputs (attacker-controlled keys), use a keyed hash (SipHash) to prevent hash-flooding DoS attacks.

---

**You should now be able to:**

- [ ] Explain how a hash table achieves O(1) average-case lookup
- [ ] Implement a hash table with chaining from scratch in C
- [ ] Write a hash function (djb2 or FNV-1a) and explain what makes a hash function good
- [ ] Handle collisions using chained linked lists
- [ ] Insert, find, and remove entries by string key
- [ ] Explain load factor and why resizing matters
- [ ] Describe the worst-case scenario and how to mitigate it (keyed hashing)
- [ ] Use void* values to store any data type in the table
