# 08 -- Filesystems

Files are metadata plus data blocks. This chapter covers the metadata, the operations, and the directory layer.

## File Metadata: struct stat (13.1a-m)

Every file has an inode. The inode holds metadata, not data. Query it with `stat()`:

```c
#include <sys/stat.h>
#include <stdio.h>

struct stat sb;
if (stat("/etc/passwd", &sb) < 0) { perror("stat"); return 1; }

printf("Device:     %lu\n", sb.st_dev);     // 13.1a: device ID
printf("Inode:      %lu\n", sb.st_ino);     // 13.1b: inode number
printf("Mode:       %o\n",  sb.st_mode);    // 13.1c: type + permissions
printf("Links:      %lu\n", sb.st_nlink);   // 13.1d: hard link count
printf("UID:        %u\n",  sb.st_uid);     // 13.1e: owner
printf("GID:        %u\n",  sb.st_gid);     // 13.1f: group
printf("Size:       %ld\n", sb.st_size);    // 13.1g: size in bytes
printf("Block size: %ld\n", sb.st_blksize); // 13.1h: optimal I/O size
printf("Blocks:     %ld\n", sb.st_blocks);  // 13.1i: 512-byte blocks
printf("Accessed:   %ld\n", sb.st_atime);   // 13.1j: last access
printf("Modified:   %ld\n", sb.st_mtime);   // 13.1k: last modification
printf("Changed:    %ld\n", sb.st_ctime);   // 13.1l: last status change
```

Key distinctions:
- **st_dev** (13.1a): device on which the file resides. `major(sb.st_dev)` and `minor(sb.st_dev)` extract components.
- **st_ino** (13.1b): inode number. Unique within a filesystem. `(st_dev, st_ino)` uniquely identifies a file system-wide.
- **st_mode** (13.1c): encodes both file type and permission bits. Top 4 bits = type (regular, directory, symlink, device, pipe, socket). Lower 12 bits = permissions (setuid, setgid, sticky, rwxrwxrwx).
- **st_nlink** (13.1d): hard link count. A regular file starts at 1. Directories start at 2 (`.` entry + parent's entry).
- **st_mtime** (13.1k): when file *content* was last modified.
- **st_ctime** (13.1l): when file *metadata* was last changed (chmod, chown, rename). Not creation time.
- **st_blocks** (13.1m): actual disk blocks allocated. Sparse files: `st_size` can exceed `st_blocks * 512`.

```c
// Check file type with macros:
if (S_ISREG(sb.st_mode))  printf("regular file\n");
if (S_ISDIR(sb.st_mode))  printf("directory\n");
if (S_ISLNK(sb.st_mode))  printf("symlink\n");     // use lstat(), not stat()
if (S_ISCHR(sb.st_mode))  printf("char device\n");
if (S_ISBLK(sb.st_mode))  printf("block device\n");
if (S_ISFIFO(sb.st_mode)) printf("FIFO/pipe\n");
if (S_ISSOCK(sb.st_mode)) printf("socket\n");
```

## Manipulating Metadata (13.2a-e)

### chmod / fchmod (13.2a)

```c
chmod("/tmp/file", 0755);     // rwxr-xr-x
fchmod(fd, S_IRUSR | S_IWUSR | S_IRGRP | S_IROTH);  // 0644
```

### chown / fchown / lchown (13.2b)

```c
chown("/tmp/file", 1000, 1000);  // set uid=1000, gid=1000
lchown("/tmp/link", 1000, 1000); // changes the symlink itself, not target
```

Only root can change file ownership. Any user can change group to a group they belong to.

### utime / utimensat (13.2c-e)

```c
#include <sys/time.h>
struct timespec times[2] = {
    { .tv_sec = 0, .tv_nsec = UTIME_NOW },   // atime = now
    { .tv_sec = 0, .tv_nsec = UTIME_OMIT },  // mtime = unchanged
};
utimensat(AT_FDCWD, "/tmp/file", times, 0);  // nanosecond precision
```

Timestomping: set mtime to any value. `touch -t 202001010000 file` sets mtime. Forensic tools check for inconsistencies between mtime and filesystem journal entries.

## File Descriptor Operations (13.3a-c)

### dup / dup2 (13.3a)

Duplicate a file descriptor. Both point to the same `struct file` in the kernel (same offset, same flags).

```c
int newfd = dup(oldfd);       // newfd = lowest available fd
dup2(oldfd, STDOUT_FILENO);   // redirect stdout to oldfd's file
```

Classic use: redirect stdout to a file before exec:
```c
int fd = open("/tmp/log", O_WRONLY | O_CREAT | O_TRUNC, 0644);
dup2(fd, STDOUT_FILENO);  // stdout now goes to /tmp/log
close(fd);
execlp("ls", "ls", "-la", NULL);  // ls output goes to /tmp/log
```

### ioctl (13.3b)

Device-specific control. The kitchen-sink syscall for anything that doesn't fit read/write.

```c
#include <sys/ioctl.h>
#include <linux/fs.h>

// Get terminal window size:
struct winsize ws;
ioctl(STDOUT_FILENO, TIOCGWINSZ, &ws);
printf("%d rows, %d cols\n", ws.ws_row, ws.ws_col);

// Get block device size:
int fd = open("/dev/sda", O_RDONLY);
uint64_t size;
ioctl(fd, BLKGETSIZE64, &size);
```

### fcntl (13.3c)

File descriptor control. Change fd flags, set locks, etc.

```c
#include <fcntl.h>

// Set non-blocking mode
int flags = fcntl(fd, F_GETFL);
fcntl(fd, F_SETFL, flags | O_NONBLOCK);

// Set close-on-exec (fd closes automatically on exec)
fcntl(fd, F_SETFD, FD_CLOEXEC);

// Advisory file locking
struct flock fl = {
    .l_type = F_WRLCK,
    .l_whence = SEEK_SET,
    .l_start = 0,
    .l_len = 0,  // entire file
};
fcntl(fd, F_SETLK, &fl);  // non-blocking lock attempt
```

## Hard Links vs Symbolic Links (13.4a-b)

### Hard Links (13.4a)

A hard link is a directory entry pointing to an inode. Multiple names for the same inode. `st_nlink` tracks the count.

```c
link("/tmp/original", "/tmp/hardlink");  // syscall 86
// Both paths refer to the same inode. Same data, same permissions.
// Deleting one (unlink) decrements st_nlink. Data is freed when nlink=0.
```

Limitations: cannot cross filesystem boundaries (inodes are per-filesystem). Cannot hard-link directories (would create cycles in the directory tree).

### Symbolic Links (13.4b)

A symlink is a special file whose data is a path string.

```c
symlink("/tmp/target", "/tmp/symlink");  // create symlink
char buf[PATH_MAX];
ssize_t n = readlink("/tmp/symlink", buf, sizeof(buf));  // read target path
buf[n] = '\0';
```

`stat()` follows symlinks (returns target's metadata). `lstat()` returns the symlink's own metadata. `open()` follows symlinks by default; use `O_NOFOLLOW` to prevent it.

Symlinks can dangle (target doesn't exist), cross filesystems, and point to directories.

## Directories (13.5a-c)

A directory is a file whose data is a list of `(name, inode_number)` pairs. The kernel interprets this data specially.

**Hidden files** (13.5b): files starting with `.` are hidden by convention (not by the kernel). `ls` skips them; `ls -a` shows them.

The `.` entry points to the directory's own inode. The `..` entry points to the parent's inode. This is why `st_nlink` for a directory is 2 + number of subdirectories.

**Structure** (13.5a, 13.5c): on-disk format varies by filesystem (ext4 uses htree, XFS uses B+ trees). The VFS layer presents a uniform interface.

## Directory Operations in C (13.6a-e)

### opendir / readdir (13.6a-b)

```c
#include <dirent.h>
#include <stdio.h>

DIR *dir = opendir("/tmp");
if (!dir) { perror("opendir"); return 1; }

struct dirent *ent;
while ((ent = readdir(dir)) != NULL) {
    printf("%s (inode %lu, type %d)\n",
           ent->d_name, ent->d_ino, ent->d_type);
}
closedir(dir);
```

`d_type`: `DT_REG` (regular), `DT_DIR` (directory), `DT_LNK` (symlink), `DT_UNKNOWN` (some filesystems don't fill this --- fall back to `stat`).

### mkdir / rmdir (13.6c-d)

```c
mkdir("/tmp/newdir", 0755);   // create directory
rmdir("/tmp/newdir");         // remove empty directory (fails if not empty)
```

### Recursive Directory Descent (13.6e)

```c
#include <dirent.h>
#include <sys/stat.h>
#include <string.h>
#include <stdio.h>

void walk(const char *path, int depth) {
    DIR *dir = opendir(path);
    if (!dir) return;

    struct dirent *ent;
    while ((ent = readdir(dir)) != NULL) {
        if (ent->d_name[0] == '.' &&
            (ent->d_name[1] == '\0' ||
             (ent->d_name[1] == '.' && ent->d_name[2] == '\0')))
            continue;  // skip . and ..

        char fullpath[PATH_MAX];
        snprintf(fullpath, sizeof(fullpath), "%s/%s", path, ent->d_name);

        struct stat sb;
        if (lstat(fullpath, &sb) < 0) continue;

        printf("%*s%s", depth * 2, "", ent->d_name);
        if (S_ISDIR(sb.st_mode)) {
            printf("/\n");
            walk(fullpath, depth + 1);
        } else {
            printf(" (%ld bytes)\n", sb.st_size);
        }
    }
    closedir(dir);
}

int main(void) {
    walk("/tmp", 0);
}
```

Use `lstat`, not `stat`, to avoid following symlinks into cycles. Use `nftw()` for production code --- it handles symlink loops and fd limits.

Alternatively, `getdents64` is the raw syscall underneath `readdir`:

```bash
strace ls /tmp 2>&1 | grep getdents
# getdents64(3, ..., 32768) = 480
```

---

**You should now be able to:**

- [ ] Use stat() to inspect all file metadata fields
- [ ] Distinguish st_mtime (content change) from st_ctime (metadata change)
- [ ] Change permissions (chmod), ownership (chown), and timestamps (utimensat)
- [ ] Use dup2 to redirect file descriptors before exec
- [ ] Explain the difference between hard links and symbolic links
- [ ] Traverse a directory tree recursively in C
- [ ] Use ioctl and fcntl for device control and fd manipulation
- [ ] Explain what a directory entry actually contains (name + inode number)
