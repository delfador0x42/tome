# 09 -- Devices and Drivers

Everything in /dev is a file, but not all files are equal. This is where the kernel meets hardware.

## Character vs Block Devices (11.1)

**Block devices**: data is accessed in fixed-size blocks (typically 512B or 4KB). The kernel provides a buffer cache. Examples: `/dev/sda`, `/dev/nvme0n1`. You can seek to any block. The kernel batches and reorders I/O.

**Character devices**: data is a byte stream. No buffering by the kernel (the driver may buffer). Examples: `/dev/tty0`, `/dev/urandom`, `/dev/null`. Some support seeking (e.g., `/dev/mem`), most don't.

```bash
ls -la /dev/sda /dev/tty0 /dev/null
# brw-rw---- 1 root disk    8, 0  ... /dev/sda     # 'b' = block
# crw--w---- 1 root tty     4, 0  ... /dev/tty0    # 'c' = character
# crw-rw-rw- 1 root root    1, 3  ... /dev/null    # 'c' = character
```

The numbers `8, 0` are major and minor numbers. Major identifies the driver. Minor identifies the specific device handled by that driver.

```bash
cat /proc/devices   # list registered major numbers by driver name
```

## Device Management (11.2a-e)

### Viewing Disks and Partitions (11.2a)

```bash
lsblk                    # tree view of block devices
fdisk -l /dev/sda        # partition table details
blkid                    # UUIDs and filesystem types
cat /proc/partitions     # kernel's view of partitions
```

### Creating Partitions (11.2b)

```bash
# GPT partition table with fdisk or parted:
parted /dev/sdb mklabel gpt
parted /dev/sdb mkpart primary ext4 0% 100%
# Kernel re-reads partition table: partprobe /dev/sdb
```

### Creating Filesystems (11.2c)

```bash
mkfs.ext4 /dev/sdb1            # ext4
mkfs.xfs /dev/sdb1             # XFS
mkfs.btrfs /dev/sdb1           # Btrfs
mkfs.vfat -F 32 /dev/sdb1     # FAT32 (for EFI, USB)
```

Each filesystem has different on-disk structures. ext4 uses block groups with inode tables and bitmap allocators. XFS uses B+ trees. The VFS (Virtual File System) layer abstracts the differences.

### Mounting and Unmounting (11.2d-e)

```bash
mount /dev/sdb1 /mnt           # attach filesystem to directory tree
mount -t ext4 /dev/sdb1 /mnt   # specify type explicitly
mount -o ro,noexec /dev/sdb1 /mnt  # read-only, no execution
umount /mnt                    # detach
```

In C:
```c
#include <sys/mount.h>
mount("/dev/sdb1", "/mnt", "ext4", MS_RDONLY, NULL);
umount("/mnt");
```

The `mount` syscall adds an entry to the kernel's mount table. VFS path resolution checks mount points: when it encounters a mounted directory, it switches to the mounted filesystem's root.

```bash
cat /proc/mounts          # current mounts (same as /etc/mtab)
findmnt                   # tree view of mount hierarchy
```

### Encrypted Disks: LUKS (11.2f)

LUKS (Linux Unified Key Setup) provides full-disk encryption using dm-crypt.

```bash
# Create encrypted partition
cryptsetup luksFormat /dev/sdb1
# Enter passphrase (derives AES key via PBKDF2/argon2)

# Open (decrypt and map)
cryptsetup luksOpen /dev/sdb1 mydata
# Creates /dev/mapper/mydata -- a virtual block device

# Now treat it like a normal block device
mkfs.ext4 /dev/mapper/mydata
mount /dev/mapper/mydata /mnt

# Close when done
umount /mnt
cryptsetup luksClose mydata
```

Under the hood: dm-crypt sits between the filesystem and the physical device. Every block written is encrypted (AES-XTS-256 by default). Every block read is decrypted. The key is derived from your passphrase and stored (encrypted) in the LUKS header on the partition.

## Character Device Driver Internals (11.3a-c)

### struct file_operations (11.3a)

A driver registers a set of function pointers. The kernel calls these when userspace performs file operations on the device.

```c
#include <linux/fs.h>

static int dev_open(struct inode *inode, struct file *file) {
    pr_info("device opened\n");
    return 0;
}

static ssize_t dev_read(struct file *file, char __user *buf,
                        size_t count, loff_t *offset) {
    char msg[] = "hello from kernel\n";
    size_t len = sizeof(msg) - 1;
    if (*offset >= len) return 0;  // EOF
    if (count > len - *offset) count = len - *offset;
    if (copy_to_user(buf, msg + *offset, count))
        return -EFAULT;
    *offset += count;
    return count;
}

static ssize_t dev_write(struct file *file, const char __user *buf,
                         size_t count, loff_t *offset) {
    char kbuf[256];
    if (count > sizeof(kbuf) - 1) count = sizeof(kbuf) - 1;
    if (copy_from_user(kbuf, buf, count))
        return -EFAULT;
    kbuf[count] = '\0';
    pr_info("received: %s\n", kbuf);
    return count;
}

static int dev_release(struct inode *inode, struct file *file) {
    pr_info("device closed\n");
    return 0;
}

static struct file_operations fops = {
    .owner   = THIS_MODULE,
    .open    = dev_open,
    .read    = dev_read,
    .write   = dev_write,
    .release = dev_release,
};
```

`copy_to_user` / `copy_from_user`: required because userspace pointers may fault. These functions handle page faults gracefully and return the number of bytes NOT copied (0 = success).

### Major and Minor Numbers (11.3b)

```c
#include <linux/fs.h>

static int major;

static int __init mydev_init(void) {
    // Dynamic allocation: kernel picks an unused major number
    major = register_chrdev(0, "mydev", &fops);
    if (major < 0) return major;
    pr_info("mydev registered with major %d\n", major);
    return 0;
}

static void __exit mydev_exit(void) {
    unregister_chrdev(major, "mydev");
}

module_init(mydev_init);
module_exit(mydev_exit);
MODULE_LICENSE("GPL");
```

### mknod: Creating Device Nodes (11.3c)

After loading the module, create the device file:

```bash
# mknod <path> <type> <major> <minor>
mknod /dev/mydev c 240 0   # character device, major 240, minor 0
chmod 666 /dev/mydev

# Test it
cat /dev/mydev              # calls dev_read -> "hello from kernel"
echo "test" > /dev/mydev    # calls dev_write
dmesg | tail                # see pr_info output
```

Modern approach: use `device_create()` with a class, and udev creates the node automatically.

## Writing a Complete Character Device Driver (11.4)

```c
// mychardev.c -- a complete kernel module
#include <linux/module.h>
#include <linux/fs.h>
#include <linux/cdev.h>
#include <linux/device.h>
#include <linux/uaccess.h>

#define DEV_NAME "mychardev"
#define BUF_SIZE 1024

static dev_t dev_num;
static struct cdev my_cdev;
static struct class *dev_class;
static char device_buf[BUF_SIZE];
static size_t buf_len;

static ssize_t my_read(struct file *f, char __user *buf,
                       size_t count, loff_t *off) {
    if (*off >= buf_len) return 0;
    if (count > buf_len - *off) count = buf_len - *off;
    if (copy_to_user(buf, device_buf + *off, count))
        return -EFAULT;
    *off += count;
    return count;
}

static ssize_t my_write(struct file *f, const char __user *buf,
                        size_t count, loff_t *off) {
    if (count > BUF_SIZE) count = BUF_SIZE;
    if (copy_from_user(device_buf, buf, count))
        return -EFAULT;
    buf_len = count;
    return count;
}

static struct file_operations fops = {
    .owner = THIS_MODULE,
    .read  = my_read,
    .write = my_write,
};

static int __init mychardev_init(void) {
    alloc_chrdev_region(&dev_num, 0, 1, DEV_NAME);
    cdev_init(&my_cdev, &fops);
    cdev_add(&my_cdev, dev_num, 1);
    dev_class = class_create(DEV_NAME);
    device_create(dev_class, NULL, dev_num, NULL, DEV_NAME);
    pr_info("mychardev loaded: major=%d minor=%d\n",
            MAJOR(dev_num), MINOR(dev_num));
    return 0;
}

static void __exit mychardev_exit(void) {
    device_destroy(dev_class, dev_num);
    class_destroy(dev_class);
    cdev_del(&my_cdev);
    unregister_chrdev_region(dev_num, 1);
    pr_info("mychardev unloaded\n");
}

module_init(mychardev_init);
module_exit(mychardev_exit);
MODULE_LICENSE("GPL");
```

Build with a Makefile:
```makefile
obj-m := mychardev.o
KDIR := /lib/modules/$(shell uname -r)/build
all:
	make -C $(KDIR) M=$(PWD) modules
clean:
	make -C $(KDIR) M=$(PWD) clean
```

```bash
make
insmod mychardev.ko       # load module
echo "data" > /dev/mychardev
cat /dev/mychardev        # prints "data"
rmmod mychardev           # unload
```

---

**You should now be able to:**

- [ ] Distinguish character devices from block devices and identify each in /dev
- [ ] Partition a disk, create a filesystem, and mount it
- [ ] Set up LUKS encryption on a partition
- [ ] Explain struct file_operations and what each function pointer handles
- [ ] Explain major/minor numbers and their relationship to drivers
- [ ] Create a device node with mknod
- [ ] Write, build, load, and test a character device kernel module
- [ ] Use copy_to_user/copy_from_user and explain why they are required
