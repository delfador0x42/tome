---
title: Network Protocols
description: Every protocol that runs when you load a web page, explained mechanically.
sidebar:
  order: 2
---

A protocol is a set of rules two machines agree to follow so they can exchange data. Each protocol in this page solves exactly one problem. Understand the problem, and the protocol makes sense.

## DHCP — getting an address

The problem: your computer just connected to a network. It has no IP address. Without one, it cannot send or receive anything. How does it get an IP?

DHCP (Dynamic Host Configuration Protocol) solves this with a four-step process called **DORA**: Discover, Offer, Request, Acknowledge.

### The DORA process

```
Your Computer                           DHCP Server (usually your router)
(no IP yet)                             (192.168.1.1)
     │                                        │
     │── DISCOVER ───────────────────────────►│
     │   src MAC: de:ad:be:ef:00:01           │
     │   src IP:  0.0.0.0                     │  "I have no IP. Anyone
     │   dst MAC: ff:ff:ff:ff:ff:ff           │   out there with one
     │   dst IP:  255.255.255.255             │   for me?"
     │   (broadcast — everyone hears this)    │
     │                                        │
     │◄── OFFER ─────────────────────────────│
     │   src IP:  192.168.1.1                 │  "How about 192.168.1.42?
     │   dst IP:  192.168.1.42                │   Lease: 24 hours.
     │   offered: 192.168.1.42                │   Subnet: 255.255.255.0
     │   (unicast to your MAC)                │   Gateway: 192.168.1.1
     │                                        │   DNS: 8.8.8.8"
     │                                        │
     │── REQUEST ────────────────────────────►│
     │   src IP:  0.0.0.0                     │  "I accept 192.168.1.42"
     │   dst IP:  255.255.255.255             │
     │   (broadcast — so other DHCP servers   │
     │    know this client picked someone)    │
     │                                        │
     │◄── ACK ───────────────────────────────│
     │   "Confirmed. 192.168.1.42 is yours   │
     │    for 24 hours."                      │
     │                                        │
```

**Why is DISCOVER a broadcast?** Your computer has no IP address. It doesn't know who the DHCP server is or where it lives. The only option is to shout to everyone on the local network. The broadcast MAC `ff:ff:ff:ff:ff:ff` means every device on the LAN receives the frame.

**Why is REQUEST a broadcast?** Your computer still doesn't have a confirmed IP. More importantly, there might be multiple DHCP servers on the network. The broadcast tells all of them: "I'm accepting the offer from this specific server." The others withdraw their offers.

### What DHCP gives you

DHCP doesn't just assign an IP address. It configures your entire network stack:

| Parameter | Purpose |
|-----------|---------|
| IP address | Your identity on the network |
| Subnet mask | Defines local network boundary (e.g., 255.255.255.0) |
| Default gateway | Router IP — where packets go to leave your network |
| DNS servers | Where to resolve hostnames to IPs |
| Lease duration | How long the IP is yours |
| Domain name | Local domain (e.g., home.local) |
| Static routes | Optional routing table entries |

### Lease renewal

Your IP isn't permanent. It's leased. The renewal process prevents expiration:

```
Timeline of a 24-hour lease:
├───────────────────────────────────────────────────────┤
0h                  12h              21h               24h
│                    │                │                  │
│  normal use        │  RENEWING      │  REBINDING       │  EXPIRED
│                    │  (unicast to   │  (broadcast to   │  (back to
│                    │   original     │   ANY server)    │   DISCOVER)
│                    │   server)      │                  │
```

- **At 50% (T1)** — RENEWING: your computer unicasts a renewal request directly to the DHCP server that gave the lease. If the server responds, the lease is extended.
- **At 87.5% (T2)** — REBINDING: the original server didn't respond. Your computer broadcasts to any DHCP server on the network. Anyone can renew the lease.
- **At 100%** — EXPIRED: no one responded. Your computer loses its IP address and goes back to the DISCOVER phase. It has no IP until it completes DORA again.

:::note
This is why your IP address can change. If your lease expires and the DHCP server gives that address to someone else, you get a different one. Static IP assignments bypass this entire process — the address is configured manually and never expires.
:::

## DNS — finding the address

The problem: humans think in names (`google.com`). Computers route by numbers (`142.250.80.46`). Something must translate.

DNS (Domain Name System) is that translator. It's a distributed, hierarchical database of name-to-IP mappings.

### Resolution chain

When you ask "what is the IP of google.com?", the answer isn't stored in one place. DNS is a hierarchy:

```
                    ┌──────────────┐
                    │  Root (.)     │  13 root server clusters worldwide
                    │  "Ask .com"  │
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  TLD (.com)  │  knows all .com domains
                    │  "Ask Google"│
                    └──────┬───────┘
                           │
                    ┌──────▼────────────┐
                    │  Authoritative     │  Google's DNS server
                    │  "142.250.80.46"  │  the final answer
                    └───────────────────┘
```

Your computer doesn't walk this chain directly. It asks a **recursive resolver** (your configured DNS server, e.g., 8.8.8.8), and the resolver does the walking:

```
Your Computer          Recursive Resolver       Root      .com TLD     Google NS
     │                       │                    │           │            │
     │─ "google.com?" ──────►│                    │           │            │
     │                       │─ "google.com?" ───►│           │            │
     │                       │◄─ "ask .com" ─────│           │            │
     │                       │─ "google.com?" ───────────────►│            │
     │                       │◄─ "ask ns1.google" ───────────│            │
     │                       │─ "google.com?" ───────────────────────────►│
     │                       │◄─ "142.250.80.46" ───────────────────────│
     │◄─ "142.250.80.46" ──│                    │           │            │
     │                       │                    │           │            │
```

Every step is cached. The recursive resolver caches the final answer so it doesn't repeat the full chain for every query. Your operating system caches it too. Your browser caches it too. DNS is cached aggressively because the mapping changes rarely.

### DNS record types

| Type | Maps | Example |
|------|------|---------|
| A | name → IPv4 | google.com → 142.250.80.46 |
| AAAA | name → IPv6 | google.com → 2607:f8b0:4004:... |
| CNAME | name → name | www.google.com → google.com |
| MX | domain → mail server | google.com → mail.google.com |
| NS | domain → nameserver | google.com → ns1.google.com |
| TXT | domain → text | SPF records, domain verification |

:::tip
When DNS fails, nothing works. You can test if DNS is the problem by using an IP address directly: `curl http://142.250.80.46`. If that works but `curl http://google.com` doesn't, DNS is broken.
:::

## ARP — finding the hardware

The problem: IP addresses route across the internet. But on your local network, Ethernet frames are delivered by **MAC address** — a hardware address burned into your network interface card. You know the destination IP. You need the destination MAC.

ARP (Address Resolution Protocol) bridges this gap.

### How it works

```
Host A                              Everyone on the LAN
192.168.1.10                        (broadcast domain)
MAC: aa:aa:aa:aa:aa:aa
     │                                     │
     │── ARP Request ─────────────────────►│
     │   "Who has 192.168.1.1?             │  broadcast to ff:ff:ff:ff:ff:ff
     │    Tell aa:aa:aa:aa:aa:aa"          │  every device hears this
     │                                     │
     │◄── ARP Reply ──────────────────────│  only 192.168.1.1 responds
     │   "192.168.1.1 is at               │  unicast back to Host A
     │    bb:bb:bb:bb:bb:bb"              │
     │                                     │
```

Now Host A can fill in the Ethernet frame header:

```
┌──────────────────┬──────────────────┬──────┬─────────────────┐
│ dst MAC          │ src MAC          │ type │ payload (IP pkt) │
│ bb:bb:bb:bb:bb:bb│ aa:aa:aa:aa:aa:aa│ 0800 │ ...              │
└──────────────────┴──────────────────┴──────┴─────────────────┘
```

### Local vs remote destinations

Your computer uses the **subnet mask** to decide:

- **Same network** (e.g., 192.168.1.x talking to 192.168.1.y) — ARP for the target's MAC directly. Deliver the frame straight to them.
- **Different network** (e.g., 192.168.1.x talking to 142.250.80.46) — ARP for the **router's** MAC. Send the frame to the router. The router handles the rest.

```
Destination: 192.168.1.50 (same subnet)
→ ARP for 192.168.1.50's MAC
→ Send frame directly to that MAC

Destination: 142.250.80.46 (different subnet)
→ ARP for router (192.168.1.1)'s MAC
→ Send frame to router's MAC
→ Router forwards the IP packet onward
```

This is why you need a default gateway. Without it, your computer can only talk to machines on the same local network.

### ARP cache

ARP results are cached so your computer doesn't broadcast for every single packet:

| Type | Created by | Duration |
|------|-----------|----------|
| Dynamic | ARP protocol | ~60 seconds (Linux), ~2 minutes (macOS/Windows) |
| Static | Manual configuration | Permanent until removed |

```bash
# View your ARP cache
arp -a
# ? (192.168.1.1) at aa:bb:cc:dd:ee:ff on en0 [ethernet]
```

:::caution
ARP has no authentication. Any device on the LAN can claim to be any IP address. This is the basis of ARP spoofing attacks — an attacker sends fake ARP replies to redirect traffic through their machine. This only works within the local network (same broadcast domain).
:::

## TCP — reliable delivery

The problem: IP can deliver packets across the internet, but it makes no guarantees. Packets can arrive out of order, duplicated, or not at all. If you're loading a web page, you need every byte to arrive, in order.

TCP (Transmission Control Protocol) provides this guarantee.

### The three-way handshake

Before any data flows, both sides establish a connection:

```
Client                              Server
  │                                    │
  │── SYN ────────────────────────────►│
  │   seq=1000                         │  "I want to connect.
  │                                    │   My starting sequence
  │                                    │   number is 1000."
  │                                    │
  │◄── SYN-ACK ──────────────────────│
  │   seq=5000, ack=1001              │  "OK. My starting sequence
  │                                    │   number is 5000.
  │                                    │   I expect your next byte
  │                                    │   to be 1001."
  │                                    │
  │── ACK ────────────────────────────►│
  │   seq=1001, ack=5001              │  "Got it. I expect your
  │                                    │   next byte to be 5001.
  │                                    │   We're connected."
  │                                    │
```

**Why three steps?** Both sides need to agree on sequence numbers. SYN sends yours, SYN-ACK sends theirs and acknowledges yours, ACK acknowledges theirs. Two steps aren't enough — the server wouldn't know the client received its sequence number.

### How TCP guarantees delivery

Every byte is numbered. Every received segment is acknowledged:

```
Client                              Server
  │                                    │
  │── data (seq=1001, 500 bytes) ────►│
  │◄── ACK (ack=1501) ───────────────│  "Got bytes 1001-1500.
  │                                    │   Send 1501 next."
  │                                    │
  │── data (seq=1501, 500 bytes) ────►│
  │   (packet lost in transit!)        │
  │                                    │
  │   ... timeout, no ACK received ... │
  │                                    │
  │── data (seq=1501, 500 bytes) ────►│  retransmit
  │◄── ACK (ack=2001) ───────────────│  "Got it this time."
  │                                    │
```

If the sender doesn't receive an ACK within a timeout period, it retransmits. The receiver uses sequence numbers to reorder packets that arrive out of order and discard duplicates.

### TCP vs UDP

| | TCP | UDP |
|--|-----|-----|
| **Connection** | Three-way handshake required | No connection. Just send. |
| **Reliability** | Every byte acknowledged | Fire and forget |
| **Ordering** | Guaranteed in-order delivery | Packets may arrive in any order |
| **Speed** | Slower (overhead for reliability) | Faster (no overhead) |
| **Use case** | Web, email, file transfer | Video streaming, gaming, DNS queries |

:::note
DNS uses UDP for simple queries (fast, small, one-packet) but switches to TCP for zone transfers and responses larger than 512 bytes. The protocol matches the need.
:::

### Connection teardown

Closing is a four-step process (FIN/ACK from each side):

```
Client                              Server
  │── FIN ────────────────────────────►│  "I'm done sending"
  │◄── ACK ──────────────────────────│  "Acknowledged"
  │◄── FIN ──────────────────────────│  "I'm done sending too"
  │── ACK ────────────────────────────►│  "Acknowledged. Connection closed."
```

## HTTP — the application

The problem: you have a TCP connection to a server. Now what? You need a way to say "give me this page" or "here's some data." HTTP (HyperText Transfer Protocol) is that language.

### A real HTTP request

```
GET / HTTP/1.1
Host: example.com
User-Agent: curl/8.1.2
Accept: */*

```

Line by line:
- `GET /` — fetch the root page. GET is the verb, `/` is the path.
- `Host: example.com` — which site (a single server can host many).
- `User-Agent` — who's asking.
- `Accept` — what formats you'll accept.
- Empty line — signals end of headers, no body for GET requests.

### A real HTTP response

```
HTTP/1.1 200 OK
Content-Type: text/html; charset=UTF-8
Content-Length: 1256
Connection: keep-alive

<!doctype html>
<html>
<head><title>Example Domain</title></head>
<body>
<h1>Example Domain</h1>
<p>This domain is for illustrative examples.</p>
</body>
</html>
```

### HTTP methods

| Method | Purpose | Has body? |
|--------|---------|-----------|
| GET | Fetch a resource | No |
| POST | Send data (create) | Yes |
| PUT | Replace a resource | Yes |
| DELETE | Remove a resource | No |
| PATCH | Partial update | Yes |

### Status codes

The first digit tells you the category:

| Code | Meaning | Example |
|------|---------|---------|
| 2xx | Success | 200 OK, 201 Created |
| 3xx | Redirect | 301 Moved Permanently, 304 Not Modified |
| 4xx | Client error | 400 Bad Request, 403 Forbidden, 404 Not Found |
| 5xx | Server error | 500 Internal Server Error, 503 Service Unavailable |

:::tip
`curl -v` shows you the raw HTTP request and response, including all headers. This is the fastest way to debug HTTP issues. The `-v` flag is your best friend.
:::

## Subnetting — defining the boundary

The problem: your computer has a destination IP address. Is the destination on your local network (send directly via ARP) or on a remote network (send to the router)? The **subnet mask** answers this.

### How it works

Your IP: `192.168.1.42`. Your subnet mask: `255.255.255.0`.

The subnet mask is a bitmask. AND it with any IP address, and you get the network portion:

```
Your IP:        192.168.1.42    = 11000000.10101000.00000001.00101010
Subnet mask:    255.255.255.0   = 11111111.11111111.11111111.00000000
                                  ─────────────────────────  ────────
                                       network portion       host portion
AND result:     192.168.1.0     = the network address
```

To check if a destination is local:

```
Destination: 192.168.1.50
  192.168.1.50 AND 255.255.255.0 = 192.168.1.0    ← same network. ARP directly.

Destination: 142.250.80.46
  142.250.80.46 AND 255.255.255.0 = 142.250.80.0  ← different network. Send to router.
```

### CIDR notation

`/24` means the first 24 bits are the network portion. `192.168.1.0/24` is the same as subnet mask `255.255.255.0`. A `/24` network has 256 addresses (254 usable — .0 is network, .255 is broadcast).

Common masks:

| CIDR | Mask | Hosts | Use |
|------|------|-------|-----|
| /8 | 255.0.0.0 | ~16 million | Large organizations |
| /16 | 255.255.0.0 | ~65,000 | Medium networks |
| /24 | 255.255.255.0 | 254 | Home/small office |
| /32 | 255.255.255.255 | 1 | Single host |

## Sockets — the programming interface

The problem: you understand the protocols. Now how do you write code that uses them? BSD sockets are the answer — the standard API that every operating system provides for network communication.

### The socket lifecycle

```
SERVER                              CLIENT
  │                                    │
  socket()    ← create socket          │
  bind()      ← attach to port        socket()    ← create socket
  listen()    ← mark as accepting      │
  │                                    │
  accept() ──── blocks waiting ◄────── connect()   ← initiate TCP handshake
  │            connection              │
  │            established             │
  │                                    │
  read() ◄──────────────────────────── write()     ← client sends data
  write() ─────────────────────────►── read()      ← server responds
  │                                    │
  close()                              close()
```

### A TCP server in C

```c
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#include <string.h>

int main() {
    // 1. Create socket (IPv4, TCP)
    int server = socket(AF_INET, SOCK_STREAM, 0);

    // 2. Bind to port 8080
    struct sockaddr_in addr = {
        .sin_family = AF_INET,
        .sin_port = htons(8080),        // host-to-network byte order
        .sin_addr.s_addr = INADDR_ANY   // listen on all interfaces
    };
    bind(server, (struct sockaddr*)&addr, sizeof(addr));

    // 3. Listen (backlog of 5 pending connections)
    listen(server, 5);

    // 4. Accept one connection
    int client = accept(server, NULL, NULL);

    // 5. Read and respond
    char buf[1024];
    int n = read(client, buf, sizeof(buf));
    char *resp = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nOK";
    write(client, resp, strlen(resp));

    // 6. Close
    close(client);
    close(server);
    return 0;
}
```

```bash
# Compile and run
gcc -o server server.c && ./server

# In another terminal, test it
curl http://localhost:8080
# Output: OK
```

This is the bare minimum TCP server. Every web server — nginx, Apache, Node.js — uses this same socket interface underneath. The `socket()` → `bind()` → `listen()` → `accept()` → `read()`/`write()` → `close()` pattern is universal.

:::note
`SOCK_STREAM` means TCP (stream of bytes, reliable). `SOCK_DGRAM` means UDP (individual datagrams, unreliable). The socket type determines which transport protocol is used.
:::

## Experiment

Run these. Watch the protocols work in real time.

```bash
# Watch DHCP traffic (run this, then disconnect/reconnect WiFi)
sudo tcpdump -i any port 67 or port 68 -v

# Trace the full DNS resolution chain — root to authoritative
dig +trace google.com

# Query a specific DNS record type
dig MX google.com
dig AAAA google.com

# View your ARP cache
arp -a

# Watch TCP handshake packets (SYN, SYN-ACK, ACK)
sudo tcpdump -i any -c 20 'tcp[tcpflags] & (tcp-syn|tcp-ack) != 0' host google.com

# Make a raw HTTP request with netcat — see the protocol naked
echo -e "GET / HTTP/1.1\r\nHost: example.com\r\n\r\n" | nc example.com 80

# See all listening sockets on your machine
sudo lsof -i -P -n | head -30

# Build and test the C server above
# (save as server.c, compile with gcc, run, then curl localhost:8080)
```

:::caution
`tcpdump` and `lsof` require root. These tools show real network traffic — on a shared network, you may see other machines' broadcast traffic. This is normal and expected for protocols like ARP and DHCP that use broadcast.
:::

## Connections

- **[How the Internet Works](/networking/how-it-works/)** — the big picture that these protocols enable.
- **[Virtual Memory](/systems/memory/)** — socket buffers live in kernel memory. `read()` and `write()` on sockets are system calls that cross the user/kernel boundary.
- **[Processes](/systems/processes/)** — a server calling `accept()` blocks (or uses `select()`/`epoll()`). Understanding process scheduling helps you understand server architecture.
- **[Stack Overflow](/security/stack-overflow/)** — that `char buf[1024]` in the socket example? Read more data than 1024 bytes without bounds checking and you have a buffer overflow.
