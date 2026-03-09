# Addressing and Routing

## Three Addressing Systems

Networks use three kinds of addresses, at three layers:

```
Layer 2 (Link)    : MAC address   - identifies a NIC on a local segment
Layer 3 (Network) : IP address    - identifies a host across the Internet
Layer 4 (Transport): Port number  - identifies a process on a host
```

A full connection is identified by the 5-tuple: (protocol, src_ip, src_port, dst_ip, dst_port).

## MAC Addresses (Layer 2)

A MAC (Media Access Control) address is 48 bits (6 bytes). Written as hex pairs separated by colons or dashes:

```
a4:83:e7:2f:01:bc
```

- First 3 bytes: OUI (Organizationally Unique Identifier) --- identifies the manufacturer
- Last 3 bytes: device-specific, assigned by the manufacturer
- `ff:ff:ff:ff:ff:ff` is the broadcast address (every device on the segment receives it)

MAC addresses are burned into the NIC at the factory. They operate only within a single network segment. A router strips the Layer 2 header and creates a new one for the next hop --- the MAC address changes at every hop, but the IP address stays the same end-to-end.

You can view yours: `ip link show` (Linux), `ifconfig` (macOS), `ipconfig /all` (Windows).

## IPv4 Addressing (Layer 3)

An IPv4 address is 32 bits. Written as four decimal octets (dotted-quad notation):

```
192.168.1.100

Binary: 11000000.10101000.00000001.01100100
Hex:    0xC0A80164
```

32 bits gives 2^32 = 4,294,967,296 possible addresses. We ran out. That's why IPv6 and NAT exist.

**Reserved ranges** you must know:
```
10.0.0.0/8        - Private (RFC 1918). Used inside organizations.
172.16.0.0/12     - Private (RFC 1918).
192.168.0.0/16    - Private (RFC 1918). Your home network.
127.0.0.0/8       - Loopback. 127.0.0.1 is "this machine."
0.0.0.0           - "Any" address. Bind to all interfaces.
255.255.255.255   - Broadcast to entire local network.
169.254.0.0/16    - Link-local. Auto-assigned when DHCP fails.
```

## IPv6 Addressing (Layer 3)

An IPv6 address is 128 bits. Written as eight groups of four hex digits, separated by colons:

```
2001:0db8:85a3:0000:0000:8a2e:0370:7334
```

Abbreviation rules:
1. Drop leading zeros in each group: `2001:db8:85a3:0:0:8a2e:370:7334`
2. Replace one consecutive run of all-zero groups with `::`: `2001:db8:85a3::8a2e:370:7334`
3. `::` can appear only once (otherwise ambiguous)

**Key addresses:**
```
::1              - Loopback (equivalent to 127.0.0.1)
::               - Unspecified (equivalent to 0.0.0.0)
fe80::/10        - Link-local. Auto-configured on every interface.
2000::/3         - Global unicast. Routable on the public Internet.
fc00::/7         - Unique local. Private equivalent (like 10.x.x.x).
ff00::/8         - Multicast.
```

128 bits gives 2^128 addresses --- roughly 3.4 x 10^38. Enough to give every atom on Earth's surface its own address. IPv6 eliminates NAT; every device gets a globally routable address.

In socket programming, IPv6 requires `AF_INET6` and `struct sockaddr_in6`. The address `::ffff:192.168.1.1` is an IPv4-mapped IPv6 address, used for dual-stack sockets.

## Subnetting and CIDR

A network is split into a **network portion** and a **host portion**. The subnet mask defines where the split is.

```
IP:          192.168.1.100
Mask:        255.255.255.0
Binary mask: 11111111.11111111.11111111.00000000
             ├── network (24 bits) ──┤├ host (8) ┤
```

**CIDR notation** appends the prefix length: `192.168.1.0/24` means "first 24 bits are the network."

To find the network address: AND the IP with the mask.
```
192.168.1.100  = 11000000.10101000.00000001.01100100
255.255.255.0  = 11111111.11111111.11111111.00000000
AND            = 11000000.10101000.00000001.00000000 = 192.168.1.0
```

**Host range** for /24: 192.168.1.1 through 192.168.1.254 (254 usable hosts).
- `.0` is the network address (identifies the subnet)
- `.255` is the broadcast address (all hosts on this subnet)

Common subnets:
```
/8   = 255.0.0.0       = 16,777,214 hosts
/16  = 255.255.0.0     = 65,534 hosts
/24  = 255.255.255.0   = 254 hosts
/25  = 255.255.255.128 = 126 hosts
/30  = 255.255.255.252 = 2 hosts (point-to-point links)
/32  = 255.255.255.255 = 1 host (specific host route)
```

**Why subnet?** Broadcast domains. Every host on a subnet receives every broadcast. A /16 with 65,534 hosts means every ARP request hits all of them. Subnetting limits broadcast domains, reduces noise, enables access control between segments.

## Network Types

**LAN** (Local Area Network): Single building or campus. Ethernet, Wi-Fi. Low latency (<1ms), high bandwidth (1-100 Gbps). You control the hardware.

**WAN** (Wide Area Network): Spans cities, countries, continents. The Internet is the largest WAN. Higher latency (10-200ms), lower bandwidth. Leased lines, MPLS, or public Internet with VPN.

**MAN** (Metropolitan Area Network): City-scale. ISP backbone within a metro area. Fiber rings connecting buildings. Conceptually between LAN and WAN.

**WLAN** (Wireless LAN): LAN over radio (IEEE 802.11 / Wi-Fi). Same logical behavior as wired LAN but shared medium --- all stations hear all transmissions within range. Collision avoidance (CSMA/CA) instead of detection.

**WWAN** (Wireless WAN): Cellular networks (4G/LTE, 5G). WAN-class coverage over radio. Higher latency than wired, variable bandwidth. Used for mobile devices and IoT.

## How Routing Works

When a host sends a packet:

1. Compare destination IP with own subnet (apply mask, compare network portions)
2. **Same subnet**: ARP for destination MAC, send frame directly
3. **Different subnet**: send frame to default gateway's MAC address

The router (default gateway) repeats this:
1. Look up destination in routing table
2. Find the best matching route (longest prefix match)
3. Forward to next hop, rewriting the Layer 2 header

Each hop: new MAC addresses, same IP addresses. The packet keeps its IP source and destination across the entire path. Only MAC addresses change hop-to-hop.

The `traceroute` command reveals each hop: it sends packets with incrementing TTL values. Each router decrements TTL; when it hits 0, the router sends back an ICMP Time Exceeded message, revealing its address.
