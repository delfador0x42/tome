---
title: Secure Coding
description: Writing code that doesn't give attackers a foothold.
sidebar:
  order: 7
---

Security isn't a feature you bolt on. It's a property of how you write code. Every vulnerability in this section exists because a programmer trusted something they shouldn't have — input length, integer size, pointer validity, memory state. The mindset is simple: **every input is hostile, every boundary is a failure point**.

## String handling

C strings are byte arrays terminated by `\0`. The language provides no bounds checking. Functions that write to buffers without knowing the buffer size are the root cause of most overflow vulnerabilities.

**Unsafe functions and their safe alternatives:**

```c
// UNSAFE: strcpy — copies until \0, ignores buffer size
char buf[64];
strcpy(buf, user_input);           // overflow if input > 63 bytes

// SAFE: strncpy — copies at most n bytes
strncpy(buf, user_input, sizeof(buf) - 1);
buf[sizeof(buf) - 1] = '\0';      // strncpy doesn't guarantee null termination

// BETTER: strlcpy (BSD/macOS) — always null terminates, returns source length
strlcpy(buf, user_input, sizeof(buf));
```

```c
// UNSAFE: sprintf — no bounds check
sprintf(buf, "Hello, %s!", name);

// SAFE: snprintf — writes at most n bytes including \0
snprintf(buf, sizeof(buf), "Hello, %s!", name);
```

```c
// UNSAFE: gets — reads until newline, no size limit, REMOVED in C11
gets(buf);                         // never use this, ever

// SAFE: fgets — reads at most n-1 bytes
fgets(buf, sizeof(buf), stdin);
```

:::danger[gets() was so dangerous it was removed from the C standard]
No amount of careful usage makes `gets` safe. It cannot know the buffer size. The C11 standard removed it entirely. If you see it in code, it's a vulnerability.
:::

## Null termination

C strings must end with `\0`. If the terminator is missing, string functions read past the buffer until they hit a zero byte — reading whatever happens to be in adjacent memory.

```c
char buf[4];
strncpy(buf, "ABCD", 4);  // copies 4 bytes, no room for \0
printf("%s", buf);          // reads past buf — information leak

// Fix: always reserve space for the terminator
strncpy(buf, "ABCD", sizeof(buf) - 1);
buf[sizeof(buf) - 1] = '\0';
```

## Integer overflow

Integers have fixed sizes. When a value exceeds the maximum, it wraps around silently.

```c
uint32_t size = get_user_input();  // attacker sends 0xFFFFFFFF

// Attacker wants: a tiny allocation with a huge copy
uint32_t alloc_size = size + 1;    // 0xFFFFFFFF + 1 = 0x00000000
char *buf = malloc(alloc_size);    // malloc(0) — tiny or NULL
memcpy(buf, data, size);           // copies 4GB into tiny buffer
```

The check that was supposed to prevent this:

```c
// BROKEN: the addition overflows before the comparison
if (size + 1 > MAX_SIZE) return -1;  // never triggers when size = 0xFFFFFFFF

// FIXED: check against the maximum BEFORE arithmetic
if (size >= MAX_SIZE) return -1;
```

:::caution[Signed integer overflow is undefined behavior]
Unsigned overflow wraps predictably. Signed overflow is UB — the compiler can assume it never happens and optimize away your safety checks. Use unsigned types for sizes and lengths.
:::

**Width truncation:**
```c
size_t len = get_length();    // 64-bit: 0x100000010
int short_len = (int)len;     // truncated to 32-bit: 0x10 = 16
char buf[short_len];          // allocates 16 bytes
memcpy(buf, data, len);       // copies 4GB — overflow
```

## Off-by-one

Writing one byte past the end of a buffer. Common in loop bounds and fence-post errors.

```c
char buf[64];
for (int i = 0; i <= 64; i++) {   // BUG: should be i < 64
    buf[i] = input[i];             // writes 65 bytes into 64-byte buffer
}
```

One byte doesn't sound like much. But on the stack, that one byte can overwrite the least significant byte of the saved base pointer (RBP). This changes where the caller's stack frame points, potentially redirecting a return address read later. It's enough for exploitation.

```c
// Another classic: strlen vs buffer size
char buf[strlen(input)];    // no room for \0
strcpy(buf, input);          // writes strlen(input) + 1 bytes
```

## Input validation vs sanitization

They solve different problems. You need both.

**Validation** — reject input that doesn't match expected format:
```c
// Validate: is this a reasonable length?
if (strlen(input) > MAX_USERNAME_LEN) {
    return ERROR_INVALID_INPUT;
}

// Validate: does this contain only allowed characters?
for (int i = 0; input[i]; i++) {
    if (!isalnum(input[i]) && input[i] != '_') {
        return ERROR_INVALID_INPUT;
    }
}
```

**Sanitization** — transform input to be safe for a specific context:
```c
// Sanitize for SQL: escape quotes (prefer parameterized queries)
// Sanitize for HTML: escape < > & " '
// Sanitize for shell: escape special characters (prefer execve over system)
```

:::tip[Validate on input, sanitize on output]
Validate as early as possible (reject garbage before it enters your system). Sanitize as late as possible (right before the data enters a specific context like SQL or HTML) because the correct escaping depends on the context.
:::

## RAII — Resource Acquisition Is Initialization

Tie resource lifetime to variable scope. When the variable goes out of scope, the resource is released automatically. No manual cleanup, no forgetting to free, no double-free, no use-after-free.

```cpp
// C — manual lifetime management (error-prone)
FILE *f = fopen("data.txt", "r");
char *buf = malloc(1024);
if (!f) { free(buf); return -1; }  // must remember to free
// ... use buf and f ...
free(buf);      // must remember
fclose(f);      // must remember, in the right order

// C++ — RAII (automatic)
{
    auto f = std::ifstream("data.txt");    // opens on construction
    auto buf = std::vector<char>(1024);    // allocates on construction
    if (!f) return -1;                     // buf auto-freed on return
    // ... use buf and f ...
}   // both destructors called automatically, even on exceptions
```

Rust enforces this at the language level with ownership and the `Drop` trait. Swift uses ARC (Automatic Reference Counting). The common principle: the type system tracks resource lifetime, not the programmer.

## Pure functions

A pure function has no side effects and always returns the same output for the same input. Pure functions are inherently safer — they can't corrupt global state, leak memory, or depend on external state.

```c
// Pure — safe, testable, no hidden state
int add(int a, int b) { return a + b; }

// Impure — depends on and modifies global state
int counter = 0;
int next() { return counter++; }  // different result each call
```

Push as much logic as possible into pure functions. Keep the impure code (I/O, allocation, system calls) at the edges of your program.

## Crypto basics

Three categories. Don't implement any of them yourself.

**Symmetric encryption** (AES) — same key encrypts and decrypts. Fast. Used for bulk data. Key must be shared securely between parties.

**Asymmetric encryption** (RSA, ECC) — two keys: public encrypts, private decrypts. Slower. Used for key exchange and signatures. No need to share the private key.

**Hashing** (SHA-256) — one-way function. Fixed-size output from any input. Same input always produces the same hash. Cannot recover input from hash. Used for integrity verification and password storage.

```
AES:    plaintext + key → ciphertext → key → plaintext
RSA:    plaintext + public_key → ciphertext → private_key → plaintext
SHA256: input → fixed 32-byte hash (irreversible)
```

:::danger[Never roll your own crypto]
Use established libraries: OpenSSL, libsodium, Apple CryptoKit. Cryptographic code looks simple but has subtle timing attacks, padding oracles, and implementation flaws that experts spend careers finding. Use their work.
:::

## Experiment

```c
// secure_demo.c — test each vulnerability class
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

void string_overflow() {
    char buf[8];
    strcpy(buf, "AAAAAAAAAAAAAAAA");  // 16 bytes into 8-byte buffer
    printf("buf: %s\n", buf);         // reads past buffer
}

void integer_overflow() {
    uint8_t a = 255;
    uint8_t b = a + 1;
    printf("255 + 1 = %d\n", b);     // prints 0
}

void off_by_one() {
    char buf[4] = "ABC";             // 'A','B','C','\0'
    buf[4] = 'X';                    // one byte past the end
    printf("buf: %s\n", buf);
}

int main(int argc, char **argv) {
    if (argc < 2) { printf("usage: %s [string|int|obo]\n", argv[0]); return 1; }
    if (!strcmp(argv[1], "string"))  string_overflow();
    if (!strcmp(argv[1], "int"))     integer_overflow();
    if (!strcmp(argv[1], "obo"))     off_by_one();
    return 0;
}
```

```bash
# Compile with sanitizers to see the bugs detected
gcc -fsanitize=address,undefined -g -o secure_demo secure_demo.c
./secure_demo string    # AddressSanitizer: stack-buffer-overflow
./secure_demo int       # runs (unsigned overflow is defined, but wrong)
./secure_demo obo       # AddressSanitizer: stack-buffer-overflow
```

## Connections

- **[Stack Buffer Overflow](/security/stack-overflow/)** — the consequence of unsafe string handling
- **[Use After Free](/security/use-after-free/)** — the consequence of manual memory management without RAII
- **[Binary Protections](/security/binary-protections/)** — Fortify Source is the compiler enforcing safe function usage
- **[Shellcode](/security/shellcode/)** — what happens when your code has an exploitable vulnerability
