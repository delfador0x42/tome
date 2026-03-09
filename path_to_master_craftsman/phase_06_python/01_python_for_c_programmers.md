# Python for C Programmers

## What's Actually Happening

In C, you write text, the compiler emits machine code, the OS loads it, the CPU runs it. In Python, you write text, the interpreter compiles it to **bytecode** (not machine code), then a virtual machine executes that bytecode. There is no separate compilation step. You run the source file directly.

```
C:      source.c → compiler → machine code → CPU executes
Python: source.py → interpreter → bytecode → VM executes
```

The VM is CPython --- a C program (~500K lines) that implements a stack-based virtual machine. Every Python operation becomes one or more C function calls inside CPython. This is why Python is ~50-100x slower than C for tight loops. You trade speed for development velocity.

```bash
python3 hello.py        # interpret and run
python3 -c "print(1+1)" # run a one-liner
python3                  # interactive REPL
```

No `main()` required. Python executes top-to-bottom. Every `.py` file is a script.

## No Types at Compile Time

C is statically typed. `int x = 5;` reserves 4 bytes, the compiler tracks the type. Python is dynamically typed. Variables are just names bound to objects at runtime.

```python
x = 5       # x points to an int object
x = "hello" # now x points to a str object --- no error
x = [1,2,3] # now a list --- still no error
```

Every value in Python is a heap-allocated object. `x = 5` doesn't store 5 in a register. It creates (or reuses) an integer object on the heap and binds the name `x` to it. The object carries its type with it.

```python
type(5)        # <class 'int'>
type("hello")  # <class 'str'>
type([1,2,3])  # <class 'list'>
```

## The Return Statement (7.1a)

Same concept as C. A function returns a value to the caller. Without an explicit `return`, Python functions return `None` (Python's equivalent of NULL, but it's an actual object).

```python
def add(a, b):
    return a + b

result = add(3, 4)  # 7
```

Unlike C, you can return anything. The return type can change between calls.

## Data Types (7.1b)

The four primitive types:

```python
x = 42          # int --- arbitrary precision, NOT fixed-width
y = 3.14        # float --- IEEE 754 double (same as C's double)
s = "hello"     # str --- immutable, Unicode (UTF-8 internally)
b = True        # bool --- subclass of int. True == 1, False == 0
```

`int` has no overflow. `2 ** 1000` works. Python silently switches to bignum arithmetic. No `uint32_t`, no `int64_t`. Just `int`.

`None` is Python's null. It's a singleton object. Test with `is`, not `==`:

```python
if x is None:
    print("x is null")
```

## Functions and Parameters (7.1c-d)

```python
def greet(name, greeting="hello"):
    """Docstring: describes the function."""
    return f"{greeting}, {name}"

greet("Alice")              # "hello, Alice"
greet("Alice", "hey")       # "hey, Alice"
greet(greeting="yo", name="Bob")  # keyword arguments, any order
```

Default arguments, keyword arguments, no function prototypes, no header files. The `def` statement creates a function object at runtime.

Variadic functions:

```python
def sum_all(*args):           # args is a tuple of positional args
    return sum(args)

def config(**kwargs):         # kwargs is a dict of keyword args
    for key, val in kwargs.items():
        print(f"{key} = {val}")

sum_all(1, 2, 3)             # 6
config(host="localhost", port=8080)
```

## Scope: The LEGB Rule (7.1e)

Name resolution searches four scopes in order:

```
L — Local:     inside the current function
E — Enclosing: inside any enclosing function (closures)
G — Global:    module-level names
B — Built-in:  names like print, len, int, str
```

```python
x = "global"                  # G

def outer():
    x = "enclosing"           # E
    def inner():
        x = "local"           # L
        print(x)              # "local"
    inner()

outer()
print(x)                      # "global" --- outer/inner didn't touch this
```

To modify a global from inside a function, you must declare it:

```python
counter = 0
def increment():
    global counter
    counter += 1
```

For enclosing scope, use `nonlocal`:

```python
def outer():
    count = 0
    def inner():
        nonlocal count
        count += 1
    inner()
    return count  # 1
```

Without `global` or `nonlocal`, assignment creates a new local variable. This is the most common Python scope bug.

## Return Values (7.1f)

Python can return multiple values using tuple packing:

```python
def divmod_manual(a, b):
    return a // b, a % b   # returns a tuple

q, r = divmod_manual(17, 5)  # tuple unpacking: q=3, r=2
```

This is syntactic sugar. The function returns one tuple object. The caller unpacks it.

## The Import System (7.1g)

C has `#include` (textual copy-paste). Python has `import` (loads a module object).

```python
import os                    # import entire module
from os.path import join     # import specific name
from collections import defaultdict
import json as j             # alias
```

A module is a `.py` file. A package is a directory with an `__init__.py` file. When you `import foo`, Python searches `sys.path` (a list of directories), finds `foo.py` or `foo/__init__.py`, executes it once, caches the module object, and binds the name.

```python
import sys
print(sys.path)  # where Python looks for modules
```

Imports are executed code. `import foo` runs `foo.py` top-to-bottom the first time. Subsequent imports return the cached module.

## Mutable vs Immutable (7.1l-m)

This is the single biggest mental shift from C. In C, you think in terms of memory locations. In Python, you think in terms of object identity.

**Immutable:** int, float, str, tuple, frozenset, bytes. Cannot be changed after creation. Operations return new objects.

```python
s = "hello"
s[0] = "H"     # TypeError --- strings are immutable
s = "H" + s[1:]  # creates a NEW string, rebinds s
```

**Mutable:** list, dict, set, bytearray. Can be modified in place.

```python
lst = [1, 2, 3]
lst[0] = 99       # modifies the SAME object
lst.append(4)     # still the same object
```

Why it matters --- aliasing:

```python
a = [1, 2, 3]
b = a            # b points to the SAME list object
b.append(4)
print(a)         # [1, 2, 3, 4] --- a is modified too

# For an independent copy:
b = a.copy()     # shallow copy
b = a[:]         # also shallow copy
import copy
b = copy.deepcopy(a)  # deep copy (recursive)
```

This is the Python equivalent of pointer aliasing in C. Two names, one object. Mutating through either name affects both.

## Everything is an Object: Reference Semantics

In C, `int x = 5;` puts 5 in a stack slot. In Python, `x = 5` creates an integer object on the heap and stores a reference (pointer) in `x`. Assignment never copies data. It copies references.

```python
def modify(lst):
    lst.append(99)  # modifies caller's list (pass by object reference)

data = [1, 2, 3]
modify(data)
print(data)  # [1, 2, 3, 99]
```

Python's calling convention is "pass by object reference." The function receives the same reference. If the object is mutable, the function can modify it. If immutable, it can't --- any operation creates a new object.

```python
def try_modify(n):
    n += 1   # creates new int, rebinds local n
    return n

x = 5
try_modify(x)
print(x)  # still 5 --- int is immutable
```

The `id()` function returns an object's memory address (in CPython). Use it to verify identity:

```python
a = [1, 2]
b = a
print(id(a) == id(b))  # True --- same object
print(a is b)           # True --- 'is' checks identity
```

## Whitespace is Syntax

No braces. Indentation defines blocks. Tabs or spaces (pick one; convention is 4 spaces). Mix them and the interpreter throws `IndentationError`.

```python
if x > 0:
    print("positive")    # 4 spaces
    if x > 100:
        print("large")   # 8 spaces
else:
    print("non-positive")
```

This is non-negotiable. Inconsistent indentation is a syntax error, not a style issue.
