# Integer Overflow, Use-After-Free, and Resource Management

Three vulnerability classes that don't involve string functions but are equally devastating.

## Integer Overflow

In C, signed integer overflow is **undefined behavior**. The compiler is free to assume it never happens and optimize accordingly. Unsigned integer overflow wraps modulo 2^N --- defined, predictable, but still a source of bugs.

### The vulnerability

```c
/* VULNERABLE: integer overflow in allocation size */
void process_items(uint32_t count) {
    size_t size = count * sizeof(struct item);  /* 32-bit overflow */
    struct item *items = malloc(size);
    for (uint32_t i = 0; i < count; i++) {
        read_item(&items[i]);  /* writes past allocated buffer */
    }
}
```

If `count` is `0x40000001` and `sizeof(struct item)` is 16, then `count * 16 = 0x400000010`, which truncates to `0x10` in 32-bit arithmetic. You allocate 16 bytes but write `0x40000001 * 16` bytes. Heap overflow.

### The fix

```c
void process_items(uint32_t count) {
    if (count > SIZE_MAX / sizeof(struct item)) {
        return;  /* overflow would occur */
    }
    size_t size = (size_t)count * sizeof(struct item);
    struct item *items = malloc(size);
    if (!items) return;
    for (uint32_t i = 0; i < count; i++) {
        read_item(&items[i]);
    }
    free(items);
}
```

Check before multiplying: if `a > MAX / b`, then `a * b` overflows.

### Signed overflow: worse than wrapping

```c
/* The compiler may REMOVE this check entirely */
int x = get_value();
if (x + 100 < x) {
    /* "handle overflow" --- compiler deletes this branch */
    /* because signed overflow is UB, so x + 100 >= x is "always true" */
}
```

The compiler reasons: signed overflow can't happen (it's UB), so `x + 100` is always greater than `x`, so the branch is dead code. It removes it. Your overflow check vanishes.

For arithmetic that might overflow, use unsigned types or check before the operation:

```c
/* Safe signed addition check */
#include <limits.h>

int safe_add(int a, int b) {
    if ((b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b)) {
        /* would overflow */
        return -1;
    }
    return a + b;
}
```

### Width truncation

```c
/* VULNERABLE */
size_t len = get_length();    /* 64-bit value */
uint16_t short_len = len;     /* truncated to 16 bits */
char *buf = malloc(short_len);
memcpy(buf, data, len);       /* copies full 64-bit length into small buffer */
```

Assigning a wider type to a narrower type silently truncates. Compile with `-Wconversion` to catch these.

## Use-After-Free

Free a heap object, keep a pointer to it, use the pointer later. The allocator may have given that memory to someone else. You're reading or writing another object's data.

### The vulnerability

```c
struct connection {
    int fd;
    void (*handler)(struct connection *);
};

struct connection *conn = malloc(sizeof(*conn));
conn->fd = accept(listen_fd, NULL, NULL);
conn->handler = handle_client;

/* ... later, on error ... */
free(conn);

/* ... even later, in a callback ... */
conn->handler(conn);  /* USE-AFTER-FREE: conn is freed */
```

Between `free(conn)` and `conn->handler(conn)`, the attacker triggers another allocation that reuses that memory. They control the contents. `conn->handler` now points to attacker-chosen code. The function pointer call jumps there.

### The fix: null after free

```c
free(conn);
conn = NULL;  /* any subsequent use crashes immediately (SIGSEGV) */
```

A crash is better than silent exploitation. But this only works if `conn` is the only pointer to that memory. Aliased pointers are the real danger:

```c
struct connection *conn = malloc(sizeof(*conn));
struct connection *alias = conn;
free(conn);
conn = NULL;
alias->handler(alias);  /* still use-after-free, alias wasn't nulled */
```

The real defense is ownership discipline. One owner per allocation. When the owner frees it, no other code should hold a reference. This is what RAII enforces.

## RAII in C: Resource Management Without Classes

RAII (Resource Acquisition Is Initialization) originates in C++: constructors acquire, destructors release. C has no destructors, but you can implement the pattern with discipline.

### The pattern: init/cleanup pairs

```c
struct db_conn {
    int fd;
    char *query_buf;
    size_t buf_size;
};

int db_conn_init(struct db_conn *db, const char *host) {
    db->buf_size = 4096;
    db->query_buf = malloc(db->buf_size);
    if (!db->query_buf) return -1;
    db->fd = connect_to(host);
    if (db->fd < 0) {
        free(db->query_buf);
        db->query_buf = NULL;
        return -1;
    }
    return 0;
}

void db_conn_cleanup(struct db_conn *db) {
    if (db->fd >= 0) {
        close(db->fd);
        db->fd = -1;
    }
    free(db->query_buf);
    db->query_buf = NULL;
}
```

### The rule: every resource path goes through cleanup

```c
int do_work(const char *host) {
    struct db_conn db;
    if (db_conn_init(&db, host) < 0) return -1;

    int result = -1;
    if (execute_query(&db) < 0) goto cleanup;
    if (process_results(&db) < 0) goto cleanup;
    result = 0;

cleanup:
    db_conn_cleanup(&db);
    return result;
}
```

`goto cleanup` is the standard C idiom for RAII. Every error path converges on the same cleanup code. No resource leaks.

### GCC/Clang `__attribute__((cleanup))`

```c
static void free_ptr(void *p) { free(*(void **)p); }
#define auto_free __attribute__((cleanup(free_ptr)))

void process(void) {
    auto_free char *buf = malloc(1024);
    if (!buf) return;
    /* ... use buf ... */
}   /* free_ptr(&buf) called automatically when buf goes out of scope */
```

This is compiler-specific but works on GCC and Clang (so Linux and macOS). It automates cleanup at scope exit, like a C++ destructor.

## Pure Functions and Side Effects

A pure function depends only on its inputs and produces only its return value. No globals read, no globals written, no I/O, no mutation of pointed-to data.

```c
/* Pure: result depends only on arguments */
int add(int a, int b) { return a + b; }

/* NOT pure: reads global state */
int counter = 0;
int next(void) { return counter++; }

/* NOT pure: modifies memory through pointer */
void uppercase(char *s) {
    for (; *s; s++) *s = toupper(*s);
}
```

Why this matters for security: pure functions are easier to audit. Their behavior is fully determined by their inputs. No hidden state means no hidden vulnerabilities. Side effects create action-at-a-distance --- a function modifies state that another function depends on. Bugs hide in those interactions.

Design principle: keep the security-critical core pure. Push I/O and state mutation to the edges. Validate at the boundary, compute in the core, output at the boundary.

```
[untrusted input] -> [validate/sanitize] -> [pure computation] -> [output]
```

The pure computation layer has no access to raw input. It receives validated, typed data. It cannot have injection vulnerabilities because it never interprets raw bytes as commands.

---

**You should now be able to:**

- [ ] Explain why signed integer overflow is undefined behavior in C
- [ ] Check for multiplication overflow before allocating memory
- [ ] Identify use-after-free conditions in code
- [ ] Null pointers after free and explain why aliased pointers remain dangerous
- [ ] Implement init/cleanup pairs for resource management in C
- [ ] Use `goto cleanup` as C's RAII pattern
- [ ] Define a pure function and explain its security benefit
- [ ] Compile with `-Wconversion` to detect dangerous implicit narrowing
