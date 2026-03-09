# Antennas, Propagation, and Hardware Fundamentals

## Antenna Terminology

**Gain**: ratio of radiated power in the antenna's strongest direction to what an
isotropic (omnidirectional) antenna would radiate with the same input power.
Measured in dBi. A 6 dBi antenna radiates 4x more power in its preferred
direction than isotropic. The antenna does not create power -- it redirects it.
Higher gain = narrower beam = more directional.

**Polarization**: the orientation of the electric field vector. Linear: vertical
or horizontal. Circular: the field rotates (right-hand or left-hand). The
transmit and receive antennas must match polarization or you lose signal. A
vertical antenna receiving a horizontal signal loses everything (in theory,
infinite loss). Cross-polarized signals lose 20-30 dB in practice.

**Directionality**: how focused the radiation pattern is. An isotropic antenna
has directionality = 1 (0 dBi). A high-gain dish has high directionality.
Related to gain by efficiency: Gain = efficiency * Directionality.

**Lobes**: the radiation pattern has a main lobe (strongest radiation), side lobes
(smaller peaks in other directions), and nulls (directions of zero radiation).
Side lobes can receive interference. Antenna design minimizes side lobes while
maintaining main lobe gain.

**Grounding**: many antenna types require a ground plane. The ground plane acts
as a mirror, creating a virtual image of the antenna element. Without a proper
ground plane, the radiation pattern deforms, impedance changes, and efficiency
drops. Vehicle roofs, PCB copper pours, and radial wires serve as ground planes.

## Antenna Types

| Type            | Gain   | Bandwidth  | Directionality   | Use Case                     |
|-----------------|--------|------------|------------------|------------------------------|
| Monopole        | 2-5 dBi| Narrow     | Omnidirectional   | Handhelds, vehicles, IoT     |
| Dipole          | 2.15 dBi| Narrow    | Omnidirectional   | Base reference, FM, HF       |
| Discone         | 0-2 dBi| Very wide  | Omnidirectional   | Wideband monitoring, scanning|
| Patch           | 5-9 dBi| Narrow     | Directional       | GPS, Wi-Fi, phased arrays    |
| Log-periodic    | 5-8 dBi| Very wide  | Directional       | EMC testing, wideband RX     |
| Yagi-Uda        | 7-15 dBi| Narrow    | Highly directional| TV, amateur, point-to-point  |
| Horn            | 10-25 dBi| Wide      | Directional       | Microwave, radar, calibration|
| Parabolic dish  | 20-50+ dBi| Narrow  | Pencil beam       | Satellite, radar, deep space |

**Monopole**: quarter-wave vertical element over a ground plane. Length = c/(4*f).
At 433 MHz: ~17 cm. Simple, rugged, omnidirectional in azimuth.

**Dipole**: two quarter-wave elements, fed at the center. Total length = c/(2*f).
The reference antenna. 2.15 dBi gain. Omnidirectional in the plane perpendicular
to the wire.

**Discone**: broadband (10:1 bandwidth ratio). A disc and a cone. Low gain but
covers a huge frequency range without retuning. The go-to antenna for spectrum
monitoring and signal hunting.

**Patch (microstrip)**: flat, low-profile. Printed on a PCB. Directional with
moderate gain. Natural for arrays (phased arrays stack many patches for
electronic beam steering). GPS antennas are usually patches with circular
polarization.

**Log-periodic**: multiple dipole elements of different lengths. Wideband because
different elements resonate at different frequencies. Moderate gain, consistent
pattern across the band.

**Yagi-Uda**: one driven element (dipole), one reflector behind it, multiple
directors in front. Each director adds ~1 dB gain and narrows the beam. TV
antennas are Yagis.

**Horn**: flared waveguide. Natural broadband, predictable pattern. Used as a
gain reference for measuring other antennas. Radar feed horns illuminate dish
reflectors.

**Parabolic dish**: a horn or dipole feed at the focal point of a parabolic
reflector. Extreme gain (proportional to dish area). Beamwidth narrows as dish
size increases: beamwidth ~ 70 * lambda / D degrees.

## Reading Antenna Spec Sheets

Key specifications and what they mean:

**Frequency range**: the band where the antenna operates within spec. Outside
this range, impedance mismatch increases and efficiency drops.

**VSWR or return loss**: how well the antenna impedance matches the feedline
(usually 50 ohms). VSWR 1:1 is perfect. VSWR 2:1 means 11% reflected power.
Return loss = -20*log10((VSWR-1)/(VSWR+1)). VSWR < 2:1 is acceptable for most
applications.

**Gain pattern**: polar plot showing gain vs angle. Read the main lobe width
(3 dB beamwidth), side lobe levels, front-to-back ratio.

**Polarization**: linear (V or H) or circular (RHCP/LHCP). Must match TX.

**Maximum power handling**: continuous and peak. Exceeding this damages the
antenna or causes arcing.

## Polarization Effects

Polarization mismatch loss between TX and RX antennas:

| TX           | RX           | Loss  |
|--------------|--------------|-------|
| Vertical     | Vertical     | 0 dB  |
| Vertical     | Horizontal   | ~inf  |
| Vertical     | Circular     | 3 dB  |
| RHCP         | RHCP         | 0 dB  |
| RHCP         | LHCP         | ~inf  |
| RHCP         | Linear       | 3 dB  |

Circular polarization is used when the relative orientation of TX and RX is
unknown or changing (satellites, mobile). The 3 dB penalty for circular-to-
linear is better than the total loss of cross-polarized linear.

## Radiation Pattern Diagrams

Two standard cuts: **E-plane** (contains the electric field vector and the
direction of maximum radiation) and **H-plane** (contains the magnetic field
vector). Plot gain in dBi vs angle from 0 to 360 degrees.

Read from a pattern: the 3 dB beamwidth (angle between half-power points on
the main lobe), first side lobe level (dB below main lobe), front-to-back
ratio (main lobe gain minus gain at 180 degrees), and null locations.

## Propagation Modes

### Line of Sight (LOS)

Direct path between TX and RX. Dominant at VHF and above (>30 MHz). Range
limited by Earth's curvature: d_km ~ 4.12 * (sqrt(h_tx_m) + sqrt(h_rx_m)).
A 30m TX tower and 2m RX height: ~28 km. Obstructions (buildings, terrain)
further limit range. Free-space path loss applies.

### Surface Wave

The wave follows the Earth's surface. Dominant at MF and below (<3 MHz).
Ground conductivity matters -- seawater propagates well, dry soil does not.
Used by AM broadcast (500-1600 kHz) for reliable regional coverage day and night.

### Ionospheric (Sky Wave)

HF (3-30 MHz) signals refract off the ionosphere (charged particles at
80-400 km altitude). The wave bounces between ionosphere and ground, covering
thousands of kilometers in multiple hops. The ionosphere changes with solar
activity, time of day, and season. Shortwave broadcast, amateur radio, and
 HF exploit this. Unpredictable but capable of global reach.

### Tropospheric

Refraction in the troposphere (0-12 km altitude) bends signals slightly beyond
LOS range. Tropospheric ducting can carry VHF/UHF signals hundreds of km along
temperature inversions. Unpredictable. Causes interference between distant
stations sharing the same frequency.

## Transmission Fields

**Near field (reactive)**: within ~lambda/(2*pi) of the antenna. Energy
oscillates between electric and magnetic forms, does not radiate. Power density
does not follow 1/r^2. Coupling effects dominate. Do not make far-field
assumptions here.

**Far field (radiative)**: beyond 2*D^2/lambda (D = antenna aperture). The wave
is approximately planar. E and H fields are perpendicular and in-phase. Power
density follows 1/r^2. All link budget calculations assume far field.

**Transition zone**: between near and far field. The radiation pattern has not
fully formed. Antenna measurements must be made in the far field to be valid.

## Fresnel Zone

The first Fresnel zone is the ellipsoid between TX and RX where path length
differs by less than half a wavelength from the direct path. Obstructions within
this zone cause diffraction loss even if they do not block the direct LOS.

```
r_fresnel = sqrt(n * lambda * d1 * d2 / (d1 + d2))
```

Where n = zone number (1st zone), d1 and d2 are distances from the obstruction
to each endpoint. Rule of thumb: keep the first Fresnel zone at least 60% clear
for reliable communication. At 2.4 GHz over 1 km, the first Fresnel zone radius
at midpoint is ~5.6 m.

## Hardware Design Fundamentals

### Digital Logic

Combinational (gates: AND, OR, XOR, MUX) and sequential (flip-flops, registers,
counters). FPGAs implement both in configurable logic blocks. Clock speeds
determine throughput. Setup and hold times constrain timing.

### Analog Circuits

Op-amps, transistor amplifiers, oscillators, mixers, PLLs. Analog circuits
interface between the real world (RF) and digital processing. Noise, linearity,
and bandwidth are the key constraints. Every ADC/DAC boundary is an analog
circuit design problem.

### Transmission Lines

At RF frequencies, wires are not just conductors -- they are transmission lines.
The signal wavelength is comparable to the wire length. A voltage applied at one
end does not appear instantly at the other; it propagates as a wave.

**Characteristic impedance (Z0)**: determined by geometry. Coax: Z0 = (138/sqrt(er))
* log10(D/d), where D = outer diameter, d = inner diameter, er = dielectric
constant. Common: 50 ohm (RF), 75 ohm (video/cable TV).

**Impedance matching**: when load impedance matches Z0, all power is absorbed.
When mismatched, power reflects back. Reflected power interferes with forward
power, creating standing waves.

### VSWR (Voltage Standing Wave Ratio)

```
VSWR = (1 + |gamma|) / (1 - |gamma|)
gamma = (Z_load - Z0) / (Z_load + Z0)   (reflection coefficient)
```

VSWR 1:1 = perfect match, no reflection. VSWR 2:1 = 11% power reflected. VSWR
3:1 = 25% reflected. High VSWR wastes power and can damage transmitters.

### Real vs Reactive Power

**Real power**: power delivered to the load and dissipated (resistive). Measured
in watts. This is the power that does work (radiates from an antenna, heats a
load).

**Reactive power**: power stored and returned by inductors and capacitors each
cycle. Measured in VAR. No net energy transfer. But reactive components cause
current to flow, increasing losses in cables and components.

**Impedance**: Z = R + jX. R is resistance (real power), X is reactance
(reactive power from inductors and capacitors). Matching means making X = 0
(resonance) and R = Z0.

---

**You should now be able to:**

- [ ] Define gain, polarization, directionality, lobes, and ground plane
- [ ] Identify eight antenna types and state their typical gain and use case
- [ ] Read an antenna spec sheet: VSWR, gain pattern, polarization, frequency range
- [ ] Calculate polarization mismatch loss for common combinations
- [ ] Read a radiation pattern: beamwidth, side lobes, front-to-back ratio
- [ ] Explain four propagation modes: LOS, surface wave, ionospheric, tropospheric
- [ ] Distinguish near field, far field, and transition zone
- [ ] Calculate Fresnel zone radius and state the 60% clearance rule
- [ ] Explain characteristic impedance, reflection coefficient, and VSWR
- [ ] Distinguish real and reactive power in RF circuits
