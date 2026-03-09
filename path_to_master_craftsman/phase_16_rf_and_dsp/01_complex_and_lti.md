# Complex Numbers and LTI Systems

## Why Complex Numbers Matter in RF

Every RF signal is a sinusoid. A sinusoid has amplitude and phase. Tracking both
with separate variables is painful. A complex number encodes both in one object.
The entire field of signal processing is built on this representation. If you
cannot think in complex numbers fluently, you cannot do RF work.

## Rectangular Form

A complex number z = a + jb, where a is the real part, b is the imaginary part,
and j = sqrt(-1). Engineers use j because i means current.

```
z = 3 + j4
Re(z) = 3
Im(z) = 4
```

**Addition/subtraction**: operate on real and imaginary parts independently.

```
z1 = 3 + j4,  z2 = 1 - j2
z1 + z2 = 4 + j2
z1 - z2 = 2 + j6
```

## Polar Form

z = r * angle(theta), where r = |z| = sqrt(a^2 + b^2), theta = atan2(b, a).

```
z = 3 + j4
|z| = sqrt(9 + 16) = 5
theta = atan2(4, 3) = 53.13 degrees
Polar: 5 * angle(53.13)
```

**Multiplication**: multiply magnitudes, add angles.
**Division**: divide magnitudes, subtract angles.
This is why polar form dominates RF -- cascading gains and phase shifts is just
multiplication.

## Exponential Form (Euler's)

z = r * e^(j*theta). Euler's formula: e^(j*theta) = cos(theta) + j*sin(theta).

This is not notation. It is the actual Taylor series of e^x evaluated at jx.
A rotating phasor e^(j*2*pi*f*t) traces a circle in the complex plane at
frequency f. Real signals are the real part of this rotation.

```
cos(2*pi*f*t) = Re{ e^(j*2*pi*f*t) }
```

Every sinusoidal signal is a spinning complex exponential. This is the deepest
insight in signal processing.

## Conjugate

z* = a - jb. Flip the imaginary part. In polar: same magnitude, negate angle.

Key property: z * z* = |z|^2 (a purely real number).
Used everywhere: power computation, matched filtering, correlation.

## Exponentiation

z^n = r^n * e^(j*n*theta). Raise magnitude to the n-th power, multiply angle by n.
For BPSK signals (phase 0 or pi), squaring removes the modulation:
(e^(j*pi))^2 = e^(j*2*pi) = 1. This is how you recover carrier frequency.

## LTI Systems

Linear Time-Invariant systems are the mathematical framework for everything in
signal processing: filters, amplifiers, channels, antennas.

### Linearity

If input x1 produces output y1, and x2 produces y2, then:
- a*x1 produces a*y1 (scaling)
- x1 + x2 produces y1 + y2 (superposition)

Why this matters: you can analyze complex signals by decomposing them into simple
components, processing each independently, and summing the results. Without
linearity, you cannot use Fourier analysis at all.

### Time Invariance

If input x(t) produces output y(t), then x(t - t0) produces y(t - t0).
The system does not change over time. A filter designed today works the same
tomorrow. If the channel changes (fading, moving transmitter), the LTI model
breaks and you need adaptive techniques.

### Causality

Output depends only on current and past inputs, never future inputs. Every
real-time physical system is causal. Non-causal filters exist in offline
processing (you have the whole recording, so you can look ahead).

### BIBO Stability

Bounded-Input, Bounded-Output. If every bounded input produces a bounded output,
the system is stable. For LTI: stable iff the impulse response is absolutely
summable (discrete) or absolutely integrable (continuous).

```
Discrete:  sum(|h[n]|) < infinity  ->  stable
Continuous: integral(|h(t)|dt) < infinity  ->  stable
```

Unstable systems blow up. A feedback loop with gain > 1 at any frequency is
unstable. This is why amplifier design is hard.

### Impulse Response

Hit the system with a perfect impulse (infinitely narrow, unit area). The output
is h(t) -- the impulse response. This completely characterizes any LTI system.
If you know h(t), you know everything about what the system does to any input.

## Convolution

The output of an LTI system is the convolution of input x with impulse response h:

```
Continuous: y(t) = integral( x(tau) * h(t - tau) d_tau )
Discrete:   y[n] = sum( x[k] * h[n - k] )  for all k
```

Slide h backwards across x, multiply, sum at each position. Tedious by hand,
trivial on a computer. In the frequency domain, convolution becomes
multiplication: Y(f) = X(f) * H(f). This is why we use Fourier transforms.

## Lab Equipment

You cannot do RF work without instruments. Know what each does and when to reach
for it.

| Instrument         | What It Measures                          | When You Use It                        |
|--------------------|-------------------------------------------|----------------------------------------|
| Oscilloscope       | Voltage vs time                           | Time-domain signals, digital waveforms |
| Spectrum analyzer  | Power vs frequency                        | Spectral content, spurious emissions   |
| Network analyzer   | S-parameters (reflection, transmission)   | Filter/antenna characterization        |
| Signal generator   | Produces known signals                    | Stimulus for testing receivers/filters  |
| Logic analyzer     | Multiple digital channels vs time         | Bus protocols, timing analysis         |
| Soldering iron     | Joins components to PCBs                  | Building, modifying, probing hardware  |

**Oscilloscope**: shows you what the signal looks like in time. Bandwidth matters --
a 100 MHz scope cannot see a 500 MHz signal. Sample rate must be >= 2x bandwidth
(Nyquist). Digital scopes store waveforms for analysis. Trigger on edges, levels,
or patterns.

**Spectrum analyzer**: shows you what frequencies are present and at what power.
Resolution bandwidth (RBW) sets the frequency resolution -- narrower RBW sees
weaker signals but sweeps slower. Use it to find signals you did not know existed.

**Network analyzer (VNA)**: sends a known signal into a device and measures what
comes out (S21 = transmission) and what bounces back (S11 = reflection). Essential
for characterizing filters, cables, and antennas. Requires calibration before use.

**Signal generator**: produces clean sine waves, modulated signals, or arbitrary
waveforms. Your test transmitter. Phase noise and spurious specs matter -- a dirty
signal source corrupts your measurements.

**Logic analyzer**: captures many digital channels simultaneously with precise
timing. Decodes protocols (SPI, I2C, UART) from raw digital waveforms. Essential
when digital control interfaces to RF hardware.

**Soldering**: through-hole is forgiving. Surface mount requires temperature-
controlled iron, flux, and magnification. RF work uses tiny components -- 0402
(1mm x 0.5mm) and smaller. Practice on junk boards before touching anything real.

---

**You should now be able to:**

- [ ] Convert between rectangular, polar, and exponential complex forms
- [ ] Multiply and divide complex numbers in polar form
- [ ] Compute the conjugate and explain z * z* = |z|^2
- [ ] Define linearity, time invariance, causality, and BIBO stability
- [ ] Explain why the impulse response fully characterizes an LTI system
- [ ] Compute discrete convolution by hand for short sequences
- [ ] State what each piece of lab equipment measures and when to use it
- [ ] Explain why convolution in time equals multiplication in frequency
