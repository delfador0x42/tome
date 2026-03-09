---
title: How the Internet Works
description: The complete journey of a packet from your keyboard to a server and back.
sidebar:
  order: 1
---

You think the internet is some magical, incomprehensible thing. It is not. It is workstations, switches, routers, and servers. That's the entire inventory. No magic. No mystery. Just machines passing data to other machines.

Every protocol, every device, every standard that exists in networking solves one problem: **how to get information from point A to point B**.

## The core problem

You're in New York. Jimmy is in London. He has a cake recipe you want. His recipe is stored as bytes on his hard drive. You need those bytes on your screen.

Between your computer and Jimmy's: copper wires, fiber optic cables under the Atlantic Ocean, radio waves, and a lot of machines whose entire job is forwarding data one hop closer to the destination.

That's all networking is. Everything else is details.

## No magic

The internet is built from four things:

```
┌──────────────┐     ┌──────────┐     ┌──────────┐     ┌──────────────┐
│  Workstation  │────►│  Switch   │────►│  Router   │────►│    Server    │
│ (your laptop) │     │ (local    │     │ (long     │     │ (serves      │
│               │     │  traffic) │     │  distance)│     │  content)    │
└──────────────┘     └──────────┘     └──────────┘     └──────────────┘
```

- **Workstation** — your computer. Where you type google.com.
- **Switch** — directs traffic within a local network. Knows MAC addresses.
- **Router** — directs traffic between networks. Knows IP addresses. Your home router is one. There are thousands more between you and Google.
- **Server** — a computer that serves content. Google's servers are just computers in a building with good air conditioning.

"The cloud" is someone else's server. That's it.

:::note
When you hear about "internet infrastructure" — it's routers and switches, all the way down. Thousands of them, owned by dozens of companies, all agreeing to forward each other's packets. That agreement is what makes the internet work.
:::

## The OSI model

Data moves through layers. Each layer has one job. Each layer wraps the data from the layer above — this is called **encapsulation**. When data arrives at the destination, each layer peels off its wrapper and hands the payload up.

```
 #   Layer           Job                        Example
───────────────────────────────────────────────────────────
 7   Application     What your software speaks   HTTP, DNS, DHCP
 6   Presentation    Data formatting/encryption  TLS/SSL
 5   Session         Connection management       Session IDs
 4   Transport       Reliable vs fast delivery   TCP / UDP
 3   Network         Addressing across networks  IP
 2   Data Link       Local network delivery      Ethernet, WiFi
 1   Physical        Actual signal               Copper, fiber, radio
```

In practice, you'll think about four of these constantly:

- **Layer 7** — the protocol your app uses (HTTP, DNS)
- **Layer 4** — TCP (reliable) or UDP (fast)
- **Layer 3** — IP addressing and routing
- **Layer 2** — MAC addresses and local delivery

:::tip
When you debug a network problem, the OSI model tells you where to look. Can't resolve a name? Layer 7 (DNS). Connection refused? Layer 4 (TCP). No route to host? Layer 3 (IP). Link down? Layers 1-2 (physical/data link).
:::

### Encapsulation

When your browser sends an HTTP request, each layer wraps it:

```
Layer 7:  [HTTP GET /index.html]
Layer 4:  [TCP header | HTTP GET /index.html]
Layer 3:  [IP header  | TCP header | HTTP GET /index.html]
Layer 2:  [ETH header | IP header  | TCP header | HTTP GET /index.html | ETH trailer]
Layer 1:  01101001 01101110... (bits on the wire)
```

The receiving machine does this in reverse. The Ethernet header is stripped at Layer 2, IP header at Layer 3, TCP header at Layer 4, and the HTTP payload is delivered to the browser at Layer 7.

## The complete journey

You open your laptop. You type `google.com` into your browser. Here is everything that happens, in order.

### Step 1: Get an IP address (DHCP)

Your computer just connected to the network. It has no IP address. It can't talk to anyone without one.

Your computer broadcasts a DHCP Discover message to the entire local network: "Does anyone have an IP address for me?" The DHCP server (usually your router) responds with an offer. Your computer accepts. Now it has an IP address, a subnet mask, a default gateway, and DNS server addresses.

```
Your Computer                       Router (DHCP Server)
     │                                     │
     │──── DISCOVER (broadcast) ──────────►│
     │◄──── OFFER: 192.168.1.42 ──────────│
     │──── REQUEST: I'll take it ─────────►│
     │◄──── ACK: It's yours ──────────────│
     │                                     │
     You now have: IP 192.168.1.42
                   Gateway: 192.168.1.1
                   DNS: 8.8.8.8
```

### Step 2: Resolve the name (DNS)

You typed `google.com`. Your browser needs an IP address — computers route by numbers, not names.

Your computer asks its DNS server: "What is the IP address for google.com?" The DNS server either has it cached or asks other DNS servers up the chain. Eventually the answer comes back: `142.250.80.46`.

```
Your Computer              DNS Server (8.8.8.8)
     │                           │
     │── "google.com = ?" ──────►│
     │                           │──► root server ──► .com server ──► google's server
     │◄── "142.250.80.46" ──────│
     │                           │
```

### Step 3: Find the gateway (ARP)

Your computer knows Google's IP (`142.250.80.46`). That's not on your local network — the packet needs to go through your router first.

Your computer knows the router's IP (`192.168.1.1`) but not its MAC address. On a local network, frames are delivered by MAC address, not IP. ARP resolves this.

Your computer broadcasts: "Who has 192.168.1.1? Tell me your MAC address." The router responds with its MAC.

```
Your Computer                     Router (192.168.1.1)
     │                                  │
     │── "Who has 192.168.1.1?" ──────►│  (broadcast to everyone)
     │◄── "I do! MAC: aa:bb:cc:..." ──│  (unicast reply)
     │                                  │
```

Now your computer can put the router's MAC address in the Ethernet frame header and send the packet.

### Step 4: TCP handshake

Your browser needs a reliable connection to Google's server. TCP provides this with a three-way handshake.

```
Your Computer                    Google (142.250.80.46)
     │                                  │
     │──── SYN (seq=100) ─────────────►│  "I want to connect"
     │                                  │
     │◄─── SYN-ACK (seq=300,ack=101) ──│  "OK, I acknowledge"
     │                                  │
     │──── ACK (seq=101,ack=301) ─────►│  "Connection established"
     │                                  │
```

Both sides agree on sequence numbers. Every byte sent will be tracked and acknowledged. If a packet is lost, TCP retransmits it. Nothing gets dropped silently.

### Step 5: TLS handshake

The connection is established but not encrypted. Anyone between you and Google — your ISP, a router operator, someone on the same WiFi — could read your traffic in plain text.

TLS fixes this. Your browser and Google negotiate encryption:

```
Your Computer                    Google
     │                              │
     │──── ClientHello ────────────►│  supported ciphers, random bytes
     │◄─── ServerHello ────────────│  chosen cipher, certificate
     │                              │
     │  (verify certificate)        │
     │                              │
     │──── Key Exchange ──────────►│
     │◄─── Key Exchange ──────────│  both sides derive session key
     │                              │
     │══════ ENCRYPTED ════════════│  all traffic from here is encrypted
     │                              │
```

After this, every byte between you and Google is encrypted. Your ISP can see you're talking to Google, but not what you're saying.

### Step 6: HTTP request

Your browser sends an HTTP GET request through the encrypted tunnel:

```
GET / HTTP/1.1
Host: google.com
User-Agent: Mozilla/5.0 ...
Accept: text/html
```

This is just text. A verb (GET), a path (/), a protocol version, and headers. Nothing fancy.

### Step 7: HTTP response

Google's server processes the request and sends back:

```
HTTP/1.1 200 OK
Content-Type: text/html; charset=UTF-8
Content-Length: 14923

<!doctype html><html>... (the page) ...</html>
```

`200 OK` means success. The body contains the HTML for Google's homepage.

### Step 8: Render

Your browser parses the HTML. Finds `<link>` tags for CSS, `<script>` tags for JavaScript, `<img>` tags for images. Each one triggers another HTTP request through the same TCP connection (or a new one). The browser builds the DOM, applies styles, executes scripts, and paints pixels to your screen.

### The full sequence

```
Your Computer         Router         DNS          Google
     │                  │              │              │
     │── DHCP ─────────►│              │              │  get IP address
     │◄─ IP assigned ──│              │              │
     │                  │              │              │
     │── DNS query ────►│─────────────►│              │  resolve name
     │◄─ IP answer ────│◄────────────│              │
     │                  │              │              │
     │── ARP ──────────►│              │              │  find gateway MAC
     │◄─ MAC reply ────│              │              │
     │                  │              │              │
     │── SYN ──────────►│─────────────────────────────►│  TCP handshake
     │◄─ SYN-ACK ─────│◄────────────────────────────│
     │── ACK ──────────►│────────────────────────────►│
     │                  │              │              │
     │══ TLS handshake ═══════════════════════════════│  encryption
     │                  │              │              │
     │── GET / ────────►│────────────────────────────►│  HTTP request
     │◄─ 200 OK ──────│◄────────────────────────────│  HTTP response
     │                  │              │              │
     │  [render page]   │              │              │
```

Every single step is a separate protocol solving a separate problem. Remove any one and the whole thing breaks.

## Encryption

Without HTTPS, your traffic looks like this on the wire:

```
UNENCRYPTED (HTTP):
GET /login HTTP/1.1
Host: bank.com
Cookie: session=abc123

POST /transfer HTTP/1.1
Content-Type: application/json
{"from": "checking", "to": "savings", "amount": 5000}
```

Anyone between you and the server — your ISP, the coffee shop WiFi operator, any router in between — can read that. Your cookies, your passwords, your bank transfers. All plain text.

With HTTPS (HTTP over TLS):

```
ENCRYPTED (HTTPS):
17 03 03 00 45 8a 2d f4 51 c3 a0 2e 7b 9c 1f 3d
e8 72 b5 6a 0d 94 c7 38 4b a1 56 f0 83 d9 2c 5e
(indecipherable without the session key)
```

:::danger
Never send sensitive data over plain HTTP. Ever. No exceptions. If a site doesn't have HTTPS, do not enter credentials. The 'S' in HTTPS means the connection is encrypted end-to-end with TLS. Without it, assume everyone between you and the server is reading your traffic.
:::

## Why this matters

Every network problem maps to a layer. When you understand the layers, debugging becomes mechanical:

| Symptom | Layer | Protocol | Check |
|---------|-------|----------|-------|
| "Name not found" | 7 | DNS | `dig hostname` |
| "Certificate error" | 6 | TLS | certificate validity/chain |
| "Connection refused" | 4 | TCP | port open? firewall? |
| "No route to host" | 3 | IP | `traceroute`, routing table |
| "Network unreachable" | 2-3 | ETH/IP | link up? IP configured? |
| "No carrier" | 1 | Physical | cable plugged in? |

You don't guess. You isolate the layer, check the protocol, and fix the specific problem.

## Experiment

Run these commands. Watch the protocols in action.

```bash
# See your current network configuration
ifconfig            # macOS
# ip addr           # Linux

# Watch DNS resolution — see the full query and answer
dig google.com

# Alternative DNS tool
nslookup google.com

# Trace the route to Google — every router hop between you and them
traceroute google.com

# Watch a TCP handshake and HTTP exchange (verbose output)
curl -v https://google.com 2>&1 | head -40

# See the TCP SYN/ACK packets on the wire (requires root)
sudo tcpdump -i any -c 10 host google.com

# View your ARP cache — MAC addresses of local machines
arp -a

# View your routing table — where packets go
netstat -rn
```

:::caution
`tcpdump` requires root privileges (`sudo`). It captures actual packets on the wire. On a busy network, it produces a lot of output — use `-c` to limit the number of packets captured.
:::

## Connections

- **[Network Protocols](/networking/protocols/)** — deep dive into each protocol mentioned here: DHCP, DNS, ARP, TCP, HTTP.
- **[Virtual Memory](/systems/memory/)** — the OS kernel that manages all of this runs in virtual memory. Buffers, sockets, page caches — it's all memory.
- **[From Transistors to Programs](/foundations/hardware/)** — the bits on the wire are voltage levels. The NICs processing them are logic gates. It's the same stack all the way down.
