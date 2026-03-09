# Transforms

## Why Transforms Exist

Convolution in the time domain is expensive: O(N^2) for N samples. Transforms
move signals into the frequency domain where convolution becomes multiplication:
O(N). Transform, multiply, inverse transform -- faster than direct convolution
once N exceeds a few dozen samples. But the deeper reason: many problems that are
hard in time are trivial in frequency. A filter that passes 1-10 kHz and rejects
everything else is one sentence in frequency, but an infinite sum in time.

## The Laplace Transform

```
X(s) = integral_0^inf  x(t) * e^(-s*t) dt,   s = sigma + j*omega
```

The Laplace transform is the master transform for continuous-time systems. The
variable s is complex: the real part sigma controls exponential growth/decay, the
imaginary part omega is frequency. When sigma = 0, you get the Fourier transform.

**Transfer function**: for an LTI system with impulse response h(t), H(s) is the
Laplace transform of h(t). The output Y(s) = X(s) * H(s). System behavior is
determined by the poles (where H(s) = infinity) and zeros (where H(s) = 0).

**Stability from poles**: a continuous system is BIBO stable iff all poles have
negative real parts (left half of the s-plane). A pole on the j*omega axis means
sustained oscillation. A pole in the right half-plane means exponential blowup.

**Region of convergence (ROC)**: the Laplace transform only converges for certain
values of s. The ROC must include the j*omega axis for the Fourier transform to
exist. Causal systems have ROC to the right of the rightmost pole.

## Fourier Transform: Continuous Time

```
X(f) = integral_{-inf}^{inf}  x(t) * e^(-j*2*pi*f*t) dt
x(t) = integral_{-inf}^{inf}  X(f) * e^(j*2*pi*f*t) df
```

Decomposes a continuous signal into a sum of complex exponentials at every
frequency. X(f) is a complex function: |X(f)| is the magnitude spectrum (how
much of each frequency), angle(X(f)) is the phase spectrum (the time shift of
each frequency component).

**Key pairs** (memorize these):

| Time domain         | Frequency domain           |
|---------------------|----------------------------|
| Impulse delta(t)    | Flat spectrum: 1           |
| Constant: 1         | Impulse delta(f)           |
| Rectangular pulse   | sinc(f) = sin(pi*f)/(pi*f)|
| Gaussian            | Gaussian                   |
| Cosine at f0        | Two impulses at +/-f0      |

**Properties**:
- Linearity: a*x1 + b*x2 <-> a*X1 + b*X2
- Time shift: x(t-t0) <-> X(f) * e^(-j*2*pi*f*t0) (phase shift)
- Frequency shift: x(t) * e^(j*2*pi*f0*t) <-> X(f-f0) (modulation)
- Convolution: x*h <-> X*H (multiplication)
- Parseval's: integral(|x(t)|^2 dt) = integral(|X(f)|^2 df) (energy conserved)

## Fourier Transform: Discrete Time (DTFT)

```
X(omega) = sum_{n=-inf}^{inf}  x[n] * e^(-j*omega*n)
```

For sampled signals. omega is normalized frequency (radians/sample), periodic
with period 2*pi. The DTFT produces a continuous function of omega from discrete
samples. Not directly computable -- you would need infinite samples.

## The DFT (Discrete Fourier Transform)

```
X[k] = sum_{n=0}^{N-1}  x[n] * e^(-j*2*pi*k*n/N),   k = 0, 1, ..., N-1
```

Takes N time samples, produces N frequency bins. Bin k corresponds to frequency
f_k = k * fs/N, where fs is the sample rate. The frequency resolution is fs/N --
more samples means finer resolution. The DFT assumes the signal is periodic with
period N. If it is not (it usually is not), you get spectral leakage. Windowing
(Hann, Hamming, Blackman) reduces leakage at the cost of frequency resolution.

## FFT: The Fast Fourier Transform

The DFT is O(N^2). The FFT computes the same result in O(N*log(N)). For N=1024,
that is 10240 vs 1048576 operations -- 100x speedup. For N=1M, it is 20M vs 1T.

**The Cooley-Tukey algorithm**: split the N-point DFT into two N/2-point DFTs
(even-indexed and odd-indexed samples), recursively. At each stage, combine
using "butterfly" operations that multiply by twiddle factors e^(-j*2*pi*k/N).
Requires N to be a power of 2 (zero-pad if needed).

**Time-frequency tradeoff**: longer FFT (more samples) gives finer frequency
resolution but coarser time resolution. You cannot know the exact frequency and
exact time simultaneously. This is the uncertainty principle of signal processing.
Short-Time FFT (STFT) compromises: window the signal into overlapping blocks,
FFT each block, get a spectrogram (time vs frequency vs power).

## Using FFT in Practice

Python with NumPy:

```python
import numpy as np

fs = 44100                          # sample rate
t = np.arange(0, 1.0, 1/fs)        # 1 second of samples
x = np.sin(2*np.pi*1000*t) + 0.5*np.sin(2*np.pi*2500*t)

X = np.fft.fft(x)
freqs = np.fft.fftfreq(len(x), 1/fs)
magnitude = np.abs(X) / len(x)     # normalize

# Only positive frequencies matter for real signals
pos = freqs >= 0
freqs_pos = freqs[pos]
mag_pos = 2 * magnitude[pos]       # double to account for negative freqs
mag_pos[0] /= 2                    # DC has no mirror
```

C with FFTW:

```c
#include <fftw3.h>
#define N 1024
double in[N];
fftw_complex out[N/2 + 1];         // real FFT: only N/2+1 unique bins
fftw_plan p = fftw_plan_dft_r2c_1d(N, in, out, FFTW_ESTIMATE);
// fill in[] with samples
fftw_execute(p);
// out[k][0] = real, out[k][1] = imaginary
// magnitude = sqrt(out[k][0]^2 + out[k][1]^2)
fftw_destroy_plan(p);
```

Link with -lfftw3. For real-time, create the plan once, execute many times.
Plan creation is slow (it benchmarks algorithms); execution is fast.

## Z-Transform

```
X(z) = sum_{n=-inf}^{inf}  x[n] * z^(-n)
```

The discrete-time equivalent of the Laplace transform. z is a complex variable.
On the unit circle (z = e^(j*omega)), the Z-transform equals the DTFT.

**Transfer function**: H(z) = Y(z)/X(z). For a filter with difference equation
y[n] = b0*x[n] + b1*x[n-1] - a1*y[n-1], the transfer function is
H(z) = (b0 + b1*z^-1) / (1 + a1*z^-1).

**Stability**: a discrete system is stable iff all poles of H(z) lie inside the
unit circle (|z| < 1). Poles on the unit circle mean oscillation. Poles outside
mean exponential blowup.

**Pole-zero plots**: plot poles (x) and zeros (o) in the z-plane. Zeros on the
unit circle at frequency omega null out that frequency. Poles near the unit
circle amplify nearby frequencies. FIR filters have all poles at z=0 (always
stable). IIR filters have poles elsewhere (can be unstable).

---

**You should now be able to:**

- [ ] State what the Laplace variable s represents (sigma + j*omega)
- [ ] Determine stability from pole locations (left half-plane / inside unit circle)
- [ ] Compute the Fourier transform of simple signals (impulse, cosine, rect)
- [ ] Explain the DFT: N time samples to N frequency bins, resolution = fs/N
- [ ] Explain why FFT is O(N*log(N)) and the Cooley-Tukey butterfly structure
- [ ] State the time-frequency tradeoff (finer freq = coarser time)
- [ ] Use numpy.fft to decompose a signal into its frequency components
- [ ] Write a Z-transform transfer function from a difference equation
- [ ] Determine discrete-time stability from the Z-plane pole locations
