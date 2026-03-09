# Communication Theory

## The Communication Model

Every communication system has five elements. No exceptions.

**Message**: the information to transmit. Bits, voice, video, telemetry. The
source generates it. Information theory quantifies it in bits -- the minimum
number of binary decisions needed to describe the message.

**Carrier**: the physical phenomenon that transports the message. An RF wave, a
laser beam, a voltage on a wire. The carrier has a frequency, amplitude, and
phase. Modulation imprints the message onto the carrier by varying one or more
of these properties.

**Channel**: the medium between transmitter and receiver. Free space, coaxial
cable, fiber optic, the ionosphere. Every channel distorts the signal: it
attenuates, delays, reflects, refracts, and adds noise. Modeling the channel
determines what data rate is achievable.

**Destination**: the receiver that extracts the message from the carrier. It must
undo the modulation (demodulate), correct errors, and deliver the original
information. The receiver fights noise, interference, and channel distortion.

**Noise**: unwanted energy that corrupts the signal. Thermal noise (from electron
motion, present everywhere), interference (other transmitters), quantization
noise (ADC rounding). The fundamental limit on communication is the ratio of
signal power to noise power.

## Nyquist Theorem

A bandlimited signal with maximum frequency B can be perfectly reconstructed
from samples taken at rate fs >= 2B. The minimum rate 2B is the Nyquist rate.

```
fs >= 2 * B_max
```

Sample below 2B and you get aliasing: high frequencies fold back as phantom low
frequencies, irrecoverably corrupting the signal. The anti-aliasing filter before
the ADC must kill everything above fs/2.

**Nyquist capacity**: for a noiseless channel with bandwidth B using M signal
levels, the maximum data rate is:

```
C = 2B * log2(M)  bits/second
```

More signal levels = more bits per symbol. But more levels means smaller spacing,
which means noise causes errors. This leads to Shannon.

## Shannon-Hartley Theorem

The maximum error-free data rate through a noisy channel:

```
C = B * log2(1 + S/N)  bits/second
```

B = bandwidth in Hz, S/N = signal-to-noise ratio (linear, not dB).
This is a hard ceiling. No coding scheme, no modulation, no cleverness can
exceed it. You can approach it (modern codes like turbo and LDPC get within
a fraction of a dB), but never beat it.

**Implications**:
- Double the bandwidth, double the capacity
- Doubling S/N adds only one bit/s/Hz (diminishing returns)
- At S/N = 0 dB (signal equals noise), C = B * 1 = B bits/s
- This theorem is why wideband spread spectrum works at low SNR

## Serial vs Parallel Communication

**Serial**: bits sent one at a time on a single channel. Simpler hardware, one
wire/frequency. UART, SPI, USB, most RF links. Higher symbol rate needed for
high data rates.

**Parallel**: multiple bits sent simultaneously on separate channels. Higher
aggregate rate for same per-channel symbol rate. Ethernet uses multiple twisted
pairs. OFDM divides one wideband channel into many narrow subcarriers --
effectively parallel communication in frequency.

The trend: serial physical layer with parallel logical structure. OFDM is
serial in that it uses one RF channel, but parallel in that it transmits on
thousands of subcarriers simultaneously.

## Decibel Scale

The decibel expresses power ratios logarithmically. RF people think in dB
because signal chains multiply: amplifiers, attenuators, cable losses, antenna
gains. In dB, multiplication becomes addition. Mental arithmetic instead of
calculator gymnastics.

```
Power ratio in dB:  P_dB = 10 * log10(P2 / P1)
Voltage ratio in dB: V_dB = 20 * log10(V2 / V1)
```

**Key values** (memorize these):

| Ratio    | dB   | Meaning              |
|----------|------|----------------------|
| 1        | 0    | No change            |
| 2        | +3   | Double power         |
| 1/2      | -3   | Half power           |
| 10       | +10  | 10x power            |
| 100      | +20  | 100x power           |
| 1000     | +30  | 1000x power          |
| 1/1000   | -30  | 1/1000th power       |

**dBm**: decibels relative to 1 milliwatt. Absolute power.

```
P_dBm = 10 * log10(P_watts / 0.001)
0 dBm = 1 mW
+30 dBm = 1 W
+20 dBm = 100 mW
-30 dBm = 1 microwatt
```

**dBW**: decibels relative to 1 watt. P_dBW = P_dBm - 30.

**Conversions**: dBm + dB gain = dBm. You can add gains (dB) to absolute levels
(dBm) freely. A +10 dBm signal through a +20 dB amplifier = +30 dBm.
A +30 dBm signal through 15 dB cable loss = +15 dBm.

---

**You should now be able to:**

- [ ] Name and explain the five elements of a communication system
- [ ] State the Nyquist sampling theorem and what happens when violated
- [ ] Calculate channel capacity using Shannon's formula
- [ ] Explain why Shannon capacity is a hard ceiling no system can exceed
- [ ] Distinguish serial and parallel communication strategies
- [ ] Convert between linear power ratios and dB
- [ ] Convert between watts, dBm, and dBW
- [ ] Add dB gains and losses in a signal chain mentally
