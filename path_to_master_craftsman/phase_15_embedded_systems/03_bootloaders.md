# Bootloaders

## What a Bootloader Does

Power-on. The CPU starts fetching instructions from a fixed address. On ARM Cortex-M,
it reads the initial stack pointer from address 0x00000000 and the reset vector from 0x00000004.
On Cortex-A, it starts executing from the reset vector (often 0x00000000 or 0xFFFF0000).

The silicon itself contains a tiny ROM bootloader (mask ROM, burned at fabrication).
This code is minimal: initialize enough hardware to load the next stage. Maybe check
a boot pin to decide: load from NAND? SPI flash? UART? USB?

That's why boot is staged.

### Why Boot Is Staged

Stage 0 (ROM): Fixed in silicon. Can't be updated. Initializes minimum hardware.
Loads stage 1 from somewhere (flash, SD card, UART). Often fits in SRAM (tens of KB).

Stage 1 (SPL/MLO): Small. Initializes DRAM controller (which requires precise timing
configuration specific to the DRAM chip). Once DRAM is up, loads stage 2 into DRAM.

Stage 2 (U-Boot/GRUB): Full bootloader. Initializes remaining peripherals.
Loads kernel, passes device tree, sets up boot arguments. Hands off to OS.

Stage 3 (Kernel): OS takes over. Initializes drivers, mounts root filesystem, starts init.

Each stage exists because the previous stage doesn't have enough resources (memory, code space,
hardware initialization) to do the next job directly. ROM can't init DRAM because DRAM timing
parameters vary per board. SPL can't load the kernel because it runs from tiny SRAM.

## Boot from Various Storage

### NAND Flash
ROM reads the first page(s) of NAND. Problem: NAND has bad blocks. ROM must handle
bad block tables (BBT) or use a known-good block (block 0 is guaranteed good on most parts).
ECC is required -- ROM typically supports 1-bit or BCH ECC.

The first stage (SPL) is loaded from the first good NAND block into SRAM.
SPL initializes DRAM, then loads U-Boot from a known NAND offset.

### NOR Flash
Simpler. NOR is byte-addressable and supports execute-in-place (XIP).
The CPU can run code directly from NOR without copying to RAM first.
ROM jumps to NOR base address. Bootloader runs in-place, initializes DRAM,
copies itself (or stage 2) to DRAM for faster execution, continues.

### No Flash (Network/UART Boot)
ROM checks boot pins. If set for UART boot: ROM implements XMODEM or a proprietary
protocol, waits for a host to send the bootloader over serial.
If set for network boot: ROM initializes Ethernet MAC, sends BOOTP/DHCP request,
TFTP downloads the bootloader. Used in manufacturing and during development.

### SD/eMMC
ROM reads a specific sector (often sector 0 or a fixed offset like 0x200 or 0x8000)
from the SD/eMMC. Loads the SPL from that location. TI OMAP expects MLO at offset 0x200
on a FAT partition. i.MX expects a specific image header (IVT) at offset 0x400.

### Loading a Linux Kernel
U-Boot loads the kernel image (zImage or Image) to a DRAM address. Loads the device tree
blob (DTB) to another address. Sets up the kernel command line (console=ttyS0,115200
root=/dev/mmcblk0p2). Jumps to the kernel entry point. On ARM: the kernel expects r0=0,
r1=machine ID (legacy) or 0xFFFFFFFF (device tree), r2=DTB physical address.

### FAT Filesystem Boot
ROM or SPL can read FAT12/16/32. Looks for a specific filename (MLO, u-boot.img,
boot.scr). Parsing FAT is simple enough for a small bootloader -- it's just a linked
list of cluster chains. This is why SD card boot partitions are always FAT.

### Secure Boot
ROM verifies a digital signature on the next stage before executing it.
The public key hash is fused into OTP (one-time programmable) memory.
Chain of trust: ROM verifies SPL, SPL verifies U-Boot, U-Boot verifies kernel.
Break any link and the chain fails. **eFuses are one-way -- once blown, permanent.**

Implementation: ROM loads the image + signature into SRAM. Computes SHA-256 hash
of the image. Verifies RSA/ECDSA signature using the fused public key.
If verification fails: halt, or fall back to recovery mode.

### Encrypted Filesystem
Kernel mounts an encrypted root filesystem. Key derivation from:
hardware unique key (fused), TPM-sealed key, or key entered via secure channel.
dm-crypt/LUKS on Linux. The bootloader itself usually runs unencrypted --
you need code running to decrypt, so something must be plaintext.

## Boot Process Aiding RE

The boot process is your roadmap into the device.

1. **UART output during boot.** Most bootloaders print to UART. Connect at 115200 8N1
   (try other baud rates if garbage). U-Boot prints version, board name, DRAM size,
   flash layout, boot commands. This is a goldmine.

2. **Interrupt the bootloader.** Most U-Boot builds wait 1-3 seconds for keypress.
   Hit any key, get a shell. From U-Boot shell: `md` (memory display), `mw` (memory write),
   `sf probe; sf read` (read SPI flash), `nand read`, `mmc read`. Dump the entire firmware.

3. **Boot pin manipulation.** Force UART/USB boot mode by holding boot pins during reset.
   Now the ROM is waiting for you to send code. Send a minimal loader that dumps flash.

4. **Firmware header analysis.** Bootloader images have headers: magic numbers, CRC fields,
   load addresses, entry points. U-Boot uses a legacy header or FIT (Flattened Image Tree).
   These headers tell you the memory layout.

## U-Boot Booting Linux

U-Boot is the most common embedded Linux bootloader. Open source, supports hundreds of boards.

Typical boot sequence:
```
# U-Boot environment variables
bootcmd=run loadkernel; run loadfdt; bootz ${loadaddr} - ${fdtaddr}
loadkernel=mmc read ${loadaddr} 0x2000 0x4000
loadfdt=mmc read ${fdtaddr} 0x1800 0x100
loadaddr=0x82000000
fdtaddr=0x88000000
bootargs=console=ttyO0,115200n8 root=/dev/mmcblk0p2 rw rootfstype=ext4
```

What's happening: U-Boot reads kernel from eMMC sector 0x2000 into DRAM at 0x82000000.
Reads device tree from sector 0x1800 into DRAM at 0x88000000. Calls `bootz` which
sets up ATAGS or passes DTB, disables interrupts, and jumps to the kernel.

U-Boot environment: stored in flash (NOR, NAND, eMMC, or SPI flash) at a known offset.
It's just null-terminated "key=value" strings with a CRC32 header. You can modify the
environment to change boot behavior -- add `init=/bin/sh` to bootargs for a root shell.

## SoC Boot Processes

### TI OMAP5 / AM335x (BeagleBone)
ROM (128KB internal) → checks SYSBOOT pins for boot device order → loads MLO (SPL)
from first FAT partition of SD (filename must be "MLO") or from raw NAND offset 0.
MLO initializes DDR3 (board-specific timing in `board.c`) → loads u-boot.img from
SD or NAND → U-Boot runs → loads Linux.

ROM supports: NAND, SD/MMC, SPI, UART, USB boot. Boot order determined by SYSBOOT[4:0]
pin settings. Publicly documented in the TRM (Technical Reference Manual, ~5000 pages).

### NXP MPC5xxx (Automotive PowerPC)
BAM (Boot Assist Module) in ROM → reads Reset Configuration Word from flash to determine
clock config and boot source → loads bootloader from internal flash or external bus.
MPC5xxx parts are common in automotive ECUs. Internal flash is partitioned into blocks
with separate access protection. HSM (Hardware Security Module) on some variants provides
secure boot and crypto acceleration.

### Analog Devices Blackfin (DSP)
On reset: checks BMODE pins → boots from SPI flash, UART, or parallel flash.
Boot ROM loads a boot stream: a sequence of headers + data blocks.
Each header specifies: target address, byte count, flags (fill, init, callback).
The boot stream is essentially a program for the boot ROM -- it can init hardware
via callback blocks before loading the main application.

## RE'ing Unknown Bootloader Update Functionality

Target: a device with a firmware update mechanism. You have a firmware update file but
don't understand the format.

1. **Capture the update process.** Sniff the transport (USB, UART, network). Record all bytes.
2. **Analyze the update file.** binwalk for known signatures. Look for headers at fixed
   offsets: magic bytes, version numbers, CRC/hash fields, size fields, load addresses.
3. **Identify compression.** zlib (78 9C), gzip (1F 8B), LZMA (5D 00 00), LZ4 (04 22 4D 18).
4. **Find the update handler in firmware.** Strings: "update", "upgrade", "firmware", "flash".
   Find the code that parses the update format. Trace how it validates, decrypts, writes.
5. **Map the format.** Build a Kaitai Struct or 010 Editor template describing the format.
6. **Test understanding.** Modify a byte in the payload, recompute whatever checksum
   you identified, flash it. If the device accepts it, your model is correct.

Common patterns: outer container with CRC32 → encrypted inner payload (AES-CBC) →
compressed firmware image → raw flash contents. Each layer must be peeled.

## Writing Bootloader Communication Code

Many bootloaders accept firmware over UART or USB using simple protocols.

Example: communicating with a ROM bootloader expecting XMODEM over UART.
```c
#include <termios.h>
#include <fcntl.h>
#include <unistd.h>

#define SOH  0x01
#define ACK  0x06
#define NAK  0x15
#define EOT  0x04

int xmodem_send(int fd, const uint8_t *data, size_t len) {
    uint8_t block = 1;
    uint8_t buf[133]; /* SOH + blknum + ~blknum + 128 data + cksum */
    size_t offset = 0;
    uint8_t resp;

    /* Wait for receiver NAK (polling for transfer start) */
    while (read(fd, &resp, 1) == 1 && resp != NAK);

    while (offset < len) {
        buf[0] = SOH;
        buf[1] = block;
        buf[2] = ~block;
        size_t chunk = (len - offset > 128) ? 128 : len - offset;
        memcpy(&buf[3], data + offset, chunk);
        if (chunk < 128) memset(&buf[3 + chunk], 0x1A, 128 - chunk);

        uint8_t cksum = 0;
        for (int i = 3; i < 131; i++) cksum += buf[i];
        buf[131] = cksum;

        write(fd, buf, 132);
        read(fd, &resp, 1);
        if (resp == ACK) { block++; offset += 128; }
        /* NAK = retransmit same block */
    }

    uint8_t eot = EOT;
    write(fd, &eot, 1);
    read(fd, &resp, 1);
    return (resp == ACK) ? 0 : -1;
}
```

For proprietary protocols: capture the traffic with a logic analyzer, identify the
framing (start byte, length, command, payload, checksum), then implement it.
Tools like `stm32flash`, `cc-tool`, `avrdude` are references for how bootloader
communication is done for specific platforms.
