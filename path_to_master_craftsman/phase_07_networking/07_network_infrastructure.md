# Network Infrastructure Devices

Four devices form the physical backbone of networks. Each operates at a specific layer and makes forwarding decisions based on different information.

## Hubs (Layer 1)

A hub is a multi-port repeater. It operates at the physical layer. When a signal arrives on one port, the hub copies it to every other port. No intelligence, no addressing, no filtering.

```
Host A sends a frame  -->  Hub  -->  copies to ports B, C, D, E
```

Every device on the hub sees every frame. This creates a single **collision domain** --- if two hosts transmit simultaneously, the signals collide and both must retry (CSMA/CD).

Hubs are obsolete. You will never deploy one. But you need to understand them because: (1) they explain why switches were invented, and (2) a device in "hub mode" or a network tap behaves this way, which is useful for packet capture. If you put a NIC in promiscuous mode on a hub, you see all traffic.

**Security implication:** On a hub, sniffing is trivial. Every host receives every frame.

## Switches (Layer 2)

A switch forwards frames based on **MAC addresses**. It operates at the data link layer.

**How it works:**

1. Switch maintains a **MAC address table** (CAM table): maps MAC addresses to ports
2. Frame arrives on port 3 with source MAC `aa:bb:cc:dd:ee:01`
3. Switch records: "`aa:bb:cc:dd:ee:01` is on port 3"
4. Switch looks up destination MAC in the table
5. If found: forward frame to that specific port only (**unicast**)
6. If not found: flood to all ports except the source (**unknown unicast flood**)
7. Broadcast frames (`ff:ff:ff:ff:ff:ff`) always flood to all ports

This creates separate **collision domains** per port (each port is its own segment) but a single **broadcast domain** (all ports receive broadcasts).

```
Host A (port 1) sends to Host C (port 3):
  Switch looks up Host C's MAC -> found on port 3 -> sends only to port 3
  Host B (port 2) and Host D (port 4) see nothing.
```

Switches are the foundation of modern LANs. Every Ethernet network uses them.

**VLANs** (Virtual LANs, IEEE 802.1Q): A switch can partition its ports into separate broadcast domains. Ports in VLAN 10 can't communicate with ports in VLAN 20 without a router. This provides segmentation without separate physical hardware. VLAN tags are a 4-byte header inserted into the Ethernet frame.

**Security implication:** Unlike hubs, you can't passively sniff traffic on a switched network (traffic goes only to the correct port). Attacks like MAC flooding overflow the CAM table, forcing the switch into hub-like flooding behavior. ARP spoofing redirects traffic at Layer 2. Port mirroring (SPAN) is the legitimate way to capture traffic on a switch.

## Routers (Layer 3)

A router forwards packets based on **IP addresses**. It operates at the network layer. Routers connect different networks (subnets, VLANs, the Internet).

**How it works:**

1. Packet arrives with destination IP `10.20.30.40`
2. Router consults its **routing table** --- a list of network prefixes and next hops
3. Finds the **longest prefix match** (most specific route wins)
4. Decrements TTL (drops packet if TTL reaches 0, sends ICMP Time Exceeded)
5. Rewrites the Layer 2 header (new source MAC = router's outgoing interface, new destination MAC = next hop's MAC via ARP)
6. Forwards out the correct interface

Routing table entries come from:
- **Directly connected** networks (auto-generated from interface configuration)
- **Static routes** (manually configured)
- **Dynamic routing protocols** (OSPF, BGP, RIP --- routers exchange reachability information)

```
Routing table example:
Destination       Next Hop        Interface
10.0.0.0/8        10.0.0.1        eth0      (directly connected)
192.168.0.0/16    10.0.0.254      eth0      (static route)
0.0.0.0/0         203.0.113.1     eth1      (default route / gateway)
```

The **default route** (`0.0.0.0/0`) matches everything. It's the "if nothing else matches, send it here" entry. This is your Internet gateway.

**NAT** (Network Address Translation): Most home routers translate private IPs (192.168.x.x) to a single public IP. The router maintains a translation table mapping (internal_ip:port) to (external_ip:port). This is why 4 billion IPv4 addresses serve billions of devices.

Each router interface is a separate broadcast domain. Broadcasts do not cross routers. This is fundamental: routers are broadcast boundaries.

## Firewalls (Layer 3-7)

A firewall filters packets based on rules. It decides: allow, deny, or drop.

**Packet filter** (Layer 3-4): Examines IP headers and TCP/UDP port numbers. Stateless rules:
```
ALLOW TCP from any to 10.0.0.5 port 443   (allow HTTPS to web server)
ALLOW TCP from any to 10.0.0.5 port 22    (allow SSH)
DENY  all  from any to 10.0.0.5           (deny everything else)
```
Rules are evaluated top-to-bottom, first match wins. Order matters.

**Stateful firewall** (Layer 3-4): Tracks connection state. "Allow established connections" means: if an internal host initiated a TCP connection outbound, allow the response packets back in without an explicit rule. Tracks the TCP state machine (SYN, SYN-ACK, ESTABLISHED, FIN).

**Application firewall** (Layer 7): Inspects payload content. Can block specific HTTP methods, detect SQL injection attempts, filter URLs. Also called deep packet inspection (DPI). Much more expensive computationally.

**Where firewalls sit:**
- **Network perimeter**: between internal network and Internet
- **Between segments**: between VLAN 10 (users) and VLAN 20 (servers)
- **Host-based**: `iptables`/`nftables` (Linux), `pf` (macOS/BSD), Windows Firewall

Linux `iptables` example:
```
iptables -A INPUT -p tcp --dport 22 -j ACCEPT     # Allow SSH
iptables -A INPUT -p tcp --dport 443 -j ACCEPT    # Allow HTTPS
iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
iptables -A INPUT -j DROP                          # Drop everything else
```

## How They All Fit Together

A typical network path:

```
[Laptop] --wifi--> [Switch] --ethernet--> [Router/Firewall] --WAN--> [Internet]
```

1. Laptop sends frame to switch (MAC-addressed to the gateway)
2. Switch forwards frame to the router's port (MAC table lookup)
3. Router examines IP destination, consults routing table, may NAT
4. Firewall rules are checked (often router and firewall are one device)
5. If allowed, packet is forwarded to the next hop toward the destination
6. At each hop: new Layer 2 header, same Layer 3 addresses, TTL decremented

The layers compose. Switches handle local delivery. Routers handle inter-network forwarding. Firewalls enforce policy. Each device reads only the headers it needs and forwards the rest.
