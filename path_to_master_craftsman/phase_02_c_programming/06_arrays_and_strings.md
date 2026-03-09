# 06 — Arrays and Strings

An array is a contiguous block of memory holding elements of the same type. A string is an array of chars terminated by a zero byte. That's all they are.

## Arrays

```c
int nums[5];                     /* 5 ints, uninitialized (garbage) */
int vals[5] = {10, 20, 30, 40, 50}; /* initialized */
int zeros[100] = {0};            /* first element 0, rest zero-filled */
int auto_size[] = {1, 2, 3};     /* compiler counts: size 3 */
```

Array elements are at consecutive addresses:

```
vals:  [10][20][30][40][50]
addr:   +0  +4  +8 +12 +16    (each int is 4 bytes)
```

Access with index: `vals[2]` gives 30. Index starts at 0. No bounds checking — `vals[5]` reads past the array into whatever happens to be next in memory.

`sizeof(vals)` gives 20 (5 ints * 4 bytes). `sizeof(vals) / sizeof(vals[0])` gives the element count (5). This only works for arrays, not pointers.

## Array/Pointer Duality

The array name decays to a pointer to its first element in most contexts:

```c
int arr[5] = {10, 20, 30, 40, 50};
int *p = arr;        /* arr decays to &arr[0] */

/* these are equivalent */
arr[2]    == *(arr + 2)    == *(p + 2)    == p[2]
```

`arr[i]` is syntactic sugar for `*(arr + i)`. The compiler adds `i * sizeof(int)` to the base address and dereferences.

But arrays and pointers are NOT the same thing:

```c
sizeof(arr)   /* 20 — size of the entire array */
sizeof(p)     /* 8  — size of the pointer */
```

When you pass an array to a function, it decays to a pointer. The function has no way to know the array's size — you must pass the length separately:

```c
void print_array(const int *arr, size_t len) {
    for (size_t i = 0; i < len; i++)
        printf("%d ", arr[i]);
    printf("\n");
}

int nums[] = {1, 2, 3, 4, 5};
print_array(nums, sizeof(nums) / sizeof(nums[0]));
```

## Multi-Dimensional Arrays

```c
int matrix[3][4] = {
    {1,  2,  3,  4},
    {5,  6,  7,  8},
    {9, 10, 11, 12}
};

/* access: matrix[row][col] */
printf("%d\n", matrix[1][2]);  /* 7 */
```

In memory, this is laid out row by row (row-major order):

```
[1][2][3][4][5][6][7][8][9][10][11][12]
```

`matrix[1][2]` = element at offset `(1*4 + 2) * sizeof(int)` = byte offset 24.

When passing to a function, you must specify all dimensions except the first:

```c
void print_matrix(int m[][4], int rows) {
    for (int r = 0; r < rows; r++)
        for (int c = 0; c < 4; c++)
            printf("%d ", m[r][c]);
}
```

## Strings

A string is a `char` array ending with `'\0'` (the null terminator, byte value 0x00):

```c
char greeting[] = "hello";
/* equivalent to: */
char greeting[] = {'h', 'e', 'l', 'l', 'o', '\0'};
```

`sizeof(greeting)` is 6 (5 characters + null terminator).

String literals (`"hello"`) are stored in read-only memory. If you need to modify a string, declare a char array, not a pointer to a literal:

```c
char *literal = "hello";  /* points to read-only memory */
/* literal[0] = 'H';     CRASH — undefined behavior */

char mutable[] = "hello"; /* copies into stack array */
mutable[0] = 'H';         /* fine */
```

## String Functions (string.h)

```c
#include <string.h>

char src[] = "hello";
char dst[32];

size_t len = strlen(src);           /* 5 (does NOT count '\0') */

strcpy(dst, src);                    /* copies "hello\0" to dst */
/* DANGER: no bounds checking. if dst is too small, overflow. */

strncpy(dst, src, sizeof(dst));      /* safer: limits bytes copied */
dst[sizeof(dst) - 1] = '\0';        /* strncpy may not null-terminate */

strcat(dst, " world");              /* appends: dst = "hello world" */
strncat(dst, "!", sizeof(dst) - strlen(dst) - 1); /* bounded */

int cmp = strcmp("abc", "abd");     /* <0: first string comes first */
int cmp2 = strcmp("abc", "abc");    /* 0: equal */
int cmp3 = strncmp("abc", "abd", 2); /* 0: first 2 chars equal */

char *found = strstr("hello world", "world"); /* pointer to "world" */
char *chr = strchr("hello", 'l');   /* pointer to first 'l' */
```

**Critical safety rules:**
- `strlen` walks until `'\0'`. No null terminator = runs off the end of the buffer.
- `strcpy` doesn't check destination size. Use `strncpy` or `snprintf`.
- `strcat` doesn't check remaining space. Use `strncat` or `snprintf`.
- `snprintf` is the safest formatting function — always use it over `sprintf`:

```c
char buf[64];
snprintf(buf, sizeof(buf), "user: %s age: %d", name, age);
/* always null-terminates, never overflows */
```

## Building Strings

```c
/* manual construction */
char path[256];
snprintf(path, sizeof(path), "/home/%s/.config/%s", user, app);

/* comparing command-line args */
if (strcmp(argv[1], "--verbose") == 0) {
    verbose = 1;
}
```

## Iterating Over Strings

```c
/* by index */
char *s = "hello";
for (int i = 0; s[i] != '\0'; i++)
    putchar(s[i]);

/* by pointer — idiomatic C */
for (char *p = s; *p; p++)
    putchar(*p);
```

`*p` in the condition is equivalent to `*p != '\0'` because `'\0'` is zero (false).

## Arrays of Strings

```c
/* array of string pointers */
const char *names[] = {"alice", "bob", "charlie"};
int count = sizeof(names) / sizeof(names[0]);  /* 3 */

for (int i = 0; i < count; i++)
    printf("%s\n", names[i]);

/* this is what argv is — an array of char pointers */
```

## You should now be able to:

- [ ] Declare and initialize arrays with explicit sizes and initializer lists
- [ ] Explain array/pointer duality and where it breaks down (sizeof)
- [ ] Pass arrays to functions with a separate length parameter
- [ ] Declare and iterate over multi-dimensional arrays
- [ ] Explain what a null terminator is and why strings need one
- [ ] Use strlen, strcpy, strcmp, strcat, strstr, strchr
- [ ] Use snprintf instead of sprintf for safe string formatting
- [ ] Explain why string literals are read-only
