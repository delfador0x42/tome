# Bits, Bytes, and Binary

## What a Bit Actually Is

A transistor is a tiny switch. Apply voltage to its gate, current flows. Remove voltage, current stops. That's it. Every computer ever built runs on this: voltage above a threshold means **1**, voltage below means **0**. One transistor stores one **bit** --- the smallest unit of information.

Why not use 10 voltage levels for decimal? Noise. Wires pick up interference. If your signal drifts from 7.0V to 6.8V, is that a 7 or a 6? With only two states, you have massive noise margins. 0V-to-0.8V is a 0, 2.0V-to-3.3V is a 1. Anything in between is rejected. Binary is not a choice --- it is the only encoding that survives real-world electrical noise at billions of switches per second.

## Binary: Counting in Base 2

Decimal uses 10 symbols (0-9). When you run out, you carry: 9 + 1 = 10.

Binary uses 2 symbols (0, 1). Same carry rules.

```
Decimal:  0  1  2  3  4  5  6  7  8   9  10  11  12  13  14  15  16
Binary:   0  1 10 11 100 101 110 111 1000 1001 1010 1011 1100 1101 1110 1111 10000
```

Each position is a power of 2, right to left:

```
Position:   7    6    5    4    3   2   1   0
Value:     128   64   32   16   8   4   2   1
```

## Converting Binary to Decimal

Add the powers of 2 where there is a 1.

```
Binary: 1101 0011

1*128 + 1*64 + 0*32 + 1*16 + 0*8 + 0*4 + 1*2 + 1*1
= 128 + 64 + 16 + 2 + 1
= 211
```

## Converting Decimal to Binary

Repeatedly divide by 2. The remainders, read bottom-to-top, are the binary digits.

```
211 / 2 = 105 remainder 1  (LSB)
105 / 2 =  52 remainder 1
 52 / 2 =  26 remainder 0
 26 / 2 =  13 remainder 0
 13 / 2 =   6 remainder 1
  6 / 2 =   3 remainder 0
  3 / 2 =   1 remainder 1
  1 / 2 =   0 remainder 1  (MSB)

Result: 1101 0011 = 211
```

Faster method: subtract the largest power of 2 that fits, mark that bit as 1, repeat.

```
211 - 128 = 83  -> bit 7 = 1
 83 -  64 = 19  -> bit 6 = 1
 19 -  16 =  3  -> bit 4 = 1
  3 -   2 =  1  -> bit 1 = 1
  1 -   1 =  0  -> bit 0 = 1

Bits set: 7,6,4,1,0 -> 1101 0011
```

## Bytes: Groups of 8 Bits

A **byte** is 8 bits. It can represent 2^8 = **256** distinct values.

- Unsigned: 0 to 255 (0000 0000 to 1111 1111)
- Signed: -128 to 127 (using two's complement)

A byte is the fundamental addressable unit of memory. When you "read a byte from address 0x4000," you get 8 bits.

Common groupings:

| Name      | Bits | Bytes | Unsigned Range          |
|-----------|------|-------|-------------------------|
| Byte      | 8    | 1     | 0 to 255                |
| Word      | 16   | 2     | 0 to 65,535             |
| Dword     | 32   | 4     | 0 to 4,294,967,295      |
| Qword     | 64   | 8     | 0 to 18,446,744,073,709,551,615 |

## Binary Arithmetic: Addition

Same rules as decimal addition. 0+0=0, 0+1=1, 1+1=10 (0, carry 1).

```
  0110 1101   (109)
+ 0001 0011   ( 19)
-----------
  1000 0000   (128)
```

Walk through it right to left: 1+1=10 (write 0, carry 1). 0+1+carry=10 (write 0, carry 1). 1+0+carry=10 (write 0, carry 1). 1+1+carry=11 (write 1, carry 1). 0+0+carry=1. The rest is 0.

## Signed vs Unsigned Integers

**Unsigned**: all bits represent magnitude. An 8-bit unsigned byte: 0 to 255.

**Signed**: the most significant bit (MSB) indicates sign. But not the way you might guess. Computers do not use "sign-magnitude" (where bit 7 is just a +/- flag). They use **two's complement**.

## Two's Complement: How Negative Numbers Work

Two's complement makes subtraction free --- the same addition circuit handles both positive and negative numbers.

**To negate a number: invert all bits, add 1.**

```
 5 in binary:  0000 0101
 Invert bits:  1111 1010
 Add 1:        1111 1011  = -5
```

Verify: 5 + (-5) should equal 0.

```
  0000 0101   ( 5)
+ 1111 1011   (-5)
-----------
1 0000 0000   (the 1 overflows out of 8 bits, leaving 0000 0000 = 0)
```

The overflow disappears. The hardware does not need a subtraction circuit. It inverts, adds 1, then adds. Subtraction is just addition of the negated value.

**Signed 8-bit range:**

```
0111 1111 = +127  (largest positive)
0000 0001 = +1
0000 0000 =  0
1111 1111 = -1
1111 1110 = -2
1000 0001 = -127
1000 0000 = -128  (largest negative, one extra because 0 is "positive")
```

The MSB still tells you the sign (1 = negative), but the value is not just "flip the sign bit." You must use the full two's complement interpretation.

## Binary Subtraction via Two's Complement

Compute 70 - 30 using 8-bit two's complement:

```
 70 = 0100 0110
 30 = 0001 1110
-30 = 1110 0010  (invert 0001 1110 -> 1110 0001, add 1 -> 1110 0010)

  0100 0110   (70)
+ 1110 0010   (-30)
-----------
1 0010 1000   (discard carry -> 0010 1000 = 40)
```

One circuit does everything.

## Overflow

What happens when a result exceeds the range?

```
Unsigned 8-bit: 255 + 1

  1111 1111
+ 0000 0001
-----------
1 0000 0000  -> wraps to 0 (carry lost)
```

```
Signed 8-bit: 127 + 1

  0111 1111
+ 0000 0001
-----------
  1000 0000  -> interpreted as -128 (sign bit flipped)
```

This is not a bug. It is physics. Fixed-width integers wrap. Every security vulnerability involving integer overflow starts here.

## Bitwise Operations (Preview)

These operate on individual bits. You will use them constantly.

```
AND  (&):  1 & 1 = 1, all others = 0.  Masking: extract specific bits.
OR   (|):  0 | 0 = 0, all others = 1.  Setting: force bits to 1.
XOR  (^):  same = 0, different = 1.     Toggling, crypto, checksums.
NOT  (~):  flip every bit.              Inversion.
Shift left  (<<): multiply by 2.
Shift right (>>): divide by 2.
```

```c
uint8_t x = 0b11001010;  // 202
x & 0x0F   // 0000 1010 -> extracts low nibble (10)
x | 0x0F   // 1100 1111 -> sets low nibble to all 1s (207)
x ^ 0xFF   // 0011 0101 -> inverts all bits (53)
x << 1     // 1001 0100 -> 148 (doubled, high bit lost)
x >> 1     // 0110 0101 -> 101 (halved, low bit lost)
```

## Why This Matters

Everything in a computer is bits. Files, network packets, executable code, encryption keys, memory addresses. There is no layer beneath this. When you read a hex dump of a binary, when you craft a network packet, when you analyze a vulnerability --- you are reading and manipulating bits. This is the ground floor.

---

**You should now be able to:**

- [ ] Convert any 8-bit binary number to decimal by hand
- [ ] Convert any decimal number 0-255 to binary by hand
- [ ] Add two 8-bit binary numbers on paper
- [ ] Negate a number using two's complement (invert + add 1)
- [ ] Subtract using two's complement addition
- [ ] Explain why 1111 1111 is 255 unsigned but -1 signed
- [ ] Explain why computers use binary instead of decimal (noise margins)
- [ ] State the range of signed and unsigned 8-bit, 16-bit, and 32-bit integers
- [ ] Apply AND, OR, XOR, and shift operations to a byte
