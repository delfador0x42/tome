---
title: Firmware and Boot Process
description: Boot stages, cross-compilation, linker scripts, file systems, emulation, and bare-metal programming.
sidebar:
  order: 2
---

## What is Firmware?

Software baked into hardware. Stored in flash or ROM, runs directly on the processor. No operating system underneath (or a minimal one). You write it in C, cross-compile it for the target architecture, and flash it to the device.

Firmware is the first software that runs after power-on. It initializes hardware, configures peripherals, and either runs the application directly (bare-metal) or boots an OS. Updating firmware means rewriting flash — get it wrong and you brick the device.

The boundary between "firmware" and "software" blurs on larger embedded systems. U-Boot is firmware. The Linux kernel it loads is software. The application on top is software. But on a microcontroller running bare-metal, your entire program IS the firmware.

## The Boot Process

What happens between power-on and your code running:

```
Power On
    │
    ▼
CPU Reset Vector
    │ CPU loads initial SP and PC from fixed address
    ▼
Boot ROM (in silicon)
    │ Burned in by manufacturer. Read-only.
    │ Checks boot pins/fuses for boot media.
    │ Loads Stage 1 from flash/SD/UART/USB.
    ▼
Stage 1 Bootloader
    │ Tiny. Fits in SRAM (no DRAM yet).
    │ Initializes DRAM controller.
    │ Loads Stage 2 from storage.
    ▼
Stage 2 Bootloader (U-Boot)
    │ Full-featured. Has drivers, filesystem support, network.
    │ Loads kernel + device tree + ramdisk.
    │ Sets boot arguments.
    ▼
Linux Kernel (or RTOS, or bare-metal app)
    │ Initializes subsystems, mounts rootfs.
    ▼
User Space / Application
```

### Why Multiple Stages?

Boot ROM is tiny (KB) and fixed in silicon — can't update it. It can only do one thing: load a small program from a known location. That small program (Stage 1, often called SPL — Secondary Program Loader) has one job: initialize DRAM so there's enough memory to run a real bootloader. Stage 2 (U-Boot) is full-featured: can load from network, SD, flash, USB; has a shell; supports scripting.

On microcontrollers (Cortex-M), the boot process is simpler:

```
Power On
    │
    ▼
CPU reads vector table at 0x00000000 (or aliased flash address)
    │ Word 0: Initial Stack Pointer
    │ Word 1: Reset Handler address
    ▼
Reset Handler (your startup code)
    │ Copies .data from flash to SRAM
    │ Zeros .bss section
    │ Calls SystemInit() (clock config)
    │ Calls main()
    ▼
Your Application
```

No bootloader, no OS. Your code IS the first thing that runs (after the implicit vector table load).

### Secure Boot

Each stage verifies the cryptographic signature of the next stage before executing it:

```
Boot ROM ──verify──→ Stage 1 ──verify──→ Stage 2 ──verify──→ Kernel
    │                    │                    │                  │
    └─ Root of trust     └─ Signed by         └─ Signed by      └─ Signed by
       (eFused key)         manufacturer         manufacturer       vendor
```

If any verification fails, boot halts. The root of trust is stored in eFuses — one-time programmable, physically impossible to modify after blowing. Breaking the chain of trust requires either finding a vulnerability in the verification code or performing a fault attack on the hardware.

:::caution
Secure boot protects firmware integrity but NOT confidentiality. The firmware image may still be readable — it just can't be replaced with a modified version. For confidentiality, you need encrypted firmware with keys in secure storage.
:::

## U-Boot

The most common embedded Linux bootloader. Open source. Supports hundreds of boards.

### Essential Commands

```
# Environment variables
printenv                    # Show all variables
setenv bootargs "console=ttyS0,115200 root=/dev/mmcblk0p2"
saveenv                     # Write to persistent storage

# Memory operations
md 0x80000000 0x40          # Display memory at address (hex)
mw 0x80000000 0xDEADBEEF   # Write word to memory

# Boot
boot                        # Execute default boot command
bootm 0x80000000            # Boot image at address
tftpboot 0x80000000 uImage  # Load image via TFTP, then boot

# Storage
mmc info                    # SD/eMMC info
mmc read 0x80000000 0 0x100 # Read 256 blocks from MMC to RAM
nand read 0x80000000 0 0x100000  # Read 1MB from NAND to RAM

# Flash firmware
sf probe                    # Detect SPI flash
sf read 0x80000000 0 0x100000    # Read 1MB from SPI flash
sf erase 0 0x100000              # Erase 1MB
sf write 0x80000000 0 0x100000   # Write 1MB to SPI flash
```

### Key Environment Variables

```
bootcmd    = Command executed on autoboot (e.g., "run nandboot")
bootargs   = Kernel command line (console, root device, init)
bootdelay  = Seconds to wait before autoboot (press key to interrupt)
ipaddr     = Board IP (for TFTP)
serverip   = TFTP server IP
```

:::tip
U-Boot's serial console is a goldmine during reverse engineering. If you can access it, you can read/write memory, dump flash, boot alternate images, and modify boot arguments. Many devices leave it accessible — just find the UART pins.
:::

### Boot Sequence in U-Boot

`bootcmd` is a script. Example:

```
bootcmd=nand read 0x82000000 0x100000 0x400000; \
        nand read 0x88000000 0x500000 0x10000; \
        bootm 0x82000000 - 0x88000000
```

Translation: read kernel from NAND into RAM, read device tree from NAND into RAM, boot the kernel passing it the device tree.

## Cross Compilation

Your development machine is x86_64 (or ARM64 Mac). The target is ARM Cortex-M, MIPS, PowerPC, RISC-V. You need a **cross-compiler**: runs on your host, produces code for the target.

### Toolchains

```bash
# Bare-metal ARM (Cortex-M, no OS)
# Prefix: arm-none-eabi-
apt install gcc-arm-none-eabi
arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -c main.c -o main.o

# Linux-targeting ARM (Cortex-A, with OS)
# Prefix: aarch64-linux-gnu-    (64-bit)
# Prefix: arm-linux-gnueabihf-  (32-bit, hard float)
apt install gcc-aarch64-linux-gnu
aarch64-linux-gnu-gcc -o myapp main.c

# MIPS (routers, legacy embedded)
apt install gcc-mips-linux-gnu
mips-linux-gnu-gcc -o myapp main.c
```

A toolchain includes: compiler (gcc), assembler (as), linker (ld), C library (newlib for bare-metal, glibc/musl for Linux), debugger (gdb). All prefixed with the target triplet.

### The Compilation Pipeline

```
main.c ──→ Preprocessor ──→ Compiler ──→ Assembler ──→ Linker ──→ firmware.elf
           (#include,        C → ARM      .s → .o       .o + .o    ELF binary
            #define)         assembly                   → .elf

firmware.elf ──→ objcopy ──→ firmware.bin
                              Raw binary for flashing
```

### Linker Scripts

The linker script tells the linker WHERE to place code and data in the target's physical memory. This is critical — embedded systems have specific memory maps.

```ld
/* STM32F4 linker script (simplified) */
MEMORY
{
    FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 1024K
    SRAM  (rwx) : ORIGIN = 0x20000000, LENGTH = 192K
}

SECTIONS
{
    /* Vector table and code go in flash */
    .text :
    {
        KEEP(*(.vectors))     /* Vector table MUST be first */
        *(.text*)             /* All code */
        *(.rodata*)           /* Read-only data (const) */
    } > FLASH

    /* Initialized data: stored in flash, copied to SRAM at boot */
    .data :
    {
        _data_start = .;
        *(.data*)
        _data_end = .;
    } > SRAM AT > FLASH       /* Runtime in SRAM, load from FLASH */

    /* Zero-initialized data: in SRAM, zeroed at boot */
    .bss :
    {
        _bss_start = .;
        *(.bss*)
        *(COMMON)
        _bss_end = .;
    } > SRAM

    /* Stack at top of SRAM */
    _stack_top = ORIGIN(SRAM) + LENGTH(SRAM);
}
```

The symbols `_data_start`, `_data_end`, `_bss_start`, `_bss_end`, `_stack_top` are used by startup code to initialize memory:

```c
// Startup: copy .data from flash to SRAM, zero .bss
extern uint32_t _data_start, _data_end, _data_load;
extern uint32_t _bss_start, _bss_end;

void Reset_Handler(void) {
    // Copy .data section from flash to SRAM
    uint32_t *src = &_data_load;
    uint32_t *dst = &_data_start;
    while (dst < &_data_end) *dst++ = *src++;

    // Zero .bss section
    dst = &_bss_start;
    while (dst < &_bss_end) *dst++ = 0;

    main();
    while(1);  // Hang if main returns
}
```

:::note
The linker script is where software meets hardware. It encodes the physical memory map of your specific board. Get it wrong and the CPU fetches garbage from the wrong address.
:::

### GCC vs LLVM/Clang

Both work for cross-compilation. GCC has broader embedded target support historically. Clang/LLVM is catching up and produces slightly better code on some targets. For ARM bare-metal:

```bash
# GCC
arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -Os -o main.o -c main.c

# Clang
clang --target=arm-none-eabi -mcpu=cortex-m4 -mthumb -Os -o main.o -c main.c
```

## Embedded File Systems

Embedded storage isn't a hard drive. Flash has different constraints: erase-before-write, limited erase cycles, bad blocks. File systems must handle this.

### Comparison

| File System | R/W | Flash Type | Wear Leveling | Compression | Use Case |
|-------------|-----|------------|---------------|-------------|----------|
| SquashFS | RO | Any | N/A | Yes (high) | Root filesystem, immutable images |
| JFFS2 | RW | NOR | Yes | Yes | Small NOR flash, legacy systems |
| UBIFS | RW | NAND (UBI) | Yes (via UBI) | Optional | Modern NAND, scales to GB |
| YAFFS2 | RW | NAND | Yes | No | Android (historically), direct NAND |
| LittleFS | RW | NOR | Yes | No | Microcontrollers, tiny footprint |
| CramFS | RO | Any | N/A | Yes | Legacy, replaced by SquashFS |

### UBI/UBIFS Stack

NAND flash requires an abstraction layer:

```
┌──────────────┐
│   UBIFS       │  File system (files, directories, journaling)
├──────────────┤
│   UBI         │  Logical-to-physical block mapping, wear leveling,
│               │  bad block management
├──────────────┤
│   MTD         │  Raw flash access (erase, read, write pages/blocks)
├──────────────┤
│   NAND chip   │  Physical hardware
└──────────────┘
```

### Firmware Extraction

When reverse engineering, you need to get the firmware image off the device and unpack it:

```bash
# Identify contents
binwalk firmware.bin
# Output shows offsets and types:
# 0x00000  U-Boot header
# 0x40000  SquashFS filesystem
# 0xA0000  JFFS2 filesystem

# Extract everything
binwalk -e firmware.bin

# Extract SquashFS manually
dd if=firmware.bin bs=1 skip=$((0x40000)) count=$((0x60000)) of=rootfs.sqsh
unsquashfs rootfs.sqsh
# Now browse extracted filesystem in squashfs-root/

# For JFFS2
jefferson -d jffs2_extracted firmware.jffs2

# For UBIFS (more complex — need to extract UBI image first)
ubireader_extract_images firmware.ubi
ubireader_extract_files firmware.ubi
```

:::tip
`binwalk -e` handles most cases automatically. When it fails, use `binwalk` without `-e` to identify offsets, then `dd` to carve sections manually. Check entropy plots (`binwalk -E`) to spot encrypted vs compressed regions.
:::

## Emulation with QEMU

Run embedded firmware without physical hardware. QEMU emulates full systems: CPU, memory, peripherals.

### Modes

**System mode**: emulates an entire board (CPU + RAM + peripherals). Can boot Linux or bare-metal firmware.

```bash
# Emulate ARM Versatile board with Linux
qemu-system-arm -M versatilepb -kernel zImage \
    -dtb versatile-pb.dtb -append "console=ttyAMA0" \
    -nographic

# Emulate STM32 (limited peripheral support)
qemu-system-arm -M lm3s6965evb -kernel firmware.bin -nographic

# Emulate MIPS Malta board
qemu-system-mips -M malta -kernel vmlinux \
    -append "console=ttyS0" -nographic
```

**User mode**: runs a single Linux binary for a foreign architecture. Host kernel handles syscalls. Fast, but only works for Linux userspace programs.

```bash
# Run an ARM binary on x86 host
qemu-arm ./arm_binary

# With a different root filesystem (for shared libraries)
qemu-arm -L /path/to/arm/sysroot ./arm_binary

# Run MIPS binary
qemu-mips ./mips_binary
```

### Supported Architectures

ARM (32/64), MIPS (32/64), PowerPC, RISC-V, x86, SPARC, m68k, and more. Most embedded targets are ARM or MIPS.

### Limitations

QEMU emulates common peripherals but not custom ones. A real SoC has dozens of proprietary peripheral blocks — QEMU implements maybe 5 of them. Result: firmware that talks to unimplemented hardware hangs or crashes.

**Timing is wrong.** QEMU doesn't model clock-cycle-accurate execution. Code that depends on precise timing (PWM, ADC sampling, protocol bit-banging) won't behave correctly.

**No electrical effects.** No voltage, no current, no noise, no signal integrity issues.

### Alternatives

- **Rehosting**: replace hardware-dependent code with stubs/mocks, run on your host. Best for analyzing application logic.
- **Partial emulation**: emulate the CPU, forward peripheral access to real hardware via JTAG. Hardware-in-the-loop.
- **Unicorn Engine**: CPU emulation only (based on QEMU). No peripherals. Good for emulating individual functions.
- **Avatar2**: orchestrates between QEMU and real hardware. Forwards peripheral reads/writes to the physical device.

## Bare-Metal Programming

No OS. No libraries (unless you bring them). You control everything.

### Startup Code

The CPU needs to know where the stack is and where to start executing. On ARM Cortex-M, the vector table at address 0x00000000 provides this:

```asm
/* startup.s — ARM Cortex-M startup */
.syntax unified
.cpu cortex-m4
.thumb

.section .vectors, "a"
    .word _stack_top           /* 0x00: Initial Stack Pointer */
    .word Reset_Handler        /* 0x04: Reset vector */
    .word NMI_Handler          /* 0x08: NMI */
    .word HardFault_Handler    /* 0x0C: Hard fault */
    /* ... more exception vectors ... */

.section .text
.global Reset_Handler
.type Reset_Handler, %function
Reset_Handler:
    /* Copy .data from flash to SRAM */
    ldr r0, =_data_start
    ldr r1, =_data_end
    ldr r2, =_data_load
copy_data:
    cmp r0, r1
    bge zero_bss
    ldr r3, [r2], #4
    str r3, [r0], #4
    b copy_data

    /* Zero .bss */
zero_bss:
    ldr r0, =_bss_start
    ldr r1, =_bss_end
    mov r2, #0
zero_loop:
    cmp r0, r1
    bge call_main
    str r2, [r0], #4
    b zero_loop

call_main:
    bl main
    b .                        /* Hang if main returns */
```

### Minimal Bare-Metal C Program

```c
#include <stdint.h>

// Memory-mapped register addresses (from datasheet)
#define RCC_AHB1ENR  (*(volatile uint32_t*)0x40023830)
#define GPIOA_MODER  (*(volatile uint32_t*)0x40020000)
#define GPIOA_ODR    (*(volatile uint32_t*)0x40020014)

void main(void) {
    // Enable GPIOA clock
    RCC_AHB1ENR |= (1 << 0);

    // Set PA5 as output
    GPIOA_MODER &= ~(3 << 10);
    GPIOA_MODER |=  (1 << 10);

    // Toggle LED forever
    while (1) {
        GPIOA_ODR ^= (1 << 5);
        for (volatile int i = 0; i < 100000; i++);  // Crude delay
    }
}
```

No `#include <stdio.h>`. No `printf`. No `malloc`. Just register addresses from the datasheet and direct memory writes. This is as close to hardware as C gets.

### Build and Flash

```bash
# Compile
arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -Os -c main.c -o main.o
arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -Os -c startup.s -o startup.o

# Link with custom linker script
arm-none-eabi-ld -T stm32f4.ld -o firmware.elf startup.o main.o

# Convert to raw binary
arm-none-eabi-objcopy -O binary firmware.elf firmware.bin

# Flash via ST-Link
st-flash write firmware.bin 0x08000000

# Or flash via OpenOCD
openocd -f interface/stlink.cfg -f target/stm32f4x.cfg \
    -c "program firmware.elf verify reset exit"
```

### The Makefile

```makefile
CC      = arm-none-eabi-gcc
LD      = arm-none-eabi-ld
OBJCOPY = arm-none-eabi-objcopy
CFLAGS  = -mcpu=cortex-m4 -mthumb -Os -Wall -ffreestanding -nostdlib
LDFLAGS = -T stm32f4.ld -nostdlib

firmware.bin: firmware.elf
	$(OBJCOPY) -O binary $< $@

firmware.elf: main.o startup.o
	$(LD) $(LDFLAGS) -o $@ $^

%.o: %.c
	$(CC) $(CFLAGS) -c $< -o $@

%.o: %.s
	$(CC) $(CFLAGS) -c $< -o $@

flash: firmware.bin
	st-flash write $< 0x08000000

clean:
	rm -f *.o *.elf *.bin
```

:::caution
`-ffreestanding -nostdlib` tells GCC there's no OS and no standard library. Without these flags, GCC assumes it can call `memcpy`, `memset`, etc. — which don't exist on bare metal unless you provide them.
:::

## Experiment

```bash
# Option 1: Full bare-metal build (needs cross-compiler)
# Install toolchain:
#   macOS:  brew install arm-none-eabi-gcc
#   Linux:  apt install gcc-arm-none-eabi

# Write main.c and startup.s from examples above
# Create linker script from example above
# Build and run in QEMU:
arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -Os -ffreestanding \
    -nostdlib -T linker.ld -o firmware.elf startup.s main.c
arm-none-eabi-objcopy -O binary firmware.elf firmware.bin
qemu-system-arm -M lm3s6965evb -kernel firmware.bin -nographic

# Option 2: Extract and analyze real firmware
# Download a firmware update from a router vendor's support page
binwalk firmware.bin          # Identify components
binwalk -E firmware.bin       # Entropy analysis
binwalk -e firmware.bin       # Extract
ls _firmware.bin.extracted/   # Browse the filesystem

# Option 3: QEMU user-mode emulation
# Cross-compile a simple C program for ARM
aarch64-linux-gnu-gcc -static -o hello hello.c
qemu-aarch64 ./hello
```

## Connections

- **Components** — the hardware this firmware runs on
- **Memory layout** — how linker scripts map to physical memory
- **C programming** — the language of firmware, with `volatile` and register access
- **Reverse engineering** — extracting, analyzing, and modifying firmware images
- **RTOS** — when bare-metal isn't enough, firmware runs on a real-time OS
