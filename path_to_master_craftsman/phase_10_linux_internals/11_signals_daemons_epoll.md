# 11 -- Signals, Polling, and Event-Driven I/O

How the kernel interrupts your process, and how your process waits for multiple events efficiently.

## Signal Handlers vs Signal Actions (1.2a)

A **signal** is an asynchronous notification delivered to a process. The kernel interrupts the process's normal execution, saves its context, and runs a handler.

**signal()** (legacy): simple but non-portable.

```c
#include <signal.h>

void handler(int signum) {
    // Runs asynchronously when signal is delivered
    // Only async-signal-safe functions allowed (write, _exit, etc.)
    // NOT safe: printf, malloc, free, mutex operations
    const char msg[] = "caught signal\n";
    write(STDOUT_FILENO, msg, sizeof(msg) - 1);
}

signal(SIGINT, handler);    // Ctrl-C
signal(SIGTERM, handler);   // kill <pid>
signal(SIGINT, SIG_IGN);   // ignore
signal(SIGINT, SIG_DFL);   // restore default
```

**sigaction()** (modern): portable, more control.

```c
struct sigaction sa = {
    .sa_handler = handler,
    .sa_flags = SA_RESTART,  // restart interrupted syscalls
};
sigemptyset(&sa.sa_mask);      // no additional signals masked during handler
sigaddset(&sa.sa_mask, SIGTERM); // also block SIGTERM while handling

sigaction(SIGINT, &sa, NULL);   // install handler for SIGINT
```

Key differences: `sigaction` does not reset the handler after delivery (BSD semantics). `signal()` behavior varies by platform. Always use `sigaction`.

`SA_RESTART`: if the signal interrupts a blocking syscall (read, write, accept), the syscall automatically restarts instead of returning `EINTR`. Without this flag, you must retry manually.

## Signal Masks (1.2b)

Every thread has a signal mask: a bitmask of signals that are currently blocked. Blocked signals are queued (for standard signals, only one is queued) and delivered when unblocked.

```c
sigset_t mask;
sigemptyset(&mask);
sigaddset(&mask, SIGINT);
sigaddset(&mask, SIGTERM);

// Block SIGINT and SIGTERM for this thread
sigprocmask(SIG_BLOCK, &mask, NULL);
// ... critical section where we must not be interrupted ...
sigprocmask(SIG_UNBLOCK, &mask, NULL);  // unblock, pending signals deliver now

// In multithreaded programs, use pthread_sigmask instead:
pthread_sigmask(SIG_BLOCK, &mask, NULL);
```

## siginfo_t: Extended Signal Information (1.2c)

Use `SA_SIGINFO` flag to get detailed information about the signal:

```c
void handler(int signum, siginfo_t *info, void *ucontext) {
    // info->si_signo   signal number
    // info->si_code    how it was sent (SI_USER, SI_KERNEL, SI_QUEUE, etc.)
    // info->si_pid     sender's PID
    // info->si_uid     sender's UID
    // info->si_addr    faulting address (for SIGSEGV, SIGBUS)
    // info->si_value   value passed via sigqueue()

    // ucontext contains saved CPU registers (ucontext_t *)
    // Can inspect/modify: RIP, RSP, RAX, etc.
    // This is how debuggers implement breakpoints and how SIGSEGV handlers
    // can skip the faulting instruction.
}

struct sigaction sa = {
    .sa_sigaction = handler,       // note: sa_sigaction, not sa_handler
    .sa_flags = SA_SIGINFO,
};
sigemptyset(&sa.sa_mask);
sigaction(SIGSEGV, &sa, NULL);
```

For SIGSEGV, `si_addr` is the exact address that caused the fault. For SIGCHLD, `si_pid` and `si_status` identify the child. For `sigqueue()`, `si_value` carries an int or pointer.

## Masking and Unmasking Signals (1.3a-b)

```c
// Block all signals except SIGKILL and SIGSTOP (cannot be blocked)
sigset_t all;
sigfillset(&all);
sigprocmask(SIG_SETMASK, &all, NULL);

// Wait for specific signal atomically:
sigset_t wait_set;
sigemptyset(&wait_set);
sigaddset(&wait_set, SIGUSR1);

int sig;
sigwait(&wait_set, &sig);  // blocks until SIGUSR1 is pending
// No handler runs --- sigwait consumes the signal

// Or use signalfd for event-loop integration:
int sfd = signalfd(-1, &wait_set, SFD_NONBLOCK);
// sfd is a file descriptor --- readable when signals are pending
// Read struct signalfd_siginfo from it
```

`signalfd` converts signals into file descriptor events. This integrates signals into `epoll`-based event loops cleanly.

## Sending Signals with Extended Info (1.3c)

```c
#include <signal.h>

// Basic send:
kill(pid, SIGTERM);            // send to specific process
kill(-pgid, SIGTERM);          // send to process group
raise(SIGTERM);                // send to self

// Send with data:
union sigval val = { .sival_int = 42 };
sigqueue(pid, SIGUSR1, val);   // delivers si_value to handler
```

## poll and select (7.1)

Wait for events on multiple file descriptors.

**select** (legacy): limited to `FD_SETSIZE` (typically 1024) descriptors. O(n) per call --- kernel scans all fds.

```c
fd_set readfds;
FD_ZERO(&readfds);
FD_SET(sockfd, &readfds);
FD_SET(STDIN_FILENO, &readfds);

struct timeval tv = { .tv_sec = 5 };
int n = select(sockfd + 1, &readfds, NULL, NULL, &tv);
if (n > 0) {
    if (FD_ISSET(sockfd, &readfds))     // socket has data
    if (FD_ISSET(STDIN_FILENO, &readfds)) // stdin has data
}
```

**poll**: no fd limit, cleaner API. Still O(n) --- kernel walks the entire array.

```c
struct pollfd fds[2] = {
    { .fd = sockfd,       .events = POLLIN },
    { .fd = STDIN_FILENO, .events = POLLIN },
};

int n = poll(fds, 2, 5000);  // 5 second timeout
if (fds[0].revents & POLLIN)  // socket ready
if (fds[1].revents & POLLIN)  // stdin ready
if (fds[0].revents & POLLHUP) // socket hung up
```

Both select and poll are O(n) in the number of watched fds. With thousands of connections, this becomes the bottleneck.

## epoll: Scalable Event Notification (7.2)

`epoll` is O(1) for waiting (only returns ready fds). The kernel maintains a red-black tree of monitored fds internally.

```c
#include <sys/epoll.h>

// Create epoll instance
int epfd = epoll_create1(0);

// Add file descriptors to watch
struct epoll_event ev = {
    .events = EPOLLIN,     // interested in read events
    .data.fd = sockfd,     // user data returned with events
};
epoll_ctl(epfd, EPOLL_CTL_ADD, sockfd, &ev);

// Event loop
struct epoll_event events[64];
while (1) {
    int n = epoll_wait(epfd, events, 64, -1);  // -1 = block forever
    for (int i = 0; i < n; i++) {
        if (events[i].data.fd == listen_fd) {
            int client = accept(listen_fd, NULL, NULL);
            ev.events = EPOLLIN | EPOLLET;  // edge-triggered
            ev.data.fd = client;
            epoll_ctl(epfd, EPOLL_CTL_ADD, client, &ev);
        } else {
            handle_client(events[i].data.fd);
        }
    }
}
close(epfd);
```

**Level-triggered** (default): `epoll_wait` returns as long as the fd is ready. If you don't read all data, it fires again.

**Edge-triggered** (`EPOLLET`): `epoll_wait` returns only when the state *changes* (new data arrives). You must read until `EAGAIN` or you'll miss events. Higher performance, harder to use correctly.

## eventfd: Lightweight Signaling (7.2)

A simple counter-based fd for thread/process signaling. Lighter than pipes.

```c
#include <sys/eventfd.h>

int efd = eventfd(0, EFD_NONBLOCK);  // initial value 0

// Signal: write a uint64_t (adds to counter)
uint64_t val = 1;
write(efd, &val, sizeof(val));

// Wait: read returns accumulated count, resets to 0
uint64_t count;
read(efd, &count, sizeof(count));  // count = 1

// Add to epoll for event-loop integration:
struct epoll_event ev = { .events = EPOLLIN, .data.fd = efd };
epoll_ctl(epfd, EPOLL_CTL_ADD, efd, &ev);
```

Use case: wake up an epoll-blocked thread from another thread. Write to the eventfd, the epoll loop sees it as a read-ready event.

## Putting It Together: Signal-Safe Event Loop

```c
// Block signals, use signalfd + epoll
sigset_t mask;
sigemptyset(&mask);
sigaddset(&mask, SIGINT);
sigaddset(&mask, SIGCHLD);
sigprocmask(SIG_BLOCK, &mask, NULL);

int sfd = signalfd(-1, &mask, SFD_NONBLOCK);
int epfd = epoll_create1(0);

struct epoll_event ev;
ev.events = EPOLLIN;
ev.data.fd = sfd;
epoll_ctl(epfd, EPOLL_CTL_ADD, sfd, &ev);
// Add other fds (sockets, timerfds, etc.)

struct epoll_event events[16];
while (1) {
    int n = epoll_wait(epfd, events, 16, -1);
    for (int i = 0; i < n; i++) {
        if (events[i].data.fd == sfd) {
            struct signalfd_siginfo si;
            read(sfd, &si, sizeof(si));
            if (si.ssi_signo == SIGINT) break;
            if (si.ssi_signo == SIGCHLD) reap_children();
        }
        // handle other fds...
    }
}
```

No signal handlers. No async-signal-safety concerns. Signals become just another event in the epoll loop.

---

**You should now be able to:**

- [ ] Install signal handlers with sigaction and explain SA_RESTART and SA_SIGINFO
- [ ] Block and unblock signals with sigprocmask
- [ ] Extract signal metadata from siginfo_t (sender PID, faulting address)
- [ ] Explain why only async-signal-safe functions are allowed in handlers
- [ ] Use poll/select to wait on multiple file descriptors
- [ ] Build an epoll-based event loop and explain level vs edge triggering
- [ ] Use eventfd for lightweight thread/process signaling
- [ ] Integrate signals into an epoll loop via signalfd
