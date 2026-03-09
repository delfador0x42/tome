# Hexadecimal and Memory

## Why Hexadecimal Exists

Binary is unreadable. Decimal does not align with binary boundaries. Hexadecimal (base 16) solves both problems: each hex digit maps to exactly 4 bits. One byte = two hex digits. Always. No math required.

```
Binary:  1010 1111
Hex:        A    F  -> 0xAF
```

That is the entire reason hex exists. Compact binary representation that your eyes can parse.

## The 16 Hex Digits

```
Hex:  0  1  2  3  4  5  6  7  8  9  A  B  C  D  E  F
Dec:  0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15
Bin: 0000 0001 0010 0011 0100 0101 0110 0111 1000 1001 1010 1011 1100 1101 1110 1111
```

Memorize this table. You will use it thousands of times.

Hex is written with the prefix `0x` in code: `0xFF`, `0x4A`, `0x00`. In some contexts you will see `$FF` (6502 assembly), `FFh` (Intel syntax), or `\xFF` (escape sequences).

## Converting Hex to Binary

Replace each hex digit with its 4-bit equivalent. No arithmetic.

```
0x3C = 0011 1100
0xDE = 1101 1110
0xAD = 1010 1101
```

## Converting Binary to Hex

Group bits into nibbles (4-bit groups) from the right, replace each group.

```
1011 0110 0101 = 0xB65
      10 1111 = 0x2F  (pad left: 0010 1111)
```

## Converting Hex to Decimal

Multiply each digit by its power of 16.

```
0x1F4 = 1*256 + 15*16 + 4*1 = 256 + 240 + 4 = 500
0xFF  = 15*16 + 15*1 = 240 + 15 = 255
0xA0  = 10*16 + 0 = 160
```

Powers of 16: 1, 16, 256, 4096, 65536. Memorize at least the first four.

## Converting Decimal to Hex

Divide by 16 repeatedly. Remainders are the hex digits, bottom-to-top.

```
500 / 16 = 31 remainder 4   -> 4
 31 / 16 =  1 remainder 15  -> F
  1 / 16 =  0 remainder 1   -> 1

500 = 0x1F4
```

## Memory: A Giant Array of Bytes

RAM is a flat array. Each slot holds one byte. Each slot has an address.

```
Address:  0x0000  0x0001  0x0002  0x0003  0x0004 ...
Content: [  0x48 ] [ 0x65 ] [ 0x6C ] [ 0x6C ] [ 0x6F ]
                H       e       l       l       o
```

That is it. Memory is not complex. It is an array of bytes, indexed by address. The CPU reads and writes bytes at addresses.

On a 32-bit system, addresses are 32 bits wide: 0x00000000 to 0xFFFFFFFF (4 GB addressable). On a 64-bit system, addresses are 64 bits wide: 0x0000000000000000 to 0xFFFFFFFFFFFFFFFF (16 exabytes theoretical, though real systems use 48 bits for ~256 TB).

## Word Sizes

The "word size" is the natural data width of the CPU --- how many bits it processes in one operation.

| Architecture   | Word Size | Address Range            | Max Addressable RAM |
|----------------|-----------|--------------------------|---------------------|
| 8-bit (6502)   | 8 bits    | 0x0000 - 0xFFFF (16-bit) | 64 KB               |
| 16-bit (8086)  | 16 bits   | 20-bit segmented          | 1 MB                |
| 32-bit (x86)   | 32 bits   | 0x00000000 - 0xFFFFFFFF   | 4 GB                |
| 64-bit (x86-64)| 64 bits   | 48-bit practical           | 256 TB              |

The word size determines: register width, pointer size, how much data the ALU operates on per cycle. When someone says "64-bit processor," they mean the registers and data bus are 64 bits wide.

## Multi-Byte Values in Memory

A 32-bit integer like `0x12345678` occupies 4 bytes. But which order do they go in?

```
Big-endian (most significant byte first):
Address:  0x00  0x01  0x02  0x03
Content: [ 12 ] [ 34 ] [ 56 ] [ 78 ]

Little-endian (least significant byte first):
Address:  0x00  0x01  0x02  0x03
Content: [ 78 ] [ 56 ] [ 34 ] [ 12 ]
```

x86/x86-64 (what you are almost certainly running) is **little-endian**. ARM can be either but is little-endian in most modern configs. Network protocols are big-endian. This will bite you. Lesson 04 covers this in depth.

## ASCII: Characters as Numbers

Every character is a number. ASCII defines 128 of them (7 bits, values 0x00-0x7F).

```
'A' = 0x41 = 65     'a' = 0x61 = 97
'B' = 0x42 = 66     'b' = 0x62 = 98
'Z' = 0x5A = 90     'z' = 0x7A = 122
'0' = 0x30 = 48     '9' = 0x39 = 57
' ' = 0x20 = 32     '\n' = 0x0A = 10
'\0' = 0x00 = 0     (null terminator, end of C string)
```

Key patterns:
- Uppercase letters: 0x41-0x5A. Lowercase: 0x61-0x7A. Difference is 0x20 (bit 5).
- To lowercase: `c | 0x20`. To uppercase: `c & ~0x20`. This is not a trick --- it is the bit layout.
- Digit characters: 0x30-0x39. To get numeric value: `c - 0x30`.
- Printable characters: 0x20-0x7E. Below 0x20 are control characters.

```c
char c = 'A';        // c = 0x41
char lower = c | 0x20;  // lower = 0x61 = 'a'
int digit = '7' - '0';  // digit = 7
```

## Beyond ASCII: Unicode and UTF-8

ASCII covers English. The rest of the world's writing systems need more than 128 characters. Unicode assigns a unique **code point** (a number) to every character in every script. Over 149,000 characters.

The problem: how do you store these numbers in bytes?

**UTF-32**: 4 bytes per character. Simple but wasteful. The letter 'A' takes 4 bytes (0x00000041) instead of 1. Almost nobody uses this for storage or transmission.

**UTF-16**: 2 bytes for common characters (the Basic Multilingual Plane, U+0000 to U+FFFF), 4 bytes for rare ones (surrogate pairs). Used internally by Windows and Java. Has endianness issues (UTF-16BE vs UTF-16LE).

**UTF-8**: Variable-width. ASCII characters stay 1 byte (backward compatible). Other characters use 2-4 bytes. This is the encoding of the modern internet.

```
UTF-8 encoding rules:
Code point range       Bytes  Bit pattern
U+0000   - U+007F     1      0xxxxxxx               (ASCII, unchanged)
U+0080   - U+07FF     2      110xxxxx 10xxxxxx
U+0800   - U+FFFF     3      1110xxxx 10xxxxxx 10xxxxxx
U+10000  - U+10FFFF   4      11110xxx 10xxxxxx 10xxxxxx 10xxxxxx
```

Example: the euro sign, U+20AC.

```
0x20AC in binary: 0010 0000 1010 1100
Needs 3-byte UTF-8 (range U+0800-U+FFFF):

1110 0010  10 000010  10 101100
  E    2      8    2      A   C

UTF-8 bytes: 0xE2 0x82 0xAC
```

In a hex dump, ASCII text is readable. UTF-8 text has ASCII bytes mixed with multi-byte sequences starting with bytes >= 0x80. This matters when you analyze binary data --- you need to recognize which bytes are text and which encoding they use.

```c
// In C, a "char" is 1 byte. A UTF-8 character may span multiple chars.
char *ascii = "Hi";         // 3 bytes: 0x48 0x69 0x00
char *utf8  = "Hi\xe2\x82\xac";  // 6 bytes: 0x48 0x69 0xE2 0x82 0xAC 0x00
// strlen(ascii) = 2 (byte count, correct character count)
// strlen(utf8)  = 5 (byte count, but only 3 characters)
```

## Reading Hex Dumps

This is what real memory looks like when you dump it:

```
00000000  48 65 6c 6c 6f 2c 20 57  6f 72 6c 64 21 0a 00 00  |Hello, World!...|
00000010  01 00 00 00 ff ff ff ff  78 56 34 12 00 00 00 00  |........xV4.....|
```

Left column: address. Middle: hex bytes. Right: ASCII interpretation (non-printable shown as `.`).

At offset 0x10: `01 00 00 00` --- that is the 32-bit integer 1 in little-endian.
At offset 0x14: `ff ff ff ff` --- that is either 4,294,967,295 unsigned or -1 signed.
At offset 0x18: `78 56 34 12` --- that is 0x12345678 in little-endian.

When you can read hex dumps fluently, you can read anything a computer stores.

---

**You should now be able to:**

- [ ] Convert any hex value to binary by expanding each digit to 4 bits
- [ ] Convert any binary value to hex by grouping into nibbles
- [ ] Convert hex to decimal and back
- [ ] Explain why hexadecimal is used instead of raw binary or decimal
- [ ] Describe memory as an array of bytes indexed by address
- [ ] State the address space size for 32-bit and 64-bit systems
- [ ] Look up any ASCII character's hex value (or derive it from the table patterns)
- [ ] Explain the difference between ASCII, UTF-8, UTF-16, and UTF-32
- [ ] Encode a Unicode code point into UTF-8 bytes by hand
- [ ] Read a hex dump and identify integers, strings, and null terminators
