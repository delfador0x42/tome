# OSI Model, TCP/IP, and Network Fundamentals

## Why Models Exist

Networks move bytes between machines. That's it. But "move bytes" hides enormous complexity: electrical signaling, error correction, addressing, routing, session management, data formatting, application logic. Models decompose this into layers so each layer solves one problem and talks to its neighbors through defined interfaces.

## The OSI Model: 7 Layers

The Open Systems Interconnection model (ISO 7498) defines seven layers. Data descends the stack on the sender, each layer wrapping a header. It ascends on the receiver, each layer stripping its header.

```
Layer 7 - Application    : HTTP, DNS, SMTP, FTP. User-facing protocols.
Layer 6 - Presentation   : Encoding, encryption, compression (TLS handshake, ASN.1).
Layer 5 - Session        : Session establishment, teardown (RPC, NetBIOS).
Layer 4 - Transport      : End-to-end delivery. TCP (reliable) or UDP (fast).
Layer 3 - Network        : Routing across networks. IP addressing, ICMP.
Layer 2 - Data Link      : Hop-to-hop delivery. MAC addresses, Ethernet frames.
Layer 1 - Physical       : Bits on wire. Voltage levels, fiber optics, radio.
```

Each layer's unit of data has a name:
- L7-L5: data/message
- L4: segment (TCP) or datagram (UDP)
- L3: packet
- L2: frame
- L1: bits

**Encapsulation** is the key concept. An HTTP request becomes TCP segment payload, which becomes IP packet payload, which becomes Ethernet frame payload, which becomes bits on copper. Each layer only reads its own header.

## The TCP/IP Model: 4 Layers

The Internet predates OSI. The actual protocol stack has four layers:

```
TCP/IP Layer      OSI Equivalent     Protocols
─────────────     ──────────────     ─────────
Application       5, 6, 7           HTTP, DNS, SMTP, TLS
Transport         4                 TCP, UDP
Internet          3                 IPv4, IPv6, ICMP
Link              1, 2              Ethernet, Wi-Fi, ARP
```

OSI layers 5-7 collapse into one. Nobody implements Presentation and Session as separate layers in practice. The TCP/IP model matches reality. The OSI model is useful vocabulary.

## TCP vs UDP

Both sit at Layer 4. Both use port numbers (16-bit, 0-65535) to multiplex connections.

**TCP** (RFC 793): Connection-oriented, reliable, ordered.
- Three-way handshake: SYN -> SYN-ACK -> ACK
- Sequence numbers track every byte
- Retransmission on loss, flow control (sliding window), congestion control
- Overhead: 20-byte minimum header, connection state, acknowledgments
- Use for: anything that must arrive complete and ordered (HTTP, SSH, file transfer)

**UDP** (RFC 768): Connectionless, unreliable, unordered.
- No handshake. Send and forget.
- 8-byte header: source port, dest port, length, checksum
- No retransmission, no ordering, no flow control
- Use for: latency-sensitive data where loss is tolerable (DNS queries, game state, video streaming, VoIP)

The trade-off is simple: TCP guarantees delivery at the cost of latency. UDP minimizes latency at the cost of reliability. If your application needs reliability over UDP, you build it yourself (see QUIC, RFC 9000).

## The POSIX Socket API

The BSD socket API (originated in 4.2BSD, 1983) is the universal interface to network programming. Every OS implements it. It treats network connections as file descriptors.

Core concept: a **socket** is an endpoint for communication. You create one with `socket()`, configure it, then either connect to a remote endpoint (client) or bind to a local address and listen (server).

The API is covered in depth in files 04 (C) and 05 (Python). The key system calls:

```
socket()      - Create an endpoint. Returns a file descriptor.
bind()        - Assign a local address (IP + port) to the socket.
listen()      - Mark socket as passive (server). Accept incoming connections.
accept()      - Block until a client connects. Returns new fd for that client.
connect()     - Initiate connection to a remote address (client).
send()/recv() - Transfer data on a connected socket.
sendto()/recvfrom() - Transfer data on an unconnected (UDP) socket.
close()       - Destroy the socket.
```

Sockets work for TCP, UDP, Unix domain sockets (local IPC), and raw sockets (craft your own packets). The `socket()` call takes a domain (AF_INET, AF_INET6, AF_UNIX), type (SOCK_STREAM, SOCK_DGRAM, SOCK_RAW), and protocol.

## RFCs: How to Read Them

RFCs (Requests for Comments) are the specifications that define the Internet. They are the source of truth. If a blog post disagrees with the RFC, the blog post is wrong.

Key RFCs to know:
- RFC 791: IPv4
- RFC 793: TCP
- RFC 768: UDP
- RFC 2460: IPv6
- RFC 1035: DNS
- RFC 2616 / 7230-7235: HTTP/1.1
- RFC 826: ARP

How to read one:
1. Start with the Abstract and Introduction. They tell you what problem this solves.
2. Read Section 1-3 for the conceptual model.
3. The header format diagrams are essential. They show you the exact byte layout.
4. "MUST", "SHOULD", "MAY" have precise meanings (RFC 2119). "MUST" means non-negotiable. "SHOULD" means do it unless you have a good reason not to.
5. Skip the IANA considerations and references on first read.
6. ASCII art diagrams in RFCs are exact. A 32-bit-wide diagram shows the actual wire format:

```
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|          Source Port          |       Destination Port        |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                        Sequence Number                        |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

This is the TCP header. Each row is 32 bits (4 bytes). The bit positions across the top tell you exactly where each field starts and ends. This is not decoration --- it is the specification.

Find RFCs at `https://www.rfc-editor.org/` or `https://datatracker.ietf.org/`. Read the RFC, not a tutorial about the RFC.

## What Happens When You Type a URL

A concrete trace through the layers:

1. **Application**: Browser constructs HTTP GET request
2. **Transport**: TCP segments the data, assigns source port, destination port 80
3. **Network**: IP wraps in packet with source/dest IP addresses, determines next hop
4. **Link**: ARP resolves next-hop IP to MAC address, Ethernet frames the packet
5. **Physical**: Bits hit the wire

At the other end, reverse the process. Each layer strips its header, passes payload up. The web server's application layer sees the HTTP GET.

Every tool you will ever build for network operations manipulates data at one or more of these layers. Raw sockets let you craft packets from Layer 3 up. Libraries like libpcap let you capture at Layer 2. Understanding which layer you're operating at determines which headers you parse and which you ignore.
