# Serialization and Deserialization

## What Serialization Actually Is

Your program has data in memory: structs, objects, arrays. That data is arranged according to your CPU's rules --- alignment padding, pointer sizes, endianness. None of that means anything to another machine, another language, or even the same program restarted later.

Serialization converts in-memory data structures into a byte sequence that can be stored or transmitted. Deserialization reverses it. That's the entire concept.

Why not just write raw memory? Three reasons:
1. **Endianness.** Your x86 stores `0x0A0B` as `0B 0A`. An ARM in big-endian mode stores it as `0A 0B`. Raw memory dumps are architecture-specific.
2. **Padding.** Compilers insert alignment bytes. A struct with a `char` then an `int` isn't 5 bytes --- it's 8. The padding bytes are garbage.
3. **Pointers.** A pointer is an address in YOUR process's virtual memory. It's meaningless to any other process.

Serialization solves all three by defining a canonical byte layout independent of any machine.

## Handling Partial Reads and Writes

Network sockets and pipes are byte streams. When you call `write(fd, buf, 100)`, the kernel might send 37 bytes and return 37. The remaining 63 bytes are your problem. Same for `read()` --- you might get 12 bytes of a 100-byte message.

This is not an error. It is normal behavior. You must loop.

```c
/* send_all: write exactly n bytes or fail */
#include <unistd.h>
#include <errno.h>

int send_all(int fd, const void *buf, size_t n) {
    const unsigned char *p = buf;
    size_t remaining = n;
    while (remaining > 0) {
        ssize_t sent = write(fd, p, remaining);
        if (sent < 0) {
            if (errno == EINTR) continue;  /* interrupted by signal, retry */
            return -1;                     /* real error */
        }
        p += sent;
        remaining -= sent;
    }
    return 0;
}

/* recv_all: read exactly n bytes or fail */
int recv_all(int fd, void *buf, size_t n) {
    unsigned char *p = buf;
    size_t remaining = n;
    while (remaining > 0) {
        ssize_t got = read(fd, p, remaining);
        if (got < 0) {
            if (errno == EINTR) continue;
            return -1;
        }
        if (got == 0) return -1;  /* peer closed connection */
        p += got;
        remaining -= got;
    }
    return 0;
}
```

Python equivalent:

```python
def send_all(sock, data: bytes):
    """sock.sendall() exists, but understand why."""
    mv = memoryview(data)
    while len(mv) > 0:
        sent = sock.send(mv)
        mv = mv[sent:]

def recv_all(sock, n: int) -> bytes:
    """Read exactly n bytes. Raise on short read."""
    chunks = []
    remaining = n
    while remaining > 0:
        chunk = sock.recv(remaining)
        if not chunk:
            raise ConnectionError("peer closed")
        chunks.append(chunk)
        remaining -= len(chunk)
    return b"".join(chunks)
```

Every serialization scheme sits on top of these two primitives. If you skip this step, your protocol breaks under load.

## Fixed-Size Types and Endianness

Network byte order is big-endian. This is defined in RFC 1700. `htons()`, `htonl()`, `ntohs()`, `ntohl()` convert between host and network byte order. On a little-endian machine (x86, ARM in LE mode), these swap bytes. On a big-endian machine, they are no-ops.

```c
#include <stdio.h>
#include <stdint.h>
#include <arpa/inet.h>
#include <string.h>

/* Serialize a header: 2-byte type, 4-byte length */
typedef struct {
    uint16_t type;
    uint32_t length;
} msg_header_t;

/* Serialize to wire format: no padding, network byte order */
size_t serialize_header(const msg_header_t *h, uint8_t *out) {
    uint16_t net_type   = htons(h->type);
    uint32_t net_length = htonl(h->length);
    memcpy(out,     &net_type,   2);
    memcpy(out + 2, &net_length, 4);
    return 6;  /* always 6 bytes, no padding */
}

/* Deserialize from wire format */
void deserialize_header(const uint8_t *in, msg_header_t *h) {
    uint16_t net_type;
    uint32_t net_length;
    memcpy(&net_type,   in,     2);
    memcpy(&net_length, in + 2, 4);
    h->type   = ntohs(net_type);
    h->length = ntohl(net_length);
}
```

Critical: use `memcpy`, not pointer casting. `*(uint32_t *)(buf + 2)` is undefined behavior when `buf + 2` isn't 4-byte aligned. `memcpy` always works.

Python uses `struct` for this:

```python
import struct

def serialize_header(msg_type: int, length: int) -> bytes:
    # '!' = network byte order (big-endian)
    # 'H' = uint16, 'I' = uint32
    return struct.pack('!HI', msg_type, length)

def deserialize_header(data: bytes) -> tuple:
    msg_type, length = struct.unpack('!HI', data[:6])
    return msg_type, length

# Example
wire = serialize_header(0x01, 1024)
print(wire.hex())          # 0001 00000400
print(deserialize_header(wire))  # (1, 1024)
```

`struct` format characters that matter:

| Char | Type     | Size |
|------|----------|------|
| `B`  | uint8    | 1    |
| `H`  | uint16   | 2    |
| `I`  | uint32   | 4    |
| `Q`  | uint64   | 8    |
| `b`  | int8     | 1    |
| `h`  | int16    | 2    |
| `i`  | int32    | 4    |
| `q`  | int64    | 8    |

Prefix `!` for network order. Prefix `<` for little-endian. Prefix `>` for big-endian (same as `!`).

## Variable-Sized Data: Length-Prefixed Encoding

Fixed-size fields are easy. Variable-sized fields (strings, byte arrays, nested messages) require a length prefix so the reader knows when the data ends.

The pattern: send the length first (as a fixed-size integer in network byte order), then send that many bytes.

```c
/* Serialize a variable-length string */
size_t serialize_string(const char *s, uint8_t *out) {
    uint32_t len = (uint32_t)strlen(s);
    uint32_t net_len = htonl(len);
    memcpy(out, &net_len, 4);
    memcpy(out + 4, s, len);
    return 4 + len;
}

/* Deserialize: caller must have recv'd enough bytes */
size_t deserialize_string(const uint8_t *in, char *out, size_t out_sz) {
    uint32_t net_len;
    memcpy(&net_len, in, 4);
    uint32_t len = ntohl(net_len);
    if (len >= out_sz) return 0;  /* won't fit */
    memcpy(out, in + 4, len);
    out[len] = '\0';
    return 4 + len;
}
```

```python
def serialize_string(s: str) -> bytes:
    encoded = s.encode('utf-8')
    return struct.pack('!I', len(encoded)) + encoded

def deserialize_string(data: bytes, offset: int = 0) -> tuple:
    length = struct.unpack('!I', data[offset:offset+4])[0]
    s = data[offset+4:offset+4+length].decode('utf-8')
    return s, offset + 4 + length  # return value and new offset
```

## Type-Length-Value (TLV) Encoding

TLV is the universal pattern for extensible binary protocols. Each field is a triplet:

```
[Type: 1-2 bytes] [Length: 2-4 bytes] [Value: Length bytes]
```

The reader doesn't need to know every type. Unknown types can be skipped by reading Length bytes and advancing. This is how protocols evolve without breaking old parsers.

```c
#include <stdint.h>
#include <string.h>
#include <arpa/inet.h>

#define TLV_TYPE_NAME    0x01
#define TLV_TYPE_AGE     0x02
#define TLV_TYPE_PAYLOAD 0x03

/* Write one TLV */
size_t tlv_write(uint8_t *out, uint8_t type, const void *val, uint16_t len) {
    uint16_t net_len = htons(len);
    out[0] = type;
    memcpy(out + 1, &net_len, 2);
    memcpy(out + 3, val, len);
    return 3 + len;
}

/* Parse TLVs from a buffer */
void tlv_parse(const uint8_t *buf, size_t total) {
    size_t off = 0;
    while (off + 3 <= total) {
        uint8_t type = buf[off];
        uint16_t net_len;
        memcpy(&net_len, buf + off + 1, 2);
        uint16_t len = ntohs(net_len);
        if (off + 3 + len > total) break;  /* truncated */

        const uint8_t *val = buf + off + 3;
        switch (type) {
            case TLV_TYPE_NAME:
                printf("name: %.*s\n", len, val);
                break;
            case TLV_TYPE_AGE:
                if (len == 1) printf("age: %u\n", val[0]);
                break;
            default:
                printf("unknown type 0x%02x, skipping %u bytes\n", type, len);
                break;
        }
        off += 3 + len;
    }
}
```

```python
import struct

def tlv_encode(type_id: int, value: bytes) -> bytes:
    return struct.pack('!BH', type_id, len(value)) + value

def tlv_decode(data: bytes) -> list:
    entries = []
    off = 0
    while off + 3 <= len(data):
        type_id, length = struct.unpack('!BH', data[off:off+3])
        value = data[off+3:off+3+length]
        if len(value) < length:
            break  # truncated
        entries.append((type_id, value))
        off += 3 + length
    return entries

# Usage
buf  = tlv_encode(0x01, b"Alice")
buf += tlv_encode(0x02, bytes([30]))
buf += tlv_encode(0x03, b"\xDE\xAD\xBE\xEF")

for type_id, value in tlv_decode(buf):
    print(f"type=0x{type_id:02x} len={len(value)} val={value.hex()}")
```

## Common Serialization Libraries

**Protocol Buffers (protobuf).** Google's format. You define a `.proto` schema, run `protoc` to generate C/Python/etc. code. Wire format uses varint encoding (small integers take fewer bytes). Field numbers, not names, go on the wire. Fast, compact, strongly typed. Downside: requires schema and code generation step.

**MessagePack (msgpack).** Binary JSON. Self-describing --- no schema needed. More compact than JSON. Preserves types (int vs string vs binary). Good for ad-hoc binary protocols where you want readability during debugging.

**JSON.** Text-based, human-readable, universal support. Every language has a parser. Downsides: verbose (field names repeated in every message), no binary data (must base64-encode), no integer types (everything is a floating-point number in the spec). Use for configs and REST APIs. Never for high-throughput binary protocols.

**CBOR (RFC 8949).** Binary encoding with JSON's data model. Self-describing like msgpack. IETF standard, used in COSE/FIDO2/WebAuthn. More precisely specified than msgpack. Supports binary byte strings natively.

When to use what:

| Need                        | Format   |
|-----------------------------|----------|
| High-perf RPC with schema   | protobuf |
| Ad-hoc binary, no schema    | msgpack  |
| Human-readable, web APIs    | JSON     |
| IETF standard, binary data  | CBOR     |
| Custom binary protocol      | TLV      |

## Full Example: A Simple Binary Protocol

Putting it all together --- a message with a header and variable-length body:

```python
import struct

class Message:
    def __init__(self, msg_type: int, payload: bytes):
        self.msg_type = msg_type
        self.payload = payload

    def serialize(self) -> bytes:
        header = struct.pack('!HI', self.msg_type, len(self.payload))
        return header + self.payload

    @classmethod
    def deserialize(cls, data: bytes) -> 'Message':
        if len(data) < 6:
            raise ValueError("header too short")
        msg_type, length = struct.unpack('!HI', data[:6])
        if len(data) < 6 + length:
            raise ValueError("payload truncated")
        payload = data[6:6+length]
        return cls(msg_type, payload)

# Round-trip
msg = Message(0x42, b"attack at dawn")
wire = msg.serialize()
print(f"wire: {wire.hex()}")  # 0042 0000000e 61747461636b206174206461776e
recovered = Message.deserialize(wire)
assert recovered.msg_type == 0x42
assert recovered.payload == b"attack at dawn"
```

The pattern is always the same: fixed header with lengths, then variable data. Network byte order for all multi-byte integers. Length checks before every access. Loop on partial reads. That's serialization.
