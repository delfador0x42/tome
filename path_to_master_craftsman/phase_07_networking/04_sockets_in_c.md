# Sockets in C

## The System Call Interface

The BSD socket API is a thin wrapper around kernel networking. Each call maps to a syscall. A socket is a file descriptor --- you can use `read()`/`write()` on it, pass it to `select()`/`poll()`, duplicate it with `dup2()`. Everything you know about file descriptors applies.

Required headers:
```c
#include <sys/socket.h>   /* socket, bind, listen, accept, connect */
#include <netinet/in.h>   /* sockaddr_in, sockaddr_in6, IPPROTO_TCP */
#include <arpa/inet.h>    /* inet_pton, inet_ntop, htons, htonl */
#include <netdb.h>        /* getaddrinfo, gethostname */
#include <unistd.h>       /* close, read, write */
#include <string.h>       /* memset, memcpy */
```

## socket(): Create an Endpoint

```c
int sockfd = socket(domain, type, protocol);
```

- `domain`: `AF_INET` (IPv4), `AF_INET6` (IPv6), `AF_UNIX` (local IPC)
- `type`: `SOCK_STREAM` (TCP), `SOCK_DGRAM` (UDP), `SOCK_RAW` (raw IP)
- `protocol`: usually 0 (auto-select). Or `IPPROTO_TCP`, `IPPROTO_UDP` explicitly.
- Returns: file descriptor on success, -1 on error (check `errno`)

```c
int tcp_sock = socket(AF_INET, SOCK_STREAM, 0);
int udp_sock = socket(AF_INET, SOCK_DGRAM, 0);
```

## Address Structures

The socket API predates `void *`. It uses a generic `struct sockaddr` that you cast to the specific type.

```c
/* Generic (14 bytes of address data --- casts to/from specific types) */
struct sockaddr {
    sa_family_t sa_family;   /* AF_INET, AF_INET6, AF_UNIX */
    char        sa_data[14];
};

/* IPv4 */
struct sockaddr_in {
    sa_family_t    sin_family;   /* AF_INET */
    in_port_t      sin_port;     /* Port number (network byte order!) */
    struct in_addr sin_addr;     /* IPv4 address (network byte order!) */
    /* padding to match sockaddr size */
};

/* IPv6 */
struct sockaddr_in6 {
    sa_family_t     sin6_family;   /* AF_INET6 */
    in_port_t       sin6_port;
    uint32_t        sin6_flowinfo;
    struct in6_addr sin6_addr;     /* 128-bit IPv6 address */
    uint32_t        sin6_scope_id;
};

/* Unix domain (local IPC) */
struct sockaddr_un {
    sa_family_t sun_family;   /* AF_UNIX */
    char        sun_path[108]; /* Filesystem path */
};

/* Large enough for any address type --- use for protocol-agnostic code */
struct sockaddr_storage {
    sa_family_t ss_family;
    /* ... padding to fit largest possible sockaddr ... */
};
```

**Always use `sockaddr_storage` when you don't know the address family at compile time** (e.g., code that handles both IPv4 and IPv6). Cast to `struct sockaddr *` when passing to socket functions.

## Endianness: Network Byte Order

Network protocols use big-endian (most significant byte first). x86/ARM are little-endian. You must convert multi-byte values (port numbers, IP addresses) before putting them on the wire.

```c
uint16_t htons(uint16_t hostshort);   /* Host to Network Short (16-bit) */
uint32_t htonl(uint32_t hostlong);    /* Host to Network Long (32-bit) */
uint16_t ntohs(uint16_t netshort);    /* Network to Host Short */
uint32_t ntohl(uint32_t netlong);     /* Network to Host Long */
```

Always use these. Even on big-endian machines, they compile to no-ops --- zero cost, maximum portability.

For IP addresses, use `inet_pton()` and `inet_ntop()` (presentation to numeric and back):

```c
struct sockaddr_in addr;
addr.sin_family = AF_INET;
addr.sin_port = htons(8080);
inet_pton(AF_INET, "192.168.1.1", &addr.sin_addr);

/* Reverse: numeric to string */
char str[INET_ADDRSTRLEN];
inet_ntop(AF_INET, &addr.sin_addr, str, sizeof(str));
```

## bind(): Assign Local Address

```c
int bind(int sockfd, const struct sockaddr *addr, socklen_t addrlen);
```

Binds a socket to a local IP and port. Servers must bind. Clients usually don't (the OS picks an ephemeral port).

```c
struct sockaddr_in addr;
memset(&addr, 0, sizeof(addr));
addr.sin_family = AF_INET;
addr.sin_addr.s_addr = htonl(INADDR_ANY);  /* Bind to all interfaces */
addr.sin_port = htons(8080);

bind(sockfd, (struct sockaddr *)&addr, sizeof(addr));
```

Common error: "Address already in use." The previous socket is in TIME_WAIT. Fix:

```c
int opt = 1;
setsockopt(sockfd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
```

## connect(): Initiate Connection

```c
int connect(int sockfd, const struct sockaddr *addr, socklen_t addrlen);
```

For TCP: initiates the three-way handshake. Blocks until connected or error.
For UDP: sets the default destination. Subsequent `send()` goes there.

## listen() and accept(): Server Side

```c
int listen(int sockfd, int backlog);
```

Marks the socket as passive. `backlog` is the maximum length of the pending connection queue. Typical value: 128 (or `SOMAXCONN`).

```c
int client_fd = accept(int sockfd, struct sockaddr *addr, socklen_t *addrlen);
```

Blocks until a client connects. Returns a **new** file descriptor for that specific client. The original socket continues listening. `addr` is filled with the client's address.

## send() and recv(): Connected Sockets

```c
ssize_t send(int sockfd, const void *buf, size_t len, int flags);
ssize_t recv(int sockfd, void *buf, size_t len, int flags);
```

- `send()` returns the number of bytes actually sent (may be less than `len` --- see file 06)
- `recv()` returns bytes received, 0 on clean close, -1 on error
- `flags`: usually 0. `MSG_DONTWAIT` for non-blocking, `MSG_PEEK` to peek without consuming

## sendto() and recvfrom(): UDP

```c
ssize_t sendto(int sockfd, const void *buf, size_t len, int flags,
               const struct sockaddr *dest_addr, socklen_t addrlen);

ssize_t recvfrom(int sockfd, void *buf, size_t len, int flags,
                 struct sockaddr *src_addr, socklen_t *addrlen);
```

UDP has no connection. Each `sendto()` specifies the destination. Each `recvfrom()` tells you who sent the data.

## setsockopt() and getsockopt()

```c
int setsockopt(int sockfd, int level, int optname, const void *optval, socklen_t optlen);
int getsockopt(int sockfd, int level, int optname, void *optval, socklen_t *optlen);
```

Essential options:
```c
/* Reuse address (avoid TIME_WAIT bind failures) */
int on = 1;
setsockopt(sockfd, SOL_SOCKET, SO_REUSEADDR, &on, sizeof(on));

/* Set receive timeout (5 seconds) */
struct timeval tv = {.tv_sec = 5, .tv_usec = 0};
setsockopt(sockfd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));

/* Get send buffer size */
int bufsize;
socklen_t len = sizeof(bufsize);
getsockopt(sockfd, SOL_SOCKET, SO_SNDBUF, &bufsize, &len);

/* Disable Nagle algorithm (send small packets immediately) */
int on = 1;
setsockopt(sockfd, IPPROTO_TCP, TCP_NODELAY, &on, sizeof(on));
```

## getaddrinfo(): Protocol-Agnostic Resolution

```c
int getaddrinfo(const char *host, const char *service,
                const struct addrinfo *hints, struct addrinfo **res);
void freeaddrinfo(struct addrinfo *res);
```

This is the modern way to resolve hostnames. Handles IPv4, IPv6, name resolution, and service lookup in one call. Returns a linked list of results.

```c
struct addrinfo hints, *res, *p;
memset(&hints, 0, sizeof(hints));
hints.ai_family = AF_UNSPEC;      /* IPv4 or IPv6 */
hints.ai_socktype = SOCK_STREAM;  /* TCP */

int status = getaddrinfo("example.com", "80", &hints, &res);
if (status != 0) {
    fprintf(stderr, "getaddrinfo: %s\n", gai_strerror(status));
    return 1;
}

/* Walk the results, try each until one connects */
for (p = res; p != NULL; p = p->ai_next) {
    int fd = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
    if (fd == -1) continue;
    if (connect(fd, p->ai_addr, p->ai_addrlen) == 0) break;
    close(fd);
}
freeaddrinfo(res);
```

## gethostname()

```c
int gethostname(char *name, size_t len);
```

Returns the local machine's hostname. Useful for identifying yourself in protocols.

```c
char hostname[256];
gethostname(hostname, sizeof(hostname));
```

## Complete TCP Server

```c
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

int main(void)
{
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd < 0) { perror("socket"); return 1; }

    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_addr.s_addr = htonl(INADDR_ANY),
        .sin_port = htons(9000)
    };

    if (bind(server_fd, (struct sockaddr *)&addr, sizeof(addr)) < 0) {
        perror("bind"); return 1;
    }
    if (listen(server_fd, 128) < 0) {
        perror("listen"); return 1;
    }

    printf("Listening on port 9000\n");

    for (;;) {
        struct sockaddr_in client_addr;
        socklen_t client_len = sizeof(client_addr);
        int client_fd = accept(server_fd,
                               (struct sockaddr *)&client_addr, &client_len);
        if (client_fd < 0) { perror("accept"); continue; }

        char client_ip[INET_ADDRSTRLEN];
        inet_ntop(AF_INET, &client_addr.sin_addr, client_ip, sizeof(client_ip));
        printf("Connection from %s:%d\n", client_ip, ntohs(client_addr.sin_port));

        char buf[4096];
        ssize_t n = recv(client_fd, buf, sizeof(buf) - 1, 0);
        if (n > 0) {
            buf[n] = '\0';
            printf("Received: %s\n", buf);
            send(client_fd, buf, n, 0);  /* Echo back */
        }
        close(client_fd);
    }
    close(server_fd);
    return 0;
}
```

## Complete TCP Client

```c
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netdb.h>

int main(void)
{
    struct addrinfo hints, *res;
    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;

    if (getaddrinfo("127.0.0.1", "9000", &hints, &res) != 0) {
        perror("getaddrinfo"); return 1;
    }

    int fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) { perror("socket"); return 1; }

    if (connect(fd, res->ai_addr, res->ai_addrlen) < 0) {
        perror("connect"); return 1;
    }
    freeaddrinfo(res);

    const char *msg = "Hello, server!";
    send(fd, msg, strlen(msg), 0);

    char buf[4096];
    ssize_t n = recv(fd, buf, sizeof(buf) - 1, 0);
    if (n > 0) {
        buf[n] = '\0';
        printf("Reply: %s\n", buf);
    }

    close(fd);
    return 0;
}
```

## Complete UDP Example

```c
/* UDP server: receives a datagram, echoes it back */
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>

int main(void)
{
    int fd = socket(AF_INET, SOCK_DGRAM, 0);

    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_addr.s_addr = htonl(INADDR_ANY),
        .sin_port = htons(9001)
    };
    bind(fd, (struct sockaddr *)&addr, sizeof(addr));

    printf("UDP listening on 9001\n");
    char buf[4096];
    for (;;) {
        struct sockaddr_in sender;
        socklen_t sender_len = sizeof(sender);
        ssize_t n = recvfrom(fd, buf, sizeof(buf), 0,
                             (struct sockaddr *)&sender, &sender_len);
        if (n > 0) {
            sendto(fd, buf, n, 0,
                   (struct sockaddr *)&sender, sender_len);
        }
    }
    close(fd);
    return 0;
}
```

```c
/* UDP client: sends a datagram, receives reply */
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>

int main(void)
{
    int fd = socket(AF_INET, SOCK_DGRAM, 0);

    struct sockaddr_in dest = {
        .sin_family = AF_INET,
        .sin_port = htons(9001)
    };
    inet_pton(AF_INET, "127.0.0.1", &dest.sin_addr);

    const char *msg = "Hello UDP";
    sendto(fd, msg, strlen(msg), 0,
           (struct sockaddr *)&dest, sizeof(dest));

    char buf[4096];
    ssize_t n = recv(fd, buf, sizeof(buf) - 1, 0);
    if (n > 0) {
        buf[n] = '\0';
        printf("Reply: %s\n", buf);
    }
    close(fd);
    return 0;
}
```

## IPv4/IPv6 Dual-Stack

Write code that works on both IPv4 and IPv6 without separate paths.

**Strategy:** Use `AF_INET6` socket with `IPV6_V6ONLY` disabled. An IPv6 socket can accept IPv4 connections via IPv4-mapped addresses (`::ffff:a.b.c.d`).

```c
int fd = socket(AF_INET6, SOCK_STREAM, 0);

/* Allow both IPv4 and IPv6 connections */
int off = 0;
setsockopt(fd, IPPROTO_IPV6, IPV6_V6ONLY, &off, sizeof(off));

struct sockaddr_in6 addr = {
    .sin6_family = AF_INET6,
    .sin6_port = htons(9000),
    .sin6_addr = in6addr_any   /* :: (binds to all v4 and v6 addresses) */
};
bind(fd, (struct sockaddr *)&addr, sizeof(addr));
listen(fd, 128);
```

**Better strategy:** Use `getaddrinfo()` with `AF_UNSPEC` and try each result. This is the right approach for clients:

```c
hints.ai_family = AF_UNSPEC;  /* Let the system decide IPv4 or IPv6 */
```

This is the protocol-agnostic pattern. All modern network code should use it. Hardcoding `AF_INET` is a mistake you'll pay for later.
