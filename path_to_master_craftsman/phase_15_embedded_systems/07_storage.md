# Embedded Storage

## Storage Types

### ROM (Read-Only Memory)
Truly read-only. Contents defined at fabrication (mask ROM) or programmed once (OTP).
Used for: boot ROMs in SoCs, lookup tables, fixed calibration data.
Cannot be modified by the running system. This is why it's trusted in secure boot --
the attacker cannot modify the first-stage verification code.

Mask ROM: manufactured with the data baked in. Cheapest per unit at volume, but
requires a fab run to change. NRE (non-recurring engineering) cost is enormous.

OTP (One-Time Programmable): fuse-based. Each bit is a fuse that can be blown once.
Used for secure boot keys, device IDs, configuration bits. Common as eFuse blocks
inside SoCs. Once blown, permanent. Read by the boot ROM to determine secure boot
policy, clock configuration, boot device order.

### External Flash
Separate IC on the PCB. Connected via SPI (most common), parallel bus, or QSPI.

**SPI NOR Flash:** 8-pin SOIC package. Winbond W25Q series is ubiquitous.
Capacities: 512KB to 256MB. Byte-addressable. Execute-in-place possible on some MCUs.
Standard commands: 0x03 (read), 0x02 (page program), 0x20 (sector erase 4KB),
0xD8 (block erase 64KB), 0x9F (read JEDEC ID). Status register tracks busy/write-enable.

**SPI NAND Flash:** Higher density (1-8Gbit), but page-based access and needs ECC.
Different command set than NOR. Used when cost matters more than simplicity.

**Parallel NOR/NAND:** Higher bandwidth via 8/16-bit data bus. CFI (Common Flash Interface)
for NOR allows self-describing devices. Increasingly replaced by serial interfaces.

**eMMC:** NAND flash + controller in one package. Looks like a block device.
Accessed via MMC protocol (CMD lines + data lines). Internal wear leveling and ECC.
Common on phones, SBCs, higher-end embedded. `mmc` utils on Linux to interact.

### SoC Internal Flash
Flash memory integrated on-die with the MCU. Typical: 16KB to 2MB.
STM32F4: flash at 0x08000000, organized in sectors of varying sizes (16KB, 64KB, 128KB).
MSP430: flash at 0xC000-0xFFFF (varies by variant). PIC: program memory in separate space.

Internal flash stores firmware (code + constants). Some MCUs support dual-bank:
two independent flash banks for fail-safe firmware updates (write to bank B while
running from bank A, then swap at next boot).

Read protection levels prevent JTAG/SWD from reading flash:
- Level 0: unprotected. Full debug access.
- Level 1: debug interface disabled, can be reversed (mass erase).
- Level 2: permanent. Debug permanently disabled. Cannot be reversed.

## Flash Management

### Wear Leveling
Every erase block has a limited number of erase cycles. Without wear leveling,
a block that stores frequently-updated data dies while other blocks sit unused.

**Static wear leveling:** Moves cold data from low-wear blocks to high-wear blocks,
freeing the low-wear blocks for hot data. Maximizes flash lifetime.

**Dynamic wear leveling:** Only distributes writes across free blocks. Simpler but
less effective -- cold data can "waste" low-wear blocks.

UBI (on raw NAND) implements static wear leveling. eMMC/SD controllers implement
it internally. On bare-metal with SPI NOR, you implement it yourself or accept
reduced flash lifetime.

### Bad Block Management
NAND-specific. Blocks can be bad from factory or go bad during operation.
Factory bad blocks are marked in the OOB area (first byte of first page, or first
byte of last page -- vendor-dependent).

Bad Block Table (BBT): maintained in the last few blocks of the NAND device.
Maps bad blocks so the filesystem/driver skips them. If you dump NAND and don't
account for bad blocks, your extracted data will have holes and offsets will be wrong.

Skip-block approach: when writing sequentially, if a block is bad, skip to the next.
This means logical block N doesn't map to physical block N after any bad block.
You must reconstruct the logical view from the physical dump using the BBT.

### Logical vs Physical Pages
NAND is organized: device -> dies -> planes -> blocks -> pages.
A page is the minimum read/write unit (typically 2048 or 4096 bytes + OOB).
A block is the minimum erase unit (64 or 128 pages per block).

Physical page: actual location on the NAND die.
Logical page: the address the filesystem or FTL (Flash Translation Layer) uses.
The mapping between them is maintained by UBI, the eMMC controller, or your
custom FTL. After wear leveling remaps data, physical != logical.

When dumping: you get physical pages. To reconstruct the logical view, you need
the translation table. For UBI, this is in the UBI headers. For eMMC, the controller
handles it -- you read logical data via the MMC interface. For raw NAND with a
custom FTL, you must reverse engineer the translation scheme from the firmware.
