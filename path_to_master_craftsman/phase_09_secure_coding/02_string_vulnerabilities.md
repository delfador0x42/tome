# String Vulnerabilities

In C, a string is a pointer to a sequence of bytes terminated by `0x00`. There is no length field. Every string operation must find or trust that null terminator. Most of the classic vulnerabilities in C come from getting this wrong.

## Dangerous String Functions

These functions have no bounds parameter. They write until they find a null terminator or finish their operation, regardless of destination size:

| Function   | Problem                                         |
|------------|------------------------------------------------ |
| `gets()`   | No size limit at all. Removed in C11. Never use.|
| `strcpy()` | Copies until `\0`. No bounds check.             |
| `strcat()` | Appends until `\0`. No bounds check.            |
| `sprintf()`| Formats into buffer. No size limit.             |
| `scanf("%s", buf)` | Reads until whitespace. No size limit.  |

Every one of these is a buffer overflow waiting to happen.

## Null Termination Guarantees

This is a critical distinction that trips up even experienced C programmers.

**`strncpy(dst, src, n)`** --- copies at most `n` bytes. If `src` is shorter than `n`, pads with nulls. If `src` is `n` bytes or longer, **no null terminator is written**. The result is not a valid C string.

```c
char buf[8];
strncpy(buf, "abcdefghij", sizeof(buf));
/* buf contains: 'a','b','c','d','e','f','g','h' --- NO null terminator */
printf("%s", buf);  /* reads past buf until it finds a 0x00 somewhere */
```

**`snprintf(dst, n, fmt, ...)`** --- formats at most `n-1` characters and **always null-terminates**. Returns the number of characters that *would* have been written (excluding null). If the return value >= n, output was truncated.

```c
char buf[8];
int ret = snprintf(buf, sizeof(buf), "abcdefghij");
/* buf contains: "abcdefg\0" --- always null-terminated */
/* ret == 10 --- would have written 10 chars, so we know it truncated */
```

Always use `snprintf`. Check the return value to detect truncation.

## Off-by-One Errors

The most common off-by-one: forgetting the null terminator needs a byte.

```c
/* VULNERABLE: off-by-one */
char buf[16];
if (strlen(input) <= sizeof(buf)) {   /* should be < not <= */
    strcpy(buf, input);
}
```

If `input` is exactly 16 characters, `strlen` returns 16, the check passes, and `strcpy` writes 17 bytes (16 chars + null). One byte past the buffer. That one byte can overwrite the low byte of the saved frame pointer, redirecting execution when the caller returns.

```c
/* FIXED */
char buf[16];
if (strlen(input) < sizeof(buf)) {    /* strict less-than */
    strcpy(buf, input);
}
```

Another classic: loop boundary errors.

```c
/* VULNERABLE */
char buf[128];
int i;
for (i = 0; i <= 128; i++) {    /* should be < 128 */
    buf[i] = input[i];
}
/* writes to buf[128] --- one past the end */
```

## Format String Vulnerabilities

`printf` and its family interpret format specifiers in the format string. If user input IS the format string, the user controls what `printf` does.

```c
/* VULNERABLE */
char *user_input = get_user_input();
printf(user_input);  /* user controls the format string */
```

If user sends `"%x %x %x %x"`, `printf` reads 4 values off the stack. Those are whatever happens to be there --- local variables, return addresses, canary values.

If user sends `"%n"`, `printf` **writes** the number of characters printed so far to the address pointed to by the next stack argument. This is arbitrary write. Game over.

Attack chain with `%n`:
1. Attacker places a target address on the stack (or in the format string itself)
2. Uses `%x` to advance `printf`'s argument pointer to that address
3. Uses `%n` to write a controlled value to that address
4. Overwrites a GOT entry or return address

```c
/* FIXED: always pass format string explicitly */
printf("%s", user_input);
```

One character difference. `printf(user_input)` is arbitrary read/write. `printf("%s", user_input)` is safe output of a string.

## Safe Alternatives

### strlcpy and strlcat (BSD origin, widely available)

```c
#include <string.h>  /* or <bsd/string.h> on Linux */

char dst[16];
size_t result = strlcpy(dst, src, sizeof(dst));
/* always null-terminates */
/* returns strlen(src) --- if result >= sizeof(dst), truncation occurred */

char buf[32] = "hello ";
size_t result = strlcat(buf, user_input, sizeof(buf));
/* appends, always null-terminates, returns would-be total length */
if (result >= sizeof(buf)) {
    /* truncated */
}
```

`strlcpy` and `strlcat` always null-terminate and report truncation. They are strictly better than `strncpy`/`strncat`.

### snprintf for everything else

```c
char path[PATH_MAX];
int ret = snprintf(path, sizeof(path), "/data/%s/%s", dir, file);
if (ret < 0 || (size_t)ret >= sizeof(path)) {
    /* error or truncation */
    return -1;
}
```

`snprintf` is your default tool for constructing strings. It handles formatting, null-terminates, and reports truncation in one call.

## Vulnerable vs Safe: Side by Side

```c
/* ------- VULNERABLE ------- */
char msg[128];
char log_entry[256];

gets(msg);                              /* unbounded read */
strcpy(log_entry, "LOG: ");             /* ok only if log_entry is big enough */
strcat(log_entry, msg);                 /* unbounded append */
sprintf(log_entry, "user said: %s", msg); /* unbounded format */
printf(log_entry);                      /* format string attack */

/* ------- SAFE ------- */
char msg[128];
char log_entry[256];

if (fgets(msg, sizeof(msg), stdin) == NULL) return;   /* bounded read */
msg[strcspn(msg, "\n")] = '\0';                        /* strip newline */
int ret = snprintf(log_entry, sizeof(log_entry),
                   "user said: %s", msg);              /* bounded format */
if (ret < 0 || (size_t)ret >= sizeof(log_entry)) return; /* check truncation */
printf("%s", log_entry);                               /* safe output */
```

## The Underlying Principle

Every string operation has three questions:
1. How big is the destination?
2. How big is the source?
3. Does the result include a null terminator?

If you cannot answer all three, you have a bug. `snprintf` answers all three by design. That is why it is the default choice.

---

**You should now be able to:**

- [ ] Name the dangerous C string functions and explain why each is dangerous
- [ ] State which functions guarantee null termination (snprintf, strlcpy) and which do not (strncpy)
- [ ] Identify and fix off-by-one errors in buffer size checks
- [ ] Explain how `printf(user_input)` enables arbitrary read and write
- [ ] Replace unsafe string operations with snprintf/strlcpy equivalents
- [ ] Check snprintf return values to detect truncation
- [ ] Use fgets instead of gets for reading user input
