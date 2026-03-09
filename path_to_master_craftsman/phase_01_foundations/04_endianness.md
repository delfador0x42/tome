# Endianness and Data Representation

## The Problem

The 32-bit integer `0x12345678` occupies 4 bytes. Bytes have addresses. Which byte goes at the lowest address?

There are two conventions, and they are incompatible.

## Big-Endian (Network Byte Order)

Most significant byte goes at the lowest address. Reads left-to-right, the way you write numbers on paper.

```
Value: 0x12345678

Address:  0x00  0x01  0x02  0x03
Content: [ 12 ] [ 34 ] [ 56 ] [ 78 ]
          MSB                    LSB
```

Used by: network protocols (TCP/IP), MIPS, SPARC, Java class files, most file format specifications.

## Little-Endian

Least significant byte goes at the lowest address. Reversed from how you write it.

```
Value: 0x12345678

Address:  0x00  0x01  0x02  0x03
Content: [ 78 ] [ 56 ] [ 34 ] [ 12 ]
          LSB                    MSB
```

Used by: x86, x86-64, ARM (most configurations), Windows, Linux on x86.

If you are working on a modern PC or Mac, your machine is little-endian.

## Why Little-Endian Exists

It is not arbitrary. Little-endian has a hardware advantage: the least significant byte is always at the base address, regardless of data width. Reading a 32-bit value at address 0x00 as an 8-bit value gives you the correct low byte without any address adjustment.

```
Little-endian memory at address 0x00: [78] [56] [34] [12]

Read as uint32: 0x12345678
Read as uint16: 0x5678     (bytes at 0x00-0x01: 78 56 -> 0x5678)
Read as uint8:  0x78       (byte at 0x00: 78)

All three reads start at address 0x00. The low byte is always there.
```

In big-endian, reading a different width from the same address gives you the most significant bytes, which is rarely what you want in arithmetic.

## Visualizing the Trap

You see this in a hex dump:

```
00000000  ef be ad de 00 00 00 00  ...
```

What is the 32-bit value at offset 0? If the dump is from an x86 machine (little-endian), the value is `0xDEADBEEF`, not `0xEFBEADDE`. You must mentally reverse the byte order.

```
Memory bytes (in order):  EF BE AD DE
Little-endian 32-bit:     0xDEADBEEF   (reverse the bytes)
Big-endian 32-bit:        0xEFBEADDE   (read as-is)
```

This is the single most common mistake when reading hex dumps. Always know your endianness.

## Working Through Examples

Store the 16-bit value `0x0100` (256 decimal):

```
Big-endian:     [01] [00]    -> first byte is 0x01
Little-endian:  [00] [01]    -> first byte is 0x00
```

Store the 64-bit value `0x0000000000000001` (1):

```
Big-endian:     [00] [00] [00] [00] [00] [00] [00] [01]
Little-endian:  [01] [00] [00] [00] [00] [00] [00] [00]
```

Store the 32-bit value `0x00000080` (128):

```
Big-endian:     [00] [00] [00] [80]
Little-endian:  [80] [00] [00] [00]
```

## Byte Swapping

To convert between endianness, reverse the byte order. For a 32-bit value:

```c
uint32_t swap32(uint32_t x) {
    return ((x >> 24) & 0x000000FF) |   // byte 3 -> byte 0
           ((x >>  8) & 0x0000FF00) |   // byte 2 -> byte 1
           ((x <<  8) & 0x00FF0000) |   // byte 1 -> byte 2
           ((x << 24) & 0xFF000000);    // byte 0 -> byte 3
}
```

Step through it with `0x12345678`:

```
(0x12345678 >> 24) & 0xFF       = 0x00000012
(0x12345678 >>  8) & 0xFF00     = 0x00003400
(0x12345678 <<  8) & 0xFF0000   = 0x00560000
(0x12345678 << 24) & 0xFF000000 = 0x78000000
OR them together:                 0x78563412
```

For 16-bit:

```c
uint16_t swap16(uint16_t x) {
    return (x >> 8) | (x << 8);
}
```

In practice, compilers provide builtins: `__builtin_bswap32()`, `__builtin_bswap64()`. These compile to single instructions on modern CPUs (`BSWAP` on x86).

## Network Byte Order Functions

Network protocols transmit integers in big-endian ("network byte order"). Your machine is (probably) little-endian. The POSIX functions that convert:

```c
#include <arpa/inet.h>

uint16_t htons(uint16_t hostshort);   // Host TO Network Short (16-bit)
uint32_t htonl(uint32_t hostlong);    // Host TO Network Long  (32-bit)
uint16_t ntohs(uint16_t netshort);    // Network TO Host Short (16-bit)
uint32_t ntohl(uint32_t netlong);     // Network TO Host Long  (32-bit)
```

On a little-endian machine, these swap bytes. On a big-endian machine, they are no-ops. The point: your code works on both architectures without `#ifdef`.

```c
// Constructing a TCP/IP packet header
struct ip_header {
    // ...
    uint16_t total_length;
    // ...
};

struct ip_header hdr;
hdr.total_length = htons(1500);  // Store 1500 in network byte order

// Reading a received packet
uint16_t len = ntohs(hdr.total_length);  // Convert back to host order
```

If you forget `htons`/`ntohs`, your 1500 (0x05DC) gets stored as 0xDC05 (56325) in the packet, and the remote machine interprets it wrong. Bugs like this are subtle and common.

## IEEE 754 Floating Point

Integers cannot represent 3.14 or 0.001. Floating-point numbers use a format similar to scientific notation: `sign * mantissa * 2^exponent`.

**32-bit float (single precision):**

```
Bit layout: [S][EEEEEEEE][MMMMMMMMMMMMMMMMMMMMMMM]
             1    8 bits          23 bits
             sign exponent        mantissa (fraction)
```

**64-bit double (double precision):**

```
Bit layout: [S][EEEEEEEEEEE][MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM]
             1    11 bits                  52 bits
```

The value is: `(-1)^S * 1.mantissa * 2^(exponent - bias)`

The bias is 127 for float, 1023 for double. The leading 1 in `1.mantissa` is implicit (not stored), giving you one extra bit of precision.

**Example: storing 6.5 as a 32-bit float.**

```
6.5 in binary: 110.1  (4 + 2 + 0.5)
Normalized:    1.101 * 2^2

Sign:     0 (positive)
Exponent: 2 + 127 (bias) = 129 = 1000 0001
Mantissa: 101 0000 0000 0000 0000 0000 (the leading 1 is implicit)

Bit pattern: 0 10000001 10100000000000000000000
Hex:         0x40D00000
```

Verify in C:

```c
float f = 6.5f;
uint32_t bits;
memcpy(&bits, &f, sizeof(bits));
// bits = 0x40D00000
```

**Floating-point traps:**
- `0.1 + 0.2 != 0.3` (binary fractions cannot represent all decimal fractions exactly)
- Comparison with `==` is unreliable for floats
- Special values: `+0`, `-0`, `+infinity`, `-infinity`, `NaN`
- NaN != NaN (the only value not equal to itself)

For security work, you rarely need float arithmetic. But you need to recognize float encodings in hex dumps and understand that floats in binary protocols have specific bit layouts.

## Data Representation Summary

Everything in memory is bytes. The same bytes mean different things depending on how you interpret them.

```
Bytes at address 0x00: 00 00 C8 42

Interpreted as:
  uint32 (little-endian): 0x42C80000 = 1,120,403,456
  int32  (little-endian): 0x42C80000 = 1,120,403,456
  float  (little-endian): 100.0
  4 ASCII chars:          '\0' '\0' 'C' 'B'  (non-printable + printable)
  2 uint16 (LE):          0x0000, 0x42C8
```

The bytes do not know what they are. The code that reads them decides. A type system is a human convention, not a property of the data.

**Fixed-width integer types** (use these, not `int` or `long`):

```c
#include <stdint.h>

int8_t    / uint8_t     // exactly 8 bits,  signed/unsigned
int16_t   / uint16_t    // exactly 16 bits
int32_t   / uint32_t    // exactly 32 bits
int64_t   / uint64_t    // exactly 64 bits
```

`int` is "at least 16 bits" and its size depends on the platform. `long` is "at least 32 bits." In security-critical code and binary protocols, never use ambiguous types. Always use fixed-width types from `<stdint.h>`.

**Size summary:**

| Type     | Bytes | Unsigned Range                | Signed Range                    |
|----------|-------|-------------------------------|---------------------------------|
| uint8_t  | 1     | 0 to 255                      | -128 to 127                     |
| uint16_t | 2     | 0 to 65,535                   | -32,768 to 32,767               |
| uint32_t | 4     | 0 to 4,294,967,295            | -2,147,483,648 to 2,147,483,647 |
| uint64_t | 8     | 0 to 18,446,744,073,709,551,615 | -9.2 * 10^18 to 9.2 * 10^18  |
| float    | 4     | ~7 decimal digits precision   | +/- 3.4 * 10^38                 |
| double   | 8     | ~15 decimal digits precision  | +/- 1.8 * 10^308                |

---

**You should now be able to:**

- [ ] Given a hex value and an endianness, write out the byte layout in memory
- [ ] Read a hex dump from an x86 machine and correctly reconstruct 16/32/64-bit integers
- [ ] Byte-swap a 32-bit value by hand (shift and mask)
- [ ] Explain why network byte order exists and when to use htons/ntohl
- [ ] Explain the difference between big-endian and little-endian and name which architectures use which
- [ ] Describe the IEEE 754 float layout: sign, exponent, mantissa
- [ ] Convert a simple decimal number (like 6.5) to its 32-bit float representation
- [ ] Explain why the same 4 bytes can be an integer, a float, or characters depending on interpretation
- [ ] State why fixed-width types (uint32_t) are preferred over platform-dependent types (int, long)
- [ ] Identify endianness errors: if a protocol sends 0x05DC and you read 0xDC05, you forgot byte swapping
