# Emulation

## QEMU and Why It Matters

QEMU (Quick Emulator) translates guest architecture instructions to host architecture
instructions at runtime. It executes ARM, MIPS, PowerPC, RISC-V binaries on your x86
workstation without touching hardware.

For embedded development and RE, this is transformative:
- **No hardware needed.** Test firmware before the PCB exists.
- **Full introspection.** Attach GDB to the emulated CPU. Set breakpoints on any
  instruction. Inspect any memory address. Trace execution.
- **Snapshots.** Save and restore machine state. Explore different execution paths
  from the same starting point.
- **Speed.** Faster iteration than flashing hardware on every change.
- **Fuzzing.** Run thousands of firmware instances in parallel to find bugs.
  AFL/libFuzzer + QEMU = firmware fuzzing without hardware.

Two modes:
- **User-mode:** Translates individual binaries. Your host kernel handles syscalls
  (translated from guest ABI). `qemu-arm ./binary` runs an ARM Linux binary on x86.
  Good for testing cross-compiled CLI tools.
- **System-mode:** Emulates a full machine: CPU, memory, peripherals. Boots a complete
  firmware image. `qemu-system-arm -M vexpress-a9 -kernel zImage -dtb vexpress.dtb`.
  This is what you use for firmware analysis.

## Supported Architectures

QEMU supports most architectures you'll encounter in embedded:

| Architecture | QEMU target          | Common in                           |
|-------------|----------------------|-------------------------------------|
| ARM         | arm, aarch64          | Everything: IoT, phones, automotive |
| MIPS        | mips, mipsel          | Routers, network gear               |
| PowerPC     | ppc, ppc64            | Automotive ECUs, networking          |
| RISC-V      | riscv32, riscv64      | Emerging embedded, FPGA soft-cores  |
| x86         | i386, x86_64          | Industrial PCs, gateways            |
| Xtensa      | xtensa                | ESP32 (limited support)             |
| AVR         | avr                   | Arduino (basic support)             |

Each architecture has predefined machine models (-M flag). ARM alone has dozens:
vexpress-a9 (Versatile Express), raspi2b/raspi3b (Raspberry Pi), stm32vldiscovery
(via external projects), lm3s6965evb (TI Stellaris), and more.

## Emulation in Embedded Development

### Firmware Development Workflow
1. Write code on your workstation.
2. Cross-compile: `arm-none-eabi-gcc -mcpu=cortex-m3 ... -o firmware.elf`
3. Run in QEMU: `qemu-system-arm -M lm3s6965evb -kernel firmware.elf -nographic -S -gdb tcp::1234`
4. Attach GDB: `arm-none-eabi-gdb firmware.elf -ex "target remote :1234"`
5. Debug: set breakpoints, inspect registers, step through code.
6. Iterate rapidly without touching hardware.

### Firmware RE Workflow
1. Extract firmware from target (flash dump, update file).
2. Identify architecture (strings, binwalk, file magic, instruction patterns).
3. Load in QEMU with appropriate machine model.
4. Many peripherals will be missing. QEMU logs unhandled MMIO accesses:
   `-d unimp,guest_errors` shows what the firmware is trying to access.
5. Stub out missing peripherals: write a QEMU device model that returns
   sensible values for the registers firmware reads.
6. Get firmware to boot far enough to study its behavior.

### Automated Testing
QEMU + test framework = hardware-less CI/CD pipeline.
Run unit tests compiled for the target architecture in QEMU user-mode.
Run integration tests against full firmware in QEMU system-mode.
Gate code changes on passing tests before committing to hardware testing.

## Shortcomings and Alternatives

### Where QEMU Falls Short
**Peripheral fidelity.** QEMU emulates CPUs well. Peripherals are modeled
abstractly -- often just enough to boot Linux. A custom SoC's DMA controller,
crypto accelerator, or proprietary peripheral won't exist in QEMU.
Firmware that depends on specific peripheral behavior fails or hangs.

**Timing.** QEMU doesn't model real-time behavior. Instructions execute as fast
as the host can translate them. No cycle-accurate timing. An RTOS task that relies
on timer interrupts at exactly 1ms intervals won't behave correctly.

**Analog interfaces.** ADC, DAC, radio transceivers -- no emulation. Firmware that
reads sensor data gets zeros or hangs waiting for conversion-complete flags.

**Flash controller behavior.** Write protection, erase timing, wear-out -- not modeled.
Firmware that does complex flash management may not work.

### Alternatives and Complements

**Renode (Antmicro):** Designed specifically for embedded. Better peripheral modeling
than QEMU. Supports multi-device simulation (multiple MCUs communicating).
Python scripting for test automation. Actively developed for IoT/embedded use cases.
Particularly strong for ARM Cortex-M targets.

**Unicorn Engine:** CPU emulation library based on QEMU's CPU translator. No device
models, no system emulation -- just instruction execution. Ideal for emulating
specific firmware functions in isolation. Feed it a memory image and an entry point,
hook memory accesses, run.
Used in firmware RE tools (Ghidra scripts, custom analyzers).

**PANDA (Platform for Architecture-Neutral Dynamic Analysis):** QEMU fork with
record-and-replay, taint tracking, and analysis plugins. Record a firmware execution,
then replay it with different analyses. Heavyweight but powerful for deep RE.

**Hardware-in-the-loop.** Connect QEMU's emulated bus to real hardware via a bridge
(USB-to-SPI, UART passthrough). The emulated CPU talks to a real peripheral.
Partially solves the peripheral fidelity problem.

**Cycle-accurate simulators.** Vendor-provided (ARM Fast Models, Cadence, Synopsys).
Expensive, slow, but faithful. Used for silicon validation, not typical firmware dev.

## Emulating an Embedded Device

Practical example: emulating a router firmware extracted from a MIPS-based device.

```bash
# 1. Extract the firmware
binwalk -e firmware.bin
cd _firmware.bin.extracted
# Found: squashfs-root/ with Linux filesystem

# 2. Identify architecture
file squashfs-root/bin/busybox
# ELF 32-bit MSB, MIPS, statically linked

# 3. User-mode: run individual binaries
qemu-mips ./squashfs-root/bin/busybox ls

# 4. System-mode: full emulation with MIPS Malta machine
# Need a kernel. Cross-compile one or use a prebuilt:
qemu-system-mips -M malta \
    -kernel vmlinux-malta \
    -hda rootfs.ext2 \
    -append "root=/dev/sda console=ttyS0" \
    -nographic \
    -net nic -net user,hostfwd=tcp::8080-:80

# 5. Or use firmadyne/FirmAE for automated emulation:
# These tools handle kernel patching, network setup, NVRAM emulation
# for common router/IoT firmware automatically.
```

The challenge: getting firmware to run outside its native hardware. Common obstacles:
- **NVRAM access.** Firmware reads configuration from a flash-backed NVRAM partition.
  Hook the NVRAM library calls or create a fake `/dev/mtdblock` with expected contents.
- **Hardware checks.** Firmware probes for specific hardware IDs. Patch the binary
  to skip the check or emulate the expected response.
- **Kernel modules.** Proprietary .ko files for the device's specific hardware.
  Load a compatible generic kernel, patch out module dependencies.

Tools that automate this: firmadyne, FirmAE, EMBA. They handle the common cases.
For unusual targets, you'll need to manually stub peripherals and patch firmware.
The goal isn't perfect emulation -- it's getting the firmware running enough to
study its behavior, find vulnerabilities, and understand its logic.
