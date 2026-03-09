# Common Protocols

Every protocol here solves one specific problem. Know the problem first, then the protocol makes sense.

## ARP: Address Resolution Protocol (RFC 826)

**Problem:** You have an IP address. You need the MAC address to build a Layer 2 frame.

**How it works:**
1. Host broadcasts: "Who has 192.168.1.1? Tell 192.168.1.100" (ARP Request)
2. The owner replies: "192.168.1.1 is at aa:bb:cc:dd:ee:ff" (ARP Reply)
3. Requester caches the mapping in its ARP table

ARP is Layer 2. It has no authentication --- anyone can reply. ARP spoofing/poisoning sends fake replies to redirect traffic (man-in-the-middle). This is why ARP only works and only matters on the local segment.

```
View ARP cache: arp -a
```

ARP is IPv4-only. IPv6 uses Neighbor Discovery Protocol (NDP, ICMPv6) instead.

## ICMP: Internet Control Message Protocol (RFC 792)

**Problem:** Network devices need to report errors and status. IP itself has no error reporting.

ICMP rides inside IP packets (protocol number 1). Not a transport protocol --- a control channel.

Key message types:
```
Type 0  - Echo Reply (ping response)
Type 3  - Destination Unreachable (+ codes: network, host, port, frag needed)
Type 8  - Echo Request (ping)
Type 11 - Time Exceeded (TTL hit 0 --- used by traceroute)
```

`ping` sends ICMP Echo Request, measures round-trip time. `traceroute` sends packets with TTL=1, 2, 3... collecting Time Exceeded replies from each router.

ICMPv6 (RFC 4443) does the same for IPv6, plus replaces ARP with Neighbor Discovery.

## DNS: Domain Name System (RFC 1035)

**Problem:** Humans remember names, not numbers. Translate `example.com` to `93.184.216.34`.

DNS is a distributed hierarchical database. Query flow:

```
1. Application calls getaddrinfo("example.com")
2. OS checks /etc/hosts, then local DNS cache
3. Sends UDP query to configured resolver (port 53)
4. Resolver walks the hierarchy if not cached:
   Root (.)  -> "Ask .com nameserver"
   .com NS   -> "Ask example.com nameserver"
   example.com NS -> "93.184.216.34" (A record)
5. Resolver caches result (TTL-bounded), returns to client
```

Record types:
```
A      - IPv4 address
AAAA   - IPv6 address
CNAME  - Alias to another name
MX     - Mail exchange server
NS     - Nameserver for a zone
TXT    - Arbitrary text (SPF, DKIM, domain verification)
PTR    - Reverse lookup (IP -> name)
SOA    - Zone authority (serial number, refresh intervals)
```

DNS uses **UDP port 53** for queries under 512 bytes, **TCP port 53** for zone transfers and large responses. DNSSEC adds cryptographic signatures to prevent spoofing. DNS-over-HTTPS (DoH) and DNS-over-TLS (DoT) encrypt queries.

DNS is the first thing that happens when you connect to anything by name. Poisoning DNS redirects all traffic. It is the single most critical lookup infrastructure on the Internet.

## DHCP: Dynamic Host Configuration Protocol (RFC 2131)

**Problem:** Devices need an IP address, subnet mask, gateway, and DNS server. Configuring manually doesn't scale.

DHCP automates it. Four-step process (DORA):

```
1. Discover - Client broadcasts "I need an IP" (UDP 68 -> 255.255.255.255:67)
2. Offer    - Server offers an IP and lease parameters
3. Request  - Client accepts: "I'll take 192.168.1.50"
4. Ack      - Server confirms the lease
```

The client has no IP yet, so it uses 0.0.0.0 as source and broadcasts. DHCP provides: IP address, subnet mask, default gateway, DNS servers, lease duration.

Ports: **server 67**, **client 68** (both UDP). DHCPv6 uses ports 546/547.

## HTTP/HTTPS (RFC 7230-7235, RFC 2818)

**Problem:** Transfer hypertext (and everything else) between client and server.

HTTP is a request-response protocol over **TCP port 80**. HTTPS is HTTP over TLS on **TCP port 443**.

```
Request:
  GET /index.html HTTP/1.1
  Host: example.com
  \r\n

Response:
  HTTP/1.1 200 OK
  Content-Type: text/html
  Content-Length: 1234
  \r\n
  <html>...
```

Methods: GET (retrieve), POST (submit), PUT (replace), DELETE (remove), HEAD (headers only).

HTTP/1.1: one request per TCP connection at a time (pipelining exists but is broken in practice).
HTTP/2: binary framing, multiplexed streams over single TCP connection.
HTTP/3: runs over QUIC (UDP-based), eliminates head-of-line blocking.

HTTPS wraps HTTP in TLS. The TLS handshake (asymmetric key exchange, certificate verification, symmetric key derivation) happens after TCP connects but before any HTTP data flows. Without TLS, everything --- headers, cookies, credentials --- is plaintext on the wire.

## SMTP: Simple Mail Transfer Protocol (RFC 5321)

**Problem:** Deliver email between servers.

SMTP is a text-based protocol over **TCP port 25** (server-to-server) or **TCP port 587** (client submission with auth).

```
Client: EHLO sender.com
Server: 250-mail.example.com Hello
Client: MAIL FROM:<alice@sender.com>
Server: 250 OK
Client: RCPT TO:<bob@example.com>
Server: 250 OK
Client: DATA
Server: 354 Start mail input
Client: Subject: Test
Client:
Client: Hello, Bob.
Client: .
Server: 250 OK: queued
Client: QUIT
```

SMTP only handles sending/relaying. Clients retrieve mail via IMAP (port 143/993) or POP3 (port 110/995). Modern SMTP uses STARTTLS to upgrade to encrypted transport.

## IPv4 Protocol (RFC 791)

IPv4 is the Layer 3 protocol that routes packets across the Internet. Every packet carries a 20-byte minimum header:

```
Key fields:
- Version (4)
- Header length (IHL, in 32-bit words)
- Total length (header + payload, max 65535 bytes)
- TTL: decremented each hop, packet discarded at 0
- Protocol: what's inside (6=TCP, 17=UDP, 1=ICMP)
- Source IP (32 bits)
- Destination IP (32 bits)
- Header checksum (recomputed each hop because TTL changes)
```

Fragmentation: if a packet exceeds the link's MTU (typically 1500 bytes for Ethernet), routers can fragment it. The Identification, Flags, and Fragment Offset fields handle reassembly. Fragmentation is avoided when possible (Path MTU Discovery, Don't Fragment flag).

## IPv6 Protocol (RFC 2460)

IPv6 fixes IPv4's limitations: larger address space, simplified header, no fragmentation by routers, mandatory IPsec support.

The header is fixed at 40 bytes:
```
- Version (6)
- Traffic Class (QoS)
- Flow Label (identify packet flows)
- Payload Length (excludes header)
- Next Header (like IPv4 Protocol field: 6=TCP, 17=UDP, 58=ICMPv6)
- Hop Limit (like TTL)
- Source Address (128 bits)
- Destination Address (128 bits)
```

No header checksum --- relies on link-layer and transport-layer checksums. No fragmentation by routers --- source must do Path MTU Discovery. Extension headers chain via Next Header field for options, routing, fragmentation.

## Port Numbers Reference

```
Port    Protocol    Transport    Purpose
20      FTP-Data    TCP          File transfer (data channel)
21      FTP         TCP          File transfer (control)
22      SSH         TCP          Secure shell
23      Telnet      TCP          Unencrypted remote shell
25      SMTP        TCP          Mail relay
53      DNS         UDP/TCP      Name resolution
67/68   DHCP        UDP          Address assignment
80      HTTP        TCP          Web
110     POP3        TCP          Mail retrieval
143     IMAP        TCP          Mail retrieval
443     HTTPS       TCP          Encrypted web
587     SMTP        TCP          Mail submission (with auth)
993     IMAPS       TCP          Encrypted IMAP
```

Ports 0-1023 are "well-known" (privileged on Unix --- require root to bind). 1024-49151 are "registered." 49152-65535 are "ephemeral" (OS assigns to outgoing connections).
