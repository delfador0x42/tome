# Virtualization and Containers

## Virtualization Fundamentals

**Bounded buffers and virtual memory.** Virtualization is resource sharing with isolation. The same hardware concepts that let multiple processes share physical RAM (virtual memory, page tables) scale up to let multiple operating systems share physical hardware. The bounded buffer problem -- producers and consumers sharing a fixed-size queue with synchronization -- appears everywhere: VM disk I/O queues, network packet buffers, container cgroup memory limits.

**Threads and virtual CPUs.** A physical CPU core can run one thread at a time (ignoring SMT/hyperthreading). A hypervisor multiplexes virtual CPUs onto physical CPUs the same way an OS multiplexes threads onto cores. The vCPU is scheduled by the hypervisor. The guest OS sees a "real" CPU and schedules its own threads on it, unaware of the layer below. Two levels of scheduling, two levels of context switching.

## Virtualization Layers

```
┌─────────────────────────────────┐
│  Guest Application              │  ← thinks it's on bare metal
├─────────────────────────────────┤
│  Guest OS (Linux, Windows)      │  ← thinks it owns the hardware
├─────────────────────────────────┤
│  Virtual Hardware (vCPU, vNIC,  │  ← emulated or paravirtual devices
│  vDisk, vRAM)                   │
├─────────────────────────────────┤
│  Hypervisor / VMM               │  ← multiplexes physical resources
├─────────────────────────────────┤
│  Host OS (Type 2 only)          │  ← absent in Type 1
├─────────────────────────────────┤
│  Physical Hardware              │  ← CPU, RAM, NIC, disk
└─────────────────────────────────┘
```

Each layer provides an abstraction to the layer above. The guest OS issues hardware instructions. The hypervisor intercepts privileged instructions and emulates them. VT-x/AMD-V hardware extensions let the guest run most instructions natively without trapping, dramatically improving performance.

## Type 1 vs Type 2 Hypervisors

**Type 1 (bare-metal).** Runs directly on hardware. No host OS. The hypervisor IS the OS for hardware management. Examples: VMware ESXi, Xen, Microsoft Hyper-V, KVM (arguable -- it's a kernel module that turns Linux into a Type 1 hypervisor).

Advantages: lower overhead, better performance, direct hardware access, smaller attack surface (no host OS to exploit).

**Type 2 (hosted).** Runs as an application on a host OS. The host OS manages hardware; the hypervisor runs in userspace (or with a kernel driver). Examples: VirtualBox, VMware Workstation/Fusion, QEMU (without KVM).

Advantages: easier to install, runs alongside desktop applications, better for development/testing.

Performance gap: Type 1 delivers near-native performance for CPU-bound workloads. Type 2 adds host OS overhead. For I/O-heavy workloads, the difference is significant.

## RAID Configurations

Redundant Array of Independent Disks. Combine multiple physical disks for performance, redundancy, or both.

```
RAID 0   Striping. Data split across N disks. Read/write speed = N×.
         Zero redundancy. One disk dies, everything is lost.
         Use: temporary/scratch data where speed matters, loss is acceptable.

RAID 1   Mirroring. Data duplicated on 2+ disks. Read speed = N×.
         Write speed = 1× (must write all copies). 50% capacity overhead.
         Use: OS drives, critical data with small capacity needs.

RAID 5   Striping with distributed parity. Requires 3+ disks.
         Tolerates 1 disk failure. Capacity = (N-1) disks.
         Parity is XOR of other stripes -- can reconstruct any single disk.
         Use: general purpose. Balance of speed, capacity, redundancy.

RAID 6   Like RAID 5 but double parity. Tolerates 2 simultaneous failures.
         Capacity = (N-2) disks. Use: large arrays where rebuild takes hours.

RAID 10  Mirror first, then stripe (RAID 1+0). Requires 4+ disks.
         Tolerates 1 failure per mirror pair. 50% capacity overhead.
         Best performance with redundancy. Use: databases, high-IOPS workloads.
```

## VM Escapes

A VM escape is when code running inside a VM breaks out to the hypervisor or host. This is the catastrophic failure mode of virtualization -- the isolation boundary is breached.

Attack surfaces: emulated hardware devices (virtual GPU, virtual NIC, virtual USB controllers -- these are complex C code parsing untrusted input from the guest), shared folders/clipboard, paravirtual drivers. Notable examples: VENOM (CVE-2015-3456, virtual floppy driver buffer overflow in QEMU/Xen/KVM), Cloudburst (VMware display driver), CVE-2017-4901 (VMware drag-and-drop).

Mitigation: minimize virtual hardware (remove unused devices), keep hypervisor patched, run VMs with least privilege, use nested virtualization for defense-in-depth in high-security environments.

## Containers

Containers are NOT lightweight VMs. They share the host kernel. There is no hypervisor, no guest OS. A container is a process (or group of processes) with restricted views of the system, enforced by kernel features.

**Namespaces.** Each namespace type isolates a different resource:

```
PID      separate process ID space (container's PID 1 ≠ host's PID 1)
NET      separate network stack (own interfaces, routing, iptables)
MNT      separate filesystem mount points
UTS      separate hostname
IPC      separate shared memory, semaphores, message queues
USER     separate UID/GID mapping (root in container ≠ root on host)
CGROUP   separate cgroup hierarchy view
```

A container is the intersection of all these namespaces. `unshare(2)` creates new namespaces. `setns(2)` joins existing ones. `nsenter` is the admin tool.

**Cgroups.** Namespaces isolate what you can see. Cgroups limit what you can use. Memory limits, CPU shares, I/O bandwidth, process count. Without cgroups, a container could consume all host RAM.

**Container runtimes.** `runc` (OCI reference implementation -- sets up namespaces, cgroups, mounts, then execs the entrypoint), `containerd` (manages container lifecycle, image pulls, runc invocations), `CRI-O` (Kubernetes-focused runtime). Docker is a user-friendly layer on top of containerd on top of runc.

**Container escapes.** Because containers share the host kernel, kernel exploits escape containers. Other vectors: misconfigured capabilities (`--privileged` gives all capabilities, including `CAP_SYS_ADMIN`), mounted Docker socket (`/var/run/docker.sock` inside a container means the container can control Docker, which means it can mount the host filesystem), writable `/proc/sys`, and exposed host paths.

```bash
# The classic Docker socket escape
# If docker.sock is mounted in the container:
docker run -v /:/host --privileged -it alpine chroot /host
# You now have a root shell on the host.
```

Defense: never mount docker.sock. Never use --privileged. Drop all capabilities, add back only what's needed. Use rootless containers (user namespace mapping). Use gVisor or Kata containers for stronger isolation.

## Containerizing with Docker

```dockerfile
# Multi-stage build: separate build dependencies from runtime
FROM gcc:12 AS builder
WORKDIR /build
COPY src/ .
RUN gcc -O2 -static -o myapp main.c

FROM alpine:3.18
RUN adduser -D -s /sbin/nologin appuser
COPY --from=builder /build/myapp /usr/local/bin/
USER appuser
ENTRYPOINT ["/usr/local/bin/myapp"]
```

Key practices: multi-stage builds (small final images), non-root USER, minimal base images (alpine, distroless), pin versions (not `latest`), one process per container, `.dockerignore` to exclude secrets and build artifacts.

```bash
docker build -t myapp:1.0 .
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges myapp:1.0
```

`--read-only`: read-only root filesystem. `--cap-drop=ALL`: drop all Linux capabilities. `--security-opt=no-new-privileges`: prevent setuid escalation. These are your baseline security flags.

## Exercises

1. Create a VM in VirtualBox/QEMU. Install Linux. Snapshot, modify the system, restore the snapshot. Understand what changed on disk.
2. Use `unshare` to manually create a PID and NET namespace. Run a shell inside it. Compare `ps` output inside and outside.
3. Write a Dockerfile for a C application using multi-stage build. Verify the final image contains no compiler or build tools.
4. Run a container with `--privileged` and one without. Compare `/proc/self/status` (CapEff field) in each. Understand what capabilities you're giving away.
