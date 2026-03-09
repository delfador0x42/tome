# Filtering

## What a Filter Does

A filter is an LTI system that shapes the spectrum. It passes some frequencies
and attenuates others. Every radio receiver, every audio system, every digital
communication chain is a cascade of filters. If you cannot design and implement
filters, you cannot do signal processing.

## FIR Filters (Finite Impulse Response)

The output is a weighted sum of current and past input samples only:

```
y[n] = b0*x[n] + b1*x[n-1] + b2*x[n-2] + ... + bM*x[n-M]
y[n] = sum_{k=0}^{M} b[k] * x[n-k]
```

M is the filter order. The impulse response IS the coefficient vector b[].
Hit it with an impulse at n=0: output is b[0], b[1], ..., b[M], then zeros
forever. Finite -- hence the name.

**Properties**:
- Always stable (no feedback, no poles except at z=0)
- Can be exactly linear phase (symmetric coefficients)
- Higher order needed for sharp cutoffs (more taps = more computation)
- Latency = M/2 samples for linear-phase design

**Implementation** -- direct form, a simple dot product each sample:

```python
def fir_filter(x, b):
    N = len(x)
    M = len(b)
    y = [0.0] * N
    for n in range(N):
        for k in range(M):
            if n - k >= 0:
                y[n] += b[k] * x[n - k]
    return y
```

In practice, use `numpy.convolve(x, b)` or `scipy.signal.lfilter(b, [1], x)`.

## IIR Filters (Infinite Impulse Response)

The output depends on past outputs too (feedback):

```
y[n] = b0*x[n] + b1*x[n-1] + ... - a1*y[n-1] - a2*y[n-2] - ...
```

The impulse response never truly reaches zero -- it decays exponentially (if
stable) but goes on forever. Infinite -- hence the name.

**Properties**:
- Much sharper cutoffs with fewer coefficients than FIR
- Can be unstable if pole magnitudes >= 1
- Non-linear phase (different delays at different frequencies)
- Based on analog filter prototypes (Butterworth, Chebyshev, Elliptic)

**Implementation** -- direct form II transposed:

```python
def iir_filter(x, b, a):
    """a[0] assumed 1. a = [1, a1, a2, ...], b = [b0, b1, b2, ...]"""
    N = len(x)
    M = max(len(b), len(a))
    w = [0.0] * M  # state
    y = [0.0] * N
    for n in range(N):
        y[n] = b[0] * x[n] + w[0]
        for k in range(1, M - 1):
            bk = b[k] if k < len(b) else 0
            ak = a[k] if k < len(a) else 0
            w[k-1] = bk * x[n] - ak * y[n] + w[k]
        bk = b[M-1] if M-1 < len(b) else 0
        ak = a[M-1] if M-1 < len(a) else 0
        w[M-2] = bk * x[n] - ak * y[n]
    return y
```

## Filter Design

### FIR Design Methods

**Window method**: start with ideal frequency response (brick-wall), inverse DFT
to get infinite impulse response, truncate with a window function.

```python
import numpy as np
from scipy.signal import firwin

# 64-tap lowpass, cutoff 1kHz, sample rate 8kHz
b = firwin(64, 1000, fs=8000)
```

More taps = sharper transition band. Window type controls sidelobe level vs
transition width. Hamming is a good default.

**Parks-McClellan (remez)**: optimal equiripple design. Minimizes the maximum
error in passband and stopband. Specify band edges and desired response.

### IIR Design Methods

Start from analog prototypes, transform to digital:

| Prototype     | Passband           | Stopband         | Phase            |
|---------------|--------------------|------------------|------------------|
| Butterworth   | Maximally flat     | Monotonic rolloff| Smoothest        |
| Chebyshev I   | Equiripple         | Monotonic        | Worse than Butter|
| Chebyshev II  | Monotonic          | Equiripple       | Similar to Cheby |
| Elliptic      | Equiripple         | Equiripple       | Worst            |

Elliptic gives the sharpest cutoff for a given order but the worst phase.
Butterworth is the default unless you need sharper cutoff.

```python
from scipy.signal import butter, lfilter

# 4th order Butterworth lowpass, cutoff 1kHz, sample rate 8kHz
b, a = butter(4, 1000, btype='low', fs=8000)
y = lfilter(b, a, x)
```

### Stability Check

For IIR: compute roots of the denominator polynomial a[]. All roots must have
magnitude < 1. `numpy.roots(a)` -- if any |root| >= 1, the filter is unstable.

## Signal Filtering: Passband Types

| Type       | Passes           | Rejects            | Use Case                    |
|------------|------------------|---------------------|-----------------------------|
| Lowpass    | Below cutoff     | Above cutoff        | Anti-aliasing, noise removal|
| Highpass   | Above cutoff     | Below cutoff        | DC removal, bass rejection  |
| Bandpass   | Between f1 and f2| Outside f1-f2       | Select channel, IF filtering|
| Bandstop   | Outside f1-f2    | Between f1 and f2   | Notch out interference      |

### Analog vs Digital Filters

**Analog filters**: built from resistors, capacitors, inductors, op-amps. Signal
stays continuous. Used before the ADC (anti-aliasing) and after the DAC
(reconstruction). Cannot be reprogrammed. Performance limited by component
tolerances.

**Digital filters**: implemented in software or FPGA. Operate on discrete samples.
Perfectly repeatable. Can implement any filter topology. Limited by sample rate,
word length (quantization noise), and computational budget.

### Common Implementations

**RC lowpass**: simplest analog filter. R and C in series, output across C.
Cutoff = 1/(2*pi*R*C). First order, -20 dB/decade rolloff. Gentle slope.

**Active filters**: op-amp circuits that implement Butterworth, Chebyshev, etc.
Sallen-Key topology for 2nd-order sections, cascade for higher orders.

**Biquad (digital)**: 2nd-order IIR section. 5 coefficients (b0, b1, b2, a1, a2).
Cascade biquads for higher-order filters. Numerically stable. The workhorse of
digital audio and radio.

## Lab: Bandpass Filter in Python

Design a bandpass filter to extract a 1 kHz signal from a mix of 200 Hz,
1 kHz, and 5 kHz tones:

```python
import numpy as np
from scipy.signal import butter, lfilter

fs = 44100
t = np.arange(0, 0.1, 1/fs)
x = np.sin(2*np.pi*200*t) + np.sin(2*np.pi*1000*t) + np.sin(2*np.pi*5000*t)

# 4th order Butterworth bandpass: 800-1200 Hz
b, a = butter(4, [800, 1200], btype='band', fs=fs)
y = lfilter(b, a, x)

# Verify: FFT of input and output
X = np.abs(np.fft.rfft(x))
Y = np.abs(np.fft.rfft(y))
# Y should show only the 1 kHz peak
```

C equivalent: use the same filter coefficients (b, a arrays) in a direct-form
IIR loop. Print coefficients from scipy, hardcode in C, process sample-by-sample
in real time.

---

**You should now be able to:**

- [ ] Implement an FIR filter as a dot product of coefficients and input history
- [ ] Implement an IIR filter with feedback from past outputs
- [ ] Explain why FIR is always stable and IIR can be unstable
- [ ] Design FIR filters using window method and Parks-McClellan
- [ ] Design IIR filters from Butterworth/Chebyshev/Elliptic prototypes
- [ ] Check IIR stability by examining pole magnitudes
- [ ] Distinguish lowpass, highpass, bandpass, and bandstop responses
- [ ] Explain the difference between analog and digital filtering
- [ ] Design and apply a bandpass filter in Python using scipy.signal
