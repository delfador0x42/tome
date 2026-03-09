---
title: Embedded Systems Components
description: Processors, buses, peripherals, storage, security, and digital logic — the physical layer.
sidebar:
  order: 1
---

## What is Embedded?

An embedded system is a computer designed to do ONE thing. Your microwave, your car's engine controller, your thermostat. Unlike a general-purpose computer:

- **Limited memory**: KB, not GB. No virtual memory. No swap.
- **Limited processing**: MHz, not GHz. Every cycle counts.
- **Direct hardware control**: GPIO pins, not a display server.
- **Runs firmware**: not an OS (usually). Code lives in flash ROM.

The gap between "computer" and "embedded system" is shrinking — a Raspberry Pi blurs the line — but the mindset is different. Embedded means constraints. Constraints mean you understand every byte.

## The Board

```
┌──────────────────────────────────────────────────┐
│  EMBEDDED SYSTEM BOARD                           │
│                                                  │
│  [Processor/MCU]  [SRAM]  [Flash Storage]        │
│       │             │          │                 │
│  [JTAG Header]  [GPIO Pins]  [UART/Serial]       │
│       │             │          │                 │
│  [Power Supply]  [I2C Bus]  [SPI Bus]            │
│       │             │          │                 │
│  [Voltage Reg]  [ADC/DAC]  [Timers/IRQ]          │
│                                                  │
└──────────────────────────────────────────────────┘
```

### Processor / MCU

The brain. ARM Cortex-M series dominates: M0 (tiny, low power), M4 (DSP, FPU), M7 (performance). Runs at tens to hundreds of MHz. Built-in peripherals — timers, ADC, UART, SPI, I2C — all on one chip. That's what makes it a **microcontroller** (MCU) vs a **microprocessor** (MPU): peripherals are integrated.

The CPU fetches instructions from flash, executes them, reads/writes RAM and peripheral registers. Everything is memory-mapped: writing to address `0x40020014` might toggle a GPIO pin. The processor doesn't know the difference between RAM and a peripheral register — it's all just addresses.

### RAM

SRAM, typically. KB to a few MB. Static RAM holds data as long as power is on — no refresh cycles like DRAM. No virtual memory, no page tables, no swap file. What you have is what you get. Stack overflow doesn't give you a segfault — it silently corrupts your data.

```
┌──────────────┐
│  Stack ↓     │  Grows downward from top of RAM
│              │
│  (free)      │
│              │
│  Heap ↑      │  Grows upward (if you use malloc — often you don't)
│  BSS         │  Zero-initialized globals
│  Data        │  Initialized globals (copied from flash at boot)
└──────────────┘
```

:::caution
Dynamic allocation (`malloc`/`free`) is dangerous in embedded. Memory fragmentation in a 64KB heap can brick your device. Most embedded code uses static allocation only.
:::

### Storage

Flash memory stores firmware and data. Two types matter:

**NOR Flash**: Random access, execute-in-place (XIP). Firmware lives here. Slower writes, expensive per bit. Byte-addressable.

**NAND Flash**: Block access, cheaper, denser. Data storage. Must be read/written in pages (2-4KB), erased in blocks (64-256KB). Faster writes, but requires wear leveling and bad block management.

**ROM**: Truly read-only. Boot ROM is baked into silicon — manufacturer writes it once. Contains the first code that runs after power-on.

**eMMC/SD**: NAND flash with a built-in controller. Handles wear leveling for you. Used in larger embedded systems (routers, phones).

### JTAG

Joint Test Action Group. Debug and programming interface. A JTAG debugger (J-Link, ST-Link, Bus Pirate) connects to the JTAG header on your board and lets you:

- **Halt the CPU** mid-execution
- **Inspect/modify registers** and memory
- **Set breakpoints** in hardware
- **Flash firmware** to the device
- **Boundary scan**: test connections between ICs on the PCB

Standard pins: TDI (data in), TDO (data out), TCK (clock), TMS (mode select), TRST (reset, optional).

:::tip
On unknown boards, a JTAGulator can brute-force pin combinations to identify the JTAG interface. Invaluable for reverse engineering.
:::

### GPIO

General Purpose Input/Output. Digital pins you control directly. Each pin can be configured as:

- **Input**: Read external signal (button pressed? sensor triggered?)
- **Output**: Drive signal (turn on LED, trigger relay)
- **Alternate function**: Hand pin to a peripheral (UART TX, SPI clock)

You configure GPIO by writing to memory-mapped registers:

```c
// STM32 example: set pin PA5 as output, then toggle it
GPIOA->MODER |= (1 << 10);    // Set mode to output
GPIOA->ODR   ^= (1 << 5);     // Toggle pin
```

Each register bit maps to a physical pin. The datasheet tells you which bits control what.

### Power Supply

Embedded boards run at 3.3V or 1.8V logic levels (some older: 5V). A voltage regulator (LDO or switching) steps down from external power (USB 5V, battery, wall adapter). Different components may need different voltages — the MCU core might run at 1.2V while I/O runs at 3.3V.

:::danger
Connecting a 5V signal to a 3.3V input can destroy the chip. Always check voltage levels before connecting anything.
:::

## Communication Protocols

### I2C (Inter-Integrated Circuit)

Two wires: SDA (data), SCL (clock). One master, multiple slaves. Each slave has a 7-bit address.

```
Master           Slave 0x48        Slave 0x50
  │                 │                 │
  ├────SDA──────────┼─────────────────┤
  ├────SCL──────────┼─────────────────┤
  │                 │                 │
  GND              GND              GND
```

Transaction format:
```
START │ ADDR(7) │ R/W │ ACK │ DATA(8) │ ACK │ ... │ STOP
  ↓       ↓       ↓      ↓       ↓       ↓          ↓
SDA low  slave   0=W    slave   payload  slave     SDA high
while    addr    1=R    pulls   byte     pulls     while
SCL high               SDA low          SDA low    SCL high
```

Speed: 100 KHz (standard), 400 KHz (fast), 1 MHz (fast+), 3.4 MHz (high). Good for sensors, EEPROMs, RTCs. Bad for high-bandwidth (displays, cameras).

### SPI (Serial Peripheral Interface)

Four wires: MOSI (master out), MISO (master in), SCK (clock), CS (chip select). Full duplex — data flows both directions simultaneously.

```
Master                Slave
  │                     │
  ├──MOSI──────────────→│  Master sends
  │←──MISO──────────────┤  Slave sends
  ├──SCK───────────────→│  Clock
  ├──CS────────────────→│  Select (active low)
  │                     │
```

No addressing — each slave gets its own CS line. Faster than I2C (tens of MHz). Used for flash memory, displays, ADCs. Trade-off: more wires per device.

### UART (Universal Asynchronous Receiver/Transmitter)

Two wires: TX, RX. No clock — both sides must agree on baud rate (9600, 115200 common). Point-to-point, not a bus.

```
Device A          Device B
  TX ──────────→ RX
  RX ←────────── TX
  GND ─────────── GND
```

Frame format:
```
IDLE │ START │ D0 │ D1 │ ... │ D7 │ PARITY │ STOP │ IDLE
 (1)   (0)    ←── 8 data bits ──→   (opt)    (1)    (1)
```

Debug consoles almost always use UART. When reverse engineering a board, finding the UART TX pin gives you console output — often a root shell.

:::tip
To find UART on an unknown board: look for 3-4 pin headers near the processor. Use a multimeter to find GND, then a logic analyzer to identify TX (it chatters during boot). Common baud: 115200.
:::

### CAN (Controller Area Network)

Automotive bus. Two wires: CAN_H, CAN_L (differential signaling for noise immunity). Multi-master. Message-based, not address-based — every node sees every message, filters by ID. Dominant/recessive arbitration prevents collisions. Up to 1 Mbit/s. Used in cars, industrial equipment.

### USB (Universal Serial Bus)

Four wires: VBUS (5V), D+, D-, GND. Host-device model. Complex protocol stack: physical → electrical → packet → transaction → transfer → class. Embedded devices typically implement a USB device controller. Speed: 1.5 Mbit/s (low), 12 Mbit/s (full), 480 Mbit/s (high), 5 Gbit/s (super).

### Modbus

Industrial protocol. Runs over RS-485 (serial) or TCP/IP. Master-slave. Simple register-based: read holding registers, write coils. Used in PLCs, SCADA systems. Important for OT (Operational Technology) security.

### JTAG as Communication

Beyond debugging, JTAG is used for boundary scan testing of PCBs and as a flash programming interface. The TAP (Test Access Port) state machine navigates between instruction register and data register modes. Understanding JTAG deeply is critical for hardware reverse engineering.

## Peripherals

All peripherals are accessed via **memory-mapped I/O**. The MCU's address space maps to both RAM and peripheral registers. Writing to a "memory address" might actually configure a timer or send a byte over SPI.

```
0x00000000 ┌──────────────┐
           │  Flash (code) │
0x08000000 ├──────────────┤
           │  SRAM         │
0x20000000 ├──────────────┤
           │  Peripherals  │  ← GPIO, UART, SPI, I2C, Timers, ADC...
0x40000000 ├──────────────┤
           │  Cortex-M sys │  ← NVIC, SysTick, SCB
0xE0000000 └──────────────┘
```

### Timers / Counters

A timer is a register that increments (or decrements) every clock cycle (or every N cycles). When it hits a target value, it triggers an event (interrupt, output toggle, DMA transfer).

Uses:
- **Delay generation**: count to N, fire interrupt
- **PWM output**: timer resets at period, toggles output at duty cycle threshold — drives motors, dims LEDs
- **Input capture**: record timer value when external pin changes — measure frequency, pulse width
- **Watchdog**: must be periodically reset by software. If firmware hangs, watchdog expires and resets the MCU

### Interrupt Controller (NVIC on Cortex-M)

Hardware signals that preempt current execution. When an interrupt fires:

1. CPU finishes current instruction
2. CPU pushes registers onto stack (automatic on Cortex-M)
3. CPU loads ISR (Interrupt Service Routine) address from vector table
4. ISR executes
5. CPU pops registers, resumes interrupted code

Priorities: higher-priority interrupts preempt lower-priority ones. Nested interrupts are supported. The NVIC (Nested Vectored Interrupt Controller) on Cortex-M handles up to 240 interrupts with 256 priority levels.

:::caution
ISRs must be SHORT. Set a flag, copy data to a buffer, get out. Long ISRs block other interrupts and destroy real-time behavior.
:::

### ADC (Analog-to-Digital Converter)

Converts analog voltage to a digital number. A 12-bit ADC with 3.3V reference maps 0V→0, 3.3V→4095. Resolution = 3.3V / 4096 = 0.8mV per step.

Uses: reading sensors (temperature, light, pressure), battery voltage monitoring, audio input.

Sampling rate matters: Nyquist theorem says you must sample at 2x the highest frequency in your signal. Audio needs 44.1 KHz minimum. Fast ADCs reach millions of samples per second.

### DAC (Digital-to-Analog Converter)

Reverse of ADC. Digital number → analog voltage. Used for audio output, control signals, waveform generation. Less common than ADC in embedded — PWM often substitutes for a DAC (low-pass filter a PWM signal and you get analog-ish output).

## Storage Deep Dive

### Flash Characteristics

Flash memory is organized in pages (smallest writable unit, 2-4KB) and blocks (smallest erasable unit, 64-256KB). You can't overwrite a byte — you must erase the entire block first (sets all bits to 1), then write (selectively sets bits to 0).

```
Block (128KB)
├── Page 0 (4KB)  [written]
├── Page 1 (4KB)  [written]
├── Page 2 (4KB)  [free]
├── ...
└── Page 31 (4KB) [free]

To modify Page 0:
1. Copy entire block to RAM
2. Erase block (all 0xFF)
3. Modify Page 0 data in RAM
4. Write all pages back
```

### Wear Leveling

Each flash block survives ~10,000 to 100,000 erase cycles. Without wear leveling, frequently-written blocks die first. Wear leveling algorithms spread writes across all blocks:

- **Static**: moves rarely-changed data to heavily-used blocks, frees up fresh blocks
- **Dynamic**: only distributes writes among free blocks (simpler, less effective)

### Bad Block Management

NAND flash ships with some bad blocks and develops more over time. The flash controller (or file system) maintains a bad block table, remapping logical blocks to physical blocks and skipping bad ones.

### Embedded File Systems

| File System | Type | Flash Type | Notes |
|-------------|------|------------|-------|
| SquashFS | Read-only, compressed | NOR/NAND | Root filesystem. Immutable. Small. |
| JFFS2 | Read-write, journaling | NOR | Legacy. Slow mount on large partitions. |
| UBIFS | Read-write, wear-leveling | NAND (via UBI) | Modern. Scales well. |
| YAFFS/YAFFS2 | Read-write, NAND-aware | NAND | Android historically. |
| LittleFS | Read-write, power-safe | NOR (MCU) | Tiny footprint for microcontrollers. |

## Data Sheets

The bible for any embedded component. A datasheet for an MCU might be 1000+ pages. You don't read it cover to cover — you reference it.

**What's in a datasheet:**
- **Pinout diagram**: which physical pin maps to which function
- **Electrical characteristics**: voltage levels, current draw, max ratings
- **Register descriptions**: every peripheral register, every bit, what it does
- **Timing diagrams**: signal timing requirements for communication interfaces
- **Memory map**: where peripherals live in the address space
- **Errata**: known bugs in the silicon (yes, hardware has bugs)

**How to find datasheets:** Search `[part number] datasheet` — the marking printed on the IC package is the part number. Manufacturer websites (TI, STMicro, NXP, Microchip) host them. Octopart aggregates them.

:::note
The datasheet is the **ground truth**. Blog posts paraphrase. Tutorials simplify. The datasheet tells you exactly what the hardware does. When something doesn't work, the answer is almost always in the datasheet.
:::

## Hardware Security

### TPM (Trusted Platform Module)

A dedicated security co-processor. Stores cryptographic keys in hardware — they never leave the chip. Provides:
- **Secure key generation and storage**
- **Platform attestation**: proves the system booted a known-good configuration (PCR measurements)
- **Sealed storage**: data encrypted to a specific platform state

### TEE (Trusted Execution Environment)

ARM TrustZone creates two worlds: Normal (runs the OS) and Secure (runs trusted code). The secure world has its own memory, peripherals, and execution context that the normal world cannot access. Used for DRM, payment processing, biometric storage.

```
┌─────────────────────────────────────┐
│           Normal World              │
│  ┌─────────┐  ┌──────────────────┐  │
│  │  Linux  │  │  Applications    │  │
│  └─────────┘  └──────────────────┘  │
├═══════════════ Monitor ═════════════┤  ← SMC instruction switches worlds
│           Secure World              │
│  ┌─────────┐  ┌──────────────────┐  │
│  │ Trusted │  │  Secure Storage  │  │
│  │   OS    │  │  Key Management  │  │
│  └─────────┘  └──────────────────┘  │
└─────────────────────────────────────┘
```

### eFuses

One-time programmable bits. Blow a fuse = permanent 0→1 (or 1→0, depending on implementation). Used for:
- Locking secure boot (can't be disabled once fused)
- Storing device-unique keys
- Disabling JTAG (anti-tamper)

Irreversible. Get it wrong and the device is bricked.

### Side-Channel Attacks

The hardware leaks information through physics:

**Timing attacks**: Different code paths take different time. Comparing a password byte-by-byte? The attacker measures how long the comparison takes to know how many bytes matched.

**Power analysis**: Different instructions draw different current. An AES round's power consumption correlates with the key bytes being processed. Simple Power Analysis (SPA) reads it visually. Differential Power Analysis (DPA) uses statistics over many traces.

**Electromagnetic emanations**: Same principle as power analysis, but measured with an EM probe near the chip. Works even through shielding.

### Fault Attacks

Deliberately break the hardware to skip security checks:

**Voltage glitching**: briefly drop VCC to cause the CPU to skip an instruction. If that instruction was `if (signature_valid)`, you just bypassed secure boot.

**Clock glitching**: inject an extra clock edge. CPU executes two instructions where it should execute one, or skips one entirely.

**Laser fault injection**: precise photon injection into specific transistors to flip bits.

:::danger
Side-channel and fault attacks are real, practical, and used in the field. Secure embedded design must account for them: constant-time comparisons, power filtering, clock monitors, redundant checks.
:::

## Digital Logic Foundations

### Combinational Logic

Output depends ONLY on current inputs. No memory. No state.

```
AND:  A─┐        OR:  A─┐        NOT:  A─[>o]─Y
      B─┤AND├─Y       B─┤OR├─Y
         └──┘            └─┘

NAND: A─┐         XOR:  A─┐
      B─┤NAND├─Y        B─┤XOR├─Y
         └───┘             └──┘

Truth tables:
AND: 0,0→0  0,1→0  1,0→0  1,1→1
OR:  0,0→0  0,1→1  1,0→1  1,1→1
XOR: 0,0→0  0,1→1  1,0→1  1,1→0
```

NAND is universal — any logic function can be built from NAND gates alone. In practice, FPGAs use lookup tables (LUTs) that can implement any boolean function of N inputs.

### Multiplexer (MUX)

Selects one of N inputs based on select lines. A 2:1 MUX:

```
     A ───┐
           ├──MUX──→ Y
     B ───┘
           │
     S ────┘

S=0 → Y=A
S=1 → Y=B
```

An N:1 MUX can implement any boolean function of log2(N)+1 variables. MUXes are the building blocks of data routing in processors.

### Sequential Logic

Has memory. Output depends on current inputs AND previous state.

**Flip-flop**: stores one bit. Captures input on clock edge. D flip-flop: output Q takes the value of input D at each rising clock edge.

```
     D ───┐
           │ D-FF ├──→ Q
     CLK ──┘      ├──→ Q̄
```

**Register**: array of flip-flops. An 8-bit register = 8 D flip-flops sharing a clock. Captures 8 bits simultaneously on clock edge.

**State machine**: combinational logic + registers. Transitions between states on clock edges. Moore (output depends on state only) vs Mealy (output depends on state AND input).

### ALU (Arithmetic Logic Unit)

Combines an adder with logic operations. Select lines choose the operation: add, subtract, AND, OR, XOR, shift. The heart of every processor. A simple ALU:

```
     A[7:0] ──┐
               ├── ALU ──→ Result[7:0]
     B[7:0] ──┘
               │
     Op[2:0] ──┘           ──→ Flags (Zero, Carry, Overflow, Negative)
```

### PCB Analysis

Printed Circuit Board analysis for reverse engineering:
1. **Photograph** both sides at high resolution
2. **Identify ICs**: read markings, search part numbers, find datasheets
3. **Trace connections**: follow copper traces between components
4. **Find debug interfaces**: look for unpopulated headers (JTAG, UART)
5. **Identify bus topology**: which ICs share SPI/I2C lines
6. **Check test points**: exposed pads for probing signals

## Lab Equipment

### Oscilloscope

Visualizes voltage over time. X-axis = time, Y-axis = voltage. Essential for:
- Verifying clock frequencies
- Debugging signal integrity (overshoot, ringing, noise)
- Measuring timing between signals
- Triggering on specific signal patterns

Digital scopes capture waveforms for later analysis. Bandwidth matters: a 100 MHz scope can reliably measure signals up to ~30 MHz (rule of thumb: 3x the signal frequency).

### Logic Analyzer

Like an oscilloscope but for digital signals. Many channels (8-64+), records 1s and 0s. Can decode protocols: I2C, SPI, UART, CAN. A $10 Saleae clone with sigrok/PulseView is enough to start. Use it when you need to see what data is moving between chips.

### Soldering Iron

Attach wires to test points, replace components, add debug headers. Temperature-controlled iron (Hakko FX-888D or similar). For surface-mount work: hot air rework station, flux, fine-tip tweezers. Practice on scrap boards first.

:::tip
You don't need expensive equipment to start. A $10 logic analyzer + $20 USB-UART adapter + $50 soldering iron gets you surprisingly far in hardware reverse engineering.
:::

## Experiment

```bash
# With hardware (Arduino/STM32/RPi):
# 1. Blink an LED via GPIO — understand register writes
# 2. Read a temperature sensor via I2C — understand bus protocols
# 3. Send debug output via UART — understand serial communication

# Without hardware:
# Wokwi (wokwi.com) — browser-based Arduino/ESP32 simulator
# TinkerCAD Circuits — visual circuit + code simulation

# QEMU emulation of an ARM board:
qemu-system-arm -M lm3s6965evb -nographic -kernel firmware.bin

# Logic analyzer practice:
# Install sigrok + PulseView
# Capture and decode I2C/SPI/UART with a cheap logic analyzer
```

:::note
The fastest way to learn embedded is to make an LED blink, then understand every layer between your C code and the photon leaving the LED. That path goes through registers, memory maps, clock configuration, GPIO peripheral setup, and electrical characteristics. One LED, infinite depth.
:::

## Connections

- **Hardware foundations** — digital logic, transistors, voltage levels underpin everything here
- **C programming** — the language of embedded; pointers ARE memory-mapped I/O
- **Compilation** — cross-compilation, linker scripts, and memory layout are next
- **Firmware and boot process** — how code gets onto these components and starts running
- **Reverse engineering** — JTAG, UART, flash dumping are your entry points into unknown devices
