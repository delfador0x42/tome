---
title: Use After Free
description: Allocate, free, use — three steps to memory corruption.
sidebar:
  order: 6
---

A use-after-free (UAF) is three operations in the wrong order: allocate memory, free it, then use the pointer that still points to it. The pointer doesn't know the memory was freed. It still holds the old address. But that address now belongs to the allocator — or to someone else's allocation.

## The bug

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main() {
    char *buf = malloc(64);          // 1. allocate
    strcpy(buf, "sensitive data");

    free(buf);                        // 2. free — buf is now dangling

    // buf still holds the same address, but that memory is freed
    printf("%s\n", buf);             // 3. use — reads freed memory
}
```

After `free(buf)`, the allocator reclaims that 64-byte chunk. It might:
- Return it to a free list (available for the next `malloc`)
- Merge it with adjacent free chunks
- Write allocator metadata into it (forward/backward pointers)

The pointer `buf` is now **dangling** — it points to memory that isn't yours anymore. Dereferencing it is undefined behavior. In practice, you might read stale data, allocator metadata, or another allocation's contents.

:::danger[The real danger isn't reading stale data]
The danger is **type confusion**. If the attacker can control what gets allocated in the freed slot, they can place crafted data that gets interpreted as a different type — turning a data structure into a code pointer, for example.
:::

## Why it's exploitable

The allocator reuses freed memory. If you:

1. Allocate object A (e.g., a struct with a function pointer)
2. Free object A
3. Allocate object B of the same size (the allocator gives you the same address)
4. Use the dangling pointer to A — it now reads object B's data as if it were A

If B contains attacker-controlled data, and A's type has a function pointer, the attacker controls where that function pointer points. Call the "function" through the dangling pointer and you jump to attacker-controlled code.

```
Timeline:
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│ malloc(64)  │     │  free()     │     │ malloc(64)  │
│ addr: 0x1000│     │ 0x1000 freed│     │ addr: 0x1000│
│ type: User  │     │             │     │ type: Evil  │
│ ->fn = safe │     │             │     │ ->fn = 0xBAD│
└─────────────┘     └─────────────┘     └─────────────┘
       ↑                                       ↑
  dangling_ptr ─────────────────────── still points here
  dangling_ptr->fn()  →  calls 0xBAD  →  attacker wins
```

## The web server example

UAF isn't just a low-level C problem. Here's a web server with the same bug at the application level:

```c
typedef struct {
    int item_id;
    int quantity;
    float price;
    char status[16];
} Order;

Order *current_order = NULL;

void handle_start() {
    current_order = malloc(sizeof(Order));
    current_order->item_id = 1;
    current_order->quantity = 2;
    current_order->price = 25.00;
    strcpy(current_order->status, "pending");
    printf("Order created at %p\n", current_order);
}

void handle_cancel() {
    free(current_order);
    // BUG: current_order not set to NULL
    printf("Order cancelled\n");
}

void handle_confirm() {
    // Uses current_order without checking if it was freed
    printf("Confirming order #%d: %d x $%.2f = $%.2f\n",
        current_order->item_id,
        current_order->quantity,
        current_order->price,
        current_order->quantity * current_order->price);
}
```

The attack timeline:

```
1. POST /order/start     → malloc(), stores order at 0x1000
2. POST /order/cancel    → free(0x1000), pointer still valid
3. [another user's request allocates at 0x1000 — different data]
4. POST /order/confirm   → reads 0x1000 → interprets garbage as Order
```

After cancel, the pointer `current_order` still holds `0x1000`. If another allocation reuses that address, the confirm handler reads someone else's data through the `Order` struct layout. Fields get misinterpreted — an integer meant as a user ID might now contain bytes from a password hash.

:::caution[In a real server with concurrent users]
Other users' requests trigger allocations that land in the freed slot. The confirm handler then reads their data — information disclosure at minimum, code execution if function pointers are involved.
:::

## Heap allocation reuse

Why does the allocator reuse the same address? Performance. The most common allocation pattern is:

```
malloc(64)  → returns 0x1000
free(0x1000)
malloc(64)  → returns 0x1000 again (same size → same slot)
```

Allocators maintain free lists organized by size. When you free a 64-byte chunk, it goes on the 64-byte free list. The next `malloc(64)` takes from the same list. This is a feature — it's cache-friendly and fast. But it makes UAF exploitable because the attacker can predict which allocation will land in the freed slot.

## Prevention

**Set pointers to NULL after free:**
```c
free(buf);
buf = NULL;    // subsequent use causes a segfault, not corruption
```

This doesn't fix the bug — it turns silent corruption into a crash. A crash is better than a vulnerability, but the real fix is not using the pointer after free.

**Smart pointers (C++):**
```cpp
auto ptr = std::unique_ptr<Order>(new Order());
// ptr automatically freed when it goes out of scope
// no dangling pointer possible — ownership is tracked by type system
```

**Memory-safe languages**: Rust's borrow checker prevents UAF at compile time. Swift uses reference counting. The type system makes the bug unrepresentable.

**Static analysis**: Tools like AddressSanitizer (`-fsanitize=address`) detect UAF at runtime by quarantining freed memory — freed addresses aren't reused immediately, so any access triggers an error.

```bash
# Compile with AddressSanitizer
gcc -fsanitize=address -g -o uaf uaf.c
./uaf
# Output: ERROR: AddressSanitizer: heap-use-after-free
```

## Experiment

```c
// uaf_demo.c — watch the allocator reuse memory
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main() {
    char *first = malloc(32);
    printf("first allocation: %p\n", first);
    strcpy(first, "original data");

    free(first);

    char *second = malloc(32);    // same size → likely same address
    printf("second allocation: %p\n", second);
    strcpy(second, "HIJACKED");

    // first still points to the same address
    printf("dangling read: %s\n", first);  // prints "HIJACKED"
    return 0;
}
```

```bash
gcc -o uaf_demo uaf_demo.c && ./uaf_demo
# Observe: both pointers print the same address
# The dangling pointer reads the second allocation's data
```

## Connections

- **[Stack Buffer Overflow](/security/stack-overflow/)** — stack corruption vs heap corruption; different memory region, same class of problem
- **[Shellcode](/security/shellcode/)** — UAF can give code execution, which runs shellcode
- **[Secure Coding](/security/secure-coding/)** — RAII and smart pointers eliminate UAF by design
- **[Binary Protections](/security/binary-protections/)** — heap protections (safe unlinking, guard pages) are the defense-in-depth layer
