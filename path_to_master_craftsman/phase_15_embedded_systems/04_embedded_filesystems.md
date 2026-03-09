# Embedded Filesystems

## Flash-Aware Filesystems

Flash memory has three properties that make normal filesystems (ext4, NTFS) unusable:

1. **Erase before write.** You cannot overwrite a byte. You must erase an entire block
   (64KB-256KB), then write. Erase is slow (milliseconds).
2. **Limited erase cycles.** NOR: ~100K cycles. NAND: ~1K-10K cycles. After that, the
   block is dead. Wear leveling is mandatory.
3. **Bad blocks.** NAND ships with bad blocks and develops more over time.
   The filesystem must handle this or data is lost.

### YAFFS (Yet Another Flash File System)
Designed for NAND. Log-structured: never overwrites in place. Writes new data to
fresh pages, marks old pages as garbage. Garbage collection reclaims dead pages.

YAFFS1: for 512-byte page NAND. YAFFS2: for 2048-byte+ pages.
Each object (file, directory) gets an object header stored in a NAND page.
Data is stored in subsequent pages. The OOB (out-of-band) area of each page
stores tags: object ID, chunk ID, serial number, ECC.

Common on older Android devices, routers, embedded Linux.
On a flash dump: look for YAFFS tags in OOB areas to identify it.

### JFFS2 (Journalling Flash File System 2)
Log-structured, compresses data (zlib or lzo). Designed for NOR and NAND.
Nodes are written sequentially. Each node has a header with magic (0x1985),
node type, length, CRC. Entire filesystem is a sequence of nodes.

Boot is slow -- JFFS2 scans the entire flash to build the in-memory directory
tree. "Summary nodes" at the end of erase blocks speed this up.

On a flash dump: search for the 0x1985 magic. Nodes are self-describing.
`jffs2dump` and `jefferson` (Python) can extract contents from a raw dump.

### SquashFS
Read-only compressed filesystem. Not flash-aware per se -- it's laid over a
block device abstraction (MTD block or raw partition). Used for root filesystems
on routers, IoT devices, and other space-constrained systems.

Compression: gzip, lzo, xz, zstd. Typical compression ratio: 2:1 to 3:1.
Superblock at offset 0 with magic `hsqs` (little-endian) or `sqsh` (big-endian).

Extracting: `unsquashfs firmware.squashfs`. In a firmware dump: binwalk identifies
the SquashFS offset. `dd if=dump.bin bs=1 skip=<offset> of=rootfs.squashfs`.

### UBIFS (Unsorted Block Image File System)
Modern replacement for JFFS2. Works on top of UBI (Unsorted Block Images),
which handles wear leveling and bad block management at a layer below the filesystem.

UBI: logical-to-physical block mapping. Each logical erase block (LEB) maps to a
physical erase block (PEB). UBI moves data from worn blocks to fresh ones transparently.
UBIFS: log-structured filesystem on top of UBI. Supports write-back caching, compression.

On a flash dump: UBI has a specific header at the start of each PEB.
Magic: "UBI#" (0x55 42 49 23). `ubireader_extract_images` and `ubireader_extract_files`
from the ubi_reader Python package handle extraction.

### exFAT
Not flash-aware. No wear leveling, no bad block handling. But it's used on SD cards
and USB drives because it handles large files (>4GB) and is patent-licensed but
widely supported. The SD card's internal controller handles wear leveling.

On raw NAND or NOR without a flash translation layer, exFAT is the wrong choice.
You see it on devices that use SD cards or eMMC (which have internal controllers).

## Flash Dump Analysis

### Tools
- **binwalk**: Signature-based scanning. Finds filesystems, compressed data, headers.
  `binwalk -e dump.bin` extracts identified components.
- **strings**: Find human-readable text. Reveals hardcoded passwords, URLs, debug messages.
- **hexdump/xxd**: Raw byte inspection. Look for filesystem magics, headers, patterns.
- **jefferson**: JFFS2 extraction. `jefferson dump.jffs2 -d output/`
- **sasquatch**: Modified unsquashfs that handles vendor-modified SquashFS variants
  (non-standard compression, modified magic bytes).
- **ubi_reader**: UBI/UBIFS extraction from raw NAND dumps.
- **FACT (Firmware Analysis and Comparison Tool)**: Automated firmware unpacking and analysis.

### Process
1. Get the dump. SOIC-8 clip on SPI flash + flashrom. Or JTAG memory read.
   Or intercept a firmware update file.
2. Identify structure with binwalk. Note offsets and sizes.
3. Carve out individual components: bootloader, kernel, filesystem, configuration.
4. Extract filesystem contents.
5. Analyze: look for `/etc/passwd`, `/etc/shadow`, SSH keys, configuration files,
   web server roots, custom binaries, startup scripts.

## Reconstructing Filesystem from Flash Dump

### Handling OOB Data
Raw NAND dumps include OOB (out-of-band) data: ECC bytes, bad block markers, YAFFS tags.
A 2048-byte page NAND with 64-byte OOB produces 2112 bytes per page in the dump.
You must strip or handle OOB data before filesystem extraction.

Tool: `nand_tool` or custom scripts. Know the page size and OOB size
(from the flash chip datasheet). Strip OOB: `dd` with appropriate skip/seek,
or write a script that reads (page_size + oob_size) blocks and outputs only page_size.

### Handling Bad Blocks
The dump may contain bad blocks (all 0xFF or garbage). Bad block markers are typically
in the OOB area: first byte of OOB for the first page of each block.
Read the bad block table if one exists (often in the last few blocks of NAND).
Skip bad blocks when reassembling the logical image.

### Handling Wear Leveling
UBI-based systems: the logical-to-physical mapping is in UBI headers.
ubi_reader reconstructs the logical layout from raw dumps.
For proprietary wear leveling (common in SSDs and eMMC): the mapping is internal
to the controller and you can't easily reconstruct it from a raw dump.
Use the device's own interface (JTAG, firmware commands) to read logical data.

### Reassembly
Once you have a clean, OOB-stripped, bad-block-skipped image:
1. Identify filesystem boundaries (binwalk or manual hex inspection).
2. Carve the filesystem image.
3. Mount it: `mount -t squashfs image.squashfs /mnt/target` (or extract with unsquashfs).
4. For UBIFS: use ubi_reader or nandsim + UBI attach + UBIFS mount.
5. For unknown/proprietary: reverse engineer the structure from firmware code
   that reads it. Find the filesystem driver in the firmware binary.
