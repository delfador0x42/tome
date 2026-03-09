# FPGA

## What an FPGA Is

Field-Programmable Gate Array. An IC containing a grid of configurable logic blocks
(CLBs) connected by a programmable routing network. You define the circuit in HDL
(Hardware Description Language), synthesize it to a netlist, place and route it onto
the FPGA fabric, and generate a bitstream that configures the device.

Unlike software on a CPU, FPGA logic runs in parallel. Every defined circuit operates
simultaneously. A 100MHz FPGA can outperform a 3GHz CPU on parallel tasks because
it's doing 1000 operations per clock cycle, not one.

Key resources: LUTs (lookup tables, implement any boolean function of N inputs),
flip-flops (one per LUT output), block RAM (dedicated SRAM blocks), DSP slices
(multiply-accumulate), I/O blocks, clock management (PLLs/MMCMs).

Common parts: Xilinx (AMD) 7-series, UltraScale. Intel (Altera) Cyclone, MAX 10.
Lattice iCE40 (open source toolchain: yosys + nextpnr). For learning, iCE40 is ideal.

## HDL Design: Basic Components

HDL (Verilog or VHDL) describes hardware structure and behavior.
You're not writing instructions -- you're describing circuits that exist simultaneously.

### 2:1 Multiplexer
```verilog
module mux2(
    input  wire a,
    input  wire b,
    input  wire sel,
    output wire y
);
    assign y = sel ? b : a;
endmodule
```
This synthesizes to a single LUT. `assign` is continuous -- `y` updates whenever
any input changes. This is combinational logic, no clock involved.

### AND, OR, NOT Gates
```verilog
module gates(
    input  wire a,
    input  wire b,
    output wire and_out,
    output wire or_out,
    output wire not_out
);
    assign and_out = a & b;
    assign or_out  = a | b;
    assign not_out = ~a;
endmodule
```
All three outputs compute simultaneously. In hardware, these are parallel paths.

### 8-Bit Register
```verilog
module reg8(
    input  wire       clk,
    input  wire       rst,
    input  wire       en,
    input  wire [7:0] d,
    output reg  [7:0] q
);
    always @(posedge clk) begin
        if (rst)
            q <= 8'b0;
        else if (en)
            q <= d;
    end
endmodule
```
`always @(posedge clk)` creates flip-flops. 8 D flip-flops, clocked together.
`<=` is non-blocking assignment -- critical in sequential logic. Using `=` (blocking)
in clocked blocks creates simulation/synthesis mismatches.

## 8-Bit Full Adder
```verilog
module adder8(
    input  wire [7:0] a,
    input  wire [7:0] b,
    input  wire       cin,
    output wire [7:0] sum,
    output wire       cout
);
    assign {cout, sum} = a + b + cin;
endmodule
```
Verilog's `+` operator synthesizes to a ripple-carry or carry-lookahead adder
depending on the synthesis tool's optimization. The `{cout, sum}` concatenation
captures the 9-bit result.

A full adder from gates (single bit):
```verilog
module full_adder(
    input  wire a, b, cin,
    output wire sum, cout
);
    assign sum  = a ^ b ^ cin;
    assign cout = (a & b) | (cin & (a ^ b));
endmodule
```
Chain 8 of these for a ripple-carry adder. Carry propagates through each stage --
worst-case delay is 8 gate delays. Carry-lookahead computes all carries in parallel
with more gates but less delay.

## Offloading Work to an FPGA Co-Processor

### When to Offload
The CPU is good at sequential, branching logic. The FPGA is good at parallel,
pipelined, deterministic-latency operations.

Offload candidates:
- **Packet processing.** Parse headers, classify, filter at wire speed. Each stage of
  parsing is a pipeline stage -- one packet per clock cycle throughput.
- **Crypto acceleration.** AES, SHA, ChaCha -- highly parallel internal structure.
  An AES round in FPGA runs in one clock cycle. Pipelined: new block every cycle.
- **Signal processing.** FFT, FIR filters, correlation. DSP slices in the FPGA are
  purpose-built for multiply-accumulate operations.
- **Protocol conversion.** Translate between buses at wire speed.
- **Brute force.** Key search, hash cracking. Instantiate 100 AES cores in parallel.

### Communication Between CPU and FPGA
Common interfaces:
- **SPI:** Simple, low bandwidth (<50 Mbps). CPU is master, FPGA is slave.
  FPGA implements a register bank accessible via SPI commands.
- **Parallel bus:** Higher bandwidth. CPU writes to memory-mapped addresses,
  FPGA decodes address and accepts/provides data.
- **AXI (on SoC+FPGA platforms like Zynq):** ARM AXI bus connects the CPU's
  memory system to FPGA fabric. The FPGA can be a memory-mapped peripheral
  or a DMA master. Bandwidth: Gbps.
- **PCIe:** Highest bandwidth for discrete FPGA cards. Complex to implement.
- **Shared memory:** Both CPU and FPGA access the same DRAM. Cache coherency
  becomes a concern. DMA transfers are the common pattern.

### Synchronization
The CPU and FPGA run on different clocks. Data crossing clock domains must be
synchronized to avoid metastability.

For single bits: two-stage flip-flop synchronizer.
```verilog
reg sync_0, sync_1;
always @(posedge fpga_clk) begin
    sync_0 <= cpu_signal;  /* First stage: may go metastable */
    sync_1 <= sync_0;      /* Second stage: resolved         */
end
/* Use sync_1, never sync_0 */
```

For multi-bit data: use a FIFO with independent read/write clocks (async FIFO).
Gray-coded pointers cross the clock domain safely (only one bit changes at a time).

For handshaking: request/acknowledge protocol with synchronized flags.

## Custom Co-Processor Design

Design a co-processor that accelerates a specific operation. Example: a hardware
CRC-32 calculator that processes data at one byte per clock cycle.

```verilog
module crc32_byte(
    input  wire        clk,
    input  wire        rst,
    input  wire        valid,    /* Input byte is valid    */
    input  wire [7:0]  data,
    output reg  [31:0] crc
);
    integer i;
    reg [31:0] crc_next;

    always @(*) begin
        crc_next = crc;
        for (i = 0; i < 8; i = i + 1) begin
            if ((crc_next[0] ^ data[i]) == 1'b1)
                crc_next = {1'b0, crc_next[31:1]} ^ 32'hEDB88320;
            else
                crc_next = {1'b0, crc_next[31:1]};
        end
    end

    always @(posedge clk) begin
        if (rst)
            crc <= 32'hFFFFFFFF;
        else if (valid)
            crc <= crc_next;
    end
endmodule
```

This computes CRC-32 of one byte per clock cycle -- all 8 bit iterations unroll
into combinational logic. At 100MHz, that's 100 MB/s CRC throughput with one instance.
Instantiate 4 in parallel with striped input: 400 MB/s.

Interface it to the CPU: map control/status/data registers to SPI or a memory bus.
CPU writes data bytes, FPGA computes CRC, CPU reads result. DMA for bulk transfers.

Design process:
1. Define the operation mathematically. Know the algorithm cold.
2. Identify parallelism. What can run simultaneously?
3. Design the datapath. Registers, combinational logic, pipeline stages.
4. Design the control. FSM (finite state machine) that sequences operations.
5. Define the interface. Register map, handshaking, clock domain crossing.
6. Simulate. testbench with known input/output vectors.
7. Synthesize. Check resource utilization and timing. Meet clock frequency target?
8. Test on hardware. Compare against software reference implementation.
