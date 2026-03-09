# File Systems and the Boot Process

## What a File System Does

A disk is a flat array of blocks (typically 512 bytes or 4096 bytes). A file system imposes structure on this flat array: it maps human-readable names to sequences of blocks, tracks which blocks are free, and stores metadata (permissions, timestamps, size).

Without a file system, you would need to remember "my data starts at block 47382 and is 15 blocks long." The file system is a database on top of raw storage.

## Inode-Based Design (Unix/Linux)

Unix file systems separate the **name** of a file from its **data**. The indirection layer is the **inode** (index node).

```
Directory entry:    "report.txt" -> inode 4271
                    "data.bin"   -> inode 4272

Inode 4271:
  - type: regular file
  - size: 8192 bytes
  - permissions: rw-r--r--
  - owner: uid 1000, gid 1000
  - timestamps: atime, mtime, ctime
  - link count: 1
  - block pointers: [block 500, block 501]

Inode 4272:
  - type: regular file
  - size: 1048576 (1 MB)
  - block pointers: [block 600, block 601, ...]
  - indirect pointer -> block 700 (contains more block pointers)
  - double indirect pointer -> ...
```

**Key insight:** a directory is just a file that contains a table of (name, inode number) pairs. Creating a hard link adds another name pointing to the same inode. The inode's link count tracks how many names point to it. When the link count reaches 0 (and no process has the file open), the blocks are freed.

### Block Allocation

The file system tracks free blocks using a bitmap (1 bit per block) or a free list. When you write data, the allocator finds free blocks and assigns them. Fragmentation occurs when a file's blocks are scattered across the disk --- sequential reads become random reads, killing performance on HDDs (less impactful on SSDs).

### Superblock

Block 0 (or 1) contains the **superblock**: metadata about the file system itself. Total blocks, free blocks, inode count, block size, magic number (identifies the FS type). Corrupting the superblock can render the entire file system unreadable.

### Common File Systems

| FS     | OS      | Max file size | Features                          |
|--------|---------|---------------|-----------------------------------|
| ext4   | Linux   | 16 TB         | Journaling, extents, mature       |
| XFS    | Linux   | 8 EB          | Large files, parallel I/O         |
| Btrfs  | Linux   | 16 EB         | Copy-on-write, snapshots, checksums|
| NTFS   | Windows | 16 EB         | ACLs, journaling, ADS             |
| APFS   | macOS   | 8 EB          | Copy-on-write, encryption, clones |
| FAT32  | All     | 4 GB          | Simple, universal, no permissions |

**Journaling:** before modifying metadata (directory entries, inode updates), write the intended changes to a **journal** (log). If the system crashes mid-operation, the journal is replayed on next mount to complete or undo the operation. This prevents the file system from entering an inconsistent state.

## The Boot Process

Power on to running programs. Every stage loads and transfers control to the next.

### Stage 1: Firmware (BIOS or UEFI)

The CPU starts executing from a hardcoded address (0xFFFFFFF0 on x86). This is ROM/flash containing the firmware.

**BIOS (legacy):** initializes RAM, enumerates hardware, reads the first 512 bytes of the boot disk (the Master Boot Record / MBR), loads it to address 0x7C00, and jumps to it. The MBR contains the first-stage bootloader (446 bytes) and the partition table (64 bytes).

**UEFI (modern):** more capable. Understands a FAT32 partition (the EFI System Partition / ESP). Reads and executes EFI applications directly --- no 512-byte limit. Supports Secure Boot (cryptographic verification of bootloaders).

### Stage 2: Bootloader (GRUB, systemd-boot)

The bootloader's job: find the kernel image on disk, load it into memory, and transfer control.

**GRUB** (Grand Unified Bootloader) is the most common Linux bootloader. It understands file systems, so it can read `/boot/vmlinuz-*` directly. GRUB can present a menu of kernels, pass command-line parameters to the kernel, and load an initial ramdisk (initrd/initramfs).

```
BIOS/UEFI -> GRUB stage 1 (MBR, 512B)
           -> GRUB stage 1.5 (filesystem driver, in MBR gap)
           -> GRUB stage 2 (full bootloader from /boot/grub)
           -> loads kernel + initramfs into memory
           -> jumps to kernel entry point
```

### Stage 3: Kernel Initialization

The kernel decompresses itself (it is usually compressed: vmlinuz = compressed vmlinux). Then:

1. Sets up memory management (page tables, physical memory map).
2. Initializes the scheduler.
3. Detects and initializes hardware (CPU, interrupt controllers, timers).
4. Mounts the initial ramdisk (initramfs) as a temporary root filesystem.
5. The initramfs contains drivers and scripts to find and mount the real root filesystem (which might be on LVM, RAID, an encrypted partition, or a network share).
6. Once the real root is mounted, the kernel executes `/sbin/init` (or systemd, PID 1).

### Stage 4: Init System

PID 1 is the ancestor of all userspace processes. It:

1. Reads its configuration (systemd units, SysV init scripts).
2. Mounts remaining filesystems (/proc, /sys, /tmp).
3. Starts system services (networking, logging, cron, SSH).
4. Spawns login prompts or a display manager.

**SysV init:** runs scripts in /etc/rc.d/ in sequence. Simple but serial (slow boot).
**systemd:** a dependency-based init system. Services declare what they need and what they provide. Independent services start in parallel. Faster boot, but more complex.

```
Power on
  -> Firmware (BIOS/UEFI): hardware init, find boot device
    -> Bootloader (GRUB): load kernel + initramfs
      -> Kernel: memory, scheduler, drivers, mount root
        -> Init (systemd): services, networking, login
          -> Your shell prompt
```

The entire chain is a series of "load the next thing and jump to it." Each stage trusts the previous stage to have set up the environment correctly. Secure Boot adds cryptographic verification at each stage to prevent tampering.

---

**You should now be able to:**

- [ ] Explain what a file system does: maps names to blocks, tracks free space, stores metadata
- [ ] Describe the inode structure: metadata + block pointers, separate from directory name
- [ ] Explain hard links, soft links, and link counts
- [ ] Explain journaling and why it exists
- [ ] Trace the boot process: firmware -> bootloader -> kernel -> init
- [ ] Explain the difference between BIOS/MBR and UEFI/ESP
- [ ] Describe what initramfs does and why it exists
- [ ] Explain what PID 1 (init/systemd) does
