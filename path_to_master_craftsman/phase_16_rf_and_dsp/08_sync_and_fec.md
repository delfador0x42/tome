# Synchronization and Forward Error Correction

## Why Synchronization Is Hard

The transmitter and receiver have independent oscillators. They do not agree on
exact frequency or phase. The receiver does not know when symbols begin. It does
not know where a frame starts. Without solving all three -- frequency sync, clock
recovery, and frame detection -- the receiver produces garbage regardless of how
good the demodulator is. Sync is not optional plumbing. It is the hardest part
of a real receiver.

## Clock Recovery

The receiver must sample at exactly the right instant within each symbol period.
Sample at the eye opening (maximum distance between levels) and you get clean
decisions. Sample at a transition and you get ambiguity.

**Early-late gate**: sample at three points -- early (before expected center),
on-time (expected center), late (after expected center). If early > late, the
clock is ahead -- slow it down. If late > early, speed it up. The error signal
drives a numerically controlled oscillator (NCO) that adjusts sample timing.

**Mueller-Muller**: uses the previous and current decision and sample values to
generate a timing error signal. No need for multiple samples per symbol -- works
at 1 sample/symbol. More common in modern receivers.

**Gardner**: works at 2 samples/symbol. Non-data-aided -- does not need decisions.
Error = (x[n] - x[n-2]) * x[n-1], where x[n] and x[n-2] are at symbol centers
and x[n-1] is the midpoint. Zero when timing is correct.

Implementation: all clock recovery loops are PLLs. The error detector feeds a
loop filter (PI controller), which drives an NCO. The NCO controls an
interpolator that shifts the effective sample point. The loop bandwidth
determines how fast it tracks timing drift vs how much jitter it introduces.

## Frequency Synchronization

If the receiver's local oscillator is off by delta_f from the transmitter's
carrier, every symbol rotates in the constellation by 2*pi*delta_f*T_symbol
relative to the previous symbol. After enough symbols, the constellation spins
into an unrecognizable blur.

**Coarse frequency estimation**: FFT the received signal. For PSK, raise to the
M-th power to remove modulation (BPSK: square, QPSK: raise to 4th), then find
the spectral peak. It appears at M * delta_f. Divide by M to get the offset.

**Fine frequency tracking**: a PLL tracks the residual offset. After coarse
correction, the remaining error is small enough for a narrowband loop. The
Costas loop is the classic architecture for PSK: it locks onto the carrier
using the I and Q signals to generate an error signal that is modulation-
insensitive.

**AFC (Automatic Frequency Control)**: in FSK systems, measure the DC offset of
the discriminator output. Nonzero DC means the center frequency is off. Feed
back to correct the local oscillator.

## Frame Detection

The receiver must identify where a data frame begins in the continuous bit
stream. Without this, you cannot delineate packets, apply FEC, or extract
payload.

**Preamble**: a known bit pattern at the start of each frame. The receiver
correlates the incoming bits with the expected preamble. When the correlation
exceeds a threshold, a frame has been found. Longer preambles are more reliable
but waste throughput.

**Sync word (syncword)**: a specific pattern that marks the frame boundary.
Often combined with the preamble. The correlation must be sharp -- the pattern
should have low auto-correlation sidelobes (Barker codes are good for this).

**Implementation**: sliding correlator. At each bit position, compute
correlation with the sync word. Peak marks the frame start.

```python
import numpy as np

def find_sync(bits, syncword):
    """Find frame start via correlation with syncword."""
    sync = np.array(syncword) * 2 - 1   # map 0/1 -> -1/+1
    data = np.array(bits) * 2 - 1
    corr = np.correlate(data, sync, mode='valid')
    threshold = len(syncword) * 0.8
    peaks = np.where(corr > threshold)[0]
    return peaks
```

## Data Integrity: Detection and Correction

### Repetition Codes

Repeat each bit N times. Majority vote at receiver. Rate = 1/N (terrible
efficiency). Simple but wastes bandwidth. Only useful for extremely noisy
channels where nothing else works.

### Bit Error Rate (BER)

The fraction of received bits that are wrong. BER = errors / total_bits.
BER of 10^-3 means one error per thousand bits. For voice, 10^-3 is acceptable.
For data, 10^-6 or better is required. FEC coding improves BER for a given SNR
at the cost of bandwidth (code rate < 1).

### Parity, Checksum, CRC

**Parity bit**: one extra bit, XOR of all data bits. Detects any single bit error.
Cannot correct. Cannot detect even numbers of errors.

**Checksum**: sum of data words modulo some value. IP header checksum is 16-bit
ones-complement sum. Detects most errors but not all reorderings.

**CRC (Cyclic Redundancy Check)**: polynomial division over GF(2). The remainder
is appended to the data. Detects all burst errors up to the CRC length, all
odd numbers of errors, and most other error patterns. CRC-32 is standard for
Ethernet, ZIP, PNG. Not a hash -- designed for detection, not security.

```python
def crc8(data, poly=0x07):
    """CRC-8 with polynomial x^8 + x^2 + x + 1."""
    crc = 0x00
    for byte in data:
        crc ^= byte
        for _ in range(8):
            if crc & 0x80:
                crc = (crc << 1) ^ poly
            else:
                crc <<= 1
            crc &= 0xFF
    return crc
```

### Forward Error Correction (FEC)

Add redundancy so the receiver can correct errors without retransmission.

**Reed-Solomon codes**: block codes that work on symbols (groups of bits). Adds
2t parity symbols to correct up to t symbol errors. Excels at burst errors
because a burst that corrupts one symbol is one error regardless of how many
bits within the symbol are wrong. Used in CDs, DVDs, QR codes, DVB, deep-space
communication.

**Block codes**: encode k data bits into n code bits (n > k). Code rate R = k/n.
Hamming codes correct 1 error per block. BCH codes are a generalization.

**Convolutional codes**: encode data bit-by-bit using a shift register and XOR
taps. Characterized by constraint length K and code rate. Decoded with the
Viterbi algorithm (finds the most likely bit sequence through a trellis).
Used in GSM, 802.11a/g, satellite links.

**Turbo codes**: two convolutional encoders with an interleaver between them.
Iterative soft decoding approaches Shannon capacity within ~1 dB. Used in 3G,
deep-space (Voyager), LTE.

**LDPC (Low-Density Parity-Check)**: sparse parity-check matrix. Iterative
belief-propagation decoding. Performance matches or exceeds turbo codes. Used
in 802.11n/ac/ax (Wi-Fi), DVB-S2, 5G NR.

## Implementing Sync in Code

### Clock Recovery (Python Skeleton)

```python
def mueller_muller(samples, sps):
    """Timing recovery at 2 samples/symbol using M&M."""
    mu = 0.0       # fractional sample offset
    out = []
    k = 0
    prev_sample = 0.0
    prev_decision = 0
    gain = 0.01    # loop gain
    while k < len(samples) - sps:
        idx = int(k + mu)
        if idx >= len(samples):
            break
        sample = samples[idx]
        decision = 1 if sample > 0 else -1
        error = prev_decision * sample - decision * prev_sample
        mu += gain * error
        out.append(sample)
        prev_sample = sample
        prev_decision = decision
        k += sps
    return np.array(out)
```

### Frequency Offset Estimation

```python
def estimate_freq_offset_bpsk(signal, fs):
    """Coarse freq offset for BPSK: square to remove modulation."""
    squared = signal ** 2
    N = len(squared)
    X = np.fft.fft(squared)
    freqs = np.fft.fftfreq(N, 1/fs)
    peak = np.argmax(np.abs(X))
    return freqs[peak] / 2   # divide by 2 because we squared
```

### Frame Sync

```python
def frame_sync(bits, syncword, frame_len):
    """Extract frames using sync word correlation."""
    sync_pos = find_sync(bits, syncword)
    frames = []
    for pos in sync_pos:
        start = pos + len(syncword)
        end = start + frame_len
        if end <= len(bits):
            frames.append(bits[start:end])
    return frames
```

---

**You should now be able to:**

- [ ] Explain why clock recovery, frequency sync, and frame sync are essential
- [ ] Describe early-late, Gardner, and Mueller-Muller timing recovery
- [ ] Estimate frequency offset by raising signal to M-th power and FFT
- [ ] Implement a sliding correlator for sync word detection
- [ ] Calculate BER and explain what BER levels are acceptable for voice vs data
- [ ] Distinguish parity, checksum, and CRC for error detection
- [ ] Implement CRC-8 in Python
- [ ] Explain Reed-Solomon, convolutional, turbo, and LDPC codes
- [ ] Describe the Viterbi algorithm's role in decoding convolutional codes
