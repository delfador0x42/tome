# CLI Tools

## sys.argv — Direct Access (7.9)

The simplest approach. `sys.argv` is a list of strings. `argv[0]` is the script name.

```python
import sys

# python3 script.py hello world
# sys.argv == ["script.py", "hello", "world"]

if len(sys.argv) < 2:
    print(f"usage: {sys.argv[0]} <filename>", file=sys.stderr)
    sys.exit(1)

filename = sys.argv[1]
```

Fine for scripts with 1-2 arguments. For anything more, use `argparse`.

## argparse — The Standard Library Parser

`argparse` handles argument parsing, type conversion, help text, error messages, and subcommands.

```python
import argparse

parser = argparse.ArgumentParser(description="Process files")

# Positional argument (required)
parser.add_argument("input", help="input file path")

# Optional arguments
parser.add_argument("-o", "--output", default="out.txt", help="output file path")
parser.add_argument("-v", "--verbose", action="store_true", help="enable verbose output")
parser.add_argument("-n", "--count", type=int, default=1, help="repeat count")
parser.add_argument("--format", choices=["json", "csv", "raw"], default="raw")

args = parser.parse_args()
# args.input, args.output, args.verbose, args.count, args.format
```

Running `python3 tool.py -h` auto-generates help text. Wrong arguments produce clear error messages and exit with code 2.

Key `add_argument` parameters:

```
type=int          convert argument to int (default: str)
default=value     value if argument not provided
required=True     make optional argument mandatory
choices=[...]     restrict to listed values
nargs="+"         one or more values → list
nargs="*"         zero or more values → list
action="store_true"  flag: present = True, absent = False
action="count"    count occurrences: -vvv → 3
metavar="FILE"    display name in help text
```

## Subcommands

For tools with multiple operations (like `git commit`, `git push`):

```python
import argparse
import sys

def cmd_read(args):
    with open(args.file, "r") as f:
        data = f.read()
    if args.hex:
        for i, b in enumerate(data.encode()):
            print(f"{b:02x}", end=" ")
            if (i + 1) % 16 == 0:
                print()
    else:
        print(data, end="")

def cmd_stats(args):
    import os
    size = os.path.getsize(args.file)
    with open(args.file, "r") as f:
        lines = sum(1 for _ in f)
    print(f"file:  {args.file}")
    print(f"size:  {size} bytes")
    print(f"lines: {lines}")

def cmd_find(args):
    with open(args.file, "r") as f:
        for num, line in enumerate(f, 1):
            if args.pattern in line:
                print(f"{num}: {line}", end="")

def main():
    parser = argparse.ArgumentParser(description="File processing utility")
    sub = parser.add_subparsers(dest="command", required=True)

    # Subcommand: read
    p_read = sub.add_parser("read", help="read and display file contents")
    p_read.add_argument("file", help="file to read")
    p_read.add_argument("--hex", action="store_true", help="hex dump")
    p_read.set_defaults(func=cmd_read)

    # Subcommand: stats
    p_stats = sub.add_parser("stats", help="show file statistics")
    p_stats.add_argument("file", help="file to analyze")
    p_stats.set_defaults(func=cmd_stats)

    # Subcommand: find
    p_find = sub.add_parser("find", help="search for pattern in file")
    p_find.add_argument("file", help="file to search")
    p_find.add_argument("pattern", help="text to search for")
    p_find.set_defaults(func=cmd_find)

    args = parser.parse_args()
    try:
        args.func(args)
    except FileNotFoundError as e:
        print(f"error: {e}", file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        sys.exit(130)

if __name__ == "__main__":
    main()
```

Usage:

```bash
python3 tool.py read config.txt
python3 tool.py read config.txt --hex
python3 tool.py stats /etc/passwd
python3 tool.py find /var/log/syslog "error"
python3 tool.py -h                # show top-level help
python3 tool.py read -h           # show subcommand help
```

## The `if __name__` Guard

```python
if __name__ == "__main__":
    main()
```

When you run `python3 tool.py`, Python sets `__name__` to `"__main__"`. When you `import tool`, it's set to `"tool"`. The guard ensures `main()` only runs when the file is executed directly, not when imported as a module. Always use it for scripts that are also importable.

## Exit Codes

```python
sys.exit(0)   # success
sys.exit(1)   # general error
sys.exit(2)   # usage error (argparse does this automatically)
```

Convention follows POSIX: 0 is success, non-zero is failure. Signal deaths use 128 + signal number (130 = SIGINT/Ctrl-C).
