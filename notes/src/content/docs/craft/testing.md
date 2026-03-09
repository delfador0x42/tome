---
title: Testing and Validation
description: How to verify that code does what you think it does.
sidebar:
  order: 2
---

Code that isn't tested is code that doesn't work. You just don't know it yet. The bug is there, waiting for the one input you didn't consider, the one state transition you didn't account for.

Testing is not bureaucracy. It's the mechanism by which you convert assumptions into verified facts.

## Types of tests

Three levels, each testing a different scope:

```
                    ┌─────────────┐
                    │   End-to-End │  Few. Slow. Full system.
                   ┌┴─────────────┴┐
                   │  Integration   │  Some. Medium. Multiple components.
                  ┌┴───────────────┴┐
                  │    Unit Tests    │  Many. Fast. Single function.
                  └─────────────────┘
        The Testing Pyramid
```

**Unit tests** — Test a single function in isolation. Input goes in, expected output comes out. Fast to write, fast to run, easy to debug. You should have hundreds of these.

```c
/* Unit test: does add() work? */
void test_add(void) {
    assert(add(2, 3) == 5);
    assert(add(-1, 1) == 0);
    assert(add(0, 0) == 0);
    assert(add(INT_MAX, 1) == INT_MIN); /* overflow — is this intended? */
}
```

**Integration tests** — Test multiple components working together. Does the hash table work with the string hashing function? Does the parser feed correctly into the evaluator? Slower, fewer, but catch interface bugs that unit tests miss.

**End-to-end tests** — Test the full system as a user would. Start the server, make HTTP requests, check responses. Slowest, most brittle, but the only way to know the whole thing works.

:::tip
When a bug reaches production, write a test that reproduces it *before* you fix it. Run the test — it should fail. Fix the bug. Run the test — it should pass. Now that bug can never come back without the test catching it.
:::

## Test-Driven Development (TDD)

Write the test first. Then write the code to make it pass. Then clean up.

```
Red    → Write a test. It fails (you haven't written the code yet).
Green  → Write the minimum code to make the test pass.
Refactor → Clean up the code. Tests still pass.
Repeat.
```

TDD forces you to think about what the code **should do** before you think about **how to do it**. This is backwards from how most people code, and it's backwards for a reason — most bugs come from unclear specifications, not from incorrect implementations.

```c
/* Step 1: Red — write the test */
void test_stack_push_pop(void) {
    Stack s = stack_new(10);
    stack_push(&s, 42);
    assert(stack_pop(&s) == 42);
    stack_free(&s);
}

/* Step 2: Green — make it pass (minimal implementation) */
/* Step 3: Refactor — improve without breaking the test */
```

:::note
TDD isn't always practical. Sometimes you're exploring and don't know what the interface should look like. That's fine — write tests after. The dogma isn't the point. The habit of verifying your assumptions is.
:::

## Input validation

At every system boundary — user input, network data, file reads, API calls — the data might be garbage. Validate it before processing it.

```c
/* BAD: trusts the input */
void process_age(const char *input) {
    int age = atoi(input);
    database_store(age);
}

/* GOOD: validates before processing */
int process_age(const char *input) {
    if (!input) return -1;

    char *end;
    long age = strtol(input, &end, 10);

    if (*end != '\0') return -1;  /* non-numeric characters */
    if (age < 0)      return -1;  /* negative age */
    if (age > 150)    return -1;  /* implausible */

    database_store((int)age);
    return 0;
}
```

The principle: **reject invalid input at the boundary, before it propagates.** Once bad data enters your system, every function that touches it needs to handle it. Validate once at the gate, and internal functions can trust their inputs.

:::danger
Never trust data from outside your process. User input can contain anything. Network packets can be crafted. File contents can be corrupted. `atoi` doesn't report errors — it silently returns 0 on garbage input. Use `strtol` and check the end pointer. Every C vulnerability in history starts with trusting input.
:::

### What to validate

| Check | Why |
|-------|-----|
| Null/empty | Prevents null dereference |
| Length/size | Prevents buffer overflow |
| Range | Prevents logic errors (negative counts, huge allocations) |
| Format | Prevents injection (SQL, shell, path traversal) |
| Type | Prevents type confusion |
| Encoding | Prevents invalid UTF-8, embedded nulls |

## State machines

For anything with states and transitions — protocols, UI flows, parsers, game logic — model the states explicitly. Don't use flags and conditionals. Use a state machine.

```
         start            pause
[Idle] ──────► [Running] ──────► [Paused]
  ▲               │                 │
  │               │ stop            │ stop
  │               ▼                 │
  └──────────── [Done] ◄───────────┘
```

```c
typedef enum { IDLE, RUNNING, PAUSED, DONE } State;

typedef struct {
    State state;
    /* ... other fields ... */
} Machine;

int transition(Machine *m, Event ev) {
    switch (m->state) {
    case IDLE:
        if (ev == START) { m->state = RUNNING; return 0; }
        break;
    case RUNNING:
        if (ev == PAUSE) { m->state = PAUSED; return 0; }
        if (ev == STOP)  { m->state = DONE;   return 0; }
        break;
    case PAUSED:
        if (ev == START) { m->state = RUNNING; return 0; }
        if (ev == STOP)  { m->state = DONE;    return 0; }
        break;
    case DONE:
        break; /* terminal state, no transitions */
    }
    return -1; /* invalid transition */
}
```

:::caution
The power of a state machine is that it makes *invalid states unrepresentable*. Without a state machine, you use booleans: `is_running`, `is_paused`, `is_done`. Three booleans = 8 possible combinations, but only 4 are valid. The other 4 are bugs waiting to happen. An enum has exactly the states you define, nothing more.
:::

The process of building a state machine:
1. Draw every possible state
2. Draw every possible transition between states
3. For every state, ask: "what happens for every possible input?" If you don't have an answer, you have a bug.
4. Identify impossible/error states and handle them explicitly

## CI/CD

**Continuous Integration** — Every commit triggers an automated build and test run. If anything breaks, you know immediately, and you know which commit broke it.

**Continuous Deployment** — If all tests pass, the code automatically deploys. No manual steps between "tests pass" and "users have it."

The goal: the time between writing a bug and knowing about it should be minutes, not weeks.

Minimal CI setup:

```makefile
# Makefile
CC = gcc
CFLAGS = -Wall -Wextra -Werror -g

test: build
	./run_tests

build:
	$(CC) $(CFLAGS) -o run_tests tests/*.c src/*.c

clean:
	rm -f run_tests

.PHONY: test build clean
```

```yaml
# .github/workflows/test.yml
name: Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: make test
```

That's it. Every push runs `make test`. If it fails, the PR shows a red X. No broken code reaches the main branch.

## What makes a good test

A good test is:
- **Fast** — milliseconds, not seconds. If tests are slow, people stop running them.
- **Isolated** — doesn't depend on other tests, global state, or external services.
- **Deterministic** — same result every time. Flaky tests erode trust.
- **Readable** — the test name and body should describe the expected behavior.
- **Focused** — tests one thing. When it fails, you know exactly what broke.

A good test covers:
- **Happy path** — normal input, expected behavior
- **Edge cases** — empty input, zero, negative, maximum values, boundary values
- **Error cases** — invalid input, resource exhaustion, permission denied

```c
void test_stack(void) {
    Stack s = stack_new(2);

    /* Happy path */
    stack_push(&s, 10);
    stack_push(&s, 20);
    assert(stack_pop(&s) == 20);
    assert(stack_pop(&s) == 10);

    /* Edge: pop from empty */
    assert(stack_pop(&s) == STACK_EMPTY);

    /* Edge: push to full */
    stack_push(&s, 1);
    stack_push(&s, 2);
    assert(stack_push(&s, 3) == STACK_FULL);

    stack_free(&s);
}
```

## Experiment

Pick a function you've written. Write tests for it:

1. Test the happy path — does it work with normal input?
2. Test edge cases — what about empty input? Zero? `INT_MAX`? A string of length 1?
3. Test error cases — NULL pointer? Negative size?
4. Set up a Makefile with a `test` target that compiles and runs all tests.

If you find a bug through testing, congratulations. That's a bug that would have reached production.

## Connections

- [Stack Buffer Overflow](/security/stack-overflow/) — what happens when input validation fails catastrophically
- [Functions and Program Flow](/c/functions-and-flow/) — unit testing individual functions
- [Data Structures](/algorithms/data-structures/) — test your implementations against known inputs/outputs
- [Operating System Concepts](/os/overview/) — CI runs as processes; understand what your test runner is doing
