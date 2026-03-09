# Regular Expressions

## What Regex Actually Is

A regular expression is a pattern that describes a set of strings. The regex engine walks through your input byte by byte, trying to match the pattern. It is a tiny state machine compiled from your pattern and executed against your text.

There are three major dialects. They differ in syntax, not concept.

## BRE: Basic Regular Expressions

The original. Used by `grep` (without `-E`), `sed` (without `-E`). Metacharacters must be escaped to activate their special meaning.

```
.        any single character
*        zero or more of the preceding
^        start of line
$        end of line
[abc]    character class: a, b, or c
[^abc]   negated class: anything except a, b, c
[a-z]    range
\(...\)  capture group  (backslash required)
\{n\}    exactly n repetitions  (backslash required)
\{n,m\}  n to m repetitions
```

In BRE, `(` and `{` are literal characters. You need `\(` and `\{` for grouping and quantifiers. This is the opposite of what you'd expect.

```bash
# BRE: find lines with 3-digit numbers
grep '^[0-9]\{3\}$' file.txt

# BRE: capture group
echo "2026-03-09" | sed 's/\([0-9]\{4\}\)-\([0-9]\{2\}\)-\([0-9]\{2\}\)/\3\/\2\/\1/'
# output: 09/03/2026
```

## ERE: Extended Regular Expressions

Used by `grep -E` (a.k.a. `egrep`), `sed -E`, `awk`. The metacharacters work without backslashes.

```
.        any single character
*        zero or more
+        one or more
?        zero or one
^  $     anchors
(...)    capture group  (no backslash)
{n,m}    repetition     (no backslash)
|        alternation: foo|bar matches "foo" or "bar"
```

ERE adds `+`, `?`, and `|`. These don't exist in BRE.

```bash
# ERE: match IPv4 addresses (rough)
grep -E '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$' file.txt

# ERE: alternation
grep -E 'error|warning|critical' /var/log/syslog
```

## PCRE: Perl Compatible Regular Expressions

Used by `grep -P`, Python `re`, most modern languages. A superset of ERE with powerful additions.

```
\d       digit [0-9]
\D       non-digit
\w       word character [a-zA-Z0-9_]
\W       non-word
\s       whitespace [ \t\n\r\f\v]
\S       non-whitespace
\b       word boundary
(?:...)  non-capturing group
(?=...)  lookahead (match without consuming)
(?!...)  negative lookahead
(?<=..)  lookbehind
(?<!..)  negative lookbehind
(?P<name>...)  named capture group (Python syntax)
```

The key additions over ERE: shorthand classes (`\d`, `\w`, `\s`), lookahead/lookbehind, non-capturing groups, named captures, and lazy quantifiers (`*?`, `+?`).

```bash
# PCRE: match lines with an IPv4 address anywhere
grep -P '\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b' access.log

# PCRE: negative lookahead --- lines with "error" not followed by "ignored"
grep -P 'error(?! ignored)' app.log
```

## Quick Comparison

| Feature            | BRE          | ERE      | PCRE         |
|--------------------|--------------|----------|--------------|
| Grouping           | `\(...\)`    | `(...)`  | `(...)`      |
| Repetition         | `\{n,m\}`   | `{n,m}`  | `{n,m}`      |
| One or more        | N/A          | `+`      | `+`          |
| Zero or one        | N/A          | `?`      | `?`          |
| Alternation        | N/A          | `\|`     | `\|`         |
| Shorthand classes  | N/A          | N/A      | `\d \w \s`   |
| Lookahead          | N/A          | N/A      | `(?=..)`     |
| Named groups       | N/A          | N/A      | `(?P<n>..)` |

## Regex in C: POSIX API

The POSIX regex API has two functions: `regcomp()` compiles a pattern, `regexec()` executes it. This is ERE by default with `REG_EXTENDED`.

### Matching

```c
#include <stdio.h>
#include <regex.h>

int main(void) {
    regex_t re;
    int ret = regcomp(&re, "^[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}$",
                       REG_EXTENDED | REG_NOSUB);
    if (ret != 0) {
        char errbuf[128];
        regerror(ret, &re, errbuf, sizeof(errbuf));
        fprintf(stderr, "regcomp: %s\n", errbuf);
        return 1;
    }

    const char *tests[] = {"192.168.1.1", "10.0.0.255", "not_an_ip", "999.999.999.999"};
    for (int i = 0; i < 4; i++) {
        ret = regexec(&re, tests[i], 0, NULL, 0);
        printf("%-20s %s\n", tests[i], ret == 0 ? "MATCH" : "NO MATCH");
    }

    regfree(&re);
    return 0;
}
```

`REG_EXTENDED` selects ERE syntax. `REG_NOSUB` means we only care about match/no-match, not capture groups. Always call `regfree()`.

### Capture Groups

```c
#include <stdio.h>
#include <regex.h>

int main(void) {
    regex_t re;
    /* Capture: (year)-(month)-(day) */
    regcomp(&re, "([0-9]{4})-([0-9]{2})-([0-9]{2})", REG_EXTENDED);

    const char *input = "date: 2026-03-09 logged";
    regmatch_t matches[4];  /* [0] = whole match, [1..3] = groups */

    if (regexec(&re, input, 4, matches, 0) == 0) {
        for (int i = 0; i < 4; i++) {
            if (matches[i].rm_so == -1) break;
            printf("group %d: %.*s\n", i,
                   (int)(matches[i].rm_eo - matches[i].rm_so),
                   input + matches[i].rm_so);
        }
    }
    /* Output:
       group 0: 2026-03-09
       group 1: 2026
       group 2: 03
       group 3: 09
    */

    regfree(&re);
    return 0;
}
```

`regmatch_t` has two fields: `rm_so` (start offset) and `rm_eo` (end offset). Index 0 is the full match. Indices 1+ are capture groups. The array must be large enough for all groups + 1.

## Regex in Python: the `re` Module

Python uses PCRE-style regex. The `re` module compiles patterns to an internal bytecode VM.

### Matching

```python
import re

pattern = re.compile(r'^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$')

tests = ["192.168.1.1", "10.0.0.255", "not_an_ip", "999.999.999.999"]
for t in tests:
    result = "MATCH" if pattern.match(t) else "NO MATCH"
    print(f"{t:20s} {result}")
```

`re.match()` anchors at the start. `re.search()` finds the pattern anywhere. `re.findall()` returns all non-overlapping matches.

### Capture Groups

```python
import re

line = "date: 2026-03-09 logged"
m = re.search(r'(\d{4})-(\d{2})-(\d{2})', line)
if m:
    print(f"full:  {m.group(0)}")   # 2026-03-09
    print(f"year:  {m.group(1)}")   # 2026
    print(f"month: {m.group(2)}")   # 03
    print(f"day:   {m.group(3)}")   # 09

# Named groups
m = re.search(r'(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})', line)
if m:
    print(m.groupdict())  # {'year': '2026', 'month': '03', 'day': '09'}
```

### Practical Patterns

```python
import re

# Parse Apache access log
log_pattern = re.compile(
    r'(?P<ip>\d+\.\d+\.\d+\.\d+)'    # client IP
    r' - - '
    r'\[(?P<date>[^\]]+)\]'            # date in brackets
    r' "(?P<method>\w+)'               # HTTP method
    r' (?P<path>\S+)'                  # request path
    r' HTTP/[\d.]+"'                   # protocol
    r' (?P<status>\d{3})'              # status code
    r' (?P<size>\d+|-)'                # response size
)

line = '10.0.0.1 - - [09/Mar/2026:14:30:00 +0000] "GET /api/data HTTP/1.1" 200 1234'
m = log_pattern.match(line)
if m:
    d = m.groupdict()
    print(f"IP={d['ip']} path={d['path']} status={d['status']}")

# Extract all emails from text
text = "Contact alice@example.com or bob.smith@corp.co.uk for details"
emails = re.findall(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', text)
print(emails)  # ['alice@example.com', 'bob.smith@corp.co.uk']

# Find all function calls in C source
src = "int x = foo(1, 2); bar(); baz(x);"
calls = re.findall(r'\b(\w+)\s*\(', src)
print(calls)  # ['foo', 'bar', 'baz']
```

## Performance

Regex engines can be catastrophically slow on pathological patterns. The classic example: `(a+)+$` against `"aaaaaaaaaaaaaaaaab"` causes exponential backtracking. Each `a+` tries every possible partition of the a's.

Rules:
1. Avoid nested quantifiers: `(a+)+`, `(a*)*`, `(a+)*`.
2. Use non-greedy quantifiers (`*?`, `+?`) when you don't need greedy.
3. Anchor patterns (`^`, `$`, `\b`) to reduce the search space.
4. Compile once, execute many: `re.compile()` in Python, `regcomp()` in C.
5. For fixed strings, use `strstr()` / `str.find()` instead --- regex is overkill.

A regex is a tool for pattern matching. When the pattern is a literal string, you don't need a regex. When the pattern has structure --- repetitions, alternatives, optional parts --- regex is the right tool. Know the dialect your tool uses (BRE, ERE, PCRE), and the patterns will work the first time.
