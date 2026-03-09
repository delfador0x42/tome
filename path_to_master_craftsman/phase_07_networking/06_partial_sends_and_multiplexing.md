# Partial Sends, Partial Receives, and I/O Multiplexing

## The Core Problem: TCP Is a Byte Stream

TCP gives you an ordered, reliable byte stream. Not messages. Not packets. A stream. This has two consequences that trip up every beginner:

1. **`send()` may not send everything.** The kernel's send buffer might be full. `send(fd, buf, 10000, 0)` might return 4096, meaning it accepted 4096 bytes. The other 5904 are your problem.

2. **`recv()` returns whatever is available.** You call `recv(fd, buf, 4096, 0)` and get 17 bytes. Or 4096. Or 1. There is no relationship between the sender's `send()` calls and the receiver's `recv()` calls. If the sender does `send("Hello")` then `send("World")`, the receiver might get `"HelloWorld"` in one `recv()`, or `"Hel"` and `"loWorld"` in two, or five single-byte reads.

UDP does not have this problem. Each `sendto()` produces exactly one datagram. Each `recvfrom()` receives exactly one datagram (or drops it). Datagrams have boundaries. TCP does not.

## Handling Partial Sends

Never assume `send()` transmitted everything. Always loop:

```c
/* Send exactly `len` bytes. Returns 0 on success, -1 on error. */
int send_all(int fd, const void *buf, size_t len)
{
    const char *p = buf;
    size_t remaining = len;

    while (remaining > 0) {
        ssize_t n = send(fd, p, remaining, 0);
        if (n < 0) {
            if (errno == EINTR) continue;   /* Interrupted, retry */
            return -1;                       /* Real error */
        }
        p += n;
        remaining -= n;
    }
    return 0;
}
```

This is not optional. On a busy system or large transfers, partial sends happen regularly. The kernel buffer fills, `send()` takes what it can, and returns less than you asked.

## Handling Partial Receives: Length Prefixing

Since TCP has no message boundaries, you must define your own framing protocol. The simplest and most common: **length-prefix every message**.

Wire format:
```
[4 bytes: message length (network byte order)][N bytes: message body]
```

Receive exactly `len` bytes:
```c
/* Receive exactly `len` bytes. Returns 0 on success, -1 on error. */
int recv_all(int fd, void *buf, size_t len)
{
    char *p = buf;
    size_t remaining = len;

    while (remaining > 0) {
        ssize_t n = recv(fd, p, remaining, 0);
        if (n < 0) {
            if (errno == EINTR) continue;
            return -1;
        }
        if (n == 0) return -1;  /* Peer closed connection */
        p += n;
        remaining -= n;
    }
    return 0;
}
```

Send a length-prefixed message:
```c
int send_message(int fd, const void *data, uint32_t len)
{
    uint32_t net_len = htonl(len);
    if (send_all(fd, &net_len, 4) < 0) return -1;
    if (send_all(fd, data, len) < 0) return -1;
    return 0;
}
```

Receive a length-prefixed message:
```c
/* Caller must free the returned buffer. */
char *recv_message(int fd, uint32_t *out_len)
{
    uint32_t net_len;
    if (recv_all(fd, &net_len, 4) < 0) return NULL;

    uint32_t len = ntohl(net_len);
    if (len > MAX_MSG_SIZE) return NULL;  /* Sanity check */

    char *buf = malloc(len);
    if (!buf) return NULL;
    if (recv_all(fd, buf, len) < 0) { free(buf); return NULL; }

    *out_len = len;
    return buf;
}
```

Other framing approaches: delimiter-based (HTTP uses `\r\n\r\n` to end headers), fixed-size messages (simple but inflexible), or self-describing formats (TLV: type-length-value).

## The Blocking Problem

The server in file 04 handles one client at a time. While blocked in `recv()` waiting for client A, client B can't connect. This doesn't scale.

Solutions, in order of complexity:
1. **Fork per client** --- simple but heavy (one process per connection)
2. **Thread per client** --- lighter but thread count explodes
3. **I/O multiplexing** --- one thread monitors many sockets. This is the right answer.

## select(): The Classic Multiplexer

```c
#include <sys/select.h>

int select(int nfds, fd_set *readfds, fd_set *writefds,
           fd_set *exceptfds, struct timeval *timeout);
```

`select()` watches multiple file descriptors and tells you which ones are ready for reading, writing, or have errors. You build sets of fds, call `select()`, then check which fds are set.

```c
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <sys/select.h>
#include <netinet/in.h>

int main(void)
{
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_addr.s_addr = htonl(INADDR_ANY),
        .sin_port = htons(9000)
    };
    bind(server_fd, (struct sockaddr *)&addr, sizeof(addr));
    listen(server_fd, 128);

    int clients[FD_SETSIZE];
    int num_clients = 0;

    for (;;) {
        fd_set readfds;
        FD_ZERO(&readfds);
        FD_SET(server_fd, &readfds);
        int maxfd = server_fd;

        for (int i = 0; i < num_clients; i++) {
            FD_SET(clients[i], &readfds);
            if (clients[i] > maxfd) maxfd = clients[i];
        }

        /* Block until at least one fd is ready */
        select(maxfd + 1, &readfds, NULL, NULL, NULL);

        /* New connection? */
        if (FD_ISSET(server_fd, &readfds)) {
            int client_fd = accept(server_fd, NULL, NULL);
            if (client_fd >= 0 && num_clients < FD_SETSIZE - 1) {
                clients[num_clients++] = client_fd;
            }
        }

        /* Data from existing clients? */
        for (int i = 0; i < num_clients; i++) {
            if (FD_ISSET(clients[i], &readfds)) {
                char buf[4096];
                ssize_t n = recv(clients[i], buf, sizeof(buf), 0);
                if (n <= 0) {
                    /* Client closed or error --- remove */
                    close(clients[i]);
                    clients[i] = clients[--num_clients];
                    i--;
                } else {
                    send(clients[i], buf, n, 0);  /* Echo */
                }
            }
        }
    }
    return 0;
}
```

**`select()` limitations:**
- `FD_SETSIZE` is typically 1024. Cannot monitor more than 1024 fds.
- O(n) scan of the fd_set on every call
- The fd_sets are destroyed by `select()` --- must rebuild every iteration

`select()` is portable (POSIX, Windows) and fine for small numbers of connections. For thousands of connections, use `poll()` or platform-specific APIs.

## poll(): No FD Limit

```c
#include <poll.h>

int poll(struct pollfd *fds, nfds_t nfds, int timeout_ms);

struct pollfd {
    int   fd;       /* File descriptor */
    short events;   /* Requested events: POLLIN, POLLOUT */
    short revents;  /* Returned events (set by kernel) */
};
```

`poll()` uses an array of `pollfd` structs instead of bitsets. No `FD_SETSIZE` limit. The array can be any size.

```c
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <poll.h>

#define MAX_FDS 4096

int main(void)
{
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_addr.s_addr = htonl(INADDR_ANY),
        .sin_port = htons(9000)
    };
    bind(server_fd, (struct sockaddr *)&addr, sizeof(addr));
    listen(server_fd, 128);

    struct pollfd fds[MAX_FDS];
    int nfds = 1;
    fds[0].fd = server_fd;
    fds[0].events = POLLIN;

    for (;;) {
        int ready = poll(fds, nfds, -1);  /* -1 = block forever */
        if (ready < 0) { perror("poll"); break; }

        /* Check server socket for new connections */
        if (fds[0].revents & POLLIN) {
            int client_fd = accept(server_fd, NULL, NULL);
            if (client_fd >= 0 && nfds < MAX_FDS) {
                fds[nfds].fd = client_fd;
                fds[nfds].events = POLLIN;
                fds[nfds].revents = 0;
                nfds++;
            }
        }

        /* Check client sockets for data */
        for (int i = 1; i < nfds; i++) {
            if (fds[i].revents & POLLIN) {
                char buf[4096];
                ssize_t n = recv(fds[i].fd, buf, sizeof(buf), 0);
                if (n <= 0) {
                    close(fds[i].fd);
                    fds[i] = fds[--nfds];
                    i--;
                } else {
                    send(fds[i].fd, buf, n, 0);
                }
            }
        }
    }
    return 0;
}
```

**`poll()` vs `select()`:**
- No fd limit (array-based, not bitmap)
- Array survives the call (revents cleared, events preserved)
- Still O(n) --- kernel scans the entire array

For production servers handling thousands of connections: Linux has `epoll`, macOS/BSD have `kqueue`, Windows has IOCP. These are O(1) for readiness notification. But `select()` and `poll()` are portable and the right starting point.

## When to Use What

- **1 connection**: blocking `send()`/`recv()` with send_all/recv_all loops
- **Handful of connections**: `select()` is simple and portable
- **Hundreds of connections**: `poll()` removes the fd limit
- **Thousands+**: `epoll`/`kqueue` (platform-specific, O(1))
- **Cross-platform library**: libuv, libevent (they abstract epoll/kqueue/IOCP)

The fundamentals don't change: partial sends need loops, TCP needs framing, multiplexing lets one thread serve many sockets. The only thing that changes is the notification mechanism.
