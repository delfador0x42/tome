# Input Validation

Every security boundary is a place where untrusted data crosses into trusted code. The code at that boundary determines whether the system stands or falls.

## Validation vs Sanitization

**Validation** answers: is this input acceptable? If not, reject it. The input is either valid or it is not. No modification.

**Sanitization** answers: how do I make this input safe to use? It transforms the input --- escaping, encoding, stripping characters.

The distinction matters. Validation is a gate: pass or fail. Sanitization is a filter: transform and pass. Use validation when you can define exactly what good input looks like. Use sanitization when you must accept a wide range of input and make it safe for a specific context.

Prefer validation. Sanitization is harder to get right because you must understand every dangerous sequence in the output context.

## Validation: The Whitelist Approach

Define what valid input looks like. Reject everything else.

```c
#include <stdbool.h>
#include <ctype.h>
#include <string.h>

/* Validate a username: 1-31 chars, alphanumeric and underscore only */
bool validate_username(const char *name) {
    size_t len = strlen(name);
    if (len == 0 || len > 31) return false;
    for (size_t i = 0; i < len; i++) {
        if (!isalnum((unsigned char)name[i]) && name[i] != '_')
            return false;
    }
    return true;
}
```

The cast to `unsigned char` is required. `isalnum` takes an `int` that must be representable as `unsigned char` or be `EOF`. Passing a signed `char` with a negative value (any byte > 127) is undefined behavior.

### Validate structure, not just content

```c
/* Validate an IPv4 address: four octets, each 0-255 */
bool validate_ipv4(const char *addr) {
    unsigned int a, b, c, d;
    char trailing;
    /* %c catches trailing garbage like "1.2.3.4malicious" */
    int fields = sscanf(addr, "%u.%u.%u.%u%c", &a, &b, &c, &d, &trailing);
    if (fields != 4) return false;
    if (a > 255 || b > 255 || c > 255 || d > 255) return false;
    return true;
}
```

### Validate numbers with range checks

```c
bool validate_port(const char *port_str) {
    char *end;
    long port = strtol(port_str, &end, 10);
    if (*end != '\0') return false;          /* trailing non-digit characters */
    if (port < 1 || port > 65535) return false;
    return true;
}
```

Never use `atoi`. It has no error detection. `strtol` reports parse failures through `end` and overflow through `errno`.

## Sanitization Techniques

When you must accept input that will be used in a context with special characters, you escape or encode those characters.

### SQL: parameterized queries, not string concatenation

```c
/* VULNERABLE: SQL injection */
char query[256];
snprintf(query, sizeof(query),
         "SELECT * FROM users WHERE name = '%s'", user_input);
/* user_input = "'; DROP TABLE users; --" */
```

```c
/* SAFE: parameterized query */
sqlite3_stmt *stmt;
sqlite3_prepare_v2(db,
    "SELECT * FROM users WHERE name = ?", -1, &stmt, NULL);
sqlite3_bind_text(stmt, 1, user_input, -1, SQLITE_STATIC);
```

Parameterized queries separate code from data. The database engine never interprets the parameter as SQL. This is not sanitization --- it is a design that makes injection structurally impossible.

### Shell: avoid system(), use execve

```c
/* VULNERABLE: shell injection */
char cmd[256];
snprintf(cmd, sizeof(cmd), "convert %s output.png", filename);
system(cmd);  /* filename = "; rm -rf /" */
```

```c
/* SAFE: no shell involved */
char *args[] = {"convert", filename, "output.png", NULL};
execve("/usr/bin/convert", args, environ);
```

`system()` invokes a shell. The shell interprets metacharacters. `execve()` passes arguments directly to the kernel --- no shell, no interpretation, no injection.

### HTML: entity encoding

When embedding user input in HTML, encode the five dangerous characters:

| Char | Entity    |
|------|-----------|
| `<`  | `&lt;`    |
| `>`  | `&gt;`    |
| `&`  | `&amp;`   |
| `"`  | `&quot;`  |
| `'`  | `&#x27;`  |

This prevents the browser from interpreting user content as HTML tags or attributes.

## Penetration Testing Principles

Penetration testing systematically attacks a system to find vulnerabilities before adversaries do.

**Methodology:**
1. **Reconnaissance** --- map the attack surface. What inputs exist? What protocols? What services?
2. **Enumeration** --- identify specific versions, configurations, exposed endpoints
3. **Vulnerability identification** --- match known CVEs, fuzz inputs, test authentication
4. **Exploitation** --- attempt to exercise a vulnerability. Prove impact.
5. **Reporting** --- document findings with reproduction steps and remediation

For secure coding, the relevant piece is thinking adversarially during development. At every input boundary, ask: what happens if this value is negative? Empty? Maximum size? Contains null bytes? Contains format specifiers? Is valid UTF-8 with overlong encodings?

## Obfuscation Techniques

Obfuscation makes code or data harder to analyze. It does not make it secure. It raises the cost of reverse engineering.

**Code obfuscation:**
- Control flow flattening: replace structured control flow with a switch inside a loop
- Opaque predicates: insert conditions that always evaluate one way but are hard to determine statically
- Dead code insertion: add plausible but unreachable code paths
- String encryption: encrypt string literals, decrypt at runtime

**Data obfuscation:**
- XOR encoding of constants and strings
- Split variables across multiple storage locations
- Transform data representations (store `x` as `x * 31 + 7`, reverse when reading)

Obfuscation is relevant to  in both directions: applying it to your tools, and defeating it during analysis. It is never a substitute for proper security. Assume a sufficiently motivated analyst will defeat any obfuscation given enough time.

---

**You should now be able to:**

- [ ] Explain the difference between input validation and sanitization
- [ ] Write whitelist validators for usernames, IP addresses, and port numbers
- [ ] Use `strtol` instead of `atoi` for numeric parsing with error detection
- [ ] Explain why parameterized queries prevent SQL injection
- [ ] Explain why `execve` is safer than `system()`
- [ ] Name the five HTML entities needed to prevent XSS
- [ ] Describe the five phases of penetration testing methodology
