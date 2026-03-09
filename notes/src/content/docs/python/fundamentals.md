---
title: Python Fundamentals
description: The language that trades control for velocity.
sidebar:
  order: 1
---

If C shows you what the machine does, Python shows you what you can get done. Python trades low-level control for high-level expressiveness. No manual memory management, no pointers, no compilation step. The tradeoff: slower execution (100x slower than C for tight loops), but 10x faster development.

Python is interpreted. You write code, you run it. No `gcc`, no linking, no Makefiles. The interpreter reads your source, compiles it to bytecode, and executes it on a virtual machine. You never see the bytecode unless you go looking for it.

:::note
Python's interpreter (CPython) is written in C. When you call `len()` or `sorted()`, you're calling C code. Python is a thin layer of expressiveness on top of the language you already know.
:::

## Data types

In C, a type is a byte width. In Python, a type is a *behavior*. Objects carry their type with them at runtime.

| Python | C equivalent | Key difference |
|--------|-------------|----------------|
| `int` | `int` / `long` | Arbitrary precision. No overflow, ever. |
| `float` | `double` | Always 64-bit IEEE 754. |
| `str` | `char[]` | Immutable. Unicode by default. |
| `list` | dynamic array | Mutable, heterogeneous, auto-resizing. |
| `tuple` | — | Immutable list. Fixed after creation. |
| `dict` | hash table | Key-value store. O(1) lookup. |
| `set` | — | Unordered unique elements. O(1) membership. |
| `bool` | `int` (0/1) | `True` and `False`. Subclass of `int`. |
| `None` | `NULL` | The absence of a value. Singleton. |

```python
# Arbitrary precision — try this in C
huge = 2 ** 1000
print(huge)  # a 302-digit number. No overflow.

# Strings are immutable
s = "hello"
# s[0] = "H"  # TypeError — can't modify in place
s = "H" + s[1:]  # creates a NEW string

# Lists are mutable arrays
nums = [1, 2, 3]
nums.append(4)       # [1, 2, 3, 4]
nums[0] = 99         # [99, 2, 3, 4]
mixed = [1, "two", 3.0, [4, 5]]  # any type, nested

# Tuples are frozen
point = (3, 4)
# point[0] = 5  # TypeError

# Everything is an object
print(type(42))        # <class 'int'>
print(type("hello"))   # <class 'str'>
print(type(None))      # <class 'NoneType'>
```

:::tip[Mutability matters]
Mutable: `list`, `dict`, `set` — can be changed after creation.
Immutable: `int`, `float`, `str`, `tuple`, `frozenset` — cannot be changed. Any "modification" creates a new object. This distinction affects function arguments, dictionary keys (must be immutable), and concurrent code.
:::

## Functions

Functions are defined with `def`. No type declarations required (though type hints exist).

```python
def add(a, b):
    return a + b

# Default arguments
def greet(name, greeting="Hello"):
    return f"{greeting}, {name}"

greet("Alice")            # "Hello, Alice"
greet("Alice", "Hey")     # "Hey, Alice"

# *args collects positional arguments into a tuple
def sum_all(*args):
    total = 0
    for n in args:
        total += n
    return total

sum_all(1, 2, 3)  # 6

# **kwargs collects keyword arguments into a dict
def config(**kwargs):
    for key, value in kwargs.items():
        print(f"{key} = {value}")

config(host="localhost", port=8080, debug=True)
```

:::caution[Default argument trap]
Never use a mutable default argument:
```python
# WRONG — the list is shared across all calls
def append_to(item, target=[]):
    target.append(item)
    return target

append_to(1)  # [1]
append_to(2)  # [1, 2] — not [2]!

# RIGHT — use None as sentinel
def append_to(item, target=None):
    if target is None:
        target = []
    target.append(item)
    return target
```
The default is evaluated once when the function is defined, not each time it's called. Mutable defaults persist between calls.
:::

### First-class functions

Functions are objects. You can assign them to variables, pass them as arguments, return them from other functions.

```python
def apply(func, value):
    return func(value)

def double(x):
    return x * 2

apply(double, 5)  # 10

# Lambda — anonymous functions for one-liners
apply(lambda x: x * 2, 5)  # 10

# Functions in data structures
operations = {
    "add": lambda a, b: a + b,
    "sub": lambda a, b: a - b,
    "mul": lambda a, b: a * b,
}
operations["add"](3, 4)  # 7
```

### Scope: the LEGB rule

When Python encounters a name, it searches in this order:

1. **L**ocal — inside the current function
2. **E**nclosing — inside any enclosing function (closures)
3. **G**lobal — module level
4. **B**uilt-in — Python's built-in names (`len`, `print`, `range`)

```python
x = "global"

def outer():
    x = "enclosing"

    def inner():
        x = "local"
        print(x)  # "local"

    inner()
    print(x)  # "enclosing"

outer()
print(x)  # "global"
```

To modify a variable from an outer scope, use `global` or `nonlocal`:

```python
count = 0

def increment():
    global count
    count += 1

def outer():
    total = 0
    def inner():
        nonlocal total
        total += 1
    inner()
    return total  # 1
```

## Classes

Python's OOP. A class bundles data (attributes) and behavior (methods) together.

```python
class Sensor:
    # Class variable — shared by all instances
    sensor_count = 0

    def __init__(self, name, unit, value=0.0):
        # Instance variables — unique to each instance
        self.name = name
        self.unit = unit
        self._value = value           # _ prefix = "private by convention"
        Sensor.sensor_count += 1

    @property
    def value(self):
        """Getter — access like an attribute, runs like a method."""
        return self._value

    @value.setter
    def value(self, new_value):
        """Setter with validation."""
        if not isinstance(new_value, (int, float)):
            raise TypeError(f"Expected number, got {type(new_value).__name__}")
        self._value = new_value

    def reading(self):
        return f"{self.name}: {self._value} {self.unit}"

    def __str__(self):
        """Called by str() and print()."""
        return self.reading()

    def __repr__(self):
        """Called in the REPL and by repr(). Should be unambiguous."""
        return f"Sensor({self.name!r}, {self.unit!r}, {self._value})"

    def __eq__(self, other):
        """Define equality."""
        return (isinstance(other, Sensor) and
                self.name == other.name and
                self._value == other._value)

# Usage
temp = Sensor("Temperature", "C", 22.5)
print(temp)           # Temperature: 22.5 C
temp.value = 23.0     # uses the setter
# temp.value = "hot"  # TypeError
```

### Inheritance

```python
class NetworkSensor(Sensor):
    def __init__(self, name, unit, ip_address, value=0.0):
        super().__init__(name, unit, value)  # call parent __init__
        self.ip_address = ip_address

    def reading(self):
        base = super().reading()
        return f"{base} (from {self.ip_address})"
```

### Dunder methods

The `__double_underscore__` methods define how objects interact with Python's syntax:

| Method | Triggered by | Purpose |
|--------|-------------|---------|
| `__init__` | `Sensor()` | Constructor |
| `__str__` | `str(obj)`, `print(obj)` | Human-readable string |
| `__repr__` | `repr(obj)`, REPL display | Unambiguous representation |
| `__len__` | `len(obj)` | Length |
| `__getitem__` | `obj[key]` | Subscript access |
| `__iter__` | `for x in obj` | Make iterable |
| `__eq__` | `obj == other` | Equality check |
| `__lt__` | `obj < other` | Less-than (enables sorting) |
| `__add__` | `obj + other` | Addition operator |
| `__enter__`/`__exit__` | `with obj:` | Context manager |

## File I/O

```python
# Writing
with open("data.txt", "w") as f:
    f.write("line one\n")
    f.write("line two\n")

# Reading entire file
with open("data.txt", "r") as f:
    content = f.read()  # entire file as one string

# Reading line by line (memory-efficient for large files)
with open("data.txt", "r") as f:
    for line in f:
        print(line.strip())  # strip() removes trailing \n

# Binary mode
with open("image.bin", "rb") as f:
    header = f.read(16)  # read first 16 bytes
```

The `with` statement is a context manager. It guarantees the file is closed when the block exits, even if an exception occurs. The C equivalent would be wrapping every `fopen` with a cleanup `goto`.

:::tip
`with` works because file objects implement `__enter__` and `__exit__`. You can make any class work with `with` by implementing those two methods.
:::

### Structured data

```python
import csv
import json

# CSV
with open("sensors.csv", "w", newline="") as f:
    writer = csv.writer(f)
    writer.writerow(["name", "value", "unit"])
    writer.writerow(["temp", 22.5, "C"])
    writer.writerow(["humidity", 45.0, "%"])

with open("sensors.csv", "r") as f:
    reader = csv.DictReader(f)
    for row in reader:
        print(row)  # {'name': 'temp', 'value': '22.5', 'unit': 'C'}

# JSON
data = {"sensors": [{"name": "temp", "value": 22.5}]}
with open("data.json", "w") as f:
    json.dump(data, f, indent=2)

with open("data.json", "r") as f:
    loaded = json.load(f)
```

## Error handling

In C, you check return codes. In Python, you catch exceptions.

```python
try:
    result = 10 / 0
except ZeroDivisionError as e:
    print(f"Error: {e}")        # Error: division by zero
except (TypeError, ValueError) as e:
    print(f"Bad input: {e}")    # catches either type
else:
    print("Success")            # only runs if NO exception
finally:
    print("Always runs")        # cleanup, always executes
```

### The exception hierarchy

```
BaseException
 ├── SystemExit           # sys.exit()
 ├── KeyboardInterrupt    # Ctrl+C
 └── Exception            # everything you should catch
      ├── ValueError
      ├── TypeError
      ├── KeyError
      ├── FileNotFoundError (subclass of OSError)
      ├── IndexError
      └── ...
```

:::danger
Never catch bare `except:` or `except BaseException`. That catches `KeyboardInterrupt` and `SystemExit`, making your program unkillable. Always catch `Exception` or more specific types.
```python
# WRONG
try:
    do_work()
except:  # catches EVERYTHING, even Ctrl+C
    pass

# RIGHT
try:
    do_work()
except Exception as e:
    log_error(e)
```
:::

### Custom exceptions

```python
class SensorError(Exception):
    """Base exception for sensor operations."""
    pass

class ReadingOutOfRange(SensorError):
    def __init__(self, value, min_val, max_val):
        self.value = value
        super().__init__(
            f"Reading {value} outside range [{min_val}, {max_val}]"
        )

def validate_reading(value, min_val=0, max_val=100):
    if not min_val <= value <= max_val:
        raise ReadingOutOfRange(value, min_val, max_val)
    return value
```

### EAFP vs LBYL

Two philosophies for handling potential errors:

```python
# LBYL — Look Before You Leap (C-style)
if key in dictionary:
    value = dictionary[key]
else:
    value = default

# EAFP — Easier to Ask Forgiveness than Permission (Pythonic)
try:
    value = dictionary[key]
except KeyError:
    value = default

# Even better — use the API designed for this
value = dictionary.get(key, default)
```

EAFP is preferred in Python because it's faster in the common case (no double lookup), more readable, and handles race conditions (the key could disappear between the check and the access in concurrent code).

## Imports and modules

Every `.py` file is a module. Folders with `__init__.py` are packages.

```python
# Import the whole module
import os
os.path.join("/tmp", "file.txt")

# Import specific names
from os.path import join, exists
join("/tmp", "file.txt")

# Import with alias
import numpy as np

# The __name__ guard
if __name__ == "__main__":
    # only runs when this file is executed directly
    # NOT when imported by another file
    main()
```

### How Python finds modules

Python searches in order:
1. Current directory
2. Directories in `PYTHONPATH` environment variable
3. Standard library
4. Site-packages (installed packages)

Check with `import sys; print(sys.path)`.

### Virtual environments

Isolate project dependencies. Without this, every project shares the same global packages — version conflicts are inevitable.

```bash
python3 -m venv .venv        # create virtual environment
source .venv/bin/activate     # activate (sets PATH)
pip install requests          # installs into .venv only
pip freeze > requirements.txt # snapshot dependencies
deactivate                    # exit virtual environment
```

## Dictionaries deep dive

The most important Python data structure. A hash table mapping keys to values. O(1) average lookup, insert, delete.

```python
# Creation
d = {"name": "temp", "value": 22.5, "unit": "C"}
d = dict(name="temp", value=22.5, unit="C")  # same thing

# Access
d["name"]          # "temp"
d["missing"]       # KeyError!
d.get("missing")   # None (no error)
d.get("missing", 0)  # 0 (default value)

# Modification
d["value"] = 23.0        # update
d["location"] = "lab-1"  # insert new key
del d["location"]        # delete

# Iteration
for key in d:                    # iterate keys
    print(key, d[key])
for key, value in d.items():     # iterate pairs
    print(key, value)
for value in d.values():         # iterate values only
    print(value)

# Membership test — O(1)
"name" in d  # True
```

### Dict comprehensions

```python
# squares: {0: 0, 1: 1, 2: 4, 3: 9, 4: 16}
squares = {x: x**2 for x in range(5)}

# filter while building
even_sq = {x: x**2 for x in range(10) if x % 2 == 0}

# invert a dictionary
original = {"a": 1, "b": 2, "c": 3}
inverted = {v: k for k, v in original.items()}
# {1: "a", 2: "b", 3: "c"}
```

### collections module

```python
from collections import defaultdict, Counter

# defaultdict — never get KeyError, auto-creates missing keys
word_count = defaultdict(int)  # missing keys default to 0
for word in "the cat sat on the mat".split():
    word_count[word] += 1
# {'the': 2, 'cat': 1, 'sat': 1, 'on': 1, 'mat': 1}

# Group items
by_length = defaultdict(list)
for word in ["hi", "hey", "hello", "yo"]:
    by_length[len(word)].append(word)
# {2: ['hi', 'yo'], 3: ['hey'], 5: ['hello']}

# Counter — count things in one line
counts = Counter("mississippi")
# Counter({'s': 4, 'i': 4, 'p': 2, 'm': 1})
counts.most_common(2)  # [('s', 4), ('i', 4)]
```

## Pythonic patterns

The "Pythonic" way vs writing C-in-Python:

```python
# ---- List comprehensions ----
# C-style
squares = []
for x in range(10):
    squares.append(x ** 2)

# Pythonic
squares = [x ** 2 for x in range(10)]

# With filter
evens = [x for x in range(20) if x % 2 == 0]

# ---- enumerate instead of manual index ----
# C-style
i = 0
for item in items:
    print(i, item)
    i += 1

# Pythonic
for i, item in enumerate(items):
    print(i, item)

# ---- zip to iterate in parallel ----
names = ["Alice", "Bob", "Carol"]
scores = [95, 87, 92]

# C-style
for i in range(len(names)):
    print(names[i], scores[i])

# Pythonic
for name, score in zip(names, scores):
    print(name, score)

# ---- Unpacking ----
a, b, c = [1, 2, 3]

# Swap without temp variable
a, b = b, a

# Star unpacking
first, *rest = [1, 2, 3, 4, 5]
# first = 1, rest = [2, 3, 4, 5]

# ---- Generators — lazy evaluation ----
# List comprehension: builds entire list in memory
all_squares = [x**2 for x in range(1_000_000)]  # ~8MB

# Generator: produces values one at a time
all_squares = (x**2 for x in range(1_000_000))  # ~100 bytes
for sq in all_squares:
    process(sq)  # only one value in memory at a time

# Generator function
def fibonacci():
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b

for n in fibonacci():
    if n > 1000:
        break
    print(n)
```

:::tip
When you catch yourself writing a `for` loop that builds a list one element at a time, ask: "Can this be a comprehension?" If the body is a single expression, the answer is yes. If the body has side effects or multiple statements, keep the loop.
:::

## Experiment

Build a system that reads a CSV file, stores records as objects, and provides search/filter methods. This exercises classes, file I/O, error handling, and dictionaries in one program.

```python
import csv
from collections import defaultdict


class Record:
    """A single row from the CSV."""

    def __init__(self, data):
        self._data = data  # dict from DictReader

    def __getattr__(self, name):
        try:
            return self._data[name]
        except KeyError:
            raise AttributeError(f"No field '{name}'")

    def __repr__(self):
        fields = ", ".join(f"{k}={v!r}" for k, v in self._data.items())
        return f"Record({fields})"

    def get(self, field, default=None):
        return self._data.get(field, default)


class DataStore:
    """Reads CSV, stores records, provides search and filtering."""

    def __init__(self, filepath):
        self.filepath = filepath
        self.records = []
        self._index = defaultdict(list)  # field -> value -> [records]
        self._load()

    def _load(self):
        try:
            with open(self.filepath, "r") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    record = Record(row)
                    self.records.append(record)
        except FileNotFoundError:
            raise FileNotFoundError(f"Data file not found: {self.filepath}")
        except csv.Error as e:
            raise ValueError(f"CSV parsing error: {e}")

    def __len__(self):
        return len(self.records)

    def __iter__(self):
        return iter(self.records)

    def filter(self, **criteria):
        """Filter records by field values.

        Usage: store.filter(status="active", role="admin")
        """
        results = []
        for record in self.records:
            if all(record.get(k) == v for k, v in criteria.items()):
                results.append(record)
        return results

    def search(self, field, value):
        """Search for records where field contains value (case-insensitive)."""
        value_lower = value.lower()
        return [
            r for r in self.records
            if value_lower in r.get(field, "").lower()
        ]

    def group_by(self, field):
        """Group records by a field value. Returns dict."""
        groups = defaultdict(list)
        for record in self.records:
            key = record.get(field, "UNKNOWN")
            groups[key].append(record)
        return dict(groups)

    def summary(self):
        """Print a summary of the data."""
        if not self.records:
            print("Empty dataset")
            return
        fields = list(self.records[0]._data.keys())
        print(f"Records: {len(self.records)}")
        print(f"Fields:  {', '.join(fields)}")
        for field in fields:
            unique = len(set(r.get(field) for r in self.records))
            print(f"  {field}: {unique} unique values")


if __name__ == "__main__":
    # Create sample data
    with open("team.csv", "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["name", "role", "status", "hours"])
        writer.writerow(["Alice", "dev", "active", "40"])
        writer.writerow(["Bob", "ops", "active", "35"])
        writer.writerow(["Carol", "dev", "inactive", "0"])
        writer.writerow(["Dave", "security", "active", "42"])

    store = DataStore("team.csv")
    store.summary()

    print("\nActive members:")
    for r in store.filter(status="active"):
        print(f"  {r}")

    print("\nDevs:")
    for r in store.filter(role="dev"):
        print(f"  {r}")

    print("\nSearch 'al':")
    for r in store.search("name", "al"):
        print(f"  {r}")

    print("\nGrouped by role:")
    for role, members in store.group_by("role").items():
        print(f"  {role}: {[r.name for r in members]}")
```

Run it: `python3 datastore.py`. Then modify it — add a `sort_by` method, add numeric aggregation, add export-to-JSON. Break it on purpose — feed it a missing file, a malformed CSV, a nonexistent field — and watch the error handling work.

## Connections

- **[C Fundamentals](/c/fundamentals/)** — Python abstracts away everything C makes explicit: memory, types, pointers. Understanding C tells you what Python is doing under the hood.
- **[Data Structures](/algorithms/data-structures/)** — Python's `list` is a dynamic array, `dict` is a hash table, `collections.deque` is a double-ended queue. Same structures, different interface.
- **[Software Engineering Practices](/engineering/practices/)** — testing, version control, and CI/CD apply to Python projects just as much as C projects.
