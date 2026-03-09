# Digital Logic and PCB Design

## Digital Logic Fundamentals

### Combinational Logic
Output depends only on current inputs. No memory. No state. A pure function.
Given the same inputs, always produces the same output.

### Logic Gates
The atoms of digital hardware. Everything else is built from these.

```
AND:  Y = A & B      -- both inputs high -> output high
OR:   Y = A | B      -- either input high -> output high
NOT:  Y = ~A         -- inverts
NAND: Y = ~(A & B)   -- universal gate: can build anything from NANDs alone
NOR:  Y = ~(A | B)   -- also universal
XOR:  Y = A ^ B      -- different inputs -> high. Same inputs -> low.
```

NAND is universal because: NOT(A) = NAND(A,A). AND(A,B) = NOT(NAND(A,B)).
OR(A,B) = NAND(NOT(A), NOT(B)). Every other gate derives from NAND.
Real chips are built primarily from NAND and NOR gates in CMOS.

In CMOS: a NAND gate uses 2 PMOS (parallel) + 2 NMOS (series).
Fewer transistors than AND (which is NAND + NOT = 6 transistors vs 4).
This is why NAND-based logic is preferred in silicon.

### Multiplexers
Select one of N inputs based on select lines. A 2:1 mux: Y = (S==0) ? A : B.
An 8:1 mux needs 3 select lines. Muxes implement any boolean function --
use the select lines as function inputs, hardwire the data inputs to the truth table.

### Flip-Flops
Edge-triggered storage. A D flip-flop captures input D on the rising edge of CLK
and holds it at output Q until the next rising edge. This is the basis of all
sequential logic. Registers, counters, state machines -- all built from flip-flops.

One bit of memory. Timing constraints: setup time (D stable before CLK edge),
hold time (D stable after CLK edge). Violate these and the flip-flop enters
metastability -- output oscillates unpredictably. This kills systems.

### Latches
Level-sensitive storage. While enable is high, output follows input (transparent).
When enable goes low, output holds the last value. Simpler than flip-flops but
harder to design with -- timing analysis is more complex. Avoid in synchronous design.

### Registers
A group of flip-flops sharing a clock. An 8-bit register: 8 D flip-flops,
all clocked together. Load 8 bits simultaneously on the clock edge.
Shift registers: flip-flops chained, data shifts one position per clock.
Used for serial-to-parallel and parallel-to-serial conversion.

### ALU (Arithmetic Logic Unit)
Combinational logic that performs arithmetic (add, subtract) and logic (AND, OR, XOR)
operations. Select lines choose the operation. Inputs: two N-bit operands.
Output: N-bit result + carry + zero + overflow flags.

A simple ALU: mux between an adder, AND gate array, OR gate array, XOR gate array.
The operation select lines control the mux. This is the core computation engine in
every CPU. Every instruction ultimately drives the ALU select lines and routes
data from registers through the ALU and back.

### Stateful Memory (SRAM)
Six transistors per bit cell (6T SRAM). Two cross-coupled inverters form a bistable
latch. Two access transistors connect to bit lines. Word line enables read/write.
No refresh needed (unlike DRAM). Faster but larger per bit.

This is what's inside the cache on your CPU and the RAM in your MCU.

## Analog Fundamentals

### Current/Voltage Analysis
Ohm's law: V = IR. Kirchhoff's voltage law (KVL): sum of voltages around a loop = 0.
Kirchhoff's current law (KCL): sum of currents at a node = 0.

Practical: measuring voltage across a shunt resistor gives you current (power analysis).
Voltage dividers set bias points. RC time constants (tau = RC) determine filter
cutoffs and debounce timing.

### Thevenin/Norton Equivalents
Any linear circuit with two terminals can be reduced to:
- Thevenin: voltage source (Vth) in series with resistance (Rth).
- Norton: current source (In) in parallel with resistance (Rn).
Vth = open-circuit voltage. Rth = Rn = impedance with sources zeroed. In = Vth/Rth.

Practical use: simplify complex circuits for analysis. Determine loading effects --
what happens when you connect your logic analyzer to a signal? Its input impedance
forms a voltage divider with Rth. If Rth is high and your probe impedance is low,
you'll load the circuit and distort the signal.

### BJT and MOSFET Basics
**BJT:** Current-controlled current amplifier. Small base current controls large
collector current. Ic = beta * Ib. Saturation mode: both junctions forward biased,
acts as a switch (Vce_sat ~ 0.2V). Common in level shifting and driving loads.

**MOSFET:** Voltage-controlled switch. Gate voltage controls drain-source channel.
NMOS: Vgs > Vth turns on. PMOS: Vgs < Vth (negative) turns on. Near-zero gate current.
CMOS logic pairs NMOS + PMOS: one is on, the other is off. No static current
(except leakage). This is why CMOS dominates digital logic.

For embedded RE: knowing BJT/MOSFET behavior helps you understand level shifters,
power switching circuits, and protection circuits on the target board.

## PCB Design Principles

### Component Layout
Place the MCU centrally. Decoupling capacitors (100nF ceramic) as close to power
pins as physically possible -- within 2mm. One per power pin pair. These absorb
transient current demands that the power supply can't respond to fast enough.

Crystal/oscillator close to MCU clock pins. Keep traces short to minimize parasitic
capacitance and EMI pickup. High-speed signals (USB, Ethernet, SDRAM) close to the MCU.

### Traces and Vias
Trace width determines current capacity. 10mil trace on 1oz copper: ~0.5A.
Use wider traces for power. Controlled impedance for high-speed signals (50 ohm
single-ended, 90-100 ohm differential for USB/Ethernet).

Vias connect layers. Through-hole vias go all the way through. Blind/buried vias
connect specific layer pairs. Via inductance matters at high frequencies --
multiple vias in parallel reduce inductance for power connections.

### Power and Ground Planes
Dedicate entire PCB layers to ground and power. A solid ground plane provides:
low-impedance return path, EMI shielding, heat spreading, consistent impedance for signals.
Never cut the ground plane. Route signals around obstacles, not the ground plane around signals.

### Voltage Separation
3.3V logic and 1.8V core on separate power planes. Level shifters between voltage
domains. Separate analog and digital power -- analog circuits are sensitive to digital
switching noise. Ferrite beads between analog and digital power rails.

### Analog/Digital Separation
Split the ground plane into analog and digital regions, connected at a single point
near the ADC. Route analog signals away from digital signals, especially clocks.
Guard rings around sensitive analog traces.

## PCB Analysis for RE

### MCU/FPGA Pin Mapping
Trace every pin from the main IC to its destination. The datasheet tells you
what each pin *can* do (alternate functions). The PCB traces tell you what each
pin *actually* does on this board.

Technique: continuity tester (multimeter) between MCU pin pad and component pads.
Or visual trace following under magnification. For BGA: X-ray imaging to see
routing under the package.

### Identifying Debug Interfaces
Look for: unpopulated headers (row of holes), test points (small circular pads),
pads labeled TP1-TPn, silk-screen labels (JTAG, SWD, DBG, UART, TX, RX).
Standard JTAG header: 2x5 or 2x10 pin, 2.54mm or 1.27mm pitch.
SWD: 2 signals + GND + VCC. Sometimes just exposed pads, not headers.

### Component Identification
IC markings: manufacturer logo + part number + date code + lot number.
Passives: resistors (3-digit code: 103 = 10K ohm), capacitors (markings vary).
Packages: SOT-23 (3-pin transistor/regulator), SOIC-8 (flash/EEPROM), QFP, BGA.
Decoupling capacitors: 0402 or 0603 ceramics near IC power pins. Bulk capacitors:
electrolytic or tantalum near power input.

When markings are sanded off: measure the IC's connections (power, ground, signal
count), probe for JTAG/SWD response, check die size under X-ray, decap and
photograph the die for visual identification.
