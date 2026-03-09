# Data Types and Operators

## Integer — Arbitrary Precision (7.2a)

C integers have fixed widths: `int32_t` overflows at 2^31. Python `int` has no limit. The interpreter allocates as many machine words as needed.

```python
x = 2 ** 256
# 115792089237316195423570985008687907853269984665640564039457584007913129639936

x.bit_length()  # 257

# Bases
0xFF       # hex → 255
0o77       # octal → 63
0b1010     # binary → 10

# Conversions
hex(255)   # '0xff'
oct(255)   # '0o377'
bin(255)   # '0b11111111'
int('ff', 16)  # 255 --- parse string with base
```

Bitwise operators work exactly like C: `&`, `|`, `^`, `~`, `<<`, `>>`. No unsigned types. Negative numbers have infinite sign extension.

```python
x = 0xDEAD
x & 0xFF       # 0xAD
x >> 8          # 0xDE
x << 4          # 0xDEAD0
```

## Float — IEEE 754 (7.2b)

Same as C's `double`. 64-bit IEEE 754. Same precision limits, same NaN and infinity.

```python
import math
math.inf          # positive infinity
math.nan          # not a number
math.isnan(float('nan'))  # True
math.isclose(0.1 + 0.2, 0.3)  # True (never use == for floats)

# Integer division vs float division
7 / 2     # 3.5 (float division, always)
7 // 2    # 3   (floor division, returns int)
7 % 2     # 1   (modulo)
```

For exact decimal arithmetic (financial, crypto): use `decimal.Decimal`.

```python
from decimal import Decimal
Decimal('0.1') + Decimal('0.2') == Decimal('0.3')  # True
```

## String — Immutable Unicode (7.2c)

Strings are immutable sequences of Unicode code points. Not null-terminated byte arrays.

```python
s = "hello"
s = 'hello'          # single or double quotes, identical
s = """multi
line"""               # triple quotes for multiline

# Indexing and slicing
s[0]                  # 'h'
s[-1]                 # 'o' (negative = from end)
s[1:3]                # 'el' (start inclusive, end exclusive)
s[::-1]               # 'olleh' (reverse)

len(s)                # 5
"ell" in s            # True

# Common operations (all return NEW strings)
s.upper()             # 'HELLO'
s.strip()             # remove leading/trailing whitespace
s.split(',')          # split into list
','.join(['a','b'])   # 'a,b'
s.replace('l', 'L')   # 'heLLo'
s.startswith('he')    # True
s.find('ll')          # 2 (index, or -1 if not found)
```

f-strings (formatted string literals) --- the way to build strings:

```python
name = "world"
n = 42
f"hello {name}, {n:#06x}"   # "hello world, 0x002a"
f"{3.14159:.2f}"             # "3.14"
```

Bytes vs strings: `str` is Unicode text. `bytes` is raw data.

```python
b = b"hello"          # bytes literal
s = b.decode('utf-8') # bytes → str
b = s.encode('utf-8') # str → bytes
```

## List — Mutable Ordered Sequence (7.2d)

The Python equivalent of a dynamic array. Backed by a C array of PyObject pointers. Amortized O(1) append. O(1) index. O(n) insert/delete at arbitrary position.

```python
lst = [1, "two", 3.0, [4, 5]]  # mixed types allowed

lst[0]            # 1
lst[-1]           # [4, 5]
lst[1:3]          # ["two", 3.0]

lst.append(6)     # add to end: O(1) amortized
lst.insert(0, 0)  # insert at index: O(n)
lst.pop()         # remove and return last: O(1)
lst.pop(0)        # remove and return first: O(n)
lst.remove("two") # remove first occurrence: O(n)

len(lst)          # length
3.0 in lst        # membership test: O(n)

lst.sort()              # in-place sort (elements must be comparable)
sorted(lst)             # returns new sorted list
lst.reverse()           # in-place reverse
lst.extend([7, 8, 9])   # append multiple items
```

List comprehensions --- the idiomatic way to build lists:

```python
squares = [x**2 for x in range(10)]            # [0, 1, 4, 9, ...]
evens = [x for x in range(20) if x % 2 == 0]   # [0, 2, 4, ...]
```

## Multi-Dimensional Lists (7.2e)

Lists of lists. Watch out for the aliasing trap.

```python
# Correct: 3x3 matrix
matrix = [[0]*3 for _ in range(3)]
matrix[0][0] = 1

# WRONG: creates 3 references to the SAME inner list
bad = [[0]*3] * 3
bad[0][0] = 1
# bad is now [[1,0,0], [1,0,0], [1,0,0]] --- all rows modified
```

```python
# Access
matrix[row][col]

# Iterate
for row in matrix:
    for val in row:
        print(val, end=" ")
    print()
```

For real matrix work, use `numpy`. Python lists are not contiguous in memory --- each element is a pointer to a heap object. `numpy` arrays are contiguous typed arrays, like C.

## Dictionary — Hash Map (7.2f, 7.1h)

Unordered (insertion-ordered since 3.7) key-value store. O(1) average lookup, insert, delete. Keys must be hashable (immutable).

```python
d = {"host": "localhost", "port": 8080}

d["host"]                 # "localhost"
d["missing"]              # KeyError
d.get("missing", None)    # None (safe access)
d["new_key"] = 42         # insert or update

"host" in d               # True (checks keys, O(1))
del d["port"]             # delete key

d.keys()                  # dict_keys view
d.values()                # dict_values view
d.items()                 # dict_items: [("host","localhost"), ...]

for key, val in d.items():
    print(f"{key}: {val}")
```

Dict comprehension:

```python
squares = {x: x**2 for x in range(10)}
```

## Tuple — Immutable Sequence (7.2g, 7.1j)

Like a list, but immutable. Used for fixed-structure data, dict keys, and multiple return values.

```python
t = (1, "two", 3.0)
t = 1, "two", 3.0    # parentheses optional

t[0]                  # 1
t[0] = 99             # TypeError --- immutable

# Single-element tuple needs trailing comma
single = (42,)        # tuple
not_tuple = (42)      # just int 42

# Unpacking
a, b, c = t           # a=1, b="two", c=3.0
first, *rest = t      # first=1, rest=["two", 3.0]

# Named tuples for struct-like usage
from collections import namedtuple
Point = namedtuple('Point', ['x', 'y'])
p = Point(3, 4)
p.x, p.y             # 3, 4
```

## Singleton Pattern (7.2h, 7.1k)

`None`, `True`, `False` are singletons. Only one instance exists. Test with `is`:

```python
x = None
x is None       # True --- correct
x == None       # True but WRONG idiom. Use 'is'.
```

Small integers (-5 to 256) and short strings are also interned (cached), but don't rely on this. Use `is` only for `None`, `True`, `False`.

## Arithmetic Operators and PEMDAS (7.3)

```python
# Operators (same as C except noted)
x + y        # addition
x - y        # subtraction
x * y        # multiplication
x / y        # TRUE division (always float)
x // y       # floor division (integer result)
x % y        # modulo
x ** y       # exponentiation (no ^ for this; ^ is XOR)
-x           # negation

# PEMDAS precedence (high to low):
# ** (exponentiation, right-to-left)
# unary +, -, ~
# *, /, //, %
# +, -
# <<, >>
# &
# ^
# |
# comparisons: ==, !=, <, >, <=, >=, is, in
# not
# and
# or
```

```python
2 ** 3 ** 2     # 512 (right-to-left: 3**2=9, 2**9=512)
-2 ** 2         # -4  (** binds tighter than unary -)
(-2) ** 2       # 4
7 // 2          # 3
7 // -2         # -4  (floors toward negative infinity, unlike C)
-7 % 2          # 1   (result has sign of divisor, unlike C)
```

Comparison chaining --- unique to Python:

```python
0 < x < 100         # equivalent to: 0 < x and x < 100
a == b == c          # all three equal
```

Augmented assignment works as expected: `+=`, `-=`, `*=`, `/=`, `//=`, `**=`, `%=`, `&=`, `|=`, `^=`, `<<=`, `>>=`.
