# Dynamic Analysis

Dynamic analysis is running the binary and observing its behavior.
You see actual register values, actual memory contents, actual code
paths — not hypotheticals from static analysis.

## GDB Fundamentals

```bash
gdb ./target                    # load binary
gdb -p <pid>                    # attach to running process
gdb --args ./target arg1 arg2   # run with arguments
```

### Essential Commands

```
 Command                    | What it does
----------------------------+--------------------------------------------
 run (r)                    | Start execution
 break *0x401234 (b)        | Breakpoint at address
 break main                 | Breakpoint at function
 continue (c)               | Resume execution
 stepi (si)                 | Execute one instruction
 nexti (ni)                 | Execute one instruction, skip CALL internals
 finish                     | Run until current function returns
 info registers (i r)       | Dump all registers
 x/16xg $rsp                | Examine 16 qwords at RSP (hex)
 x/s $rdi                   | Examine string at RDI
 x/10i $rip                 | Disassemble 10 instructions at RIP
 p/x $rax                   | Print RAX in hex
 set $rax = 0x41            | Modify register
 set *(int*)0x7fff1234 = 0  | Write to memory
 bt                         | Backtrace (call stack)
 disas function_name        | Disassemble function
 vmmap                      | Memory map (with gef/pwndbg)
```

### Memory Examination Format

`x/NFU address` — N = count, F = format, U = unit size

```
 F: x (hex), d (decimal), s (string), i (instruction)
 U: b (byte), h (halfword/2), w (word/4), g (giant/8)
```

```
 x/32xb $rsp    — 32 bytes at RSP in hex
 x/4xg  $rsp    — 4 qwords at RSP in hex
 x/10i  $rip    — 10 instructions at RIP
 x/s    $rdi    — null-terminated string at RDI
```

## Attaching to a Running Process

```bash
# Find the PID
ps aux | grep target
# or
pidof target

# Attach
gdb -p 12345
# or from within GDB:
(gdb) attach 12345
```

On modern Linux, ptrace attachment is restricted by default.
To allow it: `echo 0 > /proc/sys/kernel/yama/ptrace_scope`

When you attach, the process is STOPPED. All threads are paused.
You can inspect its full state: registers, memory, open file
descriptors, mapped memory regions.

```gdb
(gdb) info proc mappings        # memory layout
(gdb) info files                # loaded shared objects
(gdb) info threads              # thread list
(gdb) thread 2                  # switch to thread 2
```

## Manipulating Memory to Change Control Flow

Redirect execution by modifying registers or memory while paused:

```gdb
# Skip a check: change the comparison result
(gdb) break *0x401256           # break at the CMP
(gdb) run
(gdb) set $eflags |= 0x40      # set ZF=1, force JE to take

# Overwrite the return address
(gdb) set *(long*)$rsp = 0x401300   # when RET executes, go to 0x401300

# Patch an instruction in memory (NOP out a check)
(gdb) set *(short*)0x401250 = 0x9090   # two NOPs

# Change a function argument before it is used
(gdb) break *0x401100           # break at start of function
(gdb) set $rdi = 0x1            # change first argument
(gdb) continue
```

## Automating with GDB Scripts

GDB accepts Python scripting and command files.

```python
# gdb_script.py — loaded with: gdb -x gdb_script.py ./target
import gdb

class TraceAlloc(gdb.Breakpoint):
    def __init__(self):
        super().__init__('malloc', internal=False)

    def stop(self):
        size = gdb.parse_and_eval('$rdi')
        print(f'malloc({size})')
        return False   # don't stop, just log

TraceAlloc()
gdb.execute('run')
```

```bash
# Command file: trace_calls.gdb
set pagination off
break malloc
commands
  silent
  printf "malloc(%ld) from %p\n", $rdi, *(void**)$rsp
  continue
end
break free
commands
  silent
  printf "free(%p) from %p\n", $rdi, *(void**)$rsp
  continue
end
run
```

Run with: `gdb -batch -x trace_calls.gdb ./target`

## Reverse Engineering Key Facts from a Binary

Systematic approach to extracting what a binary does:

1. **Identify main()** — `info functions main` or find the entry point
   in `.text`, follow `__libc_start_main`'s first argument.

2. **Map the call graph** — Set breakpoints on all non-library calls.
   Run the program, observe which functions execute and in what order.

3. **Identify key algorithms** — Look for crypto constants (AES S-box:
   `0x637c777b`, SHA-256 K: `0x428a2f98`), compression signatures,
   protocol magic numbers.

4. **Trace data transformations** — Set watchpoints on buffers:
   `watch *(int*)0x602010`. GDB stops whenever that memory changes.
   Follow the data from input to output.

5. **Record and replay** — GDB supports reverse debugging with
   `record` / `reverse-stepi` / `reverse-continue`. Run past the
   interesting point, then step backward.

## LLDB (Alternative Debugger)

LLDB is the default debugger on macOS (via Xcode). Similar capabilities,
different syntax.

```
 GDB                        | LLDB
-----------------------------+----------------------------------
 break *0x401234             | br s -a 0x401234
 break main                 | br s -n main
 run                         | run (or: process launch)
 stepi                       | si
 nexti                       | ni
 info registers              | register read
 x/16xg $rsp                 | memory read -s8 -fx -c16 $rsp
 p/x $rax                    | register read rax
 set $rax = 5                | register write rax 5
 bt                          | thread backtrace
 attach 12345                | process attach --pid 12345
 disas main                  | disassemble -n main
```

LLDB also supports Python scripting via its SB API. On macOS, it
integrates with the system's code signing and entitlements model.

## GDB Enhancement Plugins

Bare GDB is functional but sparse. These plugins add heap analysis,
formatted register display, and exploitation helpers:

- **pwndbg** — Best for exploitation. Adds `heap`, `vmmap`, `got`,
  `rop` commands. Shows context on every stop.
- **GEF** — Similar to pwndbg, lighter. Good for CTF work.
- **peda** — Older, still functional. Pattern generation for offsets.

Install: clone the repo and source it from `~/.gdbinit`.
