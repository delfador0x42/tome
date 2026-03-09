# 08 — File I/O

Files are sequences of bytes on disk. The OS provides an abstraction — a file handle — that lets you read and write those bytes through a buffered stream. In C, that handle is `FILE *`.

## Opening and Closing Files

```c
#include <stdio.h>

FILE *f = fopen("data.txt", "r");   /* open for reading */
if (f == NULL) {
    perror("fopen");                 /* prints: fopen: No such file or directory */
    return 1;
}

/* ... use the file ... */

fclose(f);                           /* always close when done */
```

**Always check the return value of fopen.** It returns NULL on failure.

Mode strings:

| Mode   | Meaning                                     |
|--------|---------------------------------------------|
| `"r"`  | Read. File must exist.                      |
| `"w"`  | Write. Creates or truncates (destroys contents). |
| `"a"`  | Append. Creates if needed. Writes at end.   |
| `"r+"` | Read+write. File must exist.                |
| `"w+"` | Read+write. Creates or truncates.           |
| `"a+"` | Read+append. Creates if needed.             |
| `"rb"` | Read binary. No newline translation.        |
| `"wb"` | Write binary.                               |

On Unix, there's no difference between text and binary mode. On Windows, text mode translates `\r\n` to `\n` on read and back on write. For anything that isn't human-readable text, use binary mode.

## Writing to Files

```c
/* formatted output — like printf but to a file */
FILE *f = fopen("output.txt", "w");
fprintf(f, "name: %s\n", name);
fprintf(f, "score: %d\n", score);
fclose(f);

/* write raw bytes */
uint32_t data[] = {0xDEADBEEF, 0xCAFEBABE};
FILE *bin = fopen("data.bin", "wb");
size_t written = fwrite(data, sizeof(uint32_t), 2, bin);
/* written = number of elements successfully written */
fclose(bin);
```

`fwrite(ptr, element_size, element_count, file)` — writes raw bytes. Returns the number of elements written. Check it against what you requested.

## Reading from Files

```c
/* read a line at a time */
FILE *f = fopen("input.txt", "r");
char line[256];
while (fgets(line, sizeof(line), f) != NULL) {
    printf("%s", line);  /* line includes the trailing \n */
}
fclose(f);

/* formatted input */
int x, y;
fscanf(f, "%d %d", &x, &y);

/* read raw bytes */
uint32_t buf[2];
FILE *bin = fopen("data.bin", "rb");
size_t count = fread(buf, sizeof(uint32_t), 2, bin);
/* count = number of elements successfully read */
fclose(bin);
```

`fread(ptr, element_size, element_count, file)` — reads raw bytes into a buffer. Returns the number of elements read. If it's less than requested, either EOF or an error occurred — check `feof()` and `ferror()`.

## Printing File Contents to Console

```c
void print_file(const char *path) {
    FILE *f = fopen(path, "r");
    if (!f) {
        perror(path);
        return;
    }
    int c;
    while ((c = fgetc(f)) != EOF)
        putchar(c);
    fclose(f);
}
```

`fgetc` returns `int`, not `char` — because it needs to return EOF (-1) as a distinct value from any valid byte. This is why `c` is `int`.

## Creating, Appending, and Deleting Files

```c
/* create a new file (or truncate existing) */
FILE *f = fopen("new.txt", "w");
fprintf(f, "initial content\n");
fclose(f);

/* append to existing file */
f = fopen("new.txt", "a");
fprintf(f, "appended content\n");
fclose(f);

/* delete a file */
if (remove("new.txt") != 0)
    perror("remove");
```

## File Size

```c
long file_size(const char *path) {
    FILE *f = fopen(path, "rb");
    if (!f) return -1;

    fseek(f, 0, SEEK_END);   /* move to end */
    long size = ftell(f);     /* get position = file size */
    fclose(f);
    return size;
}
```

Or read the whole file into memory:

```c
char *read_file(const char *path, size_t *out_len) {
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;

    fseek(f, 0, SEEK_END);
    long len = ftell(f);
    fseek(f, 0, SEEK_SET);  /* rewind to beginning */

    char *buf = malloc(len + 1);
    if (!buf) { fclose(f); return NULL; }

    fread(buf, 1, len, f);
    buf[len] = '\0';
    fclose(f);

    *out_len = (size_t)len;
    return buf;
}
```

## File Position

Every open file has a position indicator — a cursor that tracks where the next read or write will happen.

```c
FILE *f = fopen("data.bin", "rb");

long pos = ftell(f);              /* current position (0 at start) */

fseek(f, 100, SEEK_SET);         /* go to absolute byte 100 */
fseek(f, 10, SEEK_CUR);          /* advance 10 bytes from current */
fseek(f, -20, SEEK_END);         /* 20 bytes before the end */

rewind(f);                        /* equivalent to fseek(f, 0, SEEK_SET) */
```

`SEEK_SET` — from the beginning. `SEEK_CUR` — from current position. `SEEK_END` — from the end.

## Inserting Data into an Existing File

Files don't support insertion — you can't push bytes apart. You have to rewrite. The standard approach: read everything, insert, write everything back.

```c
int insert_at(const char *path, long offset,
              const void *data, size_t data_len) {
    FILE *f = fopen(path, "rb");
    if (!f) return -1;

    fseek(f, 0, SEEK_END);
    long fsize = ftell(f);
    rewind(f);

    char *buf = malloc(fsize + data_len);
    if (!buf) { fclose(f); return -1; }

    /* read prefix */
    fread(buf, 1, offset, f);
    /* copy new data */
    memcpy(buf + offset, data, data_len);
    /* read suffix */
    fread(buf + offset + data_len, 1, fsize - offset, f);
    fclose(f);

    /* write everything back */
    f = fopen(path, "wb");
    if (!f) { free(buf); return -1; }
    fwrite(buf, 1, fsize + data_len, f);
    fclose(f);
    free(buf);
    return 0;
}
```

This is expensive for large files. Databases and editors use more sophisticated approaches (memory-mapped files, page-based storage), but this is the fundamental operation.

## Standard Streams

Three files are always open: `stdin`, `stdout`, `stderr`. They're global `FILE *` variables.

```c
fprintf(stdout, "normal output\n");   /* same as printf */
fprintf(stderr, "error message\n");   /* goes to stderr, not stdout */

char line[256];
fgets(line, sizeof(line), stdin);     /* read from keyboard/pipe */
```

stderr is unbuffered by default — error messages appear immediately. stdout is line-buffered when connected to a terminal, fully buffered when piped.

## You should now be able to:

- [ ] Open files for reading, writing, appending, and binary access
- [ ] Check fopen for NULL and use perror for error messages
- [ ] Read files with fgets (text) and fread (binary)
- [ ] Write files with fprintf (text) and fwrite (binary)
- [ ] Determine file size using fseek + ftell
- [ ] Navigate a file with fseek, ftell, and rewind
- [ ] Read an entire file into a dynamically allocated buffer
- [ ] Insert data into an existing file by rewriting it
- [ ] Delete files with remove()
- [ ] Use stderr for error output
