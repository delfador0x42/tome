# 12 -- Kernel Building, Scheduling, and Admin Tools

Building the kernel from source, understanding the scheduler, and the commands every operator needs.

## Configuring the Kernel Build (3.1a)

The kernel has thousands of configuration options. They control which drivers, filesystems, and features are compiled.

```bash
# Get kernel source
git clone --depth 1 https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git
cd linux

# Start with your running kernel's config:
cp /boot/config-$(uname -r) .config
make olddefconfig    # accept defaults for new options

# Or use interactive configurators:
make menuconfig      # ncurses TUI (most common)
make nconfig         # alternative ncurses TUI
make xconfig         # Qt GUI
```

The `.config` file is a flat text file:
```
CONFIG_SMP=y                  # y = built into kernel
CONFIG_EXT4_FS=m              # m = loadable module
# CONFIG_XFS_FS is not set    # not compiled at all
CONFIG_DEFAULT_HOSTNAME="(none)"
```

Key decisions:
- `=y` (built-in): always available, increases kernel image size
- `=m` (module): loaded on demand with `modprobe`, smaller base kernel
- `is not set`: not compiled. Cannot be loaded later without rebuilding.

```bash
# Search for options:
make menuconfig   # then press / and type search term
grep CONFIG_SECCOMP .config
```

## Building the Kernel (3.1b)

```bash
# Build with all cores:
make -j$(nproc)

# Build modules:
make modules

# Install modules to /lib/modules/<version>/:
sudo make modules_install

# Install kernel image and update bootloader:
sudo make install
# This copies vmlinuz, System.map, and config to /boot
# and runs update-grub or equivalent

# Reboot into new kernel:
sudo reboot
uname -r   # verify new version
```

The build produces:
- `vmlinux`: uncompressed kernel ELF (with symbols, for debugging)
- `arch/x86/boot/bzImage`: compressed kernel image (this is what `vmlinuz` is)
- `System.map`: symbol table (address -> function name)
- `*.ko` files: kernel modules

For faster iteration, build only the module you're working on:
```bash
make M=drivers/char modules    # just drivers/char/*.ko
```

## Debugging the Kernel (3.1c)

**printk**: kernel's printf. Output goes to the kernel ring buffer.

```c
pr_info("value: %d\n", x);     // KERN_INFO level
pr_err("error: %d\n", err);    // KERN_ERR level
pr_debug("debug: %d\n", y);    // only if DEBUG or dynamic debug enabled
```

```bash
dmesg                          # read kernel ring buffer
dmesg -w                       # follow (like tail -f)
dmesg -T                       # human-readable timestamps
```

**Dynamic debug**: enable pr_debug messages at runtime without recompiling:
```bash
echo 'module mydriver +p' > /sys/kernel/debug/dynamic_debug/control
```

**KGDB**: kernel debugger. Attach GDB to the kernel over serial or network:
```bash
# Boot with: kgdboc=ttyS0,115200 kgdbwait
# On host: gdb vmlinux
# (gdb) target remote /dev/ttyS0
```

**ftrace**: function tracer built into the kernel:
```bash
echo function > /sys/kernel/debug/tracing/current_tracer
echo 1 > /sys/kernel/debug/tracing/tracing_on
cat /sys/kernel/debug/tracing/trace
```

## Process Scheduling (4.1a-c)

### CFS: Completely Fair Scheduler (4.1a)

Default scheduler for `SCHED_NORMAL` (regular) tasks. Goal: each task gets a fair share of CPU time proportional to its weight (nice value).

CFS tracks **virtual runtime** (`vruntime`): how much CPU time a task has consumed, scaled by weight. The task with the lowest `vruntime` runs next. Uses a red-black tree keyed by `vruntime`. Picking the next task is O(1) (leftmost node).

```bash
# Nice values: -20 (highest priority) to 19 (lowest)
nice -n 10 ./background_task    # lower priority
renice -n -5 -p 1234            # increase priority of running process

# Check scheduler policy:
chrt -p 1234                    # show policy and priority of PID 1234
```

Nice value affects the weight: nice 0 = weight 1024, nice -20 = weight 88761, nice 19 = weight 15. Higher weight = more CPU time per scheduling period.

### Real-Time Round Robin: SCHED_RR (4.1b)

Fixed-priority preemptive. All SCHED_RR tasks run before any SCHED_NORMAL task. Among tasks with the same RT priority, they round-robin with a time quantum.

```bash
chrt -r -p 50 1234            # set PID 1234 to SCHED_RR, priority 50
```

```c
struct sched_param param = { .sched_priority = 50 };
sched_setscheduler(0, SCHED_RR, &param);  // 0 = current process
```

RT priorities: 1-99 (99 is highest). A priority-50 RT task always preempts a priority-49 RT task. RT tasks can starve normal tasks entirely.

### Real-Time FIFO: SCHED_FIFO (4.1c)

Same as SCHED_RR but without time slicing. A SCHED_FIFO task runs until it yields, blocks, or is preempted by a higher-priority RT task. No round-robin.

```bash
chrt -f -p 80 1234            # SCHED_FIFO, priority 80
```

A runaway SCHED_FIFO task at priority 99 will lock out everything, including your shell. Use `/proc/sys/kernel/sched_rt_runtime_us` (default 950000) to reserve 5% of CPU for non-RT tasks.

## Admin Commands (9.1a-f)

### Listing Sockets (9.1a)

```bash
ss -tlnp                      # TCP listening, numeric, with process
ss -ulnp                      # UDP listening
ss -tanp                      # all TCP connections
ss -s                         # socket statistics summary
```

### Listing Processes (9.1b)

```bash
ps aux                        # all processes, BSD format
ps -ef                        # all processes, POSIX format
ps -eo pid,ppid,uid,cmd,%cpu,%mem  # custom columns
pstree -p                     # process tree with PIDs
top                           # interactive process monitor
htop                          # better interactive monitor
```

### CPU Info (9.1c)

```bash
lscpu                         # CPU architecture summary
cat /proc/cpuinfo             # per-core details
nproc                         # number of available cores
```

### System Info (9.1d)

```bash
uname -a                      # kernel version, architecture
uptime                        # load average, uptime
free -h                       # memory usage
df -h                         # disk usage by filesystem
vmstat 1                      # virtual memory stats, 1-second interval
iostat 1                      # I/O stats per device
```

### Logged-On Users (9.1e)

```bash
who                           # currently logged in
w                             # logged in + what they're running
last                          # login history (from /var/log/wtmp)
lastlog                       # last login per user
```

### IP Addresses (9.1f)

```bash
ip addr show                  # all interfaces and addresses
ip route show                 # routing table
ip link show                  # interface state (up/down)
ip neigh show                 # ARP cache
```

## Network Tools (10.1a-e)

### netstat (10.1a)

```bash
netstat -tlnp                 # legacy, prefer ss
netstat -an                   # all connections, numeric
netstat -r                    # routing table (prefer ip route)
```

### nmap (10.1b)

```bash
nmap -sT 192.168.1.0/24      # TCP connect scan, full subnet
nmap -sS -p 1-1024 target    # SYN scan, privileged ports
nmap -sU -p 53,161 target    # UDP scan
nmap -sV -p 22,80 target     # service version detection
nmap -O target                # OS detection
```

### Raw Sockets: SOCK_RAW (10.1c)

```c
// Create raw socket (requires CAP_NET_RAW or root)
int sock = socket(AF_INET, SOCK_RAW, IPPROTO_TCP);
// Receives all TCP packets. You parse headers yourself.

// Include IP header in send:
int on = 1;
setsockopt(sock, IPPROTO_IP, IP_HDRINCL, &on, sizeof(on));
// Now you craft the full IP + TCP headers
```

### Wireshark and tcpdump (10.1d-e)

```bash
# Capture all traffic on eth0:
tcpdump -i eth0 -w capture.pcap

# Filter by host and port:
tcpdump -i eth0 host 192.168.1.1 and port 80

# Show packet contents:
tcpdump -i eth0 -X -s 0 port 443

# Read pcap file:
tcpdump -r capture.pcap
```

Wireshark opens `.pcap` files with full protocol dissection. `tshark` is the CLI version.

---

**You should now be able to:**

- [ ] Configure, build, and install a Linux kernel from source
- [ ] Use printk, dynamic debug, and ftrace for kernel debugging
- [ ] Explain CFS virtual runtime scheduling and nice values
- [ ] Compare SCHED_RR and SCHED_FIFO real-time policies
- [ ] Use ss, ps, lscpu, ip, and other admin commands fluently
- [ ] Capture and filter network traffic with tcpdump
- [ ] Create a raw socket and explain why it requires privileges
