# 01 -- The Linux Boot Process

Power button to shell prompt. Every step, what actually happens.

## Hardware Boot: POST and Firmware

You press power. The power supply stabilizes voltages (12V, 5V, 3.3V). Once stable, it asserts the POWER_GOOD signal. The CPU leaves its reset state and begins fetching instructions from a hardwired address --- `0xFFFFFFF0` on x86. This address is mapped to firmware ROM.

**POST** (Power-On Self-Test) runs from firmware. It checks RAM is present and functional (memory training), initializes the CPU caches, enumerates PCI devices, initializes the video controller. If POST fails, you get beep codes or LED blink patterns --- there is no display yet.

After POST, firmware initializes storage controllers so it can read disks.

## BIOS vs UEFI

**BIOS** (legacy): reads the first 512 bytes of the boot disk --- the Master Boot Record (MBR). Bytes 0-445 are bootloader code. Bytes 446-509 are the partition table (four 16-byte entries). Bytes 510-511 are `0x55AA` (boot signature). The BIOS loads these 512 bytes to `0x7C00` and jumps there. You have 446 bytes to work with. That's why bootloaders are multi-stage.

**UEFI**: replaces the entire BIOS model. UEFI reads a GPT partition table, finds the EFI System Partition (ESP, usually FAT32 at `/boot/efi`), and loads an EFI application --- a PE32+ binary. No 512-byte limit. UEFI provides a runtime services interface, supports Secure Boot (validates signatures on bootloaders), and hands off to the bootloader in a well-defined state with memory maps.

```
BIOS path:  firmware -> MBR (512B) -> stage1.5 -> stage2 -> kernel
UEFI path:  firmware -> ESP/EFI/BOOT/grubx64.efi -> kernel
```

Check your system:
```bash
[ -d /sys/firmware/efi ] && echo "UEFI" || echo "BIOS"
```

## Bootloader: GRUB and SYSLINUX

**GRUB2** is the standard Linux bootloader. It understands filesystems (ext4, XFS, Btrfs), so it can load kernels by path.

```
# /boot/grub/grub.cfg (simplified)
menuentry "Linux" {
    set root=(hd0,gpt2)
    linux /vmlinuz-6.1.0 root=/dev/sda2 ro quiet
    initrd /initramfs-6.1.0.img
}
```

GRUB loads two things into memory:
1. **vmlinuz** --- the compressed kernel image. GRUB puts it at a known address.
2. **initramfs** --- an in-memory filesystem (cpio archive, usually gzip'd). Contains drivers needed to mount the real root filesystem.

**SYSLINUX/ISOLINUX**: simpler bootloader, often used for USB drives and live CDs. Config is plain text:
```
DEFAULT linux
LABEL linux
    KERNEL /vmlinuz
    APPEND root=/dev/sda2 ro
    INITRD /initramfs.img
```

GRUB is more capable (scripting, rescue shell, chainloading). SYSLINUX is simpler for embedded or single-purpose boots.

## Kernel Early Boot

GRUB transfers control to the kernel's setup code. The kernel:

1. Decompresses itself (the `vmlinuz` is compressed; `extract_kernel()` runs)
2. Sets up page tables for virtual memory
3. Initializes the console for `printk` output
4. Probes and initializes hardware via the device model
5. Mounts initramfs as the temporary root (`/`)
6. Runs `/init` from initramfs (usually a script or systemd in initrd mode)

The initramfs `/init` loads necessary drivers (disk controllers, filesystem modules, LUKS decryption), mounts the real root filesystem, then calls `switch_root` to pivot to it. After pivot, the initramfs is freed.

## Init System: systemd vs SysV

After the kernel mounts the real root, it executes PID 1 --- the init process.

**SysV init**: sequential. Reads `/etc/inittab`, enters a runlevel (0=halt, 1=single, 3=multi-user, 5=graphical, 6=reboot). Executes scripts in `/etc/rc.d/rc3.d/` in order: `S01network`, `S02sshd`, etc. `S` = start, `K` = kill. Number = order. Simple but slow --- services start one at a time.

**systemd**: parallel. PID 1 is `/usr/lib/systemd/systemd`. Uses unit files instead of scripts:

```ini
# /etc/systemd/system/myservice.service
[Unit]
Description=My Service
After=network.target

[Service]
ExecStart=/usr/bin/myprogram
Restart=on-failure
Type=notify

[Install]
WantedBy=multi-user.target
```

systemd builds a dependency graph from `After=`, `Requires=`, `Wants=` directives and starts services in parallel where possible. It also manages:
- Socket activation (start services on-demand when a socket gets a connection)
- cgroups for resource tracking
- Journal for centralized logging (`journalctl`)

```bash
systemctl status sshd        # check service state
systemctl list-units --type=service  # all loaded services
systemd-analyze blame        # boot time per service
systemd-analyze critical-chain  # dependency chain timing
```

## Filesystem Hierarchy Standard

Where things live and why:

```
/           Root. Everything hangs off this.
/bin        Essential user binaries (ls, cp, sh). Available in single-user mode.
/sbin       Essential system binaries (mount, fsck, init). Root-only tools.
/usr        Secondary hierarchy. /usr/bin, /usr/lib, /usr/share.
            Modern distros merge /bin -> /usr/bin, /sbin -> /usr/sbin.
/etc        Configuration files. Text. Machine-specific.
/var        Variable data: logs (/var/log), mail, spool, PID files.
/tmp        Temporary files. Cleared on reboot (often tmpfs).
/dev        Device nodes. Created by udev/devtmpfs at boot.
/proc       Virtual filesystem. Kernel data structures exposed as files.
            /proc/PID/maps, /proc/cpuinfo, /proc/sys/*.
/sys        sysfs. Device/driver model hierarchy. Used by udev.
/boot       Kernel images, initramfs, GRUB config.
/home       User home directories.
/root       Root's home directory.
/lib        Shared libraries needed by /bin and /sbin.
/opt        Optional/third-party software.
/run        Runtime data (PID files, sockets). tmpfs, cleared on reboot.
```

Key insight: `/proc` and `/sys` are not on disk. They are kernel data structures exposed through the VFS layer. Reading `/proc/self/maps` does not hit a disk --- it queries the kernel's mm subsystem and formats the answer as text.

```bash
cat /proc/self/maps     # memory map of the cat process itself
ls -la /proc/$$/fd      # file descriptors of your shell
cat /sys/class/net/eth0/address  # MAC address from kernel
```

## The Complete Boot Sequence

```
1. Power on -> PSU POWER_GOOD
2. CPU reset vector -> firmware (BIOS/UEFI)
3. POST: memory training, PCI enumeration
4. Firmware reads boot device: MBR or ESP
5. Bootloader (GRUB) loads: vmlinuz + initramfs
6. Kernel decompresses, initializes hardware
7. Kernel mounts initramfs, runs /init
8. initramfs loads drivers, mounts real root
9. switch_root pivots to real filesystem
10. PID 1 (systemd/init) starts services
11. Login prompt
```

Every step is observable. Add `debug` to the kernel command line for verbose boot. Use `dmesg` to read the kernel ring buffer after boot. Use `journalctl -b` for the full boot log.

---

**You should now be able to:**

- [ ] Describe the boot sequence from power-on to login prompt
- [ ] Explain the difference between BIOS/MBR and UEFI/GPT boot paths
- [ ] Read and interpret a GRUB configuration entry
- [ ] Explain what initramfs is and why it exists
- [ ] Compare SysV init runlevels with systemd targets
- [ ] Write a basic systemd unit file
- [ ] Navigate the filesystem hierarchy and explain what lives where
- [ ] Use /proc and /sys to query kernel state
