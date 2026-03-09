---
title: Unix Systems Programming
description: The deep internals that separate using Unix from understanding it.
sidebar:
  order: 4
---

Your program runs in a cage. It can't touch hardware, read other processes' memory, or modify kernel structures. Every meaningful action — writing a file, sending a packet, creating a process — requires asking the kernel for help. Understanding this boundary is understanding Unix.

## The System Call Interface

User mode code cannot execute privileged instructions. When your program needs OS services, it performs a **system call** — a controlled transfer from user mode to kernel mode and back.

```c
// What printf("hello\n") actually does underneath:
// 1. printf → format string, write to stdout buffer
// 2. buffer flush → write(1, "hello\n", 6)
// 3. write → glibc wrapper → SYSCALL instruction
// 4. CPU traps to kernel mode (ring 3 → ring 0)
// 5. Kernel: looks up syscall number in sys_call_table
// 6. Kernel: sys_write(fd=1, buf=..., count=6)
// 7. Kernel: writes to terminal device driver
// 8. Kernel: returns byte count to user mode
```

The mechanism on x86-64: the `syscall` instruction saves the return address, switches to kernel stack, and jumps to the kernel's entry point. The syscall number goes in `rax`, arguments in `rdi`, `rsi`, `rdx`, `r10`, `r8`, `r9`. Return value comes back in `rax`.

```c
// Direct syscall — bypassing glibc entirely
#include <unistd.h>
#include <sys/syscall.h>

// These two lines do the same thing:
write(1, "hello\n", 6);                        // glibc wrapper
syscall(SYS_write, 1, "hello\n", 6);           // direct syscall
```

```nasm
; What the glibc wrapper actually emits (x86-64):
mov    rax, 1          ; syscall number for write
mov    rdi, 1          ; fd = stdout
lea    rsi, [msg]      ; buf = pointer to string
mov    rdx, 6          ; count = 6
syscall                ; trap to kernel
; rax now contains bytes written (or negative errno)
```

### vDSO: syscalls that don't trap

Some "syscalls" are too frequent to afford a mode switch. `gettimeofday` gets called millions of times per second across the system. The kernel handles this with the **vDSO** (virtual dynamic shared object) — a small shared library the kernel maps into every process's address space.

```c
// gettimeofday doesn't actually trap to kernel mode.
// The kernel maps a page containing the current time
// and a small function that reads it.
// Your process calls the function — pure user mode, zero overhead.
struct timeval tv;
gettimeofday(&tv, NULL);  // reads from vDSO page, no syscall
```

```bash
# See the vDSO mapped into your process
cat /proc/self/maps | grep vdso
# 7fff5a7fe000-7fff5a800000 r-xp  [vdso]
```

:::tip[vDSO functions]
On Linux: `gettimeofday`, `clock_gettime`, `getcpu`, `time`. On macOS, the commpage serves a similar purpose. These are the only "syscalls" where the cost is a function call, not a mode switch.
:::

## Signals

Signals are software interrupts. The kernel delivers a signal to a process; the process either handles it, ignores it, or dies. They are the oldest IPC mechanism in Unix and the most dangerous to use correctly.

### Signal table

```
Signal     Num   Default     Meaning
─────────────────────────────────────────────────────────────
SIGHUP      1    terminate   Terminal hangup / config reload
SIGINT      2    terminate   Ctrl+C from terminal
SIGQUIT     3    core dump   Ctrl+\ — terminate + dump core
SIGILL      4    core dump   Illegal instruction
SIGABRT     6    core dump   abort() called
SIGFPE      8    core dump   Arithmetic error (div by zero)
SIGKILL     9    terminate   Forced kill — CANNOT catch/ignore
SIGSEGV    11    core dump   Invalid memory access
SIGPIPE    13    terminate   Write to pipe with no reader
SIGALRM    14    terminate   Timer from alarm()/setitimer()
SIGTERM    15    terminate   Polite kill request
SIGCHLD    17    ignore      Child stopped or terminated
SIGCONT    18    continue    Resume stopped process
SIGSTOP    19    stop        Pause process — CANNOT catch/ignore
SIGUSR1    10    terminate   User-defined
SIGUSR2    12    terminate   User-defined
```

Two signals cannot be caught, blocked, or ignored: `SIGKILL` and `SIGSTOP`. Everything else is programmable.

### Signal handlers: use `sigaction`, not `signal`

The `signal()` function has implementation-defined behavior — on some systems the handler resets to default after each delivery. `sigaction` is explicit and portable.

```c
#include <signal.h>
#include <unistd.h>

volatile sig_atomic_t got_signal = 0;

void handler(int sig) {
    // ONLY async-signal-safe functions here.
    // write() is safe. printf() is NOT.
    got_signal = 1;
    const char msg[] = "caught SIGINT\n";
    write(STDOUT_FILENO, msg, sizeof(msg) - 1);
}

int main(void) {
    struct sigaction sa = {
        .sa_handler = handler,
        .sa_flags   = SA_RESTART,  // restart interrupted syscalls
    };
    sigemptyset(&sa.sa_mask);
    sigaddset(&sa.sa_mask, SIGTERM);  // block SIGTERM while handling SIGINT
    sigaction(SIGINT, &sa, NULL);

    while (!got_signal) {
        pause();  // sleep until signal
    }
    return 0;
}
```

:::danger[Async-signal safety]
A signal handler can fire at **any** point in your program — between any two instructions. If the handler calls `printf` while `main` is also inside `printf`, both are modifying the same internal buffer. Undefined behavior. Corruption. Crashes.

Only call functions from `signal-safety(7)` inside handlers: `write`, `_exit`, `sigaction`, `open`, `close`, `read`, and a few others. Notably absent: `malloc`, `free`, `printf`, `syslog`, anything that takes a lock.

The safe pattern: set a `volatile sig_atomic_t` flag in the handler, check it in your main loop.
:::

### Signal masks

Block signals during critical sections with `sigprocmask`:

```c
sigset_t block, old;
sigemptyset(&block);
sigaddset(&block, SIGINT);
sigaddset(&block, SIGTERM);

// Block SIGINT and SIGTERM
sigprocmask(SIG_BLOCK, &block, &old);

// --- critical section: signals are queued, not delivered ---
// (standard signals are not queued — if sent twice, delivered once)

// Restore original mask
sigprocmask(SIG_SETMASK, &old, NULL);
// Pending signals delivered NOW
```

:::note[Real-time signals]
Standard signals (1–31) are not queued — if the same signal arrives twice while blocked, it's delivered once. Real-time signals (34–64) ARE queued and delivered in order. Use `sigqueue()` to send them with a data payload.
:::

## Process Creation

The fork-exec pattern is Unix's fundamental mechanism for creating processes. It separates "create a new process" from "run a new program" — two orthogonal operations that compose powerfully.

### fork: duplicate this process

```c
#include <unistd.h>
#include <sys/wait.h>
#include <stdio.h>

int main(void) {
    printf("parent PID: %d\n", getpid());

    pid_t pid = fork();

    if (pid < 0) {
        perror("fork");
        return 1;
    }

    if (pid == 0) {
        // Child process — new PID, copy of parent's memory
        printf("child PID: %d, parent: %d\n", getpid(), getppid());
        // Child inherits: memory, file descriptors, signal handlers,
        //                 environment, working directory, umask
        // Child gets new: PID, PPID, pending signals cleared,
        //                 file locks NOT inherited
        return 42;
    }

    // Parent — pid holds child's PID
    int status;
    waitpid(pid, &status, 0);

    if (WIFEXITED(status)) {
        printf("child exited with %d\n", WEXITSTATUS(status));  // 42
    }
    return 0;
}
```

### Copy-on-write

`fork` does not copy memory. Both parent and child share the same physical pages, marked read-only. When either process writes to a page, the CPU faults, the kernel copies that single page, and marks both copies writable. This makes `fork` nearly free — even for a process using gigabytes of memory.

```
Before fork:
  Parent virtual memory → Physical pages [A][B][C][D]

After fork (no writes yet):
  Parent virtual memory → Physical pages [A][B][C][D] (read-only)
  Child  virtual memory ↗

After child writes to page C:
  Parent virtual memory → [A][B][C ][D]  (C stays)
  Child  virtual memory → [A][B][C'][D]  (C' is the copy)
```

### exec: replace this process

`fork` creates a clone. `exec` replaces the clone's memory with a new program. Together: fork-exec.

```c
pid_t pid = fork();
if (pid == 0) {
    // Replace this process with "ls -la"
    execvp("ls", (char *[]){"ls", "-la", NULL});
    // execvp only returns on failure
    perror("exec failed");
    _exit(127);  // use _exit, not exit — don't flush parent's buffers
}
int status;
waitpid(pid, &status, 0);
```

:::caution[Use `_exit` in children after fork]
After `fork`, calling `exit()` in the child will flush stdio buffers inherited from the parent — causing duplicated output. Always use `_exit()` (which exits immediately without cleanup) unless you've called `exec` successfully.
:::

### Zombies and orphans

**Zombie**: child has exited, but parent hasn't called `waitpid`. The kernel retains the `task_struct` to preserve the exit status. Zombies use no CPU or memory, but each holds a PID slot. Thousands of zombies = `fork` starts failing.

**Orphan**: parent exited before child. The child is re-parented to PID 1 (`init`/`systemd`), which calls `waitpid` automatically. Orphans are harmless.

```c
// Fix zombies — option 1: handle SIGCHLD
struct sigaction sa = {
    .sa_handler = SIG_IGN,  // auto-reap children
    .sa_flags = SA_NOCLDWAIT,
};
sigaction(SIGCHLD, &sa, NULL);

// Fix zombies — option 2: double fork
pid_t pid = fork();
if (pid == 0) {
    if (fork() == 0) {
        // Grandchild — immediately orphaned, adopted by init
        execvp("daemon", (char *[]){"daemon", NULL});
        _exit(1);
    }
    _exit(0);  // Middle process exits immediately
}
waitpid(pid, NULL, 0);  // Reap middle process
// Grandchild runs independently, init reaps it
```

## IPC: Inter-Process Communication

Processes are isolated. Their address spaces don't overlap. When they need to communicate, the kernel provides several mechanisms — each with different performance characteristics, complexity, and semantics.

### Pipes

Anonymous, unidirectional byte stream. Created with `pipe()`. Data is buffered in kernel memory (typically 64KB on Linux). When the buffer is full, writes block. When empty, reads block.

```c
int fd[2];
pipe(fd);  // fd[0] = read end, fd[1] = write end

pid_t pid = fork();
if (pid == 0) {
    close(fd[1]);           // child doesn't write
    char buf[256];
    ssize_t n = read(fd[0], buf, sizeof(buf));
    write(STDOUT_FILENO, buf, n);
    close(fd[0]);
    _exit(0);
}
close(fd[0]);               // parent doesn't read
write(fd[1], "hello from parent\n", 18);
close(fd[1]);               // sends EOF to child
waitpid(pid, NULL, 0);
```

This is exactly what the shell does for `ls | grep foo` — fork twice, connect `ls`'s stdout to `grep`'s stdin via a pipe.

### Named pipes (FIFOs)

Pipes with filesystem names. Any process can open them. Persist until deleted.

```c
#include <sys/stat.h>
mkfifo("/tmp/myfifo", 0666);

// Writer process:
int fd = open("/tmp/myfifo", O_WRONLY);
write(fd, "data\n", 5);
close(fd);

// Reader process (separate program):
int fd = open("/tmp/myfifo", O_RDONLY);
char buf[256];
read(fd, buf, sizeof(buf));
close(fd);
```

Opening a FIFO blocks until both a reader and writer are connected (unless `O_NONBLOCK`).

### Unix domain sockets

Like TCP/UDP sockets but kernel-internal. No network stack, no checksum, no routing. Significantly faster. Bidirectional. Can transfer **file descriptors** between processes — something no other IPC mechanism does.

```c
#include <sys/socket.h>
#include <sys/un.h>

// Create a Unix domain socket
int sockfd = socket(AF_UNIX, SOCK_STREAM, 0);

struct sockaddr_un addr = {
    .sun_family = AF_UNIX,
    .sun_path   = "/tmp/mysock",
};

// Server: bind, listen, accept (same API as TCP)
bind(sockfd, (struct sockaddr *)&addr, sizeof(addr));
listen(sockfd, 5);
int client = accept(sockfd, NULL, NULL);

// Client: connect
connect(sockfd, (struct sockaddr *)&addr, sizeof(addr));
```

:::tip[Passing file descriptors]
Unix domain sockets can send file descriptors via `sendmsg`/`recvmsg` with `SCM_RIGHTS` ancillary data. This is how privilege separation works — a privileged process opens a file, then passes the fd to an unprivileged process. The unprivileged process can read/write the file without ever having permission to open it.
:::

### POSIX shared memory

The fastest IPC — zero copies. Multiple processes map the same physical memory into their address spaces. Must synchronize access yourself (semaphores, mutexes).

```c
#include <sys/mman.h>
#include <fcntl.h>

// Create shared memory object
int fd = shm_open("/myshm", O_CREAT | O_RDWR, 0666);
ftruncate(fd, 4096);

// Map into address space
void *ptr = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
close(fd);  // mapping persists after close

// Now ptr points to memory shared with any process that maps /myshm
sprintf(ptr, "shared data");

// Cleanup
munmap(ptr, 4096);
shm_unlink("/myshm");
```

### mmap

Map a file — or anonymous memory — into your address space. The kernel handles paging: accessed pages are faulted in from disk, modified pages are written back.

```c
// File-backed mmap — efficient random-access file I/O
int fd = open("data.bin", O_RDONLY);
struct stat st;
fstat(fd, &st);
void *ptr = mmap(NULL, st.st_size, PROT_READ, MAP_PRIVATE, fd, 0);
close(fd);

// Access file contents through ptr — no read() calls
// The kernel pages in data on demand via page faults
char byte = ((char *)ptr)[1000000];  // page fault, kernel reads from disk

munmap(ptr, st.st_size);
```

`MAP_PRIVATE` gives you copy-on-write semantics — writes modify your copy, not the file. `MAP_SHARED` writes through to the file (and are visible to other processes mapping the same file).

Anonymous mmap (`MAP_ANONYMOUS`) allocates memory not backed by any file. This is how `malloc` works for large allocations — `mmap` a chunk, `munmap` to free it.

### IPC comparison

```
Mechanism          Direction   Speed       Copies   Complexity
──────────────────────────────────────────────────────────────
Pipe               One-way     Fast        1        Low
Named pipe (FIFO)  One-way     Fast        1        Low
Unix socket        Bi-dir      Fast        1        Medium
Shared memory      Bi-dir      Fastest     0        High (sync)
Message queue      Bi-dir      Medium      2        Medium
TCP socket         Bi-dir      Slowest     2+       Medium
```

## I/O Multiplexing

The naive approach: one thread per connection. 10,000 connections = 10,000 threads. Each thread costs ~8MB of stack. That's 80GB. Doesn't scale.

I/O multiplexing: one thread monitors many file descriptors, acting only on the ones that are ready. Three Linux APIs evolved to solve this, each fixing the predecessor's limitations.

### select

The original. Give it three sets of file descriptors (read, write, exception), it blocks until at least one is ready.

```c
fd_set readfds;
FD_ZERO(&readfds);
FD_SET(sockfd, &readfds);
FD_SET(STDIN_FILENO, &readfds);

struct timeval tv = { .tv_sec = 5 };
int n = select(sockfd + 1, &readfds, NULL, NULL, &tv);
if (FD_ISSET(sockfd, &readfds)) {
    // sockfd is ready to read
}
```

**Problems**: `FD_SETSIZE` limit (typically 1024 fds). The kernel scans every fd in the set on every call — O(n). The fd_set is modified in place, so you rebuild it every time.

### poll

Removes the `FD_SETSIZE` limit. Uses an array of `pollfd` structs instead of a bitmask.

```c
struct pollfd fds[2] = {
    { .fd = sockfd,       .events = POLLIN },
    { .fd = STDIN_FILENO, .events = POLLIN },
};

int n = poll(fds, 2, 5000);  // 5000ms timeout
if (fds[0].revents & POLLIN) {
    // sockfd ready
}
```

**Still O(n)**: the kernel scans every fd on every call. With 50,000 connections, `poll` is called in a loop, and each call iterates all 50,000 fds — even if only 3 are ready.

### epoll

Linux's answer. Register fds once, get notified of events. The kernel maintains an interest list internally and returns only the **ready** fds.

```c
#include <sys/epoll.h>

// Create epoll instance
int epfd = epoll_create1(0);

// Register a socket for read events
struct epoll_event ev = {
    .events  = EPOLLIN | EPOLLET,  // edge-triggered
    .data.fd = sockfd,
};
epoll_ctl(epfd, EPOLL_CTL_ADD, sockfd, &ev);

// Event loop
struct epoll_event events[1024];
for (;;) {
    int n = epoll_wait(epfd, events, 1024, -1);
    for (int i = 0; i < n; i++) {
        int fd = events[i].data.fd;
        if (fd == listen_fd) {
            int client = accept(listen_fd, NULL, NULL);
            // register client with epoll_ctl
        } else {
            handle_client(fd);
        }
    }
}
```

**Why it's O(1)**: the kernel uses a red-black tree for the interest set and a linked list for ready events. When data arrives, the kernel's network stack adds the fd to the ready list via a callback. `epoll_wait` just drains the ready list — no scanning.

**Edge-triggered vs level-triggered**: level-triggered (default) re-reports a ready fd on every `epoll_wait` call as long as data is available. Edge-triggered (`EPOLLET`) reports once when data arrives — you must drain the fd completely or you'll miss events. Edge-triggered is more efficient but harder to use correctly.

:::note[macOS: kqueue]
macOS and BSDs use `kqueue`/`kevent` instead of epoll. Same O(1) behavior, slightly different API — it can also monitor file changes, process exits, signals, and timers. Cross-platform libraries like **libuv** (Node.js), **libev**, and **tokio** (Rust) abstract these differences.
:::

## ELF Deep Dive

An ELF (Executable and Linkable Format) binary is not a flat blob of code. It's a structured container with distinct sections serving specific purposes. Understanding these sections is understanding how linking, loading, and dynamic resolution work.

### Section map

```
Section     Contents                          Permissions
──────────────────────────────────────────────────────────────
.text       Executable machine code            r-x
.rodata     Read-only data (strings, consts)   r--
.data       Initialized global variables       rw-
.bss        Uninitialized globals (zeroed)     rw-
.got        Global Offset Table                rw-
.plt        Procedure Linkage Table            r-x
.symtab     Symbol table (names → addresses)   ---
.strtab     String table (name strings)        ---
.dynamic    Dynamic linking metadata           rw-
.init       Constructors (run before main)     r-x
.fini       Destructors (run after main)       r-x
.rel.dyn    Relocation entries for data        ---
.rel.plt    Relocation entries for functions   ---
```

### Dynamic linking: GOT and PLT

When your program calls `printf`, the compiler doesn't know where `printf` lives at compile time — it's in `libc.so`, loaded at a random address (ASLR). The GOT and PLT solve this.

```
First call to printf():

1. Code calls printf@plt           (.plt stub)
2. PLT stub jumps to *printf@got   (.got entry — initially points back to PLT)
3. PLT pushes relocation index, jumps to dynamic linker
4. Dynamic linker resolves printf's address in libc.so
5. Dynamic linker patches printf@got with the real address
6. Jumps to real printf

Second call to printf():

1. Code calls printf@plt
2. PLT stub jumps to *printf@got   (now contains real address)
3. Directly in printf — no linker involved
```

This is **lazy binding** — symbols are resolved on first use. Set `LD_BIND_NOW=1` to resolve everything at load time (security benefit: GOT can be made read-only with `RELRO`).

### Inspecting ELF sections

```bash
# Section headers — all sections with sizes and offsets
readelf -S ./binary

# Dynamic symbols — functions imported from shared libraries
readelf --dyn-syms ./binary

# All symbols including static/local ones
nm ./binary

# Disassemble the PLT
objdump -d -j .plt ./binary

# Show dynamic linking info (NEEDED libraries, RPATH)
readelf -d ./binary

# String literals embedded in the binary
strings ./binary | head -20

# Which shared libraries does it load?
ldd ./binary

# Section sizes (quick overview)
size ./binary
```

:::caution[Stripped binaries]
Production binaries are often `strip`ped — `.symtab` and `.strtab` are removed. `nm` shows nothing. But `.dynsym` (dynamic symbol table) survives stripping because it's needed at runtime. `readelf --dyn-syms` still works. For deeper analysis: Ghidra, radare2, `objdump -d`.
:::

## Linux Security Model

Unix security is built on a deceptively simple foundation: every process has a user identity, every file has permissions, and the kernel enforces access checks at every syscall.

### UID and GID

Every process carries three sets of user/group IDs:

```
Real UID/GID       — who actually launched the process
Effective UID/GID  — what the kernel checks for permissions
Saved UID/GID      — the previous effective UID (for suid programs to drop/regain privileges)
```

```c
#include <unistd.h>

uid_t ruid, euid, suid;
getresuid(&ruid, &euid, &suid);
// Regular user running regular program: all three are the same
// User running setuid-root program: ruid=1000, euid=0, suid=0
```

### Setuid binaries

`passwd` needs to modify `/etc/shadow`, which is owned by root. But regular users run `passwd`. How?

```bash
$ ls -la /usr/bin/passwd
-rwsr-xr-x 1 root root 68208 /usr/bin/passwd
#   ^ setuid bit
```

The `s` in the permission bits: when any user executes this binary, the kernel sets the **effective UID** to the file's owner (root). The program runs with root privileges regardless of who launched it.

```c
// Inside a setuid program — drop privileges when not needed
seteuid(getuid());   // drop to real user's UID
// ... do unprivileged work ...
seteuid(0);          // regain root (saved UID allows this)
// ... modify /etc/shadow ...
seteuid(getuid());   // drop again
```

:::danger[Setuid dangers]
A setuid-root binary with a vulnerability gives the attacker root access. Minimize setuid usage. Modern alternatives: capabilities (fine-grained), `polkit` (privilege escalation via D-Bus), or privileged daemons that communicate via sockets.
:::

### Capabilities

Root is all-or-nothing. Capabilities break root's power into ~40 individual privileges:

```
CAP_NET_BIND_SERVICE  — bind to ports below 1024
CAP_NET_RAW           — use raw sockets (ping, tcpdump)
CAP_SYS_PTRACE        — trace/debug other processes
CAP_DAC_OVERRIDE      — bypass file permission checks
CAP_SYS_ADMIN         — the catch-all (mount, swapon, etc.)
CAP_SETUID            — change UIDs
CAP_NET_ADMIN         — network configuration
```

```bash
# Give a binary the ability to bind low ports without root
sudo setcap cap_net_bind_service=+ep ./myserver

# Check capabilities on a binary
getcap ./myserver

# Check capabilities of a running process
cat /proc/$PID/status | grep Cap
# Decode the hex bitmask
capsh --decode=0000003fffffffff
```

### Security modules: SELinux, AppArmor, LSM

Standard Unix permissions (DAC — Discretionary Access Control) let file owners set permissions. If a process is compromised, it can access anything the user can access.

**Mandatory Access Control (MAC)** adds a second layer: even if DAC allows access, MAC policy must also allow it.

**SELinux**: labels every process, file, port, and socket with a security context. Policy rules define which contexts can interact. Complex but extremely granular.

```bash
# SELinux context on files
ls -Z /etc/passwd
# system_u:object_r:passwd_file_t:s0

# SELinux context on processes
ps -eZ | grep httpd
# system_u:system_r:httpd_t:s0
# httpd can only access files labeled for httpd access
```

**AppArmor**: path-based profiles. Simpler than SELinux — each program gets a profile listing what paths it can read/write/execute.

```
# /etc/apparmor.d/usr.sbin.nginx
/usr/sbin/nginx {
  /var/www/** r,
  /var/log/nginx/** w,
  /etc/nginx/** r,
  network inet stream,
}
```

**LSM** (Linux Security Modules): the kernel framework underneath both. LSM hooks are inserted at security-critical syscall paths. SELinux, AppArmor, Landlock, and others implement these hooks.

## Writing a Kernel Module

Everything in Unix is a file — including hardware devices. The kernel uses **character device drivers** to expose hardware (or virtual devices) as files in `/dev`. Understanding this mechanism shows how the kernel's "everything is a file" philosophy works at the implementation level.

### file_operations: the kernel's interface contract

Every device driver provides a `file_operations` struct — function pointers that the kernel calls when user space performs `open`, `read`, `write`, `ioctl`, etc. on the device file.

```c
#include <linux/module.h>
#include <linux/fs.h>
#include <linux/uaccess.h>

#define DEVICE_NAME "mydev"
#define MSG "hello from kernel\n"

static int major;

static int dev_open(struct inode *inode, struct file *file) {
    pr_info("mydev: opened\n");
    return 0;
}

static ssize_t dev_read(struct file *file, char __user *buf,
                        size_t len, loff_t *offset) {
    size_t msg_len = strlen(MSG);
    if (*offset >= msg_len)
        return 0;  // EOF

    if (len > msg_len - *offset)
        len = msg_len - *offset;

    // copy_to_user: safe copy from kernel to user space
    // Cannot use memcpy — user addresses may be invalid/swapped
    if (copy_to_user(buf, MSG + *offset, len))
        return -EFAULT;

    *offset += len;
    return len;
}

static struct file_operations fops = {
    .owner = THIS_MODULE,
    .open  = dev_open,
    .read  = dev_read,
};

static int __init mydev_init(void) {
    major = register_chrdev(0, DEVICE_NAME, &fops);
    if (major < 0) {
        pr_err("mydev: register_chrdev failed: %d\n", major);
        return major;
    }
    pr_info("mydev: registered with major number %d\n", major);
    pr_info("mydev: create device with: mknod /dev/mydev c %d 0\n", major);
    return 0;
}

static void __exit mydev_exit(void) {
    unregister_chrdev(major, DEVICE_NAME);
    pr_info("mydev: unregistered\n");
}

module_init(mydev_init);
module_exit(mydev_exit);
MODULE_LICENSE("GPL");
```

:::caution[`copy_to_user` / `copy_from_user`]
Kernel code cannot use `memcpy` to transfer data to/from user space. User-space pointers might be invalid, swapped out, or malicious. `copy_to_user` and `copy_from_user` handle page faults safely and return an error count. Using `memcpy` directly is a security vulnerability and will crash on invalid addresses.
:::

### Building and loading

```makefile
# Makefile
obj-m += mydev.o

all:
	make -C /lib/modules/$(shell uname -r)/build M=$(PWD) modules

clean:
	make -C /lib/modules/$(shell uname -r)/build M=$(PWD) clean
```

```bash
# Build against current kernel headers
make

# Load the module
sudo insmod mydev.ko

# Check kernel log for major number
dmesg | tail

# Create the device node
sudo mknod /dev/mydev c <MAJOR> 0
sudo chmod 666 /dev/mydev

# Use it
cat /dev/mydev    # prints "hello from kernel"

# Unload
sudo rmmod mydev
```

The data flow: user calls `read(fd, buf, 4096)` → syscall to kernel → VFS layer looks up inode → finds `file_operations` for this device → calls `dev_read` → `copy_to_user` puts data in user's buffer → returns to user mode.

## Experiment

```bash
# ---- System calls ----
# Trace ALL syscalls from a program
strace -c ./program              # summary: count, time per syscall
strace -f -e trace=write ./prog  # follow forks, filter to write()
strace -e trace=network curl -s http://example.com > /dev/null

# On macOS:
dtruss ./program 2>&1 | head -50

# ---- Signals ----
kill -l                          # list all signal names/numbers
kill -USR1 $PID                  # send SIGUSR1 to a process
strace -e signal=all ./program   # watch signal delivery

# ---- Process creation ----
strace -f -e trace=clone,execve bash -c "ls | grep foo"
# Watch fork (clone) and exec in a shell pipeline

# ---- IPC ----
# Create and test a named pipe
mkfifo /tmp/testfifo
echo "hello" > /tmp/testfifo &   # blocks until reader connects
cat /tmp/testfifo                # prints "hello"

# ---- I/O multiplexing ----
# Write a TCP echo server with epoll — the canonical exercise.
# Accept connections, epoll_wait for data, echo it back.

# ---- ELF inspection ----
readelf -S /bin/ls               # section headers
readelf --dyn-syms /bin/ls       # dynamic symbol table
readelf -d /bin/ls               # dynamic section (NEEDED libs)
nm /bin/ls 2>/dev/null || echo "stripped — use readelf --dyn-syms"
objdump -d -j .plt /bin/ls | head -40  # PLT stubs
size /bin/ls                     # quick section size summary

# ---- Security ----
# Check process credentials
cat /proc/$$/status | grep -E "Uid|Gid|Cap"
# Find setuid binaries on the system
find / -perm -4000 -type f 2>/dev/null
# Check SELinux/AppArmor status
getenforce 2>/dev/null || aa-status 2>/dev/null
```

## Connections

- **[Virtual Memory](/systems/memory/)** — mmap, page faults, COW, and the address space model that makes process isolation possible
- **[Processes](/systems/processes/)** — the `task_struct`, process states, scheduling — the kernel side of fork/exec
- **[Concurrency](/systems/concurrency/)** — threads share address space (unlike fork), epoll enables concurrency without threads
- **ELF and linking** — GOT/PLT mechanics connect directly to how shared libraries and ASLR work
- **Security** — capabilities and LSM hooks are enforced at the syscall boundary described in section 1
