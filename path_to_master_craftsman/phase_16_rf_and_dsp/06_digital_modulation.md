# Digital Modulation

## Why Digital

Analog modulation maps continuous messages to continuous carrier variations.
Digital modulation maps discrete symbols (bits) to discrete carrier states. Every
modern communication system is digital because: error correction codes can detect
and fix bit errors (impossible with analog), digital signals can be regenerated
perfectly at repeaters, encryption is straightforward, and source coding
(compression) reduces bandwidth needs.

## ASK (Amplitude Shift Keying)

Map symbols to different carrier amplitudes. The simplest case -- OOK (On-Off
Keying) -- uses two amplitudes: full power for 1, zero for 0.

```
s(t) = A[k] * cos(2*pi*f_c*t),   A[k] in {0, A_c}  (OOK)
```

Simple to implement. Vulnerable to amplitude noise and fading. Used in IR remote
controls, RFID, some IoT (LoRa uses chirp but OOK is common in simple sensors).

## FSK (Frequency Shift Keying)

Map symbols to different carrier frequencies.

**2-FSK**: two frequencies, f1 for bit 0, f2 for bit 1.
```
s(t) = A_c * cos(2*pi*f_k*t),   f_k in {f1, f2}
```

Bandwidth ~ |f2 - f1| + 2*R_b, where R_b is the bit rate. Constant envelope --
power amplifiers can run in nonlinear (efficient) mode.

**MSK (Minimum Shift Keying)**: FSK with the minimum frequency separation that
still allows orthogonal detection: delta_f = 1/(2*T_b), where T_b is bit
duration. Phase is continuous between symbols. Bandwidth is narrower than
standard FSK. GMSK (Gaussian MSK) pre-filters with a Gaussian pulse shape to
further reduce spectral sidelobes. Used in GSM.

**M-ary FSK**: M frequencies, each representing log2(M) bits. 4-FSK encodes 2
bits per symbol. More frequencies = more bits/symbol but wider bandwidth. Used
when spectral efficiency matters less than robustness ( radios, some
IoT protocols).

## PSK (Phase Shift Keying)

Map symbols to different carrier phases. Constant amplitude, constant frequency.

**BPSK**: 2 phases (0 and pi). 1 bit per symbol. Constellation: two points on
the real axis.
```
s(t) = A_c * cos(2*pi*f_c*t + phi_k),   phi_k in {0, pi}
```
Equivalent to multiplying the carrier by +1 or -1. Maximum distance between
constellation points for a given power = best noise performance of any PSK.

**QPSK**: 4 phases (pi/4, 3pi/4, 5pi/4, 7pi/4). 2 bits per symbol. Same
bandwidth as BPSK but double the bit rate. Equivalent to two BPSK signals on
I (in-phase) and Q (quadrature) channels:
```
s(t) = I[k]*cos(2*pi*f_c*t) - Q[k]*sin(2*pi*f_c*t)
I[k], Q[k] in {-1, +1}
```

**M-ary PSK (M-PSK)**: M equally-spaced phases. 8-PSK = 3 bits/symbol, 16-PSK =
4 bits/symbol. As M increases, constellation points crowd together, noise
tolerance drops. Beyond 8-PSK, QAM is preferred.

## QAM (Quadrature Amplitude Modulation)

Vary both amplitude and phase. I and Q channels each carry multi-level signals.

```
s(t) = I[k]*cos(2*pi*f_c*t) - Q[k]*sin(2*pi*f_c*t)
```

**16-QAM**: 4x4 grid, 4 bits/symbol. I and Q each take values in {-3, -1, +1, +3}.
**32-QAM**: 32 points (cross-shaped), 5 bits/symbol.
**64-QAM**: 8x8 grid, 6 bits/symbol. Used in Wi-Fi (802.11n/ac).
**256-QAM**: 16x16 grid, 8 bits/symbol. Used in cable TV (DOCSIS), Wi-Fi 6.

Higher-order QAM = more bits/symbol = higher spectral efficiency, but closer
constellation points = requires higher SNR. 256-QAM needs ~27 dB SNR; QPSK
needs ~10 dB. The modulation order is chosen based on channel conditions.

## Symbols and Bits

A **symbol** is one transmitted waveform element. A **bit** is one binary digit.
The relationship: bits_per_symbol = log2(M), where M is the constellation size.

| Modulation | M   | Bits/Symbol | Spectral Efficiency |
|------------|-----|-------------|---------------------|
| BPSK       | 2   | 1           | 1 bit/s/Hz          |
| QPSK       | 4   | 2           | 2 bit/s/Hz          |
| 8-PSK      | 8   | 3           | 3 bit/s/Hz          |
| 16-QAM     | 16  | 4           | 4 bit/s/Hz          |
| 64-QAM     | 64  | 6           | 6 bit/s/Hz          |
| 256-QAM    | 256 | 8           | 8 bit/s/Hz          |

**Symbol rate** (baud rate) vs **bit rate**: bit_rate = symbol_rate * bits_per_symbol.
A 1 Mbaud 16-QAM signal carries 4 Mbit/s.

## Interleaving

**Absolute (block) interleaving**: write data row-by-row into a matrix, read
column-by-column. A burst error (consecutive corrupted bits) gets scattered
across many codewords, turning it into isolated single-bit errors that FEC can
correct.

**Differential encoding**: transmit the change between consecutive symbols rather
than the absolute phase. Differential QPSK (DQPSK) encodes bits as phase
differences. Eliminates the need for absolute phase reference. A single symbol
error causes two bit errors (current and next), but avoids catastrophic loss
when phase lock is lost.

## Line Encoding

How bits are represented as voltage waveforms on a wire or baseband signal.

**NRZ (Non-Return-to-Zero)**: 1 = high voltage, 0 = low voltage for the entire
bit period. Simple but has DC component and no timing information in long runs
of same bit.

**Bipolar (AMI)**: 0 = zero voltage, 1 = alternating +V and -V. No DC component.
Long runs of 0s still lack timing.

**Biphase (differential Manchester)**: transition at every bit boundary. 1 also
has a mid-bit transition; 0 does not (or vice versa by convention). Self-clocking
but requires double the bandwidth.

**Manchester**: transition at the middle of every bit. Low-to-high = 1 (or 0,
depending on convention). High-to-low = 0 (or 1). Self-clocking. Used in
Ethernet 10BASE-T. Bandwidth = 2x NRZ.

## Scrambling

Long runs of identical bits cause loss of clock synchronization and spectral
lines. Scrambling randomizes the bit stream to ensure transitions.

**Additive scrambler**: XOR data with a pseudo-random sequence from a linear
feedback shift register (LFSR). Descrambler XORs with the same sequence. Errors
do not propagate. Used in DVB, some satellite links.

**Multiplicative scrambler**: uses feedback -- the scrambler output feeds back
into the LFSR. Self-synchronizing: the descrambler locks on automatically after
receiving enough bits. But a single bit error propagates for the length of the
LFSR. Used in V.34 modems, SONET/SDH.

## Implementation: Modulator/Demodulator

### OOK (On-Off Keying)

```python
import numpy as np

def ook_mod(bits, fc, fs, sym_len):
    t = np.arange(sym_len) / fs
    carrier = np.cos(2 * np.pi * fc * t)
    return np.concatenate([b * carrier for b in bits])

def ook_demod(signal, fc, fs, sym_len):
    n_sym = len(signal) // sym_len
    bits = []
    for i in range(n_sym):
        chunk = signal[i*sym_len:(i+1)*sym_len]
        energy = np.sum(chunk**2)
        bits.append(1 if energy > sym_len * 0.25 else 0)
    return bits
```

### 2-FSK

```python
def fsk2_mod(bits, f0, f1, fs, sym_len):
    t = np.arange(sym_len) / fs
    s0 = np.cos(2 * np.pi * f0 * t)
    s1 = np.cos(2 * np.pi * f1 * t)
    return np.concatenate([s1 if b else s0 for b in bits])

def fsk2_demod(signal, f0, f1, fs, sym_len):
    t = np.arange(sym_len) / fs
    ref0 = np.cos(2 * np.pi * f0 * t)
    ref1 = np.cos(2 * np.pi * f1 * t)
    bits = []
    for i in range(len(signal) // sym_len):
        chunk = signal[i*sym_len:(i+1)*sym_len]
        e0 = np.abs(np.sum(chunk * ref0))
        e1 = np.abs(np.sum(chunk * ref1))
        bits.append(1 if e1 > e0 else 0)
    return bits
```

### BPSK / QPSK

```python
def bpsk_mod(bits, fc, fs, sym_len):
    t = np.arange(sym_len) / fs
    carrier = np.cos(2 * np.pi * fc * t)
    symbols = [2*b - 1 for b in bits]  # 0->-1, 1->+1
    return np.concatenate([s * carrier for s in symbols])

def bpsk_demod(signal, fc, fs, sym_len):
    t = np.arange(sym_len) / fs
    ref = np.cos(2 * np.pi * fc * t)
    bits = []
    for i in range(len(signal) // sym_len):
        chunk = signal[i*sym_len:(i+1)*sym_len]
        corr = np.sum(chunk * ref)
        bits.append(1 if corr > 0 else 0)
    return bits

def qpsk_mod(bits, fc, fs, sym_len):
    """bits must have even length. pairs: (I, Q)."""
    t = np.arange(sym_len) / fs
    cos_c = np.cos(2 * np.pi * fc * t)
    sin_c = np.sin(2 * np.pi * fc * t)
    out = []
    for i in range(0, len(bits), 2):
        I = 2*bits[i] - 1
        Q = 2*bits[i+1] - 1
        out.append(I * cos_c - Q * sin_c)
    return np.concatenate(out)

def qpsk_demod(signal, fc, fs, sym_len):
    t = np.arange(sym_len) / fs
    cos_c = np.cos(2 * np.pi * fc * t)
    sin_c = np.sin(2 * np.pi * fc * t)
    bits = []
    for i in range(len(signal) // sym_len):
        chunk = signal[i*sym_len:(i+1)*sym_len]
        I = np.sum(chunk * cos_c)
        Q = -np.sum(chunk * sin_c)
        bits.extend([1 if I > 0 else 0, 1 if Q > 0 else 0])
    return bits
```

### 16-QAM

```python
QAM16_MAP = {
    (0,0,0,0): (-3,-3), (0,0,0,1): (-3,-1), (0,0,1,0): (-3,+1), (0,0,1,1): (-3,+3),
    (0,1,0,0): (-1,-3), (0,1,0,1): (-1,-1), (0,1,1,0): (-1,+1), (0,1,1,1): (-1,+3),
    (1,0,0,0): (+1,-3), (1,0,0,1): (+1,-1), (1,0,1,0): (+1,+1), (1,0,1,1): (+1,+3),
    (1,1,0,0): (+3,-3), (1,1,0,1): (+3,-1), (1,1,1,0): (+3,+1), (1,1,1,1): (+3,+3),
}
QAM16_DEMAP = {v: k for k, v in QAM16_MAP.items()}

def qam16_mod(bits, fc, fs, sym_len):
    t = np.arange(sym_len) / fs
    cos_c = np.cos(2 * np.pi * fc * t)
    sin_c = np.sin(2 * np.pi * fc * t)
    out = []
    for i in range(0, len(bits), 4):
        key = tuple(bits[i:i+4])
        I, Q = QAM16_MAP[key]
        out.append((I * cos_c - Q * sin_c) / 3.0)  # normalize
    return np.concatenate(out)

def qam16_demod(signal, fc, fs, sym_len):
    t = np.arange(sym_len) / fs
    cos_c = np.cos(2 * np.pi * fc * t)
    sin_c = np.sin(2 * np.pi * fc * t)
    levels = np.array([-3, -1, 1, 3])
    bits = []
    for i in range(len(signal) // sym_len):
        chunk = signal[i*sym_len:(i+1)*sym_len]
        I_raw = np.sum(chunk * cos_c) * 3.0 * 2 / sym_len
        Q_raw = -np.sum(chunk * sin_c) * 3.0 * 2 / sym_len
        I_q = levels[np.argmin(np.abs(levels - I_raw))]
        Q_q = levels[np.argmin(np.abs(levels - Q_raw))]
        bits.extend(QAM16_DEMAP[(I_q, Q_q)])
    return bits
```

---

**You should now be able to:**

- [ ] Explain ASK/OOK, FSK, PSK, and QAM at the waveform level
- [ ] Calculate bits per symbol for any M-ary modulation (log2(M))
- [ ] Distinguish symbol rate (baud) from bit rate (bps)
- [ ] Explain MSK as minimum-separation FSK with continuous phase
- [ ] Draw the constellation diagram for BPSK, QPSK, 16-QAM
- [ ] Describe block interleaving and why it helps against burst errors
- [ ] Distinguish NRZ, bipolar, biphase, and Manchester encoding
- [ ] Explain additive vs multiplicative scrambling and error propagation
- [ ] Implement mod/demod for OOK, 2-FSK, BPSK, QPSK, and 16-QAM in Python
