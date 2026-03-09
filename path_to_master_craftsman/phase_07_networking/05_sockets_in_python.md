# Sockets in Python

## Python's socket Module

Python's `socket` module is a thin wrapper around the C socket API. Same concepts, same call sequence, cleaner syntax. The object-oriented interface manages the file descriptor for you.

```python
import socket
```

## socket(): Create an Endpoint

```python
s = socket.socket(family, type, proto=0)
```

- `family`: `socket.AF_INET` (IPv4), `socket.AF_INET6` (IPv6), `socket.AF_UNIX`
- `type`: `socket.SOCK_STREAM` (TCP), `socket.SOCK_DGRAM` (UDP)
- Returns a socket object (wraps a file descriptor)

```python
tcp_sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
udp_sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
```

## Address Format

Python uses tuples instead of C structs:
- IPv4: `("host", port)` --- e.g., `("192.168.1.1", 8080)`
- IPv6: `("host", port, flowinfo, scope_id)` --- e.g., `("::1", 8080, 0, 0)`
- `""` or `"0.0.0.0"` binds to all interfaces (like `INADDR_ANY`)
- `"localhost"` or `"127.0.0.1"` for loopback

Python handles `htons()`/`htonl()` internally. You pass integers for ports, strings for IP addresses. No manual byte-order conversion for addresses and ports.

## bind(): Assign Local Address

```python
s.bind(("0.0.0.0", 9000))     # Bind to all interfaces, port 9000
s.bind(("127.0.0.1", 9000))   # Loopback only
```

## listen(): Mark as Server

```python
s.listen(128)    # backlog = 128
s.listen()       # default backlog (OS-dependent)
```

## accept(): Wait for Client

```python
client_sock, client_addr = s.accept()
# client_sock: new socket object for this client
# client_addr: tuple ("ip", port)
```

Blocks until a connection arrives. Returns a new socket for the client and the client's address tuple.

## connect(): Client-Side Connection

```python
s.connect(("example.com", 80))
```

Initiates TCP handshake. Raises `ConnectionRefusedError` if nothing is listening, `socket.timeout` if it times out, `socket.gaierror` for DNS failures.

## send() and recv(): Data Transfer

```python
bytes_sent = s.send(b"Hello")      # Returns number of bytes actually sent
data = s.recv(4096)                 # Returns bytes, up to 4096. b"" on close.
```

- `send()` may send fewer bytes than you pass (partial send --- see file 06)
- `recv(n)` returns up to `n` bytes. Returns `b""` when the peer closes.
- Both work on connected sockets (TCP or connected UDP)

`sendall()` is Python's convenience for the send loop:

```python
s.sendall(b"Hello, World!")   # Loops internally until everything is sent
```

This is what you almost always want for TCP. It handles partial sends for you.

## sendto() and recvfrom(): UDP

```python
s.sendto(b"Hello", ("192.168.1.1", 9001))

data, addr = s.recvfrom(4096)
# data: bytes received
# addr: ("sender_ip", sender_port)
```

No connection needed. Each call specifies or reports the peer address.

## close(): Release the Socket

```python
s.close()
```

Closes the file descriptor. Always close sockets when done. Better: use context managers:

```python
with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
    s.connect(("example.com", 80))
    s.sendall(b"GET / HTTP/1.0\r\nHost: example.com\r\n\r\n")
    response = s.recv(4096)
# Socket is automatically closed here, even on exceptions
```

## gethostname()

```python
hostname = socket.gethostname()
```

Returns the local machine's hostname as a string.

For DNS resolution, use `getaddrinfo()`:

```python
results = socket.getaddrinfo("example.com", 80, socket.AF_UNSPEC, socket.SOCK_STREAM)
# Returns list of (family, type, proto, canonname, sockaddr)
for family, stype, proto, canon, addr in results:
    print(f"{family}: {addr}")
```

## Endianness with struct.pack/unpack

Python handles port/address byte order internally for the socket API. But when building custom binary protocols (length-prefixed messages, raw packet crafting), you need `struct`:

```python
import struct

# Pack a 32-bit unsigned int in network byte order (big-endian)
packed = struct.pack("!I", 12345)       # b'\x00\x0009'
# "!" means network byte order (big-endian)
# "I" means unsigned 32-bit int

# Unpack
value = struct.unpack("!I", packed)[0]  # 12345

# Pack a header: 2-byte type, 2-byte length, 4-byte sequence
header = struct.pack("!HHI", msg_type, msg_len, seq_num)
msg_type, msg_len, seq_num = struct.unpack("!HHI", header)
```

Format characters:
```
!  = network byte order (big-endian)
B  = unsigned 8-bit
H  = unsigned 16-bit
I  = unsigned 32-bit
Q  = unsigned 64-bit
s  = char[] (bytes)
```

## Complete TCP Server

```python
import socket

def main():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(("0.0.0.0", 9000))
        server.listen(128)
        print("Listening on port 9000")

        while True:
            client, addr = server.accept()
            with client:
                print(f"Connection from {addr[0]}:{addr[1]}")
                data = client.recv(4096)
                if data:
                    print(f"Received: {data.decode()}")
                    client.sendall(data)   # Echo back

if __name__ == "__main__":
    main()
```

## Complete TCP Client

```python
import socket

def main():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.connect(("127.0.0.1", 9000))
        s.sendall(b"Hello, server!")
        reply = s.recv(4096)
        print(f"Reply: {reply.decode()}")

if __name__ == "__main__":
    main()
```

## Complete UDP Example

```python
# UDP server
import socket

def udp_server():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.bind(("0.0.0.0", 9001))
        print("UDP listening on 9001")
        while True:
            data, addr = s.recvfrom(4096)
            print(f"From {addr}: {data.decode()}")
            s.sendto(data, addr)   # Echo back
```

```python
# UDP client
import socket

def udp_client():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.sendto(b"Hello UDP", ("127.0.0.1", 9001))
        data, addr = s.recvfrom(4096)
        print(f"Reply: {data.decode()}")
```

## Key Differences from C

| C | Python |
|---|--------|
| `struct sockaddr_in` + `htons()` | Tuple `("host", port)` |
| `send()` returns count, you loop | `sendall()` loops for you |
| `close(fd)` | `s.close()` or context manager |
| `getaddrinfo()` returns linked list | Returns Python list of tuples |
| Error in `errno` | Raises `OSError` / `socket.error` |
| `inet_pton()`/`inet_ntop()` | `socket.inet_pton()` / `.inet_ntop()` |

The mental model is identical. If you understand the C API, Python sockets are just syntactic convenience. The same file descriptors, the same kernel path, the same bytes on the wire.
