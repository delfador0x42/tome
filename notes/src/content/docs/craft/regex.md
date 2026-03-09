---
title: Regular Expressions
description: Pattern matching for text — BRE, ERE, PCRE syntax and usage.
sidebar:
  order: 3
---

## What are Regex?

Pattern matching for text. Find, validate, extract, replace. Used everywhere: grep, sed, programming languages, IDEs, log analysis, input validation.

A regex is a finite state machine described in text. The engine walks through your input character by character, trying to match the pattern. Understanding this mechanical process — not memorizing syntax tables — is how you get good at regex.

## Three Flavors

### BRE (Basic Regular Expressions)

POSIX standard. `grep` uses this by default. Metacharacters require backslash escaping.

```bash
grep '\(error\|warn\)' logfile    # group and alternation need escaping
grep 'file\{2,4\}' logfile       # repetition needs escaping
```

### ERE (Extended Regular Expressions)

`grep -E` or `egrep`. Metacharacters work without escaping.

```bash
grep -E '(error|warn)' logfile   # cleaner
grep -E 'file{2,4}' logfile      # no backslashes
```

### PCRE (Perl Compatible Regular Expressions)

Most powerful. Used in Python, JavaScript, most modern languages. Adds lookahead, lookbehind, non-greedy quantifiers, named groups.

```bash
grep -P '(?<=user=)\w+' logfile  # lookbehind (PCRE only)
```

:::note
Know which flavor your tool uses. `grep` = BRE by default. `grep -E` = ERE. `grep -P` = PCRE (GNU grep only, not macOS). Python `re` = mostly PCRE. JavaScript = PCRE subset (no lookbehind until ES2018).
:::

## Core Syntax

```
.         Any single character (except newline)
*         Zero or more of preceding
+         One or more of preceding (ERE/PCRE)
?         Zero or one of preceding (ERE/PCRE)
^         Start of line (or start of string)
$         End of line (or end of string)
[abc]     Character class — matches a, b, or c
[^abc]    Negated class — matches anything EXCEPT a, b, c
[a-z]     Range — any lowercase letter
(...)     Capture group — extract matched text
|         Alternation — OR
\         Escape next character
```

### Quantifiers

```
{n}       Exactly n repetitions
{n,}      n or more
{n,m}     Between n and m (inclusive)
*         Same as {0,}
+         Same as {1,}
?         Same as {0,1}
```

### PCRE Character Classes

```
\d        Digit [0-9]
\D        Non-digit [^0-9]
\w        Word character [a-zA-Z0-9_]
\W        Non-word character
\s        Whitespace (space, tab, newline)
\S        Non-whitespace
\b        Word boundary (between \w and \W)
```

### Anchors

```
^         Start of line
$         End of line
\b        Word boundary
\B        Not a word boundary
\A        Start of string (PCRE — ignores multiline mode)
\z        End of string (PCRE)
```

## Greedy vs Non-Greedy

By default, quantifiers are greedy — they match as much as possible.

```
Input:   <b>bold</b> and <b>more</b>
Greedy:  <.*>   matches "<b>bold</b> and <b>more</b>"
Non-greedy: <.*?> matches "<b>" then "</b>" then "<b>" then "</b>"
```

Add `?` after any quantifier to make it non-greedy (PCRE only): `*?`, `+?`, `??`, `{n,m}?`.

:::tip
When matching delimited content (HTML tags, quoted strings), always use non-greedy quantifiers or negated character classes. `"[^"]*"` is better than `".*?"` — it's explicit about what can't appear inside the match.
:::

## Groups and Backreferences

```python
# Capture groups — extract matched portions
import re
m = re.match(r'(\d{4})-(\d{2})-(\d{2})', '2026-03-09')
m.group(1)  # '2026'
m.group(2)  # '03'

# Named groups (PCRE)
m = re.match(r'(?P<year>\d{4})-(?P<month>\d{2})', '2026-03')
m.group('year')  # '2026'

# Backreferences — match what a group already matched
re.match(r'(\w+) \1', 'the the')  # matches repeated words

# Non-capturing group — group without capturing
re.findall(r'(?:error|warn): (.+)', log)  # only captures the message
```

## PCRE Advanced

### Lookahead and Lookbehind

Zero-width assertions — they check a condition without consuming characters.

```
(?=...)    Positive lookahead — what follows matches
(?!...)    Negative lookahead — what follows doesn't match
(?<=...)   Positive lookbehind — what precedes matches
(?<!...)   Negative lookbehind — what precedes doesn't match
```

```python
# Password validation: at least one digit, one uppercase, 8+ chars
r'^(?=.*\d)(?=.*[A-Z]).{8,}$'

# Match "cat" not followed by "fish"
r'cat(?!fish)'

# Match dollar amounts without capturing the $
r'(?<=\$)\d+\.\d{2}'
```

:::caution
Lookbehind in most engines requires fixed-length patterns. `(?<=ab)` works. `(?<=a+b)` doesn't in most engines (Python 3.6+ allows variable-length lookbehind via the `regex` module, not `re`).
:::

## Common Patterns

```python
# Email (simplified — real email validation is RFC 5322, a nightmare)
r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}'

# IPv4 address
r'\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}'

# US phone number (flexible)
r'\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}'

# ISO 8601 datetime
r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}'

# URL
r'https?://[^\s<>\"]+'
```

:::caution
These patterns are for quick extraction, not strict validation. The IPv4 pattern matches `999.999.999.999`. Real validation requires checking octet ranges. Email validation via regex is notoriously incomplete — send a confirmation email instead.
:::

## Regex in Practice

```bash
# grep — search files
grep -E 'ERROR|FATAL' /var/log/syslog
grep -oP '(?<=src=)\S+' firewall.log    # extract source IPs

# sed — find and replace
sed 's/old/new/g' file.txt               # global replace
sed -E 's/([0-9]{3})-/(\1) /' phones.txt # capture group in replacement

# awk — field processing with pattern matching
awk '/ERROR/ {print $1, $2, $NF}' logfile
```

```python
import re

# findall — all non-overlapping matches
ips = re.findall(r'\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}', log)

# sub — search and replace
clean = re.sub(r'<[^>]+>', '', html)  # strip HTML tags

# compile — reuse pattern (faster in loops)
pattern = re.compile(r'(?P<ts>\d{4}-\d{2}-\d{2}T[\d:]+)\s+(?P<level>\w+)\s+(?P<msg>.+)')
for line in logfile:
    m = pattern.match(line)
    if m:
        print(m.group('level'), m.group('msg'))
```

## Experiment

Parse an Apache/Nginx access log. Extract:
1. Timestamps
2. Source IP addresses
3. HTTP methods and paths
4. Response status codes
5. Lines with 4xx or 5xx errors

Use `grep`, `sed`, and Python `re` to do the same extraction three different ways.

## Connections

- [Serialization](/craft/serialization) — regex for parsing text formats, validating structured data
- [Learning](/craft/learning) — pattern recognition as a meta-skill
- Secure coding — input validation using regex, but never trust regex alone for security
