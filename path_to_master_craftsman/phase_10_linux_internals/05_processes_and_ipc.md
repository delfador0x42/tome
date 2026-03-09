# 05 -- Processes and IPC

How Linux creates processes and how processes talk to each other.

## Process Creation: fork, exec, exit, wait, clone (4.2a-e)

### fork (4.2a)

`fork()` duplicates the calling process. The kernel creates a new `task_struct`, copies the page tables (with copy-on-write), duplicates the file descriptor table, and assigns a new PID. Returns twice: child gets 0, parent gets child's PID.

```c
#include <unistd.h>
#include <stdio.h>
#include <sys/wait.h>

int main(void) {
    pid_t pid = fork();  // syscall 57
    if (pid < 0) {
        perror("fork");
        return 1;
    }
    if (pid == 0) {
        // Child process
        printf("child: pid=%d, ppid=%d\n", getpid(), getppid());
        _exit(0);
    }
    // Parent process
    printf("parent: pid=%d, child=%d\n", getpid(), pid);
    int status;
    waitpid(pid, &status, 0);  // reap child
    if (WIFEXITED(status))
        printf("child exited with %d\n", WEXITSTATUS(status));
    return 0;
}
```

Copy-on-write: after fork, parent and child share the same physical pages (mapped read-only). When either writes, the CPU faults, the kernel copies that page, and remaps it writable. Most pages are never written --- fork is cheap.

### exec (4.2b)

`execve()` replaces the current process image with a new program. Same PID, new code/data/stack/heap.

```c
// child code after fork:
char *args[] = {"/bin/ls", "-la", "/tmp", NULL};
char *env[]  = {"PATH=/usr/bin", NULL};
execve("/bin/ls", args, env);
// execve only returns on error
perror("execve");
_exit(1);
```

The fork+exec pattern: fork to create a new process, exec in the child to run a different program. Between fork and exec, you can redirect file descriptors, change directories, drop privileges.

### exit and wait (4.2c-d)

`_exit(status)` terminates the process immediately (syscall 60). `exit(status)` calls `atexit` handlers first, flushes stdio buffers, then calls `_exit`. After fork, always use `_exit` in the child to avoid flushing parent's buffers.

`waitpid(pid, &status, flags)` waits for a child to change state. Without wait, dead children become **zombies** --- their `task_struct` remains until the parent reads the exit status. Zombies consume a PID and a slot in the process table.

```c
// Reap all children (useful in servers)
while (waitpid(-1, NULL, WNOHANG) > 0)
    ;
```

### clone (4.2e)

`clone()` is the underlying syscall. `fork()` is `clone(SIGCHLD, 0)`. `pthread_create` is `clone` with `CLONE_VM | CLONE_FS | CLONE_FILES | CLONE_SIGHAND | CLONE_THREAD`. Clone controls exactly what is shared between parent and child.

```c
// clone with shared VM (like a thread)
#define _GNU_SOURCE
#include <sched.h>
#define STACK_SIZE (1024 * 1024)

int child_fn(void *arg) {
    printf("child in shared VM\n");
    return 0;
}

char *stack = malloc(STACK_SIZE);
clone(child_fn, stack + STACK_SIZE,
      CLONE_VM | CLONE_FS | CLONE_FILES | SIGCHLD, NULL);
```

## Unix Domain Sockets (4.3a)

IPC between processes on the same host. Use the socket API but with `AF_UNIX`. No network stack overhead --- data goes through kernel buffers directly.

```c
// server.c
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

int main(void) {
    int srv = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr = { .sun_family = AF_UNIX };
    strncpy(addr.sun_path, "/tmp/my.sock", sizeof(addr.sun_path) - 1);
    unlink(addr.sun_path);
    bind(srv, (struct sockaddr *)&addr, sizeof(addr));
    listen(srv, 5);

    int client = accept(srv, NULL, NULL);
    char buf[256];
    ssize_t n = read(client, buf, sizeof(buf));
    write(STDOUT_FILENO, buf, n);
    close(client);
    close(srv);
    unlink(addr.sun_path);
}
```

Unix sockets support `SOCK_STREAM` (like TCP), `SOCK_DGRAM` (like UDP), and `SOCK_SEQPACKET` (message boundaries + ordering). They also support passing file descriptors between processes via `SCM_RIGHTS` ancillary messages --- a critical capability.

## Named Pipes / FIFOs (4.3b)

A pipe with a name in the filesystem. Any process that can open the path can read/write.

```c
#include <sys/stat.h>
#include <fcntl.h>

mkfifo("/tmp/myfifo", 0666);  // create the FIFO

// Writer:
int fd = open("/tmp/myfifo", O_WRONLY);
write(fd, "hello", 5);
close(fd);

// Reader (separate process):
int fd = open("/tmp/myfifo", O_RDONLY);
char buf[256];
read(fd, buf, sizeof(buf));
close(fd);
unlink("/tmp/myfifo");
```

`open` blocks until both a reader and writer are present (unless `O_NONBLOCK`). Data is buffered in kernel memory (default pipe buffer: 64KB on Linux, tunable via `/proc/sys/fs/pipe-max-size`).

## POSIX Shared Memory (4.3c)

Memory-mapped regions shared between processes by name.

```c
#include <sys/mman.h>
#include <fcntl.h>
#include <unistd.h>

// Producer:
int fd = shm_open("/myshm", O_CREAT | O_RDWR, 0666);
ftruncate(fd, 4096);
void *ptr = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
sprintf(ptr, "shared data");
close(fd);
// ptr remains valid --- mmap doesn't need the fd after mapping

// Consumer (separate process):
int fd = shm_open("/myshm", O_RDONLY, 0);
void *ptr = mmap(NULL, 4096, PROT_READ, MAP_SHARED, fd, 0);
printf("%s\n", (char *)ptr);  // "shared data"
munmap(ptr, 4096);
close(fd);
shm_unlink("/myshm");
```

Link with `-lrt`. Shared memory objects live in `/dev/shm/` on Linux. This is the fastest IPC --- no copies, direct memory access. You need synchronization (semaphores, futexes) to avoid races.

## System V IPC (4.4a)

Older API. Still in use. Three mechanisms: message queues, semaphores, shared memory. All use numeric keys and `ipc*` commands.

```c
#include <sys/ipc.h>
#include <sys/shm.h>

key_t key = ftok("/tmp", 'A');  // generate key from path + id
int shmid = shmget(key, 4096, IPC_CREAT | 0666);
void *ptr = shmat(shmid, NULL, 0);  // attach
sprintf(ptr, "sysv shared data");
shmdt(ptr);  // detach (doesn't destroy)
// shmctl(shmid, IPC_RMID, NULL);  // destroy
```

```bash
ipcs           # list all SysV IPC resources
ipcrm -m ID   # remove shared memory segment
ipcrm -q ID   # remove message queue
```

Prefer POSIX IPC for new code. SysV IPC has awkward lifetime semantics (resources persist until explicitly removed) and limited namespacing.

## POSIX Message Queues (4.4b)

Named message queues with priority ordering:

```c
#include <mqueue.h>
#include <fcntl.h>

// Sender:
mqd_t mq = mq_open("/myqueue", O_CREAT | O_WRONLY, 0666, NULL);
mq_send(mq, "message", 7, 0);  // priority 0
mq_close(mq);

// Receiver:
mqd_t mq = mq_open("/myqueue", O_RDONLY);
char buf[8192];
unsigned prio;
ssize_t n = mq_receive(mq, buf, sizeof(buf), &prio);
buf[n] = '\0';
printf("received: %s (prio %u)\n", buf, prio);
mq_close(mq);
mq_unlink("/myqueue");
```

Link with `-lrt`. Messages are kernel-buffered, preserved across process restarts (until unlinked). Higher priority messages are received first.

## mmap for Parent-Child Shared Memory (4.5)

After `fork`, parent and child can share memory via `MAP_SHARED | MAP_ANONYMOUS`:

```c
#include <sys/mman.h>
#include <sys/wait.h>
#include <unistd.h>
#include <stdio.h>

int main(void) {
    // Create shared anonymous mapping BEFORE fork
    int *shared = mmap(NULL, sizeof(int),
                       PROT_READ | PROT_WRITE,
                       MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    *shared = 0;

    pid_t pid = fork();
    if (pid == 0) {
        *shared = 42;  // child writes
        _exit(0);
    }
    waitpid(pid, NULL, 0);
    printf("parent reads: %d\n", *shared);  // 42
    munmap(shared, sizeof(int));
}
```

Without `MAP_SHARED`, the child's `mmap` region is copy-on-write and changes are invisible to the parent. `MAP_ANONYMOUS` means no backing file --- memory is zero-initialized.

## Implementing a Daemon (4.6)

A daemon is a background process with no controlling terminal. The classic recipe:

```c
#include <unistd.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <stdlib.h>
#include <stdio.h>

void daemonize(void) {
    // 1. Fork and let parent exit
    pid_t pid = fork();
    if (pid < 0) _exit(1);
    if (pid > 0) _exit(0);  // parent exits

    // 2. Create new session (detach from terminal)
    if (setsid() < 0) _exit(1);

    // 3. Fork again (prevent reacquiring a terminal)
    pid = fork();
    if (pid < 0) _exit(1);
    if (pid > 0) _exit(0);

    // 4. Set working directory
    chdir("/");

    // 5. Reset file creation mask
    umask(0);

    // 6. Close stdin/stdout/stderr, redirect to /dev/null
    close(0); close(1); close(2);
    open("/dev/null", O_RDONLY);  // fd 0
    open("/dev/null", O_WRONLY);  // fd 1
    open("/dev/null", O_WRONLY);  // fd 2
}

int main(void) {
    daemonize();
    // Now running as a daemon
    FILE *log = fopen("/tmp/daemon.log", "a");
    fprintf(log, "daemon started, pid=%d\n", getpid());
    fflush(log);
    while (1) {
        sleep(10);
        fprintf(log, "heartbeat\n");
        fflush(log);
    }
}
```

Why double-fork: the first fork lets the parent exit (shell gets prompt back). `setsid()` creates a new session (no controlling terminal). The second fork ensures the process is not a session leader --- so it can never accidentally reacquire a terminal by opening `/dev/tty`.

Modern alternative: `systemd` can daemonize for you (`Type=simple` in the unit file). But understanding the manual process matters.

---

**You should now be able to:**

- [ ] Explain fork's copy-on-write semantics
- [ ] Implement the fork+exec pattern with proper fd redirection
- [ ] Explain why waitpid is necessary (zombie prevention)
- [ ] Compare clone flags: what CLONE_VM, CLONE_FILES, CLONE_THREAD do
- [ ] Set up a Unix domain socket server and client
- [ ] Create and use a named pipe (FIFO)
- [ ] Share memory between processes with POSIX shm_open or MAP_SHARED
- [ ] Write a daemon following the double-fork recipe
