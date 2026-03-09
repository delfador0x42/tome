# Embedded Anatomy

## How Embedded Differs from Desktop/Server

A desktop has an OS managing hardware, virtual memory, a filesystem, and user processes.
An embedded system often has none of these. Or has stripped versions of all of them.

The fundamental difference: **an embedded system is built to do one thing.**
A desktop is built to do anything. This constraint changes everything about how you develop.

| Property          | Desktop/Server         | Embedded                        |
|-------------------|------------------------|---------------------------------|
| RAM               | 4-128 GB               | 256 bytes - 512 MB              |
| Storage           | SSD/HDD, hundreds GB   | Flash, 4 KB - 32 MB typical     |
| Clock             | 2-5 GHz multi-core     | 8 MHz - 1 GHz, often single     |
| OS                | Linux/Windows/macOS    | Bare-metal, RTOS, or stripped Linux |
| Boot time         | Seconds to minutes     | Microseconds to seconds          |
| Power             | Wall outlet, unlimited | Battery, solar, harvested. Microwatts matter |
| MMU               | Always present         | Often absent                    |
| Debug             | printf, gdb, strace    | JTAG, logic analyzer, oscilloscope |

## Limitations That Shape Development

**No MMU.** Without virtual memory, every pointer is a physical address. No memory protection.
A wild pointer corrupts anything. malloc fragmentation is fatal -- you run out and never recover.
Most bare-metal code avoids dynamic allocation entirely. Static buffers, fixed pools.

**No filesystem.** Configuration lives in flash at known offsets. Firmware updates overwrite
flash regions directly. "Files" are just address ranges.

**Real-time constraints.** Missing a deadline isn't a performance bug -- it's a functional failure.
An airbag controller that responds in 11ms instead of 10ms kills people.

**Power budgets.** A sensor node on a coin cell must last years. Every clock cycle costs energy.
Sleep modes, clock gating, peripheral power-down -- these aren't optimizations, they're requirements.

**No standard I/O.** No terminal, no screen (usually). Debug output goes over UART at 115200 baud,
or over JTAG, or over blinking an LED in morse code if that's all you have.

## Core Components

### Processor (MCU/MPU/SoC)
The brain. Microcontrollers (MCU) integrate CPU + RAM + flash + peripherals on one chip.
Microprocessors (MPU) need external memory. System-on-Chip (SoC) integrates everything
including specialized accelerators (crypto, DSP, GPU).

Common architectures: ARM Cortex-M (MCU), ARM Cortex-A (application), MIPS, RISC-V,
AVR, PIC, Xtensa (ESP32), PowerPC (automotive/industrial).

### JTAG
Joint Test Action Group. IEEE 1149.1. Four wires: TDI, TDO, TMS, TCK (plus optional TRST).
Originally for testing solder joints on PCBs via boundary scan. Now the primary debug interface.
Lets you halt the CPU, read/write registers and memory, set breakpoints, flash firmware.
**This is your primary entry point for hardware RE.**

### RAM
SRAM: fast, expensive, no refresh needed. Used for on-chip MCU memory (4KB-1MB typical).
DRAM: slower, cheaper, needs refresh cycles. Used on SoCs with external memory controllers.
On Cortex-M parts, RAM starts at 0x20000000. On Cortex-A, it's wherever the memory controller maps it.

### Storage (Flash)
NOR flash: byte-addressable, execute-in-place (XIP). Reliable but expensive per bit.
NAND flash: page-addressable, cheaper, higher density. Needs wear leveling and ECC.
Internal flash on MCUs stores code and constants. External flash (SPI/QSPI) for larger storage.
Erase granularity: NOR erases in sectors (4-64KB), NAND erases in blocks (128-256KB).

### Power
Voltage regulators (LDO, buck, boost) convert input to rails the chip needs.
Typical: 3.3V for I/O, 1.8V or 1.2V for core logic. Battery-powered devices use PMICs
(Power Management ICs) that orchestrate multiple rails and sleep states.
**When RE'ing hardware, trace power first.** It tells you what's active.

### GPIO (General Purpose I/O)
Pins configurable as digital input or output via registers. Each pin maps to bits in
configuration registers (direction, pull-up/down, drive strength, alternate function).
On STM32: GPIOx_MODER sets mode, GPIOx_ODR sets output, GPIOx_IDR reads input.

### I2C (Inter-Integrated Circuit)
Two wires: SDA (data), SCL (clock). Multi-device bus with 7-bit addressing.
Master generates clock. Speeds: 100kHz standard, 400kHz fast, 1MHz fast-plus.
Common for sensors, EEPROMs, RTCs. Easy to sniff -- two wires, slow clock.

### SPI (Serial Peripheral Interface)
Four wires: MOSI, MISO, SCLK, CS (chip select). Full duplex, one master, multiple slaves.
No addressing -- each slave gets its own CS line. Faster than I2C (1-100+ MHz).
Common for flash chips, displays, ADCs. The flash chip holding firmware is almost always SPI.

## Visual Recognition

**Processor/MCU:** Largest IC on the board. Square or rectangular, 48-200+ pins.
QFP (legs on all sides) or BGA (balls underneath -- harder to probe).
Look for manufacturer markings: STM32, ATSAM, nRF52, ESP32, PIC, MSP430.

**Flash chips:** 8-pin SOIC packages are usually SPI NOR flash. Look for markings like
W25Q (Winbond), MX25L (Macronix), SST25 (Microchip). 48-pin TSOP packages are NAND.

**RAM:** TSOP-II packages for SDRAM. Often near the main SoC. Samsung, Micron, Hynix markings.

**Voltage regulators:** Small packages (SOT-23, SOT-223) near power input.
Look for input capacitors, inductor (buck converter), output capacitors.
Trace from power jack to these to understand the power tree.

**Crystal oscillators:** Small metal cans (2 or 4 pins) near the MCU. Frequency printed on top.
Common: 8MHz, 12MHz, 16MHz, 25MHz (Ethernet), 32.768kHz (RTC).

**JTAG/debug headers:** Unpopulated pin holes in rows. 10-pin (ARM Cortex), 14-pin (TI),
20-pin (ARM legacy). Sometimes labeled, sometimes not.
**Solder headers here first. This is your way in.**

## First Steps When You Get Unknown Hardware

1. **Photograph everything.** Both sides. Under magnification.
2. **Identify the main processor.** Google the part number. Get the datasheet.
3. **Trace power.** Find voltage regulators, determine operating voltages.
4. **Find debug interfaces.** JTAG headers, UART test points, unpopulated pads.
5. **Identify flash.** SPI flash is your firmware target.
6. **Read the flash.** Clip onto it with a SOIC-8 clip, dump with flashrom.
7. **Analyze firmware.** binwalk, strings, disassemble.

The datasheet is your bible. Everything else flows from understanding the silicon.
