# Cross-Compilation

## Compilation and Linking

You write C. The compiler transforms it to machine code for a target architecture
that isn't the machine you're sitting at. This is cross-compilation.

The pipeline:
```
source.c -> preprocessor -> compiler -> assembler -> object file (.o)
                                                         |
                           executable/binary  <-  linker (ld)
                                                         |
                                              object files + libraries
```

**Preprocessor:** expands #include, #define, #ifdef. Output is a single translation unit.
**Compiler:** C to assembly. This is where optimization happens (-O0 through -O3, -Os for size).
**Assembler:** Assembly to machine code in an object file (ELF .o). Contains sections:
.text (code), .data (initialized globals), .bss (uninitialized globals), .rodata (constants).
**Linker:** combines object files, resolves symbols, assigns addresses, produces the final binary.

For embedded, the linker output isn't an ELF that an OS loads. It's a raw binary image
or a format the bootloader/programmer understands (Intel HEX, Motorola S-record, raw .bin).

`arm-none-eabi-objcopy -O binary firmware.elf firmware.bin` strips ELF metadata,
produces a flat binary that maps directly to flash.

## Cross-Compilation Toolchains

### GCC
The standard. `arm-none-eabi-gcc` for bare-metal ARM. `arm-linux-gnueabihf-gcc` for
ARM Linux with hardware float. `mips-linux-gnu-gcc` for MIPS. `riscv64-unknown-elf-gcc`
for RISC-V bare-metal.

The triple: `<arch>-<vendor>-<os/abi>`.
- `arm-none-eabi`: ARM, no vendor, no OS, Embedded ABI (bare-metal).
- `arm-linux-gnueabihf`: ARM, Linux, GNU EABI, hard float.
- `mipsel-linux-musl`: MIPS little-endian, Linux, musl libc.

Install: your distro's package manager or build from source via crosstool-NG.
ARM: `brew install arm-none-eabi-gcc` (macOS) or `apt install gcc-arm-none-eabi` (Debian).

Critical flags for embedded:
```
-mcpu=cortex-m4        # target specific CPU core
-mthumb                # Thumb instruction set (16-bit, smaller code)
-mfpu=fpv4-sp-d16      # FPU type (if present)
-mfloat-abi=hard       # use hardware FPU (or 'soft' for software emulation)
-fno-exceptions        # no C++ exceptions (saves code size)
-ffunction-sections    # each function in its own section (enables gc-sections)
-fdata-sections        # each variable in its own section
-Wl,--gc-sections      # linker garbage-collects unused sections
-Os                    # optimize for size
-nostdlib              # don't link standard library (bare-metal)
```

### LLVM/Clang
Same cross-compilation model. Clang uses `--target=` instead of tool name prefix:
```
clang --target=arm-none-eabi -mcpu=cortex-m4 -mthumb -c source.c -o source.o
```
LLVM's linker (lld) and other tools work similarly. Advantage: single toolchain
binary handles all targets (unlike GCC which needs a separate build per target).

## The Linker's Role

The linker is the most misunderstood part of the toolchain. For bare-metal embedded,
the linker does more than just resolve symbols.

It decides: **where every byte of your program lives in memory.**

On a desktop, the OS loader handles this. On bare-metal, there is no OS loader.
The linker script IS the memory map. Get it wrong and code executes from the wrong
address, or variables overwrite code, or the stack collides with the heap.

The linker:
1. Reads all object files. Collects sections (.text, .data, .bss, .rodata).
2. Resolves symbols. Function call to `uart_init` -> finds the definition, records the address.
3. Applies relocations. Patches call instructions with resolved addresses.
4. Places sections in memory according to the linker script.
5. Emits the final ELF with absolute addresses.

## Custom Linker Scripts

For bare-metal, you write a linker script that describes your memory layout:

```ld
/* STM32F411: 512KB flash at 0x08000000, 128KB SRAM at 0x20000000 */
MEMORY
{
    FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 512K
    SRAM  (rwx) : ORIGIN = 0x20000000, LENGTH = 128K
}

ENTRY(Reset_Handler)

SECTIONS
{
    .isr_vector : {
        . = ALIGN(4);
        KEEP(*(.isr_vector))   /* Vector table must be at flash start */
    } > FLASH

    .text : {
        . = ALIGN(4);
        *(.text*)              /* All code */
        *(.rodata*)            /* Read-only data (const strings, etc) */
    } > FLASH

    /* Initialized data: stored in flash, copied to SRAM at startup */
    _sidata = LOADADDR(.data);
    .data : {
        . = ALIGN(4);
        _sdata = .;
        *(.data*)
        _edata = .;
    } > SRAM AT> FLASH         /* VMA in SRAM, LMA in flash */

    /* Zero-initialized data */
    .bss : {
        . = ALIGN(4);
        _sbss = .;
        *(.bss*)
        *(COMMON)
        _ebss = .;
    } > SRAM

    /* Stack at end of SRAM */
    _estack = ORIGIN(SRAM) + LENGTH(SRAM);
}
```

The startup code (Reset_Handler) uses `_sidata`, `_sdata`, `_edata` to copy .data
from flash to SRAM, and `_sbss`, `_ebss` to zero .bss. This is the C runtime
initialization that happens before main().

```c
void Reset_Handler(void) {
    /* Copy .data from flash to SRAM */
    uint32_t *src = &_sidata, *dst = &_sdata;
    while (dst < &_edata) *dst++ = *src++;

    /* Zero .bss */
    dst = &_sbss;
    while (dst < &_ebss) *dst++ = 0;

    main();
    for (;;); /* Never return */
}
```

## Bare-Metal Programming Targets

### Raspberry Pi (ARM Cortex-A)
BCM2835/2836/2837 SoC. GPU boots first (reads bootcode.bin from SD card FAT partition),
GPU loads start.elf, start.elf loads kernel8.img (your code) to 0x80000 (Pi 3/4, AArch64).
No ROM bootloader accessible to you -- the GPU handles it.

Your bare-metal code starts at 0x80000. Set up stack, configure UART (mini UART at
peripheral base + 0x215000), initialize MMU if desired. Cross-compile with
`aarch64-none-elf-gcc`. Linker script places .text at 0x80000.

### BeagleBone Black (TI AM335x, ARM Cortex-A8)
ROM -> MLO (SPL) from SD/eMMC -> U-Boot -> your code. Or: write bare-metal SPL
that initializes DDR3 and runs directly. AM335x TRM documents every register.
UART0 at 0x44E09000. GPIO at 0x44E07000, 0x4804C000, etc.

### Teensy (NXP Kinetis/i.MXRT, ARM Cortex-M)
Teensy 4.0: i.MXRT1062, Cortex-M7 at 600MHz. Uses a proprietary bootloader (halfkay)
for USB programming. For bare-metal: use the NXP SDK or write from scratch.
Peripheral registers documented in the i.MXRT reference manual.

### MSP430 (TI, 16-bit)
Ultra-low-power. 16-bit RISC. Memory-mapped peripherals. Toolchain: `msp430-elf-gcc`.
Reset vector at 0xFFFE. Code starts in flash (0xC000-0xFFFF typical).
Peripherals: watchdog at 0x0120, GPIO at 0x0200. CCS (Code Composer Studio) or
`mspdebug` for flashing and debugging via Spy-Bi-Wire (2-wire JTAG).

### Arduino (AVR ATmega328P, 8-bit)
8-bit RISC, 16MHz, 32KB flash, 2KB SRAM. Arduino bootloader occupies the top of flash,
listens on UART for STK500 protocol. For bare-metal: bypass the bootloader entirely.
Use `avr-gcc`, write ISR via `ISR(TIMER0_OVF_vect)` macro. Flash with ISP programmer.
Registers are in I/O space: PORTB at 0x25, DDRB at 0x24. Datasheet is 600 pages. Read it.

### FPGA Soft-Core (RISC-V / custom)
Instantiate a CPU in HDL. VexRiscv, PicoRV32 (RISC-V soft cores). The "hardware" is
whatever you define. RAM is block RAM. Peripherals are custom Verilog modules.
Compile firmware with `riscv64-unknown-elf-gcc`, generate a memory initialization file,
load it into block RAM at synthesis or runtime. Full control over everything.

## Alternative C Libraries

glibc is massive (~2MB). Embedded systems use alternatives:

- **newlib:** Standard for bare-metal (`arm-none-eabi-gcc` uses it). Provides libc
  functions but requires you to implement syscall stubs (`_write`, `_read`, `_sbrk`).
  newlib-nano: size-optimized variant. `--specs=nano.specs`.
- **musl:** Lightweight, correct, static-linking-friendly. Common for embedded Linux.
  Smaller than glibc, fewer quirks. Alpine Linux uses musl.
- **uclibc-ng:** Small footprint for embedded Linux. Configurable: disable features
  you don't use to shrink further.
- **picolibc:** Newlib fork optimized for deeply embedded (Cortex-M). Even smaller.

For bare-metal: you often don't want any libc. Implement your own `memcpy`, `memset`,
`strlen`. Know exactly what code runs. No hidden malloc, no locale support, no
thread-local storage. Every byte of flash is accounted for.

## Cross-Compiling for Multiple Architectures

When targeting multiple platforms (ARM, MIPS, PowerPC, RISC-V) from one codebase:

```makefile
# Makefile pattern for multi-arch build
CROSS_COMPILE ?= arm-none-eabi-
CC      = $(CROSS_COMPILE)gcc
LD      = $(CROSS_COMPILE)ld
OBJCOPY = $(CROSS_COMPILE)objcopy

# Override from command line:
# make CROSS_COMPILE=mipsel-linux-gnu-
# make CROSS_COMPILE=riscv64-unknown-elf-
```

Architecture-specific code goes in separate directories (arch/arm/, arch/mips/).
Common code is portable C. Abstraction layer provides consistent interface:
`hal_uart_init()`, `hal_gpio_write()`. Each architecture implements the HAL
with direct register access.

Buildroot and Yocto automate building entire Linux systems (toolchain + kernel +
rootfs) for arbitrary architectures. Buildroot is simpler. Yocto is more flexible
and used in production.

Testing cross-compiled binaries: QEMU user-mode emulation runs foreign-architecture
binaries on your host. `qemu-arm ./firmware` runs an ARM binary on x86.
System-mode QEMU emulates the full SoC for more realistic testing.
