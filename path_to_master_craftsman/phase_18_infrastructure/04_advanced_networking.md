# Advanced Networking

## OSI and TCP/IP Layers with Protocols

You learned the models in Phase 7. Now the full protocol map at each layer.

```
Layer 7 - Application     HTTP, HTTPS, FTP, SMTP, DNS, SNMP, SSH, LDAP,
                           NFS, SMB/CIFS, MQTT, AMQP, gRPC
Layer 6 - Presentation    TLS/SSL, MIME, ASN.1, XDR, compression (gzip)
Layer 5 - Session          NetBIOS, RPC, SOCKS, PPTP, L2TP
Layer 4 - Transport        TCP, UDP, SCTP, QUIC, DCCP
Layer 3 - Network          IPv4, IPv6, ICMP, ICMPv6, IGMP, IPsec,
                           OSPF, BGP, RIP, EIGRP, IS-IS, GRE
Layer 2 - Data Link        Ethernet (802.3), Wi-Fi (802.11), PPP,
                           ARP, VLAN (802.1Q), STP, LLDP, MPLS
Layer 1 - Physical         Ethernet (baseband signaling), fiber optics,
                           DSL, Wi-Fi (radio), Bluetooth, USB
```

The TCP/IP model collapses this to four layers: Link, Internet, Transport, Application. In practice, you think in TCP/IP but debug in OSI. When troubleshooting, start at Layer 1 (is the cable plugged in?) and work up.

## Routing Protocols

Routing protocols distribute network reachability information so routers can build forwarding tables.

**OSPF (Open Shortest Path First).** Link-state protocol. Every router floods its link states to all routers in the area. Each router builds a complete topology map and runs Dijkstra's algorithm to compute shortest paths. Converges fast. Scales with area hierarchies. Uses IP protocol 89. The standard for enterprise interior routing.

**EIGRP (Enhanced Interior Gateway Routing Protocol).** Cisco proprietary (now partially open). Hybrid -- uses distance-vector with Diffusing Update Algorithm (DUAL). Maintains a topology table of all routes learned from neighbors, not just the best. Fast convergence because backup routes are pre-computed. Only sends updates when topology changes (no periodic full table floods).

**RIP (Routing Information Protocol).** Distance-vector. Each router shares its entire routing table with neighbors every 30 seconds. Metric is hop count (max 15). Slow convergence. Count-to-infinity problem (solved partially by split horizon, poison reverse, hold-down timers). Legacy. You'll see it in labs and old networks.

**IS-IS (Intermediate System to Intermediate System).** Link-state, like OSPF, but runs directly on Layer 2 (not IP). Used by large ISPs and carrier networks. More stable than OSPF for massive topologies because it doesn't depend on IP (changing IP addressing doesn't break routing).

**EGP (Exterior Gateway Protocol).** Obsolete predecessor to BGP. Historical interest only.

**BGP (Border Gateway Protocol).** The routing protocol of the Internet. Path-vector protocol. BGP doesn't find the shortest path -- it finds A path, respecting policy. Each Autonomous System (AS) announces its prefixes. BGP routers exchange these announcements and apply policy filters: "prefer routes through AS 1234," "never route through AS 5678." BGP convergence is intentionally slow (minutes) for stability. BGP misconfiguration can take down chunks of the Internet (Pakistan's YouTube block in 2008, Facebook's 2021 outage).

## DNS

**Role.** Translates human-readable names (example.com) to IP addresses (93.184.216.34). Without DNS, you'd memorize IP addresses. DNS is a distributed, hierarchical, eventually-consistent database.

**Structure.** Tree hierarchy: root (`.`) → TLD (`.com`, `.org`, `.net`) → domain (`example.com`) → subdomain (`www.example.com`). Each level is a zone, managed by authoritative nameservers for that zone.

**Nameservers.** Root nameservers (13 logical, hundreds of physical via anycast) → TLD nameservers (managed by registries like Verisign for .com) → authoritative nameservers (managed by domain owners, e.g., ns1.example.com) → recursive resolvers (what your machine talks to, e.g., 8.8.8.8, your ISP's resolver).

## DNS Operations

Resolution process: your stub resolver asks the recursive resolver. The recursive resolver walks the tree: ask root for `.com` nameserver, ask `.com` for `example.com` nameserver, ask `example.com` nameserver for the A record. Results are cached at each level (TTL controls cache duration).

Record types: A (IPv4), AAAA (IPv6), CNAME (alias), MX (mail), NS (nameserver), TXT (arbitrary text, used for SPF/DKIM/DMARC), SOA (zone metadata), PTR (reverse lookup), SRV (service discovery).

DNS security: DNSSEC signs records cryptographically, preventing spoofing. DNS over HTTPS (DoH) and DNS over TLS (DoT) encrypt queries, preventing eavesdropping. Cache poisoning: an attacker races to inject a fake response before the legitimate one arrives. Kaminsky attack exploited predictable transaction IDs. Modern resolvers use source port randomization and 0x20 encoding (random case in query names).

## Overlay Networks

Networks built on top of other networks.

**RON (Resilient Overlay Network).** Application-layer routing that monitors path quality and routes around failures faster than BGP converges. Nodes probe each other, detect failures in seconds, reroute through intermediate nodes. Research system from MIT, concepts used in CDNs.

**VPN (Virtual Private Network).** Encrypted tunnel over public network. IPsec VPN (site-to-site, transport/tunnel mode, IKE for key exchange), OpenVPN (TLS-based, runs in userspace), WireGuard (modern, minimal, kernel-space, ChaCha20+Poly1305). A VPN makes geographically separated networks appear as one.

**P2P (Peer-to-Peer).** No central server. Every node is both client and server. Structured (DHT-based: Chord, Kademlia -- deterministic key-to-node mapping) vs. unstructured (gossip-based: each node knows some peers, queries flood outward). BitTorrent uses both: a DHT for peer discovery, unstructured gossip for piece exchange.

**CDN (Content Delivery Network).** Cache content at edge nodes close to users. DNS-based routing directs users to the nearest edge. Anycast routing: the same IP address is announced from multiple locations; BGP routes to the closest one. Akamai, Cloudflare, AWS CloudFront.

**VoIP.** Voice as RTP packets over UDP. SIP for signaling (call setup/teardown). Jitter buffers smooth out variable packet delays. QoS (DSCP marking) prioritizes voice packets over data. Codec selection trades bandwidth for quality (G.711: uncompressed, 64 kbps; Opus: compressed, 6-510 kbps).

**SDN (Software-Defined Networking).** Separate the control plane (routing decisions) from the data plane (packet forwarding). A centralized controller programs forwarding rules into switches via OpenFlow or similar protocols. The switches become simple forwarding engines. Enables programmatic network control, rapid reconfiguration, and network-as-code.

## Nested Virtualization Networking

VMs inside VMs, each with their own virtual network. The outer hypervisor provides virtual switches. The inner hypervisor creates another layer of virtual switches. Traffic path: inner VM → inner vSwitch → inner host NIC (which is a virtual NIC on the outer VM) → outer vSwitch → physical NIC.

NAT stacking: each layer may NAT, making external-to-inner-VM connectivity complex. Use bridged networking or port forwarding chains. In cloud environments, this is how you run K8s inside a VM: pod network (overlay) → node network (VM network) → VPC network (cloud virtual network) → physical network.

## Queue Management

How routers and switches handle packet buffers when they fill up.

**DropTail (FIFO).** Default. When the queue is full, drop new arrivals. Simple but causes synchronized loss: many flows lose packets at the same time, all back off simultaneously, then all ramp up simultaneously (global synchronization). Wastes bandwidth.

**RED (Random Early Detection).** Start dropping packets randomly before the queue is full. When the average queue length exceeds a threshold, drop arriving packets with probability proportional to the queue length. This causes individual flows to back off at different times, preventing synchronization. Better throughput.

**ECN (Explicit Congestion Notification).** Instead of dropping, mark packets with a congestion flag (ECN bits in the IP header). The receiver echoes the congestion flag in TCP ACKs. The sender reduces its window. No packet loss, but requires end-to-end ECN support.

**Round-robin.** Service multiple queues in rotation. Each flow (or class of flow) gets its own queue. Fair sharing without one flow starving others. Weighted round-robin allocates proportional bandwidth.

**Priority queuing.** Strict priority: higher-priority queues are always serviced first. Lower-priority traffic starves if high-priority traffic is constant. Use for latency-sensitive traffic (voice, control plane) but with rate limits to prevent starvation.

## Enterprise Network Layouts

**VLAN separation.** Divide one physical switch into logical segments. Common design:

```
VLAN 10   Management     (admin access to infrastructure)
VLAN 20   Servers        (production application servers)
VLAN 30   User desktops  (employee workstations)
VLAN 40   Guest WiFi     (isolated, internet-only)
VLAN 50   DMZ            (public-facing servers)
VLAN 99   Native/unused  (trunk native VLAN, no traffic)
```

Inter-VLAN routing requires a Layer 3 device (router or L3 switch). Firewall rules between VLANs enforce segmentation policy. A compromised desktop in VLAN 30 shouldn't be able to reach servers in VLAN 20 except on specific allowed ports.

Access ports carry one VLAN. Trunk ports carry multiple VLANs (802.1Q tagged). VLAN hopping attacks: double-tagging exploits the native VLAN to jump across VLANs. Mitigation: set the native VLAN to an unused VLAN, explicitly tag all traffic.

## VPN and SSH Pivots for Cloud Access

**VPN to cloud.** AWS VPN Gateway, Azure VPN Gateway, or GCP Cloud VPN create IPsec tunnels from your network to the cloud VPC. Site-to-site VPNs make the cloud VPC an extension of your on-premises network. Client VPNs (OpenVPN, WireGuard) give individual users access.

**SSH pivots.** SSH tunneling provides ad-hoc encrypted access without VPN infrastructure.

```bash
# Local port forward: access cloud_db:5432 via bastion host
ssh -L 5432:cloud_db.internal:5432 user@bastion.example.com
# Now connect to localhost:5432, traffic goes through the tunnel

# Dynamic SOCKS proxy: route all traffic through bastion
ssh -D 1080 user@bastion.example.com
# Configure browser/tools to use SOCKS5 proxy at localhost:1080

# Remote port forward: expose local dev server to cloud
ssh -R 8080:localhost:3000 user@bastion.example.com
# Cloud machines connect to bastion:8080, reach your localhost:3000

# ProxyJump: chain through multiple bastions
ssh -J bastion1,bastion2 user@internal-host
```

In authorized penetration testing, SSH pivots extend access through compromised hosts into deeper network segments. The same techniques apply to legitimate administration through bastion/jump hosts.

## Exercises

1. Set up a recursive DNS resolver (unbound or bind9). Query the root servers manually with `dig +trace example.com`. Observe each step of the resolution chain.
2. Configure two VLANs on a managed switch (or virtual switch in GNS3/EVE-NG). Verify hosts on different VLANs cannot communicate without a router.
3. Set up an SSH local port forward to access a service behind a firewall. Then set up a dynamic SOCKS proxy and route browser traffic through it.
4. Capture traffic with Wireshark on a network with OSPF or BGP running. Examine the routing protocol packets. Identify hello packets, LSAs, or UPDATE messages.
