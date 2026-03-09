# 09 — Bitwise Operations

Bitwise operators work on individual bits. You learned bits in Phase 1. Now you manipulate them in C. This is how you parse protocol headers, set hardware registers, manage permissions, and pack data efficiently.

## AND: &

Each output bit is 1 only if BOTH input bits are 1.

```c
uint8_t a = 0b11001010;  /* 0xCA */
uint8_t b = 0b10101100;  /* 0xAC */
uint8_t c = a & b;       /* 0b10001000 = 0x88 */
```

**Use case: masking.** Extract specific bits by ANDing with a mask.

```c
uint8_t byte = 0xA7;       /* 10100111 */
uint8_t low4 = byte & 0x0F;  /* 00000111 = 0x07 — extract low nibble */
uint8_t high4 = (byte & 0xF0) >> 4; /* 00001010 = 0x0A — extract high nibble */

/* test if bit 3 is set */
if (byte & (1 << 3))
    printf("bit 3 is set\n");
```

## OR: |

Each output bit is 1 if EITHER input bit is 1.

```c
uint8_t a = 0b11000000;
uint8_t b = 0b00000011;
uint8_t c = a | b;       /* 0b11000011 */
```

**Use case: setting bits.**

```c
uint8_t flags = 0;
flags |= (1 << 0);  /* set bit 0: flags = 00000001 */
flags |= (1 << 3);  /* set bit 3: flags = 00001001 */
flags |= (1 << 7);  /* set bit 7: flags = 10001001 */
```

## XOR: ^

Each output bit is 1 if the input bits DIFFER.

```c
uint8_t a = 0b11001010;
uint8_t b = 0b10101100;
uint8_t c = a ^ b;       /* 0b01100110 */
```

Properties: `a ^ a = 0`, `a ^ 0 = a`, `a ^ b ^ b = a`.

**Use case: toggling bits, simple checksums, swap without temp.**

```c
/* toggle bit 5 */
flags ^= (1 << 5);

/* XOR swap (no temporary variable) */
a ^= b;
b ^= a;
a ^= b;
/* a and b are swapped */
```

## NOT: ~

Inverts every bit.

```c
uint8_t a = 0b00001111;
uint8_t b = ~a;           /* 0b11110000 */
```

**Use case: clearing bits.** Combine with AND.

```c
uint8_t flags = 0xFF;
flags &= ~(1 << 3);  /* clear bit 3: 11110111 & 11111111 → 11110111 */
/* ~(1 << 3) = ~(00001000) = 11110111 */
```

## Left Shift: <<

Shifts all bits left by N positions. Zeros fill from the right. Each left shift multiplies by 2.

```c
uint8_t a = 0b00000001;   /* 1 */
uint8_t b = a << 3;       /* 0b00001000 = 8 */
uint8_t c = a << 7;       /* 0b10000000 = 128 */

/* create a bit mask for bit N */
uint32_t mask = 1U << 5;  /* 0x00000020 — bit 5 set */
```

## Right Shift: >>

Shifts all bits right by N positions. Each right shift divides by 2. For unsigned types, zeros fill from the left (logical shift). For signed types, the behavior is implementation-defined — usually sign-extends (arithmetic shift).

```c
uint8_t a = 0b10000000;   /* 128 */
uint8_t b = a >> 3;       /* 0b00010000 = 16 */

/* always use unsigned types for bitwise operations */
uint32_t val = 0xDEADBEEF;
uint32_t byte2 = (val >> 16) & 0xFF;  /* 0xAD */
```

## Setting, Clearing, and Testing Individual Bits

```c
#include <stdint.h>

/* set bit n */
void set_bit(uint32_t *val, int n) {
    *val |= (1U << n);
}

/* clear bit n */
void clear_bit(uint32_t *val, int n) {
    *val &= ~(1U << n);
}

/* toggle bit n */
void toggle_bit(uint32_t *val, int n) {
    *val ^= (1U << n);
}

/* test bit n — returns nonzero if set */
int test_bit(uint32_t val, int n) {
    return (val >> n) & 1;
}
```

## Extracting Bytes from Multi-Byte Values

```c
uint32_t val = 0xDEADBEEF;

uint8_t byte0 = (val >>  0) & 0xFF;  /* 0xEF — least significant */
uint8_t byte1 = (val >>  8) & 0xFF;  /* 0xBE */
uint8_t byte2 = (val >> 16) & 0xFF;  /* 0xAD */
uint8_t byte3 = (val >> 24) & 0xFF;  /* 0xDE — most significant */

/* reconstruct from bytes */
uint32_t rebuilt = ((uint32_t)byte3 << 24)
                 | ((uint32_t)byte2 << 16)
                 | ((uint32_t)byte1 <<  8)
                 | ((uint32_t)byte0 <<  0);
```

This is exactly what you do when serializing data for network transmission or file storage. Network byte order (big-endian) puts byte3 first.

## Practical: Permission Flags

```c
#define PERM_READ    (1U << 0)  /* 001 */
#define PERM_WRITE   (1U << 1)  /* 010 */
#define PERM_EXEC    (1U << 2)  /* 100 */

uint32_t perms = PERM_READ | PERM_EXEC;  /* 101 = read + execute */

if (perms & PERM_WRITE)
    printf("writable\n");
else
    printf("not writable\n");  /* this one */

/* grant write */
perms |= PERM_WRITE;   /* 111 */

/* revoke execute */
perms &= ~PERM_EXEC;   /* 011 */
```

Unix file permissions work exactly this way. `chmod 755` = owner rwx (7=111), group r-x (5=101), other r-x (5=101).

## Practical: Parsing a Protocol Header

```c
/* IP header: version (4 bits) | IHL (4 bits) packed in one byte */
uint8_t ver_ihl = packet[0];
uint8_t version = (ver_ihl >> 4) & 0x0F;  /* high nibble */
uint8_t ihl     = ver_ihl & 0x0F;          /* low nibble */

/* TCP flags byte: URG ACK PSH RST SYN FIN */
uint8_t tcp_flags = packet[13];
int syn = (tcp_flags >> 1) & 1;
int ack = (tcp_flags >> 4) & 1;
```

## Practical: Fast Power-of-Two Operations

```c
/* check if n is a power of 2 */
int is_power_of_2(uint32_t n) {
    return n && !(n & (n - 1));
}

/* round up to next power of 2 */
uint32_t next_pow2(uint32_t v) {
    v--;
    v |= v >> 1;
    v |= v >> 2;
    v |= v >> 4;
    v |= v >> 8;
    v |= v >> 16;
    v++;
    return v;
}
```

## You should now be able to:

- [ ] Use & | ^ ~ << >> on integers and predict the result
- [ ] Set, clear, toggle, and test individual bits
- [ ] Extract any byte from a 32-bit or 64-bit value using shifts and masks
- [ ] Build and parse packed bit fields (permissions, protocol headers)
- [ ] Explain why you should use unsigned types for bitwise operations
- [ ] Explain the difference between logical and arithmetic right shift
