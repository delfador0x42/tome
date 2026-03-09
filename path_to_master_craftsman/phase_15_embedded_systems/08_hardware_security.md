# Hardware Security

## TPM (Trusted Platform Module)

A dedicated microcontroller for security operations. Separate die, separate firmware,
hardened against physical attack. Connected to the main CPU via I2C, SPI, or LPC bus.
Defined by TCG (Trusted Computing Group) specification.

What it provides:
- **Secure key storage.** RSA/ECC private keys generated inside the TPM never leave it.
  Sign and decrypt operations happen internally.
- **Platform Configuration Registers (PCRs).** Hash registers that record boot state.
  PCR 0 = BIOS/UEFI measurement, PCR 4 = boot loader, PCR 8 = kernel. Each stage
  extends (hashes) the next stage's code into a PCR before executing it.
  PCR values are cumulative: extend(old, new) = SHA(old || new). Cannot be reset to
  arbitrary values, only cleared on reboot.
- **Sealed storage.** Encrypt data bound to specific PCR values. If boot chain changes
  (tampered firmware), PCR values differ, and sealed data cannot be decrypted.
- **Attestation.** Prove to a remote party that the platform booted a specific software stack.
  The TPM signs the PCR values with its Attestation Identity Key (AIK).

Attack surface: the bus between TPM and CPU is unencrypted. Interpose on the I2C/SPI
bus to sniff or inject. TPM reset attacks clear PCR state. Time-of-check/time-of-use
between measuring a boot stage and executing it.

## TEE (Trusted Execution Environment)

A hardware-isolated execution environment on the same processor. ARM TrustZone is the
dominant implementation.

ARM TrustZone: the processor has two worlds -- Normal World and Secure World.
Every bus transaction carries an NS (Non-Secure) bit. Secure peripherals and memory
regions reject transactions with NS=1. The Secure Monitor Call (SMC) instruction
switches between worlds.

Normal World runs the regular OS (Linux, Android). Secure World runs a Trusted OS
(OP-TEE, Trusty, proprietary). Trusted Applications (TAs) run in the Secure World
and handle: key storage, DRM, biometric processing, secure boot verification.

Memory is partitioned by the TrustZone Address Space Controller (TZASC).
DRAM regions assigned to Secure World are invisible to Normal World --
even a kernel exploit in Linux cannot read secure memory.

Attack vectors:
- SMC handler bugs. The interface between worlds is a high-value attack surface.
- Shared memory. Normal and Secure worlds communicate via shared buffers. Input
  validation bugs in TAs can be exploited from the Normal World.
- Debug interfaces. JTAG may bypass TrustZone protections if not properly locked.
- Cache side-channels. Shared caches leak information across worlds.

## eFuses

One-time programmable bits implemented as fusible links on the die.
Blow a fuse = write a permanent 1. Cannot be reversed.

Common uses:
- **Secure boot public key hash.** Burned during manufacturing. Boot ROM compares
  firmware signature against this hash. Permanent.
- **JTAG disable.** Blow the fuse, debug interface is permanently killed.
- **Device-unique keys.** Hardware Unique Key (HUK) for key derivation.
- **Configuration.** Boot device order, clock settings, feature enables/disables.

Reading eFuses: accessible via a peripheral register block (e.g., OCOTP on i.MX,
OTP on STM32). Read is straightforward. Programming requires a specific voltage
on the fuse bank power pin and a precise timing sequence.

RE implication: if JTAG-disable fuse is blown, you need alternative entry
(UART boot, firmware exploit, glitch attack on the fuse read logic).

## Side-Channel Attacks

The device does its job correctly, but physics leaks secrets. The computation
is mathematically sound. The implementation betrays it.

### Timing Attacks
Different code paths take different time. A password comparison that returns early
on first mismatch leaks how many characters are correct. An RSA implementation
where square-and-multiply takes different time for 0 vs 1 bits leaks the private key.

Defense: constant-time implementations. No data-dependent branches or memory accesses.
Every operation takes the same time regardless of the secret value.

### Electromagnetic (EM) Analysis
The CPU's switching activity radiates EM. A near-field probe (small loop antenna)
positioned above the die picks up emanations correlated with processed data.

Advantage over power analysis: spatial resolution. You can target specific
circuit blocks on the die. Works even when power filtering makes SPA/DPA difficult.
Equipment: EM probe, low-noise amplifier, oscilloscope or digitizer.

### Simple Power Analysis (SPA)
Measure the device's power consumption during a cryptographic operation with an
oscilloscope. Different operations consume different power. In RSA, a multiply
operation draws more power than a square. Looking at the power trace, you can
directly read out the bits of the private key.

Setup: insert a small shunt resistor (1-10 ohm) in the VCC or GND line.
Measure voltage across it (V = I * R, so you're measuring current).
Trigger on the start of the crypto operation.

A single trace can break unprotected implementations.

### Differential Power Analysis (DPA)
More powerful than SPA. Works even when individual operations are indistinguishable.
Statistical technique: collect thousands of traces while the device processes
different known inputs. Correlate power consumption with hypothesized intermediate
values to determine the key.

Process:
1. Collect N power traces with known inputs (plaintexts).
2. For each possible key byte value (0-255): compute the hypothesized intermediate
   value (e.g., S-box output in AES round 1).
3. Partition traces into two groups based on a bit of the intermediate value.
4. Compute the difference of means. Correct key hypothesis shows a spike
   at the time point where that intermediate is computed. Wrong hypotheses show noise.

Breaks AES, DES, RSA, ECC. Defenses: masking (randomize intermediate values),
hiding (add noise, randomize timing), specialized countermeasure hardware.

### Template Attacks
The most powerful profiling attack. Two phases:

**Profiling phase:** Use an identical device you control. Collect traces for all
possible key values. Build a multivariate Gaussian model (mean vector + covariance
matrix) for each key value. This is the template.

**Attack phase:** Collect a single trace from the target. Compare against all templates.
The template with highest probability reveals the key.

Breaks implementations that resist DPA (e.g., masked implementations). Requires
a profiling device with the same silicon.

## Fault Attacks

Induce a malfunction to alter program flow or corrupt cryptographic computations.

**Voltage glitching:** Briefly drop or spike VCC. The CPU misbehaves for one clock
cycle -- skips an instruction, corrupts a register, flips a comparison result.
Target: `if (signature_valid) boot()` becomes `if (true) boot()` with one skipped compare.
Equipment: FPGA-based glitcher (ChipWhisperer) for precise timing control.

**Clock glitching:** Inject an extra clock edge or shorten a clock period.
The CPU reads a register before combinational logic has settled -- wrong value propagated.
Same effect as voltage glitching, different mechanism.

**Laser/optical fault injection:** Focused laser on the die (requires decapping).
Extremely precise spatial and temporal targeting. Can flip individual bits in SRAM
or registers. Used to attack smartcards and secure elements.

**Electromagnetic fault injection (EMFI):** Pulse a coil near the chip to induce
current in the die. Less precise than laser but doesn't require decapping.
Can target specific regions with positioning.

**Differential Fault Analysis (DFA):** Inject a fault during the second-to-last round
of AES. Compare correct and faulty ciphertexts. The difference reveals the round key.
With 2-3 fault pairs, recover the full AES-128 key.

Defenses: redundant computations (compute twice, compare), fault detection circuits,
voltage/clock monitoring, sensors that detect decapping or probing.
But every defense can be defeated given enough resources and physical access.
