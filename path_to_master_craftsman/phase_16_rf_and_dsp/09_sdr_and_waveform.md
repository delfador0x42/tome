# SDR and Waveform Analysis

## IQ Data: The Universal Representation

Every SDR produces IQ data. I = in-phase, Q = quadrature. Together they form a
complex baseband signal: s[n] = I[n] + j*Q[n]. This is not an engineering
convenience -- it IS the signal. The IQ pair completely describes the
instantaneous amplitude and phase:

```
amplitude = sqrt(I^2 + Q^2)
phase     = atan2(Q, I)
frequency = d(phase)/dt   (instantaneous frequency is rate of phase change)
```

The SDR hardware: antenna receives RF, mixer multiplies by a local oscillator
at the carrier frequency, producing baseband. Two mixers: one with cos(2*pi*fc*t)
gives I, one with sin(2*pi*fc*t) gives Q. The ADC samples both. The sample rate
determines the bandwidth you can observe: bandwidth = sample_rate (complex
sampling -- no factor of 2).

IQ data files are typically interleaved: I0, Q0, I1, Q1, I2, Q2, ...
Common formats: 8-bit signed integers (RTL-SDR), 16-bit signed integers
(HackRF), 32-bit floats (GNU Radio).

```python
import numpy as np

# Read RTL-SDR raw IQ (unsigned 8-bit, offset binary)
raw = np.fromfile('capture.raw', dtype=np.uint8)
iq = (raw[0::2] - 127.5) + 1j * (raw[1::2] - 127.5)

# Read 32-bit float complex (GNU Radio format)
iq = np.fromfile('capture.cf32', dtype=np.complex64)
```

## Setting Up SDR for Signal Capture

**Hardware**: RTL-SDR ($20, 24-1766 MHz, 2.4 MHz bandwidth), HackRF ($300,
1-6000 MHz, 20 MHz bandwidth, TX capable), USRP ($1k-10k, research grade),
LimeSDR ($300, 100 kHz-3.8 GHz, full duplex).

**Capture workflow**:
1. Set center frequency to the signal of interest
2. Set sample rate wide enough to capture the full signal bandwidth
3. Set gain -- too low and you miss weak signals, too high and strong signals
   clip the ADC (saturate). Start with AGC off, increase manual gain until
   noise floor rises ~10 dB above the ADC quantization noise
4. Capture to file for offline analysis, or stream to GNU Radio for real-time

```bash
# RTL-SDR capture: 433.92 MHz, 2.4 Msps, gain 40 dB, 10 seconds
rtl_sdr -f 433920000 -s 2400000 -g 40 -n 24000000 capture.raw

# HackRF capture
hackrf_transfer -r capture.raw -f 433920000 -s 8000000 -l 32 -g 20
```

**Frequency calibration**: cheap oscillators drift. RTL-SDR has ~60 ppm error.
Calibrate against a known signal (GSM base station, NOAA weather satellite).

## Identifying Modulation from IQ Data

### FSK

In the spectrogram (waterfall): distinct frequency lines that alternate. Two
lines for 2-FSK, four for 4-FSK. The spacing between lines is the frequency
deviation.

In IQ: the phase rotates at a constant rate during each symbol (positive rate for
one frequency, negative for the other). Plot instantaneous frequency
(diff(unwrap(angle(iq)))): it jumps between discrete levels.

```python
phase = np.unwrap(np.angle(iq))
freq_inst = np.diff(phase) * fs / (2 * np.pi)
# FSK shows discrete levels in freq_inst
```

### FM (analog)

Like FSK but the instantaneous frequency varies continuously rather than jumping
between discrete levels. The frequency deviation is proportional to the audio
waveform. The spectrogram shows a wider, continuous smear around the carrier.

### BPSK / QPSK

**BPSK**: constellation has two clusters on the real axis (or rotated). The phase
jumps between two values 180 degrees apart.

**QPSK**: four clusters at 90-degree intervals. Scatter plot of I vs Q shows four
point clouds.

```python
import matplotlib.pyplot as plt
# After timing recovery, plot constellation
plt.scatter(iq.real, iq.imag, s=1, alpha=0.1)
# BPSK: two horizontal clusters. QPSK: four clusters.
```

Phase transitions between symbols: BPSK changes 0 or 180 degrees. QPSK changes
0, 90, 180, or 270 degrees.

### PPM / OOK

**OOK**: amplitude plot shows clear on/off pattern. Power envelope is rectangular.
Spectrogram shows the carrier appearing and disappearing.

**PPM**: regular pulse bursts where the timing varies. Amplitude is constant. The
information is in the time difference between pulses. Look for consistent pulse
shapes with varying inter-pulse gaps.

## Identifying Signal Parameters

Given an unknown signal, extract these parameters systematically:

**Center frequency (fc)**: where the signal is centered in the spectrum. Found
from the spectral peak or from tuning information if you know the capture setup.

**Bandwidth (BW)**: measure the spectral occupancy at -3 dB (half power) or
-20 dB points. For FSK: BW ~ deviation * 2 + symbol_rate. For PSK/QAM: BW ~
symbol_rate * (1 + rolloff). For OFDM: N * subcarrier_spacing.

**Frequency deviation (FSK)**: distance from center frequency to each tone.
Measure from the spectrogram or from the instantaneous frequency histogram
peaks.

**Burst length**: for TDMA or packet-based signals, measure the time duration
of each transmission burst. Use the power envelope.

**Baud rate (symbol rate)**: the inverse of symbol duration. Measure from:
- Timing between transitions in the time-domain waveform
- Cyclostationary analysis: FFT of |signal|^2 shows spectral line at the
  symbol rate
- Width of the main spectral lobe (for PSK: lobe width ~ symbol_rate)

**Bit rate**: baud_rate * bits_per_symbol. Need to identify modulation type first
to know bits_per_symbol.

**Preamble**: the known pattern at the start of each burst. Look for repeated
patterns across multiple bursts. Often alternating 1/0 (good for clock recovery)
followed by a sync word.

**Frame structure**: preamble | sync word | header | payload | CRC/checksum.
Capture multiple frames, align on the sync word, and look for fixed fields
(header) vs variable fields (payload). Fixed bytes that are the same across all
frames are protocol overhead. Bytes that change are data or counters.

**Data fields**: correlate field values with observed behavior. A field that
increments is a counter or sequence number. A field that changes when a button
is pressed is a command byte. The last 1-4 bytes are likely CRC.

## GNU Radio: Frequency Hopping Flowgraph

GNU Radio is a signal processing toolkit. Flowgraphs connect blocks: sources,
filters, demodulators, sinks. Each block processes streams of samples.

A frequency-hopping receiver flowgraph:

```
[SDR Source] -> [Channelizer (PFB)] -> [Hop Detector] -> [Demodulator] -> [Sink]
```

**Polyphase filter bank (PFB) channelizer**: splits the wideband input into
N narrowband channels simultaneously. Each channel covers one hop frequency.
More efficient than N separate filters.

**Hop detector**: monitors energy across channels. When energy appears in a
channel, route that channel to the demodulator. When it disappears, stop.

```python
# Simplified GNU Radio Python flowgraph outline for FHSS reception
from gnuradio import gr, blocks, filter, analog

class fhss_receiver(gr.top_block):
    def __init__(self, center_freq, samp_rate, n_channels):
        gr.top_block.__init__(self)
        # SDR source (e.g., osmosdr)
        self.source = osmosdr.source(args="")
        self.source.set_sample_rate(samp_rate)
        self.source.set_center_freq(center_freq)
        # PFB channelizer: split into n_channels
        channel_bw = samp_rate / n_channels
        taps = filter.firdes.low_pass(1, samp_rate, channel_bw/2, channel_bw/10)
        self.channelizer = filter.pfb.channelizer_ccf(n_channels, taps)
        self.connect(self.source, self.channelizer)
        # Connect each channel to energy detector + demodulator
        for i in range(n_channels):
            detector = energy_detect_block(threshold=-40)
            demod = fsk_demod_block(channel_bw)
            self.connect((self.channelizer, i), detector, demod)
```

The PFB channelizer is the key block. It implements an efficient M-channel filter
bank using the polyphase decomposition of a prototype lowpass filter. Instead of
M separate filter-and-downsample chains, it uses one set of polyphase subfilters
feeding an M-point IFFT. Computational cost: order of M*log(M) per input sample
instead of M*N (where N is the filter length).

---

**You should now be able to:**

- [ ] Explain IQ data: what I and Q represent, how to compute amplitude/phase/freq
- [ ] Read IQ files from RTL-SDR and GNU Radio formats in Python
- [ ] Set up an SDR capture: frequency, sample rate, gain, calibration
- [ ] Identify FSK, FM, PSK, OOK, and PPM from spectrogram and constellation plots
- [ ] Extract signal parameters: center freq, bandwidth, deviation, baud rate
- [ ] Identify preamble, sync word, and frame structure from captured signals
- [ ] Describe a GNU Radio flowgraph for frequency-hopping reception
- [ ] Explain the PFB channelizer and why it is efficient for wideband monitoring
