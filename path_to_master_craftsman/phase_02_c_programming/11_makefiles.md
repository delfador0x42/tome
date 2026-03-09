# 11 — Building with Make

When your project has multiple source files, recompiling everything after every change is wasteful. Make solves this: it tracks dependencies between files and only rebuilds what changed.

## Why Make Exists

```
gcc -c util.c -o util.o
gcc -c net.c -o net.o
gcc -c main.c -o main.o
gcc util.o net.o main.o -o program
```

You changed one line in `main.c`. Without Make, you retype all four commands. With Make, you type `make` and it only runs commands 3 and 4 — because only `main.c` changed.

Make compares file modification timestamps. If a target is older than its prerequisites, the recipe runs. Otherwise, it's skipped.

## Anatomy of a Makefile

```makefile
target: prerequisites
	recipe
```

**Target** — the file to build (or a phony name like `clean`).
**Prerequisites** — files the target depends on. If any are newer than the target, the recipe runs.
**Recipe** — shell commands to build the target. **Must be indented with a TAB, not spaces.** This is the #1 Makefile error.

```makefile
program: main.o util.o net.o
	gcc main.o util.o net.o -o program

main.o: main.c util.h net.h
	gcc -c main.c -o main.o

util.o: util.c util.h
	gcc -c util.c -o util.o

net.o: net.c net.h
	gcc -c net.c -o net.o
```

Running `make` with no arguments builds the first target (`program`). Make checks if `program` is newer than `main.o`, `util.o`, and `net.o`. If any `.o` is newer (or `program` doesn't exist), it runs the recipe. But first it recursively checks the `.o` targets against their prerequisites.

## Variables

```makefile
CC = gcc
CFLAGS = -Wall -Wextra -Werror -std=c11 -g
LDFLAGS =
SRCS = main.c util.c net.c
OBJS = $(SRCS:.c=.o)
TARGET = program

$(TARGET): $(OBJS)
	$(CC) $(LDFLAGS) $(OBJS) -o $(TARGET)

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

clean:
	rm -f $(OBJS) $(TARGET)
```

`$(SRCS:.c=.o)` — substitution: replace `.c` with `.o` in the SRCS list.

`%.o: %.c` — pattern rule: any `.o` file depends on the corresponding `.c` file.

`$<` — the first prerequisite (the `.c` file).
`$@` — the target (the `.o` file).
`$^` — all prerequisites.

## Automatic Variables Summary

| Variable | Meaning                          |
|----------|----------------------------------|
| `$@`     | Target filename                  |
| `$<`     | First prerequisite               |
| `$^`     | All prerequisites (deduplicated) |
| `$?`     | Prerequisites newer than target  |
| `$*`     | Stem matched by `%` in pattern   |

## .PHONY Targets

`clean` isn't a file — it's an action. If a file named `clean` happens to exist, Make thinks it's up to date and skips the recipe. `.PHONY` prevents this:

```makefile
.PHONY: clean all test

all: $(TARGET)

clean:
	rm -f $(OBJS) $(TARGET)

test: $(TARGET)
	./$(TARGET) --test
```

## Header Dependencies

If you change a header file, the `.c` files that include it need recompilation. You can track this manually:

```makefile
main.o: main.c util.h net.h config.h
```

Or let the compiler generate dependencies automatically:

```makefile
CFLAGS += -MMD -MP
-include $(OBJS:.o=.d)
```

`-MMD` tells gcc to write a `.d` file with the header dependencies for each `.c` file. `-MP` adds phony targets for headers (prevents errors if a header is deleted). `-include` loads them silently.

## A Complete Example

Project structure:

```
project/
├── Makefile
├── include/
│   ├── util.h
│   └── config.h
├── src/
│   ├── main.c
│   ├── util.c
│   └── config.c
```

```makefile
CC = gcc
CFLAGS = -Wall -Wextra -Werror -std=c11 -g -Iinclude -MMD -MP
LDFLAGS =

SRC_DIR = src
OBJ_DIR = obj
SRCS = $(wildcard $(SRC_DIR)/*.c)
OBJS = $(patsubst $(SRC_DIR)/%.c, $(OBJ_DIR)/%.o, $(SRCS))
DEPS = $(OBJS:.o=.d)
TARGET = program

.PHONY: all clean

all: $(TARGET)

$(TARGET): $(OBJS)
	$(CC) $(LDFLAGS) $^ -o $@

$(OBJ_DIR)/%.o: $(SRC_DIR)/%.c | $(OBJ_DIR)
	$(CC) $(CFLAGS) -c $< -o $@

$(OBJ_DIR):
	mkdir -p $(OBJ_DIR)

clean:
	rm -rf $(OBJ_DIR) $(TARGET)

-include $(DEPS)
```

`$(wildcard ...)` — expands glob patterns. `$(patsubst ...)` — pattern substitution. `| $(OBJ_DIR)` — order-only prerequisite: create the directory if it doesn't exist, but don't rebuild if its timestamp changes.

`-Iinclude` — adds `include/` to the header search path so you can write `#include "util.h"` instead of `#include "../include/util.h"`.

## Make in Practice

```
make              # build the default target (first target or 'all')
make clean        # run the clean target
make -j4          # parallel build with 4 jobs
make -B           # force rebuild everything
make V=1          # if your Makefile supports verbose mode
```

`-j4` is critical for larger projects. It runs independent recipes in parallel. Make knows which targets are independent because you told it the dependency graph.

## You should now be able to:

- [ ] Write a Makefile with explicit rules (target, prerequisites, recipe)
- [ ] Use variables for CC, CFLAGS, SRCS, OBJS
- [ ] Write pattern rules (%.o: %.c) with automatic variables ($@, $<, $^)
- [ ] Use .PHONY for non-file targets like clean and all
- [ ] Use -MMD -MP for automatic header dependency tracking
- [ ] Build a multi-file project with proper directory structure
- [ ] Use make -j for parallel builds
