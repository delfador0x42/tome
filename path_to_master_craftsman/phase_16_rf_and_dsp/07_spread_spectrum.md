# Spread Spectrum and Channel Access

## Why Spread Spectrum

A conventional signal occupies a narrow bandwidth proportional to its data rate.
Spread spectrum deliberately uses far more bandwidth than needed. Why? Three
reasons: resistance to jamming (the signal is spread thin across a wide band --
a narrowband jammer only hits a fraction), resistance to interference (spread
signals look like noise to narrowband receivers), and multiple access (many
users share the same band with different spreading codes).

## DSSS (Direct Sequence Spread Spectrum)

Multiply each data bit by a much faster pseudo-random chip sequence. If the data
rate is 1 kbit/s and the chip rate is 1 Mchip/s, each bit becomes 1000 chips.
The bandwidth expands by the spreading factor (1000x in this case).

```
transmitted = data_bit XOR chip_sequence
bandwidth = chip_rate (much wider than data_rate)
processing_gain = 10 * log10(chip_rate / data_rate) dB
```

**Reception**: the receiver multiplies by the same chip sequence (despreading).
The desired signal collapses back to narrowband. Any signal not correlated with
the code stays spread -- it becomes wideband noise at the receiver, easily
filtered. An interferer would need to know the code to disrupt communication.

**Processing gain**: the SNR improvement from despreading. 1000x spreading ratio =
30 dB processing gain. A signal 20 dB below the noise floor can be received if
the processing gain exceeds 20 dB.

Used in GPS (C/A code: 1.023 Mchip/s, 1 ms period), IS-95/cdmaOne, 802.11b
(Barker codes, 11 chips).

## FHSS (Frequency Hopping Spread Spectrum)

Instead of spreading each symbol across a wide band, transmit on a narrow band
but rapidly change the carrier frequency according to a pseudo-random hopping
pattern. At any instant the signal is narrowband, but averaged over time it
occupies the entire hopping band.

```
f(t) = hopping_table[prn_sequence[hop_index]]
hop_rate = hops per second
```

**Slow hopping**: multiple symbols per hop. A jammer can follow if it detects
quickly enough. **Fast hopping**: multiple hops per symbol. Much harder to jam --
the jammer must cover the entire hopping band simultaneously (barrage jamming)
or predict the next hop (requires knowing the hopping code).

Used in Bluetooth (79 channels, 1600 hops/s),  radios (SINCGARS hops
across 2320 channels), some JTIDS/Link-16 variants.

**Anti-jam advantage**: the jammer must spread its power across the entire hopping
band. The signal only occupies one channel at a time. Processing gain =
10 * log10(number of hop channels).

## OFDM (Orthogonal Frequency Division Multiplexing)

Divide a wideband channel into many narrow subcarriers. Each subcarrier carries a
low-rate symbol using QAM or PSK. The subcarriers are orthogonal: spaced at
exactly 1/T_symbol Hz so they do not interfere with each other.

```
subcarrier_spacing = 1 / T_symbol
N subcarriers, total bandwidth ~ N * subcarrier_spacing
each subcarrier: independent QAM/PSK symbol
```

**Why OFDM works**: a wideband channel has frequency-selective fading (some
frequencies fade, others do not). Each narrow subcarrier sees flat fading -- much
easier to equalize. A simple one-tap equalizer per subcarrier replaces a complex
wideband equalizer.

**Implementation**: OFDM modulation IS the inverse FFT. Load N complex QAM symbols
into an array, IFFT to get the time-domain waveform. At the receiver, FFT to
recover the symbols. The entire modulator/demodulator is an FFT/IFFT pair.

**Cyclic prefix**: copy the last part of the IFFT output to the beginning. This
guard interval absorbs multipath -- reflections from the previous symbol overlap
with the cyclic prefix, not the data portion. The CP must be longer than the
maximum channel delay spread.

Used in Wi-Fi (802.11a/g/n/ac/ax), LTE/5G, DVB-T, DAB, DSL.

## Channel Access Methods

How multiple users share a communication channel.

### FDM / FDMA (Frequency Division)

Divide the spectrum into non-overlapping bands. Each user gets a dedicated
frequency slot. Guard bands between slots prevent interference. Simple but
wastes spectrum in guard bands and cannot dynamically reallocate.

```
|--user1--|guard|--user2--|guard|--user3--|
```

AM/FM broadcast radio is FDM. AMPS cellular was FDMA.

### TDM / TDMA (Time Division)

All users share the same frequency but transmit in different time slots. Each
user gets periodic slots in a repeating frame. Requires synchronization so users
do not overlap.

```
|--slot1--|--slot2--|--slot3--|--slot1--|--slot2--|...
```

GSM is TDMA (8 time slots per carrier). Satellite links, some  radios.

### CDM / CDMA (Code Division)

All users transmit on the same frequency at the same time. Each user has a unique
spreading code (orthogonal or near-orthogonal). The receiver correlates with the
desired code to extract one user's signal. Other users appear as noise.

```
user1: data XOR code1, transmitted on full band
user2: data XOR code2, transmitted on full band, simultaneously
receiver: correlate with code1 -> recovers user1, user2 is noise
```

Capacity limited by interference from other users (near-far problem: a close
user drowns out a far user unless power control keeps all received powers equal).

IS-95, cdma2000, WCDMA (3G UMTS). GPS uses CDMA (each satellite has a unique
Gold code).

## Decimation and Interpolation

**Decimation**: reduce sample rate by factor M. Keep every M-th sample, discard
the rest. MUST lowpass filter first to prevent aliasing (the filter cuts
everything above the new Nyquist frequency fs/(2M)).

```
downsample by M:
1. lowpass filter, cutoff = fs/(2M)
2. keep every M-th sample
new_rate = fs / M
```

**Interpolation**: increase sample rate by factor L. Insert L-1 zeros between
each sample, then lowpass filter to reconstruct the smooth waveform (the filter
removes imaging artifacts at multiples of the original sample rate).

```
upsample by L:
1. insert L-1 zeros between each sample
2. lowpass filter, cutoff = fs_orig/2, gain = L
new_rate = fs * L
```

**Rational rate change**: upsample by L then downsample by M gives rate change
by L/M. Common in SDR: sample at a convenient hardware rate, then resample in
software to match the signal's symbol rate.

Efficient implementation: polyphase filters compute only the output samples you
keep, avoiding the waste of computing samples that decimation discards.

---

**You should now be able to:**

- [ ] Explain DSSS: chip sequence, despreading, processing gain
- [ ] Calculate DSSS processing gain from chip rate and data rate
- [ ] Explain FHSS: hopping pattern, slow vs fast hopping, anti-jam advantage
- [ ] Describe OFDM: subcarrier orthogonality, cyclic prefix, FFT implementation
- [ ] Explain why OFDM handles frequency-selective fading well
- [ ] Distinguish FDMA, TDMA, and CDMA and name a system using each
- [ ] Perform decimation: filter then downsample
- [ ] Perform interpolation: upsample then filter
- [ ] Explain polyphase filtering for efficient sample rate conversion
