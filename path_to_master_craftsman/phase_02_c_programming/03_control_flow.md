# 03 — Control Flow: Loops, Branches, and Arithmetic

Control flow is conditional jumps. The CPU doesn't have "if" or "for" — it has compare-and-branch instructions. Everything in this lesson compiles down to `cmp` + `jmp` variants.

## Arithmetic Operators

```c
int a = 17, b = 5;

int sum  = a + b;    /* 22 */
int diff = a - b;    /* 12 */
int prod = a * b;    /* 85 */
int quot = a / b;    /* 3  — integer division truncates toward zero */
int rem  = a % b;    /* 2  — remainder (modulo) */
```

Integer division truncates. `17 / 5` is 3, not 3.4. If you need the fractional part, cast to double first: `(double)a / b`.

The modulo operator `%` gives the remainder. `17 % 5 = 2` because `17 = 3*5 + 2`. This is essential for wrapping (circular buffers, hash tables).

## Increment and Decrement

```c
int i = 5;

int a = ++i;  /* pre-increment: i becomes 6, then a gets 6 */
int b = i++;  /* post-increment: b gets 6 (current), then i becomes 7 */
int c = --i;  /* pre-decrement: i becomes 6, then c gets 6 */
int d = i--;  /* post-decrement: d gets 6 (current), then i becomes 5 */
```

Pre: modify first, then use the value. Post: use the value, then modify.

In standalone statements (`i++;`), there's no difference. In expressions (`a = i++;`), the order matters. When in doubt, put the increment on its own line.

## Comparison and Logical Operators

```c
/* comparison — evaluate to 1 (true) or 0 (false) */
a == b    /* equal */
a != b    /* not equal */
a < b     /* less than */
a > b     /* greater than */
a <= b    /* less or equal */
a >= b    /* greater or equal */

/* logical — short-circuit evaluation */
a && b    /* AND: if a is 0, b is not evaluated */
a || b    /* OR:  if a is nonzero, b is not evaluated */
!a        /* NOT: 0 becomes 1, nonzero becomes 0 */
```

C has no boolean type before C99. Zero is false. Nonzero is true. C99 added `_Bool` and `<stdbool.h>` with `bool`, `true`, `false`.

## Order of Operations

From highest to lowest precedence (partial list — the important ones):

```
()              function calls, grouping
++ -- (post)    postfix increment/decrement
++ -- (pre) ! ~ * & (type) sizeof   unary operators
* / %           multiplicative
+ -             additive
<< >>           shifts
< <= > >=       relational
== !=           equality
&               bitwise AND
^               bitwise XOR
|               bitwise OR
&&              logical AND
||              logical OR
= += -= etc.    assignment
```

When in doubt, use parentheses. `a & b == c` means `a & (b == c)`, not `(a & b) == c`. This is a classic bug.

## if / else / else if

```c
int score = 85;

if (score >= 90) {
    printf("A\n");
} else if (score >= 80) {
    printf("B\n");
} else if (score >= 70) {
    printf("C\n");
} else {
    printf("F\n");
}
```

Braces are technically optional for single statements. Always use them anyway. The dangling-else bug is real and wastes hours.

## switch

```c
int cmd = argv[1][0];

switch (cmd) {
case 'r':
    printf("read\n");
    break;
case 'w':
    printf("write\n");
    break;
case 'x':
    printf("execute\n");
    break;
default:
    printf("unknown command\n");
    break;
}
```

`switch` compares one value against constants. `break` exits the switch. Without `break`, execution falls through to the next case. Fallthrough is sometimes intentional but usually a bug. Always have a `default`.

## for Loop

```c
/* print 0 through 9 */
for (int i = 0; i < 10; i++) {
    printf("%d\n", i);
}
```

The three parts: `init; condition; update`. The condition is checked **before** each iteration. If it's false initially, the body never executes.

```c
/* iterate over argv */
for (int i = 1; i < argc; i++) {
    printf("arg %d: %s\n", i, argv[i]);
}

/* infinite loop */
for (;;) {
    /* break out when done */
}
```

## while Loop

```c
int n = 1;
while (n <= 1024) {
    printf("%d\n", n);
    n *= 2;
}
```

Condition checked first. Body may execute zero times.

## do-while Loop

```c
int choice;
do {
    printf("enter 1-3: ");
    scanf("%d", &choice);
} while (choice < 1 || choice > 3);
```

Body executes at least once. Condition checked after. Use this when you need to run the body before you can test the condition — input validation is the classic case.

## break and continue

```c
/* break exits the loop entirely */
for (int i = 0; i < 100; i++) {
    if (data[i] == target) {
        found = i;
        break;  /* stop searching */
    }
}

/* continue skips to the next iteration */
for (int i = 0; i < n; i++) {
    if (data[i] < 0)
        continue;  /* skip negatives */
    process(data[i]);
}
```

## goto and Single Exit Points

`goto` has a bad reputation but one legitimate use: cleanup in functions with multiple failure points.

```c
int process_file(const char *path) {
    int ret = -1;
    FILE *f = fopen(path, "r");
    if (!f)
        goto out;

    char *buf = malloc(4096);
    if (!buf)
        goto close_file;

    if (fread(buf, 1, 4096, f) == 0)
        goto free_buf;

    /* ... do work ... */
    ret = 0;  /* success */

free_buf:
    free(buf);
close_file:
    fclose(f);
out:
    return ret;
}
```

This pattern gives you one exit point with proper cleanup. The labels unwind in reverse order of acquisition — exactly like destructors. The Linux kernel uses this pattern extensively. It's clean, it's correct, and it avoids deeply nested if-else chains.

## The Ternary Operator

```c
int max = (a > b) ? a : b;
/* equivalent to: if (a > b) max = a; else max = b; */
```

Use for simple expressions. Don't nest ternaries — it becomes unreadable.

## You should now be able to:

- [ ] Use all arithmetic operators including integer division and modulo
- [ ] Explain the difference between ++i and i++ in an expression
- [ ] Write for, while, and do-while loops and choose the right one
- [ ] Use switch with break and a default case
- [ ] Use goto for clean single-exit-point functions with resource cleanup
- [ ] State the precedence of &, ==, &&, and || without looking it up
- [ ] Use break and continue correctly
