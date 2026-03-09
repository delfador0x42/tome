# 02 -- System Calls

The boundary between your code and the kernel. Every useful thing a program does crosses this line.

## Ring 0 vs Ring 3

x86 CPUs have four privilege rings (0-3). Linux uses two:

- **Ring 0** (kernel mode): full access to hardware, all instructions, all memory. The kernel runs here.
- **Ring 3** (user mode): restricted. Cannot execute privileged instructions (`in`, `out`, `hlt`, `mov cr3`), cannot access kernel memory, cannot touch hardware directly.

Your C program runs in ring 3. When it needs to read a file, allocate memory, or send a network packet, it must ask the kernel. The mechanism for asking is a **system call**.

The CPU enforces this. If ring 3 code tries to execute a privileged instruction, the CPU raises a General Protection Fault (#GP). The kernel's fault handler kills the process.

```
User space (ring 3):   your program, libc, shared libraries
                       -------- syscall boundary --------
Kernel space (ring 0): VFS, scheduler, drivers, memory management
                       -------- hardware boundary --------
Hardware:              CPU, RAM, disks, NICs
```

## System Call Registers (x86_64)

On x86_64 Linux, syscalls use registers --- not the stack:

```
RAX = syscall number
RDI = argument 1
RSI = argument 2
RDX = argument 3
R10 = argument 4
R8  = argument 5
R9  = argument 6
RAX = return value (after syscall returns)
```

Note: R10, not RCX. The `syscall` instruction clobbers RCX and R11 (it stores RIP in RCX and RFLAGS in R11), so R10 replaces RCX from the normal calling convention.

Negative return values in RAX indicate errors. The value is `-errno`.

## The syscall Instruction

**Legacy (32-bit)**: `int 0x80`. Triggers software interrupt 128. The kernel's IDT entry for vector 0x80 handles it. Slow --- interrupt handling involves full privilege level switch with IDT lookup.

**Modern (64-bit)**: `syscall` instruction. Introduced with AMD64. The CPU loads the kernel entry point from the STAR/LSTAR MSRs (set up at boot). No IDT lookup. Much faster.

How `syscall` works at the hardware level:
1. CPU saves RIP to RCX, saves RFLAGS to R11
2. CPU loads CS and RIP from LSTAR MSR (points to `entry_SYSCALL_64`)
3. CPU masks RFLAGS with FMASK MSR (disables interrupts)
4. Now running in ring 0. Kernel saves user registers, dispatches via `sys_call_table[RAX]`
5. After handler returns, `sysret` restores RIP from RCX, RFLAGS from R11, returns to ring 3

A raw syscall in assembly --- write "hello\n" to stdout:

```asm
; hello_syscall.asm -- nasm -f elf64 && ld -o hello hello_syscall.o
section .data
    msg db "hello", 10       ; 10 = newline
    len equ $ - msg

section .text
    global _start

_start:
    mov rax, 1               ; __NR_write
    mov rdi, 1               ; fd = stdout
    mov rsi, msg             ; buffer
    mov rdx, len             ; count
    syscall                  ; kernel handles it

    mov rax, 60              ; __NR_exit
    xor rdi, rdi             ; status = 0
    syscall
```

The libc `write()` wrapper does the same thing: puts args in registers, executes `syscall`, checks return value, sets `errno` if negative.

## File Syscalls

The five fundamental file operations:

```c
#include <fcntl.h>
#include <unistd.h>

// open: returns a file descriptor (small integer)
int fd = open("/etc/passwd", O_RDONLY);  // syscall 2
if (fd < 0) { perror("open"); return 1; }

// read: reads bytes into buffer, returns count (0 = EOF)
char buf[4096];
ssize_t n = read(fd, buf, sizeof(buf));  // syscall 0

// write: writes bytes from buffer, returns count
write(STDOUT_FILENO, buf, n);            // syscall 1

// close: releases the file descriptor
close(fd);                                // syscall 3

// rename: atomic on same filesystem
rename("/tmp/old", "/tmp/new");           // syscall 82
```

File descriptors are indices into the process's file descriptor table (in kernel space). Each entry points to a `struct file` which points to an inode. Three are open at process start: 0 (stdin), 1 (stdout), 2 (stderr).

```bash
ls -la /proc/$$/fd   # see your shell's open file descriptors
```

## Everything Is a File

This is not a metaphor. It is a design decision: the kernel presents diverse resources through a uniform interface of file descriptors and read/write/ioctl operations.

```bash
# These are all file descriptors:
/dev/sda         # block device (disk)
/dev/tty0        # character device (terminal)
/dev/urandom     # character device (random bytes)
/proc/self/maps  # virtual file (kernel data)
/dev/net/tun     # TUN/TAP network interface

# Read random bytes the same way you read a file:
dd if=/dev/urandom bs=16 count=1 | xxd
```

Sockets, pipes, and eventfds are also file descriptors. `select`, `poll`, and `epoll` work on any fd. This uniformity is what makes Unix composable.

## Implementing a New System Call

To understand the mechanism, add one to the kernel:

1. Define the handler in `kernel/sys.c`:
```c
SYSCALL_DEFINE1(my_getpid_plus, int, offset)
{
    return current->pid + offset;
}
```

2. Add the entry to the syscall table: `arch/x86/entry/syscalls/syscall_64.tbl`:
```
451   common   my_getpid_plus   sys_my_getpid_plus
```

3. Add the prototype to `include/linux/syscalls.h`:
```c
asmlinkage long sys_my_getpid_plus(int offset);
```

4. Rebuild the kernel, reboot, call it from userspace:
```c
#include <unistd.h>
#include <sys/syscall.h>

long result = syscall(451, 10);  // pid + 10
```

This is how every syscall works. The `SYSCALL_DEFINE` macros handle argument validation and register extraction. The table maps numbers to functions. The entry code dispatches.

## Tracing System Calls: strace

`strace` intercepts every syscall a process makes using `ptrace`. Indispensable for debugging.

```bash
strace -o trace.log ls /tmp     # trace ls, output to file
strace -e trace=open,read ls    # only show open and read
strace -e trace=network curl http://example.com  # network calls only
strace -c ls /tmp               # summary: call counts and times
strace -p 1234                  # attach to running process
strace -f ./server              # follow child processes (forks)
strace -T ls                    # show time spent in each syscall
```

Typical output:
```
openat(AT_FDCWD, "/etc/ld.so.cache", O_RDONLY|O_CLOEXEC) = 3
read(3, "\x7fELF\x02\x01\x01\x00"..., 832) = 832
mmap(NULL, 8192, PROT_READ|PROT_WRITE, MAP_PRIVATE|MAP_ANONYMOUS, -1, 0) = 0x7f9a1b3c0000
close(3)                                = 0
```

Every line: `syscall(args) = return_value`. Negative returns are errors. You see exactly what the kernel does.

## Tracing Library Calls: ltrace

`ltrace` traces calls to shared library functions (libc, libssl, etc.):

```bash
ltrace ./myprogram               # trace all library calls
ltrace -e malloc+free ./myprogram  # just malloc and free
ltrace -e '*ssl*' ./myprogram    # anything with "ssl" in the name
```

```
malloc(1024)           = 0x55a7c3d42690
strcpy(0x55a7c3d42690, "hello") = 0x55a7c3d42690
strlen("hello")        = 5
free(0x55a7c3d42690)   = <void>
```

strace shows kernel boundary crossings. ltrace shows library-level calls. Use both together to understand a binary's behavior without source code.

---

**You should now be able to:**

- [ ] Explain why ring 3 code cannot access hardware directly
- [ ] List the x86_64 syscall register convention (RAX, RDI, RSI, RDX, R10, R8, R9)
- [ ] Write a program that makes raw syscalls in assembly
- [ ] Use open/read/write/close to copy a file at the syscall level
- [ ] Explain why RCX is not used for argument 4 (clobbered by syscall instruction)
- [ ] Trace a program with strace and interpret the output
- [ ] Use ltrace to observe library-level function calls
- [ ] Explain what "everything is a file" means at the fd level
