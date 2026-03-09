# Radio Architecture

## SDR Signal Chain

Every software-defined radio follows the same signal path. Understanding each
component tells you what limits performance and where signals get corrupted.

**Antenna**: converts electromagnetic waves to voltage (receive) or voltage to
EM waves (transmit). The antenna determines what frequencies you can receive
and from which directions. Covered in detail in the antennas chapter.

**LNA (Low-Noise Amplifier)**: the first active component after the antenna. Its
job: amplify the weak received signal while adding as little noise as possible.
The noise figure of the LNA dominates the entire receiver's noise figure
(Friis formula -- the first stage matters most). Typical LNA: 15-30 dB gain,
0.5-3 dB noise figure. If the LNA is bad, nothing downstream can fix it.

**Filters**: remove unwanted signals before they reach the mixer and ADC.
Bandpass filter passes the band of interest, rejects out-of-band signals that
would otherwise overwhelm the desired signal or alias after sampling. SAW
(Surface Acoustic Wave) filters for fixed-frequency applications. Tunable
filters for wideband SDRs are harder -- often the SDR relies on the ADC
dynamic range and digital filtering.

**LO (Local Oscillator)**: generates the reference frequency for the mixer. The
LO frequency determines what RF frequency gets converted to baseband (or IF).
Phase noise of the LO directly degrades receiver sensitivity -- a noisy LO
smears the received signal in frequency. Crystal oscillators, PLLs, and
synthesizers generate the LO.

**Mixer**: multiplies RF signal by LO to produce sum and difference frequencies.
The difference (RF - LO) becomes the baseband or IF signal. In direct-conversion
(zero-IF) receivers, LO = carrier frequency, output is baseband IQ directly.
In superheterodyne receivers, LO converts to an intermediate frequency (IF) for
filtering, then a second mixer converts to baseband.

**ADC (Analog-to-Digital Converter)**: samples the analog signal at discrete
time intervals and quantizes to discrete amplitude levels. Key specs: sample
rate (determines bandwidth), resolution (bits -- determines dynamic range,
~6 dB per bit), and spurious-free dynamic range (SFDR). A 12-bit ADC at 40 Msps
gives 20 MHz bandwidth and ~72 dB dynamic range.

**DSP Core**: where the software lives. In an SDR, digital signal processing
implements: digital downconversion (DDC), filtering, demodulation, decoding.
On a general processor (x86/ARM), this is C/Python code. On an FPGA, it is
hardware logic running at wire speed.

## Amplifiers

### Pin/Pout (Transfer Curve)

Plot output power vs input power. In the linear region, the relationship is a
straight line with slope = gain (in dB). Increase input power and eventually
the output saturates -- it cannot increase further. The amplifier compresses.

### Linearity

A linear amplifier: output = gain * input, exactly. Real amplifiers deviate from
this as input power increases. Nonlinearity creates harmonics and intermodulation
products (new frequencies that were not in the input).

### Gain Compression (P1dB)

The 1-dB compression point (P1dB): the output power at which gain drops 1 dB
below the ideal linear gain. Below P1dB, the amplifier is approximately linear.
Above it, distortion becomes significant.

```
Linear region:  Pout = Pin + Gain (dB)
At P1dB:        Pout = Pin + Gain - 1 dB
Above P1dB:     output saturates, harmonics appear
```

For communication signals, operate the amplifier several dB below P1dB (back-off)
to keep distortion acceptable. High-order QAM (64-QAM, 256-QAM) requires more
back-off than BPSK because constellation points are closer together.

### IP3 (Third-Order Intercept Point)

When two signals at frequencies f1 and f2 enter a nonlinear amplifier, they
produce intermodulation products at 2f1-f2 and 2f2-f1 (third-order products).
These fall near the desired signals and cannot be filtered out.

IP3 is the theoretical power where the fundamental and third-order product
lines intersect (in practice, the amplifier saturates before reaching IP3).
Higher IP3 = better linearity.

```
IIP3 (input IP3): OIP3 - Gain
OIP3 (output IP3): measured at the output
```

Rule of thumb: P1dB is about 10 dB below OIP3.

## Link Budget Analysis

A link budget accounts for every gain and loss between transmitter and receiver
to determine if the received signal is strong enough to demodulate.

```
P_received = P_tx + G_tx - L_path + G_rx - L_misc
```

The components:

**Transmit power (P_tx)**: power at the transmitter output, dBm or dBW.

**Transmit antenna gain (G_tx)**: how much the antenna focuses energy. dBi
(relative to isotropic) or dBd (relative to dipole, dBi = dBd + 2.15).

**Path loss (L_path)**: free-space path loss for distance d and frequency f:
```
FSPL = 20*log10(d) + 20*log10(f) + 20*log10(4*pi/c)  dB
     = 32.45 + 20*log10(f_MHz) + 20*log10(d_km)       dB
```
Doubles in dB for every doubling of distance (6 dB). Doubles for every doubling
of frequency (6 dB). This is why higher frequencies have shorter range.

**Receive antenna gain (G_rx)**: same as transmit gain, by reciprocity.

**Miscellaneous losses (L_misc)**: cable losses, connector losses, atmospheric
absorption, rain fade, body loss, polarization mismatch.

**Noise floor**: P_noise = kTB = -174 dBm/Hz + 10*log10(B_Hz). At room
temperature (290K) and 1 Hz bandwidth, thermal noise is -174 dBm.

**Required SNR**: depends on modulation and coding. BPSK needs ~10 dB for
BER 10^-6. 64-QAM needs ~27 dB.

**Link margin**: P_received - P_noise - required_SNR. Positive margin = link
works. Negative = does not. Design for 5-15 dB margin to handle fading and
variations.

## FPGA in DSP

### FPGA vs General Processor

| Property        | FPGA                         | CPU/GPU                       |
|-----------------|------------------------------|-------------------------------|
| Latency         | Deterministic, nanoseconds   | Variable, microseconds+       |
| Parallelism     | Massive (thousands of MACs)  | Limited (SIMD, cores)         |
| Throughput      | GHz sample rates possible    | Limited by bus/memory          |
| Flexibility     | Reconfigurable but slow      | Software changes instantly     |
| Development     | HDL (Verilog/VHDL), hard     | C/Python, easier              |
| Power           | Moderate                     | High (CPU), very high (GPU)   |

### FPGA DSP Applications

**Digital downconversion (DDC)**: the ADC samples at a high rate (e.g., 100 Msps).
The signal of interest occupies a narrow band. The FPGA multiplies by a complex
NCO to shift the signal to baseband, then decimates to a lower rate that the CPU
can handle.

**Channelization**: split a wideband digitized spectrum into hundreds of narrowband
channels simultaneously using polyphase filter banks. Used in surveillance
receivers and base stations.

**Real-time filtering**: FIR filters with hundreds of taps running at full ADC
rate. A CPU cannot keep up; an FPGA implements the multiply-accumulate pipeline
directly in logic.

**Pulse detection and characterization**: for radar and SIGINT, detect short
pulses (microseconds), measure their parameters (frequency, width, amplitude,
time of arrival), and tag them in real time. Latency requirements (sub-
microsecond) preclude software processing.

---

**You should now be able to:**

- [ ] Trace the signal path through an SDR: antenna, LNA, filter, mixer, ADC, DSP
- [ ] Explain why the LNA noise figure dominates overall receiver noise (Friis)
- [ ] Define P1dB and explain gain compression
- [ ] Define IP3 and explain third-order intermodulation products
- [ ] Compute free-space path loss given distance and frequency
- [ ] Perform a complete link budget: P_tx + G_tx - L_path + G_rx - L_misc
- [ ] Calculate thermal noise floor: -174 + 10*log10(BW)
- [ ] Explain when FPGA is preferred over CPU for DSP tasks
- [ ] Name three FPGA DSP applications: DDC, channelization, pulse detection
