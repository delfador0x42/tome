# File I/O, Functions, Exceptions, and Control Flow

## File Operations (7.4)

In C you call `fopen`, get a `FILE*`, read/write, call `fclose`. Python wraps the same POSIX file descriptors but adds buffering and encoding handling.

```python
# Open, write, close (7.4a-c)
f = open("out.txt", "w")    # "w" = write (truncate), "r" = read, "a" = append
f.write("line one\n")       # returns number of chars written
f.write("line two\n")
f.close()                   # flush buffer, release fd --- MUST call

# The with statement (7.7c) --- the right way. Guarantees close.
with open("out.txt", "w") as f:
    f.write("line one\n")
    f.write("line two\n")
# f.close() called automatically, even on exception
```

Always use `with`. It calls `__exit__` on the file object, which calls `close()`. No resource leaks.

```python
# Read entire file (7.4d)
with open("out.txt", "r") as f:
    content = f.read()           # entire file as one string

# Read line by line (7.4e) --- memory efficient for large files
with open("out.txt", "r") as f:
    for line in f:               # file object is an iterator
        print(line, end="")      # line includes trailing \n

# Read all lines into list (7.4f)
with open("out.txt", "r") as f:
    lines = f.readlines()        # ["line one\n", "line two\n"]

# Append (7.4g)
with open("out.txt", "a") as f:
    f.write("line three\n")
```

Binary mode --- no encoding, no newline translation:

```python
# Read binary (7.4h)
with open("image.png", "rb") as f:
    data = f.read()              # bytes object

# Write binary (7.4i)
with open("copy.png", "wb") as f:
    f.write(data)
```

File position and size (7.4k-m):

```python
import os

os.path.getsize("out.txt")      # file size in bytes (7.4k)

with open("out.txt", "r") as f:
    f.tell()                     # current position: 0
    f.read(5)                    # read 5 chars
    f.tell()                     # now at 5
    f.seek(0)                    # rewind to beginning (7.4l)
    f.seek(0, 2)                 # seek to end (whence: 0=start, 1=current, 2=end)
```

Delete a file (7.4j):

```python
import os
os.remove("out.txt")            # like unlink(). Raises FileNotFoundError if missing.

if os.path.exists("out.txt"):
    os.remove("out.txt")
```

Insert into the middle of a file (7.4m) --- there is no insert syscall. You rewrite:

```python
def insert_line(path, line_num, text):
    with open(path, "r") as f:
        lines = f.readlines()
    lines.insert(line_num, text + "\n")
    with open(path, "w") as f:
        f.writelines(lines)
```

## Functions Returning Multiple Values (7.5a)

```python
def analyze(data):
    return min(data), max(data), sum(data) / len(data)

lo, hi, avg = analyze([3, 1, 4, 1, 5, 9])
```

The function returns a single tuple. The caller unpacks. This is used everywhere in Python.

## User Input (7.5b)

```python
name = input("Enter name: ")    # always returns str
age = int(input("Enter age: ")) # must cast manually
```

`input()` reads one line from stdin, strips the trailing newline. Like `fgets` but without the buffer size.

## Recursive Functions (7.5c)

Same concept as C. Python has a default recursion limit of 1000 (no tail-call optimization).

```python
import sys
sys.getrecursionlimit()         # 1000
sys.setrecursionlimit(10000)    # increase if needed (but rethink your design)

def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

# Iterative is almost always better in Python:
def factorial_iter(n):
    result = 1
    for i in range(2, n + 1):
        result *= i
    return result
```

## Input Validation (7.6a)

Never trust user input. Validate types and ranges.

```python
def get_positive_int(prompt):
    while True:
        raw = input(prompt)
        try:
            val = int(raw)
        except ValueError:
            print("Not an integer.")
            continue
        if val <= 0:
            print("Must be positive.")
            continue
        return val
```

## Exception Handling (7.6b, 7.7g)

C uses return codes for errors. Python uses exceptions. An exception is an object that propagates up the call stack until caught.

```python
# try / except / else / finally
try:
    result = 10 / x
except ZeroDivisionError:
    print("division by zero")
except (TypeError, ValueError) as e:
    print(f"bad input: {e}")
else:
    print(f"result: {result}")  # runs only if no exception
finally:
    print("always runs")        # cleanup, like defer in Go
```

Common built-in exceptions:

```
ValueError      --- wrong value (int("abc"))
TypeError       --- wrong type (1 + "a")
KeyError        --- missing dict key
IndexError      --- list index out of range
FileNotFoundError --- file doesn't exist
PermissionError --- no permission
OSError         --- OS-level errors (base class)
AttributeError  --- object has no such attribute
```

Raise your own:

```python
def connect(host, port):
    if port < 0 or port > 65535:
        raise ValueError(f"invalid port: {port}")
```

Custom exceptions:

```python
class ProtocolError(Exception):
    def __init__(self, code, msg):
        self.code = code
        super().__init__(msg)

try:
    raise ProtocolError(404, "not found")
except ProtocolError as e:
    print(e.code, e)   # 404 not found
```

## Control Flow (7.7a-f)

**if / elif / else (7.7a-b):**

```python
if x > 0:
    print("positive")
elif x == 0:
    print("zero")
else:
    print("negative")
```

No `switch`/`case` until Python 3.10's `match`:

```python
match command:
    case "quit":
        sys.exit()
    case "help":
        show_help()
    case _:
        print("unknown")
```

**for loops (7.7d-e):**

```python
# Iterate over anything iterable
for item in [1, 2, 3]:
    print(item)

for i in range(10):         # 0..9
    print(i)

for i in range(2, 10, 2):   # 2, 4, 6, 8 (start, stop, step)
    print(i)

for i, val in enumerate(["a", "b", "c"]):  # index + value
    print(i, val)

for key, val in d.items():   # dict iteration
    print(key, val)
```

`range()` doesn't create a list. It's a lazy iterator. `range(10**9)` uses constant memory.

**while loops (7.7f):**

```python
while condition:
    do_work()
    if bail_out:
        break           # exit loop
    if skip:
        continue        # next iteration

# while/else --- else runs if loop completes WITHOUT break
while queue:
    item = queue.pop(0)
    if item == target:
        break
else:
    print("target not found")  # only if we never broke
```

**Ternary expression:**

```python
result = "even" if x % 2 == 0 else "odd"
```
