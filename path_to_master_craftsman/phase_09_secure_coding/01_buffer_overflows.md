# Buffer Overflows

A buffer is a contiguous block of memory with a fixed size. A buffer overflow happens when you write past its end. The bytes don't vanish --- they land on whatever is adjacent in memory. If that adjacent data is a return address, a function pointer, or heap metadata, you've handed the attacker control of execution.

## Stack Buffer Overflow

When a function is called, the CPU pushes the return address onto the stack, then the compiler allocates space for local variables. The stack grows downward (high to low addresses), so local buffers sit below the saved return address.

```
High addresses
+------------------+
| caller's frame   |
+------------------+
| return address   |  <-- overflow target
+------------------+
| saved rbp        |
+------------------+
| buf[16]          |  <-- local buffer, 16 bytes
+------------------+
Low addresses
```

Write 24 bytes into a 16-byte buffer and you overwrite the saved frame pointer and return address. When the function returns, `ret` pops your controlled value into RIP. Execution jumps wherever you want.

### Vulnerable code

```c
#include <string.h>

void handle_input(const char *user_data) {
    char buf[64];
    strcpy(buf, user_data);  /* no bounds check */
}
```

`strcpy` copies until it hits a null terminator. If `user_data` is 200 bytes, 136 bytes overwrite the return address and everything past it.

### Fixed code

```c
#include <string.h>
#include <stdio.h>

void handle_input(const char *user_data) {
    char buf[64];
    size_t len = strlen(user_data);
    if (len >= sizeof(buf)) {
        fprintf(stderr, "input too long: %zu >= %zu\n", len, sizeof(buf));
        return;
    }
    memcpy(buf, user_data, len + 1);  /* +1 for null terminator */
}
```

Validate length before copying. Always. The check uses `>=` because the null terminator needs one byte.

## Heap Buffer Overflow

Heap allocations are adjacent. `malloc(32)` followed by `malloc(32)` places two 32-byte chunks next to each other (with allocator metadata between them). Overflow the first, you corrupt the second --- or the metadata.

```c
#include <stdlib.h>
#include <string.h>

struct session {
    char name[32];
    int is_admin;
};

struct session *s = malloc(sizeof(*s));
s->is_admin = 0;
strcpy(s->name, user_input);  /* overflow name into is_admin */
```

If `user_input` is 33+ bytes, the 33rd byte overwrites `is_admin`. Set it to `1` and you are admin.

### Fixed

```c
struct session *s = malloc(sizeof(*s));
s->is_admin = 0;
strncpy(s->name, user_input, sizeof(s->name) - 1);
s->name[sizeof(s->name) - 1] = '\0';  /* strncpy does NOT guarantee null termination */
```

Or better, validate input length before touching the struct at all.

## Safe Buffer Size Allocation

The pattern: always compute size before allocation, check for overflow, then allocate.

```c
#include <stdint.h>
#include <stdlib.h>

void *safe_alloc(size_t count, size_t elem_size) {
    if (count > 0 && elem_size > SIZE_MAX / count) {
        return NULL;  /* multiplication would overflow */
    }
    size_t total = count * elem_size;
    if (total == 0) total = 1;  /* avoid zero-size malloc */
    return malloc(total);
}
```

`calloc(count, elem_size)` does this overflow check internally on most implementations. Prefer `calloc` when allocating arrays --- it also zeros the memory.

## Securely Zeroing Memory

After using sensitive data (keys, passwords, decrypted plaintext), you must zero the buffer. But the compiler sees that the buffer is never read again and optimizes the `memset` away.

### Vulnerable

```c
void process_key(const uint8_t *key, size_t key_len) {
    uint8_t local_key[32];
    memcpy(local_key, key, key_len);
    /* ... use local_key ... */
    memset(local_key, 0, sizeof(local_key));  /* compiler may remove this */
}
```

The compiler reasons: "nobody reads `local_key` after the memset, so the memset is dead code." It deletes it. Your key stays in stack memory.

### Fixed: Use explicit_bzero or volatile

```c
#include <string.h>

void process_key(const uint8_t *key, size_t key_len) {
    uint8_t local_key[32];
    memcpy(local_key, key, key_len);
    /* ... use local_key ... */
    explicit_bzero(local_key, sizeof(local_key));  /* cannot be optimized away */
}
```

`explicit_bzero` (BSD/Linux) is guaranteed not to be removed. On Windows, use `SecureZeroMemory`. If neither is available, use a volatile function pointer:

```c
typedef void *(*memset_t)(void *, int, size_t);
static volatile memset_t memset_func = memset;

void secure_zero(void *buf, size_t len) {
    memset_func(buf, 0, len);
}
```

The `volatile` qualifier prevents the compiler from reasoning about what `memset_func` points to, so it cannot prove the call is dead.

## Compiler and OS Mitigations

These do not prevent bugs. They make exploitation harder:

- **Stack canaries** (`-fstack-protector`): a random value placed between the buffer and the return address. Checked before `ret`. Overflow corrupts the canary, crash instead of hijack.
- **ASLR**: randomizes stack/heap/library base addresses. Attacker can't hardcode jump targets.
- **NX / DEP**: marks stack and heap non-executable. Shellcode on the stack won't run (but ROP bypasses this).
- **FORTIFY_SOURCE** (`-D_FORTIFY_SOURCE=2`): replaces some string functions with bounds-checked versions at compile time.

These are defense-in-depth. They do not replace correct code. Every one of them has known bypass techniques.

## What Actually Happens at the Byte Level

When `strcpy` overflows a 64-byte buffer on x86-64 with a 96-byte payload:

1. Bytes 0-63 fill `buf`
2. Bytes 64-71 overwrite saved `rbp`
3. Bytes 72-79 overwrite the return address
4. `ret` pops bytes 72-79 into `rip`
5. CPU fetches its next instruction from the attacker's address

That's 80 bytes to control execution. The stack layout is deterministic for a given binary. The offsets are findable with `objdump -d` or a debugger.

---

**You should now be able to:**

- [ ] Explain how a stack buffer overflow corrupts the return address
- [ ] Explain how a heap buffer overflow corrupts adjacent data
- [ ] Write code that validates buffer sizes before copying
- [ ] Use `calloc` for array allocations with built-in overflow checking
- [ ] Securely zero sensitive memory using `explicit_bzero` or volatile tricks
- [ ] Explain why the compiler removes `memset` of dead buffers
- [ ] Name four OS/compiler mitigations and what each prevents
