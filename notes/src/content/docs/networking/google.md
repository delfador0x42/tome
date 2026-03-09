---
title: "What Happens When You Search google.com"
description: The complete journey from keystroke to rendered page — every layer, every byte.
sidebar:
  order: 3
---

This is the integration test. If you can trace a single web request from the moment your finger presses a key to the moment pixels light up on your screen — through hardware, operating system, network stack, and application — you understand computers.

Every section of this site converges here.

## The keystroke

You press the `g` key on your keyboard.

**Hardware level**: The key press completes a circuit on the keyboard's matrix. The keyboard's microcontroller scans the matrix, detects the keypress, and generates a USB HID (Human Interface Device) report — a few bytes identifying which key was pressed. This travels over the USB bus as an electrical signal.

**OS level**: The USB host controller raises a hardware interrupt (IRQ). The CPU pauses whatever it was doing, saves its register state, and jumps to the interrupt handler in kernel space. The USB HID driver parses the report, translates the scancode to a character (`g`), and delivers a keyboard event to the window system. The window system routes it to the focused application — your browser. The browser's text input handler receives the character and appends it to the URL bar.

```
Finger → Key matrix → USB HID report → IRQ → Kernel USB driver
→ Window system event → Browser text input
```

You finish typing `google.com` and press Enter.

## The browser decides what to do

The browser parses `google.com`. No scheme specified, so it assumes `https://`. The browser now needs to make an HTTP request to `google.com` over TLS. But first, it needs an IP address.

## DNS resolution — turning a name into a number

**The problem**: The browser knows a name (`google.com`). The network routes by numbers (IP addresses). DNS translates names to numbers.

**Step 1 — Check caches**: The browser checks its own DNS cache. If not found, it asks the OS. The OS checks its resolver cache (`/etc/hosts`, then the system DNS cache). If still not found, it makes a real DNS query.

**Step 2 — The recursive resolver**: The OS sends a UDP packet to the configured DNS resolver (from DHCP — typically your ISP or `8.8.8.8`). The resolver is a middleman that does the hard work.

**Step 3 — The resolution chain**:

```
Your Machine → Recursive Resolver
                    ↓
              Root Nameserver (.)
              "Who handles .com?"
                    ↓
              TLD Nameserver (.com)
              "Who handles google.com?"
                    ↓
              Authoritative Nameserver (google.com)
              "google.com = 142.250.80.46"
                    ↓
              Recursive Resolver caches answer
                    ↓
              Your Machine receives IP
```

**Hardware level**: Each DNS query is a UDP datagram. Your machine constructs the packet:

```
Ethernet Frame:
┌────────────────────────────────────────────────────┐
│ Dst MAC: router │ Src MAC: yours │ Type: IPv4      │
├────────────────────────────────────────────────────┤
│ IPv4 Header:                                       │
│   Src IP: 192.168.1.100  Dst IP: 8.8.8.8          │
│   Protocol: UDP                                    │
├────────────────────────────────────────────────────┤
│ UDP Header:                                        │
│   Src Port: 54321  Dst Port: 53                    │
├────────────────────────────────────────────────────┤
│ DNS Query:                                         │
│   "What is the A record for google.com?"           │
└────────────────────────────────────────────────────┘
```

But wait — to send this, you need the router's MAC address.

## ARP — finding the gateway's hardware address

**The problem**: You know your router's IP (from DHCP: `192.168.1.1`). But Ethernet frames are addressed by MAC address, not IP. You need the router's MAC.

**Step 1**: Check ARP cache. If the router's MAC is cached, use it.

**Step 2**: If not cached, broadcast an ARP request:

```
Your Machine → Broadcast (ff:ff:ff:ff:ff:ff)
"Who has 192.168.1.1? Tell 192.168.1.100"

Router → Your Machine (unicast)
"192.168.1.1 is at aa:bb:cc:dd:ee:ff"
```

**Hardware level**: The ARP request is an Ethernet frame with destination `ff:ff:ff:ff:ff:ff`. Your NIC puts electrical signals on the wire (or radio waves for WiFi). The switch forwards the broadcast to all ports. The router's NIC recognizes its IP and responds with its MAC.

Now your ARP cache has the mapping. The DNS packet can be sent.

## Routing — getting the packet to Google's DNS

Your DNS query leaves your NIC, hits the switch, reaches the router.

**Your router**: Looks at the destination IP (`8.8.8.8`). Checks its routing table. `8.8.8.8` is not on the local subnet, so it forwards to the next hop — your ISP's router. The router decrements the TTL (Time To Live) and recalculates the IP header checksum. It performs NAT (Network Address Translation) — replaces your private IP (`192.168.1.100`) with your public IP.

**The internet**: The packet hops through multiple routers. Each router makes a forwarding decision based on its routing table (populated by protocols like BGP and OSPF). The packet might cross undersea cables, satellite links, or fiber optic lines. Each hop: decrement TTL, check routing table, forward to next hop.

```
Your PC → Your Router → ISP Router → ... → Google's Network → 8.8.8.8
```

**Hardware level**: At each hop, the Ethernet frame is stripped. The IP packet is wrapped in a new Ethernet frame with the next hop's MAC address. The IP header stays the same (except TTL and checksum). At the physical layer: electrical signals on copper, light pulses on fiber, radio waves on wireless.

The DNS response comes back the same way, in reverse. Your machine now knows: `google.com = 142.250.80.46`.

## TCP three-way handshake — establishing a reliable connection

HTTP runs over TCP. TCP guarantees reliable, ordered delivery. Before any data flows, both sides must agree to talk.

```
Your Machine                    Google (142.250.80.46:443)
     │                                      │
     │──── SYN (seq=1000) ─────────────────►│
     │                                      │
     │◄─── SYN-ACK (seq=5000, ack=1001) ───│
     │                                      │
     │──── ACK (seq=1001, ack=5001) ───────►│
     │                                      │
     Connection established.
```

**What's actually happening**:
- **SYN**: "I want to talk. My starting sequence number is 1000."
- **SYN-ACK**: "OK. My starting sequence number is 5000. I acknowledge your 1000."
- **ACK**: "I acknowledge your 5000. We're connected."

**Hardware level**: Each of these is a full IP packet with a TCP header. The SYN flag, ACK flag, and sequence numbers are fields in the TCP header (20 bytes minimum). The packet goes through the same routing path as the DNS query.

**OS level**: Your kernel's TCP stack manages this. The browser called `connect()`, which triggered the SYN. The kernel handles the SYN-ACK and sends the ACK. When the handshake completes, `connect()` returns to the browser — the socket is ready.

## TLS handshake — encrypting the connection

Port 443 = HTTPS = HTTP over TLS. Before any HTTP data, the TLS handshake negotiates encryption.

```
Client                              Server
  │                                    │
  │─── ClientHello ───────────────────►│
  │    (TLS version, cipher suites,    │
  │     random bytes)                  │
  │                                    │
  │◄── ServerHello ────────────────────│
  │    (chosen cipher, certificate,    │
  │     random bytes)                  │
  │                                    │
  │ [Verify certificate chain:         │
  │  Google's cert → signed by CA →    │
  │  CA trusted by your OS]            │
  │                                    │
  │─── Key Exchange ──────────────────►│
  │    (premaster secret, encrypted    │
  │     with server's public key)      │
  │                                    │
  │◄── Finished ───────────────────────│
  │                                    │
  │ Both derive session keys from      │
  │ random bytes + premaster secret    │
  │                                    │
  Encrypted tunnel established.
```

**What's actually happening**:
1. Your browser sends supported TLS versions and cipher suites
2. Google picks one and sends its certificate (which contains its public key)
3. Your browser verifies the certificate: is it signed by a Certificate Authority (CA) that your OS trusts? Is it expired? Is the domain correct?
4. Your browser generates a premaster secret, encrypts it with Google's public key (only Google can decrypt it with their private key)
5. Both sides derive symmetric session keys from the shared secret
6. All further communication is encrypted with AES (fast symmetric encryption)

:::note[Why two types of encryption?]
Asymmetric (RSA/ECDHE) is slow but lets strangers exchange a secret. Symmetric (AES) is fast but requires a shared secret. TLS uses asymmetric to exchange the symmetric key, then switches to symmetric for speed. The asymmetric crypto happens once; the symmetric crypto encrypts every byte of the session.
:::

**Hardware level**: The certificate is ~2-4 KB. The key exchange involves modular exponentiation (RSA) or elliptic curve math (ECDHE) — millions of CPU cycles. Modern CPUs have AES-NI instructions that accelerate the symmetric encryption in hardware — encrypting at near-memory-bandwidth speeds.

## HTTP request — asking for the page

Now the browser sends the actual request through the encrypted tunnel:

```http
GET / HTTP/2
Host: google.com
User-Agent: Mozilla/5.0 ...
Accept: text/html,application/xhtml+xml,...
Accept-Language: en-US,en;q=0.9
Accept-Encoding: gzip, br
Connection: keep-alive
```

**What's actually happening**: The browser asks for the root document (`/`) using HTTP/2. The headers tell the server: what the browser can accept (HTML, compressed formats), what language the user prefers, and what browser it is.

**OS level**: The browser calls `write()` on the TCP socket. The kernel's TCP stack segments the data if needed, adds TCP headers (with sequence numbers for reliability), wraps in IP headers, encrypts with TLS, wraps in Ethernet, and sends via the NIC driver.

**Network level**: The HTTP request is now encrypted bytes inside TCP segments inside IP packets inside Ethernet frames. Anyone intercepting the traffic sees only the destination IP and encrypted gibberish — they can't read the HTTP headers or content.

## HTTP response — Google answers

Google's server receives the request, processes it (checks your cookies, determines your locale, runs the search page logic), and sends back:

```http
HTTP/2 200 OK
Content-Type: text/html; charset=UTF-8
Content-Encoding: br
Content-Length: 54832
Set-Cookie: NID=...; expires=...; path=/; domain=.google.com; HttpOnly
```

Followed by the HTML body (compressed with Brotli).

**Server side**: Google's load balancer received your TCP connection and routed it to one of thousands of servers in the nearest data center. That server ran application code that generated the HTML. The response travels back through the same routing infrastructure.

## Rendering — turning bytes into pixels

The browser receives the HTML and begins rendering:

**Step 1 — Parse HTML → DOM tree**: The HTML parser tokenizes the byte stream into elements, building a tree (Document Object Model). When it encounters `<link>` tags (CSS) or `<script>` tags (JS), it may pause to fetch those resources (more TCP connections, more HTTP requests).

**Step 2 — Parse CSS → CSSOM**: CSS rules are parsed into a tree. Combined with the DOM to compute styles for every element.

**Step 3 — Layout**: The browser calculates the exact position and size of every element on the page. Box model, flexbox, grid — all computed here.

**Step 4 — Paint**: Convert layout to draw commands. Text is rasterized using the font engine (FreeType/CoreText). Images are decoded (JPEG/PNG/WebP decoders).

**Step 5 — Composite**: Layers are composited by the GPU. The browser sends draw commands to the GPU via Metal (macOS), Vulkan, or OpenGL.

**Hardware level**: The GPU rasterizes triangles and textures into a framebuffer — a region of video memory that maps to pixels on your screen. The display controller reads this framebuffer at 60Hz (or 120Hz) and sends signals to the display panel. On an LCD, each pixel is three subpixels (red, green, blue) controlled by thin-film transistors. The voltage applied to each subpixel determines how much light passes through the liquid crystal.

```
HTML bytes → DOM tree → Styled tree → Layout → Paint commands
→ GPU rasterization → Framebuffer → Display controller → LCD panel → Photons → Your eyes
```

## The complete stack

From bottom to top, every layer that participated:

```
┌─────────────────────────────────────────────────────────┐
│  YOUR EYES         Photons from LCD panel               │
├─────────────────────────────────────────────────────────┤
│  DISPLAY           LCD subpixels driven by TFTs         │
├─────────────────────────────────────────────────────────┤
│  GPU               Rasterize, composite, framebuffer    │
├─────────────────────────────────────────────────────────┤
│  BROWSER           Parse HTML/CSS/JS, layout, paint     │
├─────────────────────────────────────────────────────────┤
│  APPLICATION       HTTP/2 request and response          │
├─────────────────────────────────────────────────────────┤
│  ENCRYPTION        TLS 1.3 — AES-256-GCM               │
├─────────────────────────────────────────────────────────┤
│  TRANSPORT         TCP — reliable, ordered delivery     │
├─────────────────────────────────────────────────────────┤
│  NETWORK           IP — routing across the internet     │
├─────────────────────────────────────────────────────────┤
│  LINK              Ethernet/WiFi — local delivery       │
├─────────────────────────────────────────────────────────┤
│  PHYSICAL          Electrons, photons, radio waves      │
├─────────────────────────────────────────────────────────┤
│  HARDWARE          Transistors, gates, ALU, registers   │
└─────────────────────────────────────────────────────────┘
```

## Time budget

All of this happens in about 200-500 milliseconds:

| Phase | Time |
|-------|------|
| Keystroke to browser | ~1ms |
| DNS resolution (cached) | ~1ms |
| DNS resolution (uncached) | ~20-100ms |
| TCP handshake | ~10-30ms (1 RTT) |
| TLS handshake | ~20-60ms (1-2 RTTs) |
| HTTP request + response | ~30-100ms |
| HTML parsing | ~5-20ms |
| CSS/JS fetch + parse | ~50-200ms |
| Layout + paint | ~10-50ms |
| GPU composite | ~1-5ms |

:::danger[The real insight]
Every millisecond in this table represents millions of CPU cycles. Your CPU runs at ~3 GHz — that's 3 billion cycles per second, 3 million cycles per millisecond. A "30ms TCP handshake" is 90 million cycles. Most of that time is waiting — waiting for electrons to travel through copper, photons through fiber, radio waves through air. The speed of light is the bottleneck, not the CPU. This is why CDNs (Content Delivery Networks) exist: put the server closer to the user to reduce the physical distance packets must travel.
:::

## What you need to understand this fully

Every section of this site feeds into this page:

- **[Hardware](/foundations/hardware/)** — transistors, gates, CPU, how instructions execute
- **[Memory Layout](/foundations/memory-layout/)** — where the browser's code and data live in RAM
- **[Virtual Memory](/systems/memory/)** — how the OS isolates the browser from other processes
- **[Processes](/systems/processes/)** — how the OS manages the browser as a running program
- **[OS Concepts](/os/overview/)** — system calls, kernel vs user mode, scheduling
- **[C Programming](/c/fundamentals/)** — the language most of this stack is written in
- **[Networking](/networking/how-it-works/)** — every protocol in the network stack
- **[Protocols](/networking/protocols/)** — DNS, DHCP, ARP, TCP, HTTP in detail
- **[Cryptography](/security/cryptography/)** — TLS, symmetric vs asymmetric crypto
- **[Cache Hierarchy](/performance/cache-hierarchy/)** — why memory access patterns matter for performance

If any layer in this description felt unclear, follow the link and go deeper. Then come back here. This page should become clearer each time you revisit it as your foundation grows.

:::tip[The Jade Tiger test]
The bandits heard the same words as the adepts. Only the adepts understood. If you read this page on day one, it's just a list of acronyms. If you read it after working through every section of this site, it's a complete mental model of how computers work. The difference isn't the content — it's you.
:::
