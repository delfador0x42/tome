---
title: RTOS and FPGA
description: Real-time scheduling, inter-task communication, FPGA hardware design, and analog fundamentals.
sidebar:
  order: 3
---

## Why RTOS?

A general-purpose OS (Linux, Windows) is designed for **fairness** — every process gets CPU time eventually. An RTOS is designed for **deadlines** — specific tasks MUST complete by a specific time, every time.

When the task is "update a PWM signal every 100 microseconds" or "fire the airbag within 10 milliseconds of impact," "eventually" isn't good enough. Miss the deadline and the motor stutters, the airbag deploys late, the patient doesn't get the right dose.

Bare-metal (super loop) works for simple systems:

```c
while (1) {
    read_sensors();
    update_control();
    send_output();
}
```

But it falls apart when:
- Tasks have different frequencies (sensor at 1kHz, display at 60Hz, logging at 1Hz)
- A task might block (waiting for I2C transfer)
- Tasks have different priorities (motor control > logging)
- You need predictable worst-case timing

An RTOS gives you: **tasks** (independent threads of execution), **priorities** (who runs first), **preemption** (high-priority task interrupts low-priority task), and **timing services** (delay, timeout, periodic wakeup).

## Hard vs Soft Deadlines

```
Hard Real-Time              Soft Real-Time           Non-Real-Time
─────────────────           ──────────────           ─────────────
Miss = failure              Miss = degraded          Miss = delay
Airbag controller           Video streaming          Email delivery
Pacemaker                   Audio playback           Web server
Flight control              UI responsiveness        Batch processing
Nuclear reactor             Sensor logging           File backup
```

**Hard real-time**: Missing a deadline is a system failure. May cause physical harm, financial loss, or death. The system must be **provably** correct — you mathematically verify that all deadlines are met under worst-case conditions. Certification standards: DO-178C (aviation), IEC 62304 (medical), ISO 26262 (automotive).

**Soft real-time**: Missing occasional deadlines degrades quality but isn't catastrophic. Dropped video frame, audio glitch, delayed sensor reading. Design targets statistical guarantees (99.9% of deadlines met).

:::danger
Never use a soft real-time approach for a hard real-time problem. If missing a deadline can cause harm, the system must be designed and verified as hard real-time from the ground up. This affects OS choice, language choice, scheduling analysis, and certification.
:::

## RTOS Concepts

### Tasks

A task is an independent thread of execution with its own stack and context (register values). Each task thinks it has the CPU to itself. The RTOS scheduler decides which task actually runs.

```
Task A (Priority 3)     Task B (Priority 1)     Task C (Priority 2)
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│ Stack             │    │ Stack             │    │ Stack             │
│ Saved registers   │    │ Saved registers   │    │ Saved registers   │
│ State: RUNNING    │    │ State: BLOCKED    │    │ State: READY      │
└──────────────────┘    └──────────────────┘    └──────────────────┘
```

Task states:
- **RUNNING**: currently executing on CPU (only one task at a time on single-core)
- **READY**: could run, waiting for scheduler to pick it
- **BLOCKED**: waiting for something (semaphore, message, delay)
- **SUSPENDED**: explicitly paused by another task

### Preemptive Scheduling

When a higher-priority task becomes ready (unblocked by ISR, timer, message), the scheduler immediately suspends the running task and switches to the higher-priority one.

```
Time ──→
Priority 3: ████████          ████████████
Priority 2:         ██████████            ████
Priority 1: ───blocked──────────────────────────

         ↑ P3 runs    ↑ P3 blocks,  ↑ P3 unblocked,
           first        P2 runs       preempts P2
```

### Scheduling Algorithms

**Rate Monotonic Scheduling (RMS)**: Fixed priorities. Higher frequency = higher priority. Provably optimal for fixed-priority preemptive scheduling. Schedulability test: if total CPU utilization ≤ N(2^(1/N) - 1), all deadlines met. For large N, this converges to ~69.3%.

```
Task    Period    Execution    Priority    Utilization
────    ──────    ─────────    ────────    ───────────
A       10ms      2ms          High        0.20
B       20ms      3ms          Medium      0.15
C       50ms      5ms          Low         0.10
                                    Total: 0.45

0.45 < 0.693 → Schedulable under RMS ✓
```

**Earliest Deadline First (EDF)**: Dynamic priorities. Task with nearest deadline gets highest priority. Theoretically optimal — can schedule any feasible task set (utilization up to 100%). More complex to implement. Less predictable under overload.

:::note
RMS is used more in practice despite being less theoretically optimal. Reason: fixed priorities are easier to analyze, test, and certify. EDF's dynamic priorities make worst-case analysis harder, which matters for safety-critical certification.
:::

### Context Switching

When the scheduler switches from Task A to Task B:

```
1. Save Task A's context:
   - Push registers (R0-R12, LR, PC, PSR) to Task A's stack
   - Save stack pointer in Task A's TCB (Task Control Block)

2. Select next task:
   - Scan ready list for highest-priority READY task

3. Restore Task B's context:
   - Load stack pointer from Task B's TCB
   - Pop registers from Task B's stack
   - CPU resumes Task B where it left off
```

On ARM Cortex-M, the hardware automatically saves some registers on exception entry (R0-R3, R12, LR, PC, PSR). The RTOS saves the rest (R4-R11) in software. Total context switch time: 1-10 microseconds depending on MCU speed and RTOS implementation.

The PendSV exception is typically used to trigger context switches on Cortex-M — it's the lowest-priority exception, so it runs after all ISRs complete, providing a clean switch point.

## Inter-Task Communication

Tasks need to share data and synchronize. Doing it wrong causes race conditions, deadlocks, and priority inversion.

### Message Queues

FIFO buffer between tasks. Producer pushes messages, consumer pops them. Thread-safe (RTOS handles locking). Decouples tasks — producer doesn't need to know when consumer runs.

```
Task A ──→ [msg1|msg2|msg3|    ] ──→ Task B
           ├─── Queue (N slots) ─┤

// FreeRTOS example
QueueHandle_t q = xQueueCreate(10, sizeof(SensorData));

// Producer task
SensorData d = read_sensor();
xQueueSend(q, &d, portMAX_DELAY);   // Block if queue full

// Consumer task
SensorData d;
xQueueReceive(q, &d, portMAX_DELAY); // Block if queue empty
```

### Semaphores

Counting or binary. Used for synchronization and resource counting.

**Binary semaphore**: signal between ISR and task. ISR gives semaphore, task takes it.

```c
// ISR: data ready
xSemaphoreGiveFromISR(data_ready, &woken);

// Task: wait for data
xSemaphoreTake(data_ready, portMAX_DELAY);
process_data();
```

**Counting semaphore**: track available resources (e.g., 3 DMA channels available).

### Mutexes

Mutual exclusion. Protect shared data from concurrent access. Unlike binary semaphores, mutexes support **priority inheritance**.

```c
SemaphoreHandle_t uart_mutex = xSemaphoreCreateMutex();

void task_print(const char *msg) {
    xSemaphoreTake(uart_mutex, portMAX_DELAY);
    uart_send(msg);    // Only one task uses UART at a time
    xSemaphoreGive(uart_mutex);
}
```

### Priority Inversion

The classic RTOS bug:

```
Time ──→

High:   ──needs mutex──────────BLOCKED──────────────runs──
Medium: ────────────────────────RUNS────────────────────────
Low:    ──holds mutex──preempted by Medium──────────────────

Problem: High-priority task blocked by MEDIUM-priority task
         (because Low holds the mutex but Medium keeps preempting Low)
```

**Solution: Priority Inheritance.** When High blocks on a mutex held by Low, Low temporarily inherits High's priority. Now Medium can't preempt Low, Low finishes quickly, releases mutex, High runs.

:::caution
Priority inversion caused the Mars Pathfinder to repeatedly reset in 1997. The watchdog timer fired because a high-priority task was starved. Fixed in flight by enabling priority inheritance via a parameter change — one of the most famous embedded debugging stories.
:::

## Common RTOS

| RTOS | License | Size | Key Feature | Use Case |
|------|---------|------|-------------|----------|
| FreeRTOS | MIT | ~10KB | Tiny, widely ported | General embedded, IoT, AWS IoT |
| Zephyr | Apache 2.0 | ~50KB+ | Modern, Linux Foundation | IoT, BLE, networking |
| VxWorks | Commercial | Large | Safety certified (DO-178C) | Aviation, defense, medical |
| RTEMS | BSD | Medium | Space/defense heritage | NASA, ESA missions |
| ThreadX (Azure RTOS) | Commercial/MIT | ~10KB | Safety certified (IEC 62304) | Medical, industrial |
| NuttX | Apache 2.0 | Medium | POSIX-compliant | Drones (PX4), consumer |

FreeRTOS dominates the small embedded space. Zephyr is growing fast for IoT. VxWorks and RTEMS for safety-critical. Choose based on: certification needs, memory budget, peripheral support, community.

### FreeRTOS in 30 Lines

```c
#include "FreeRTOS.h"
#include "task.h"
#include "queue.h"

QueueHandle_t q;

void sensor_task(void *p) {
    for (;;) {
        int val = read_adc();
        xQueueSend(q, &val, portMAX_DELAY);
        vTaskDelay(pdMS_TO_TICKS(100));  // 100ms period
    }
}

void process_task(void *p) {
    int val;
    for (;;) {
        xQueueReceive(q, &val, portMAX_DELAY);
        if (val > THRESHOLD) activate_alarm();
    }
}

int main(void) {
    hardware_init();
    q = xQueueCreate(10, sizeof(int));
    xTaskCreate(sensor_task,  "Sensor",  256, NULL, 2, NULL);
    xTaskCreate(process_task, "Process", 256, NULL, 3, NULL);
    vTaskStartScheduler();  // Never returns
}
```

Two tasks, one queue, different priorities. The RTOS handles everything else.

## FPGA Fundamentals

An FPGA (Field-Programmable Gate Array) is NOT a processor. It's a chip full of configurable logic blocks connected by a programmable routing network. You describe circuits in an HDL (Hardware Description Language), and the FPGA implements them as actual parallel hardware.

```
┌─────────────────────────────────────────────┐
│  FPGA                                       │
│  ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐ ┌───┐      │
│  │CLB│─│CLB│─│CLB│─│CLB│─│CLB│─│CLB│      │
│  └─┬─┘ └─┬─┘ └─┬─┘ └─┬─┘ └─┬─┘ └─┬─┘      │
│    │      │      │      │      │      │      │
│  ┌─┴─┐ ┌─┴─┐ ┌─┴─┐ ┌─┴─┐ ┌─┴─┐ ┌─┴─┐      │
│  │CLB│─│CLB│─│CLB│─│CLB│─│CLB│─│CLB│      │
│  └───┘ └───┘ └───┘ └───┘ └───┘ └───┘      │
│                                             │
│  CLB = Configurable Logic Block             │
│      = LUT (lookup table) + Flip-flop       │
│                                             │
│  Also: Block RAM, DSP slices, I/O blocks    │
└─────────────────────────────────────────────┘
```

Key difference from software: **everything executes simultaneously**. Two `assign` statements in Verilog don't execute sequentially — they describe two circuits that operate in parallel at every clock edge.

### HDL Building Blocks

```verilog
// Combinational: AND gate
module and_gate(input a, input b, output y);
    assign y = a & b;  // Continuous — y updates whenever a or b changes
endmodule

// Combinational: 4:1 multiplexer
module mux4(
    input [3:0] d,
    input [1:0] sel,
    output y
);
    assign y = d[sel];
endmodule

// Sequential: 8-bit register (captures on clock edge)
module register(
    input clk,
    input [7:0] d,
    output reg [7:0] q
);
    always @(posedge clk)
        q <= d;
endmodule

// Sequential: 8-bit counter
module counter(
    input clk,
    input rst,
    output reg [7:0] count
);
    always @(posedge clk or posedge rst)
        if (rst) count <= 8'b0;
        else     count <= count + 1;
endmodule

// Arithmetic: 8-bit adder with carry
module adder(
    input  [7:0] a, b,
    input  cin,
    output [7:0] sum,
    output cout
);
    assign {cout, sum} = a + b + cin;
endmodule
```

:::note
`assign` = combinational (wires). `always @(posedge clk)` = sequential (registers). Mixing them up causes simulation/synthesis mismatches and subtle bugs. Keep combinational and sequential logic clearly separated.
:::

### Synthesis vs Simulation

**Simulation** (Icarus Verilog, Verilator, ModelSim): run your HDL as software. Verify behavior with testbenches. No hardware needed.

**Synthesis** (Vivado, Quartus, Yosys): translate HDL into actual logic gates, map them to the FPGA's resources, route connections. Produces a bitstream to configure the FPGA.

```bash
# Simulate with Icarus Verilog (free, open source)
iverilog -o sim and_gate.v testbench.v
vvp sim                    # Run simulation
gtkwave dump.vcd           # View waveforms

# Synthesize with Yosys (free, open source — for Lattice/some FPGAs)
yosys -p "read_verilog design.v; synth_ice40 -top top; write_json out.json"
nextpnr-ice40 --hx8k --json out.json --asc out.asc
icepack out.asc out.bin    # Bitstream for iCE40 FPGA
```

## FPGA as Co-Processor

When software is too slow, offload to hardware. The analysis:

1. **Profile**: which function consumes the most CPU cycles?
2. **Parallelize**: can the operation be split across parallel hardware units?
3. **Dataflow**: can you pipeline stages to overlap computation?

Example: a software CRC-32 takes thousands of cycles per byte. A hardware CRC-32 computes one byte per clock cycle — 1000x speedup.

```
CPU ←──AXI Bus──→ FPGA Co-processor
                  ┌─────────────────┐
  Write data ───→ │  Input FIFO      │
                  │       │          │
                  │  Processing      │
                  │  Pipeline        │
                  │       │          │
  Read result ←── │  Output FIFO     │
                  └─────────────────┘
```

Communication between CPU and FPGA:
- **Memory-mapped registers**: FPGA appears as a peripheral at a memory address
- **AXI bus**: ARM standard interconnect. AXI-Lite for simple registers, AXI-Stream for streaming data, AXI-Full for DMA
- **Shared memory**: both CPU and FPGA access the same DRAM region
- **FIFOs**: hardware queues for producer-consumer patterns

Synchronization: the CPU and FPGA run at different clock speeds. FIFOs with clock-domain crossing handle this. Interrupt lines signal completion.

### When to Use FPGA vs CPU

| Criteria | CPU (Software) | FPGA (Hardware) |
|----------|---------------|-----------------|
| Flexibility | Easy to change | Resynthesize, re-flash |
| Latency | Microseconds | Nanoseconds |
| Throughput | Sequential (or few cores) | Massively parallel |
| Power efficiency | Lower for complex logic | Higher for repetitive compute |
| Development time | Hours | Weeks |
| Cost per unit | Cheap (MCU) | Expensive (FPGA) |

Use FPGA for: high-speed signal processing, cryptography, protocol offload, real-time image processing, custom interfaces. Use CPU for: complex control logic, networking, user interfaces, anything that changes frequently.

## Analog Fundamentals

Embedded systems interact with the analog world. You need enough analog knowledge to understand sensor circuits, power supplies, and debug hardware issues.

### Transistors as Switches

**BJT (Bipolar Junction Transistor)**: current-controlled switch. Small base current allows large collector-emitter current. NPN type: base current in → collector-emitter conducts. Used in amplifiers and simple switching circuits.

```
NPN BJT                 MOSFET (N-channel)

    C (collector)           D (drain)
    │                       │
    ├──B (base)             ├──G (gate)
    │                       │
    E (emitter)             S (source)

BJT: I_base controls I_CE     MOSFET: V_gate controls I_DS
Small current → big current    Voltage → current (nearly zero gate current)
```

**MOSFET (Metal-Oxide-Semiconductor FET)**: voltage-controlled switch. Gate voltage controls drain-source current. Nearly zero gate current — high impedance input. Dominates digital circuits (every logic gate is made of MOSFETs). N-channel: positive V_GS turns on. P-channel: negative V_GS turns on.

### Circuit Analysis

**Ohm's Law**: V = IR. Voltage = Current * Resistance. Three forms: V=IR, I=V/R, R=V/I.

**Kirchhoff's Voltage Law (KVL)**: Voltages around any closed loop sum to zero. Walk around the loop, add drops (through resistors), subtract rises (through sources).

**Kirchhoff's Current Law (KCL)**: Currents into any node sum to zero. What goes in must come out.

```
    V1=5V
     │
    [R1=1kΩ]
     │
     ├───── Node A ─── V_A = ?
     │
    [R2=2kΩ]
     │
    GND

KVL: V1 - I*R1 - I*R2 = 0
     5 - I*1000 - I*2000 = 0
     I = 5/3000 = 1.67 mA
     V_A = I * R2 = 3.33V

This is a voltage divider: V_A = V1 * R2/(R1+R2)
```

### Thevenin and Norton Equivalents

Any linear circuit (resistors, voltage/current sources) seen from two terminals can be simplified:

**Thevenin**: One voltage source (V_th) in series with one resistor (R_th).
**Norton**: One current source (I_n) in parallel with one resistor (R_n).

```
Any complex            Thevenin           Norton
linear circuit         equivalent         equivalent

┌──────────┐           V_th               I_n
│ R, V, I  │──A   =    │──[R_th]──A   =   │──┤R_n├──A
│ network  │──B        GND──────────B      GND───────B
└──────────┘

V_th = open-circuit voltage at A-B
R_th = resistance seen from A-B with sources killed
       (voltage sources → short, current sources → open)
I_n  = V_th / R_th
R_n  = R_th
```

This lets you simplify complex circuits when analyzing how they interact with a load. Calculate V_th and R_th, then the analysis becomes trivial.

:::tip
Thevenin equivalents are indispensable for understanding sensor interfaces. A sensor output is just a Thevenin source — V_th is the measurement, R_th is the output impedance. If your ADC input impedance isn't much higher than R_th, you'll get inaccurate readings.
:::

## Experiment

### Option 1: FreeRTOS on QEMU

```bash
# Clone FreeRTOS
git clone https://github.com/FreeRTOS/FreeRTOS.git --depth 1

# The QEMU demo is at:
# FreeRTOS/Demo/CORTEX_LM3S6965_GCC/

# Or use PlatformIO for an easier setup:
pip install platformio
pio init --board lm3s6965evb
# Add FreeRTOS library, write two tasks with a queue
# Build and run with QEMU
```

### Option 2: Verilog Simulation

```bash
# Install Icarus Verilog
# macOS: brew install icarus-verilog
# Linux: apt install iverilog

# Create and_gate.v:
cat <<'EOF' > and_gate.v
module and_gate(input a, input b, output y);
    assign y = a & b;
endmodule
EOF

# Create testbench.v:
cat <<'EOF' > testbench.v
module tb;
    reg a, b;
    wire y;
    and_gate uut(.a(a), .b(b), .y(y));
    initial begin
        $dumpfile("dump.vcd");
        $dumpvars(0, tb);
        a=0; b=0; #10;
        a=0; b=1; #10;
        a=1; b=0; #10;
        a=1; b=1; #10;
        $finish;
    end
    initial $monitor("a=%b b=%b y=%b", a, b, y);
endmodule
EOF

# Compile and run
iverilog -o sim and_gate.v testbench.v
vvp sim
# Output:
# a=0 b=0 y=0
# a=0 b=1 y=0
# a=1 b=0 y=0
# a=1 b=1 y=1
```

### Option 3: Circuit Analysis

```
Solve by hand:

    12V
     │
    [R1=4kΩ]
     │
     ├──── V_out
     │
    [R2=8kΩ]
     │
    GND

V_out = 12 * 8k/(4k+8k) = 8V
I = 12/(4k+8k) = 1mA
P_R1 = I²*R1 = 4mW
P_R2 = I²*R2 = 8mW

Find the Thevenin equivalent seen from V_out:
V_th = 8V
R_th = R1 || R2 = (4k*8k)/(4k+8k) = 2.67kΩ
```

## Connections

- **Components** — the hardware that RTOS tasks control and FPGAs interface with
- **Firmware** — bare-metal is the alternative to RTOS; boot process loads the RTOS
- **C programming** — RTOS APIs are C; Verilog borrows C-like syntax
- **Operating systems** — RTOS scheduling mirrors OS scheduling with stricter constraints
- **Hardware foundations** — digital logic and analog circuits are the FPGA's domain
