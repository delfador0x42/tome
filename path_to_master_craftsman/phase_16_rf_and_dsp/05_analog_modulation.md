# Analog Modulation

## Why Modulation

Baseband signals (voice at 300-3400 Hz, for example) cannot travel far wirelessly.
Antenna size must be a significant fraction of wavelength -- at 3 kHz, that is
100 km. Modulation shifts the signal to a higher carrier frequency where antennas
are practical (at 1 GHz, a quarter-wave antenna is 7.5 cm). Modulation also lets
multiple signals share the spectrum by using different carrier frequencies.

## Amplitude Modulation (AM)

The message signal varies the carrier's amplitude. Carrier: A_c * cos(2*pi*f_c*t).
Message: m(t), normalized so |m(t)| <= 1.

```
s(t) = A_c * [1 + mu * m(t)] * cos(2*pi*f_c*t)
```

mu is the modulation index (0 to 1). At mu = 1 (100% modulation), the envelope
drops to zero at negative peaks. At mu > 1, overmodulation causes distortion.

**Spectrum**: carrier at f_c, upper sideband at f_c + f_m, lower sideband at
f_c - f_m. Bandwidth = 2 * max(f_m). The carrier carries no information -- it
wastes at least 50% of the transmitted power.

**Detection**: envelope detector. A diode, resistor, and capacitor. Trace the
peaks of the RF waveform -- that is the message. Cheap, simple. AM broadcast
radio works this way since the 1920s.

**Characteristics**: simple transmitter and receiver. Bandwidth-inefficient
(two sidebands carry the same information). Power-inefficient (carrier wastes
energy). Susceptible to noise (noise directly corrupts amplitude). Still used
for broadcast AM, aviation radio, some telemetry.

## Frequency Modulation (FM)

The message signal varies the carrier's instantaneous frequency.

```
s(t) = A_c * cos(2*pi*f_c*t + 2*pi*k_f * integral(m(tau) d_tau))
```

k_f is the frequency sensitivity (Hz/volt). The instantaneous frequency is
f_c + k_f * m(t). When m(t) is positive, frequency increases. Negative,
frequency decreases.

**Modulation index**: beta = delta_f / f_m, where delta_f = k_f * max(|m(t)|)
is the peak frequency deviation and f_m is the maximum message frequency.
Narrowband FM: beta << 1, bandwidth ~ 2*f_m (like AM).
Wideband FM: beta >> 1, bandwidth ~ 2*(delta_f + f_m) (Carson's rule).

**FM broadcast**: delta_f = 75 kHz, f_m = 15 kHz, beta = 5, bandwidth ~ 180 kHz.
Channels spaced 200 kHz apart.

**Detection**: frequency discriminator converts frequency variations back to
amplitude. PLL (phase-locked loop) is the modern approach: lock onto the carrier,
the error signal IS the demodulated message.

**Characteristics**: constant envelope -- amplitude stays fixed. This makes FM
resistant to amplitude noise and allows class-C amplifiers (efficient, nonlinear).
Better noise performance than AM at the cost of wider bandwidth. FM trades
bandwidth for SNR -- wider deviation = more bandwidth but better noise rejection.

## Phase Modulation (PM)

The message signal varies the carrier's phase directly.

```
s(t) = A_c * cos(2*pi*f_c*t + k_p * m(t))
```

k_p is the phase sensitivity (radians/volt). The spectrum and bandwidth are
similar to FM. In fact, FM and PM are closely related: FM of m(t) is equivalent
to PM of the integral of m(t). Any FM modulator becomes a PM modulator with a
differentiator at the input, and vice versa.

**Characteristics**: constant envelope like FM. Phase detection requires coherent
reception (you need a reference carrier). Used less in analog systems but is the
foundation of digital PSK modulation.

## Double-Sideband (DSB)

Standard AM wastes power on the carrier. Remove it:

```
s(t) = A_c * m(t) * cos(2*pi*f_c*t)
```

This is DSB-SC (suppressed carrier). All power goes into the information-carrying
sidebands. But you can no longer use an envelope detector -- the envelope goes
through zero when m(t) crosses zero. You need coherent detection: multiply by a
local carrier synchronized to the transmitter, then lowpass filter.

**DSB-FC**: DSB with full carrier (standard AM). Envelope detection works but
power is wasted on the carrier.

Bandwidth is still 2*f_m -- both sidebands are present and carry identical
information.

## Single-Sideband (SSB)

Both sidebands carry the same information. Transmit only one -- cut bandwidth
in half and save 3 dB of power.

```
Bandwidth = f_m  (half of DSB)
```

**Generation**: filter method (bandpass filter one sideband) or phasing method
(Hilbert transform to cancel one sideband). The filter method needs a sharp
filter at the carrier frequency. The phasing method needs precise 90-degree
phase shifts across all message frequencies.

**Detection**: requires coherent reception with precise frequency reference. A
small frequency error shifts all audio by that amount (makes voices sound wrong).
Used in HF/shortwave amateur radio,  HF, some aircraft radio. Extremely
bandwidth-efficient for voice.

## Pulse Position Modulation (PPM)

Analog modulation of pulse position. A periodic sequence of narrow pulses where
the timing of each pulse varies proportionally to the message amplitude.

```
Reference pulse at t = n*T
PPM pulse at t = n*T + k*m(n*T)
```

k is the position sensitivity. The pulse amplitude and width stay constant --
only the timing changes. Resistant to amplitude noise. Used in optical
communication, UWB (ultra-wideband), and some telemetry/control systems.

**Detection**: measure the time difference between the PPM pulse and a reference
clock. The time offset is the demodulated sample.

**Characteristics**: requires tight synchronization. Low duty cycle means high
peak power but low average power. Good for power-limited systems.

---

**You should now be able to:**

- [ ] Explain why modulation is necessary (antenna size, spectrum sharing)
- [ ] Write the mathematical expression for AM, FM, and PM
- [ ] Calculate AM bandwidth (2 * max message frequency)
- [ ] Calculate FM bandwidth using Carson's rule
- [ ] Explain why FM is more noise-resistant than AM (constant envelope)
- [ ] Describe the relationship between FM and PM (integral/derivative)
- [ ] Distinguish DSB-SC, DSB-FC, and SSB; state bandwidth of each
- [ ] Explain PPM: what varies, what stays constant, where it is used
- [ ] Explain coherent vs non-coherent (envelope) detection
