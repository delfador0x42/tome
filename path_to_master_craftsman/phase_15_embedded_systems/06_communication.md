# Communication Protocols

## Protocol Deep Dives

### CAN (Controller Area Network)
Designed by Bosch for automotive. Multi-master bus. Differential signaling on two wires
(CAN_H, CAN_L). Dominant (logical 0) wins arbitration -- lower ID = higher priority.

Frame structure:
```
SOF(1) | ID(11) | RTR(1) | IDE(1) | r0(1) | DLC(4) | Data(0-64) | CRC(15) | ACK(2) | EOF(7)
```

Standard CAN: 11-bit ID, up to 1 Mbit/s, 8-byte payload.
CAN FD: 29-bit ID, up to 8 Mbit/s data phase, 64-byte payload.

No addressing. Every node sees every frame. Nodes filter by ID.
Error handling is aggressive: bit stuffing, CRC, ACK checking, error frames.
A node that detects errors transitions through error states (active, passive, bus-off).

RE relevance: automotive ECUs, industrial controllers, medical devices.
Tools: USBtin, CANtact, PCAN-USB, SocketCAN on Linux (`candump`, `cansend`, `cangen`).

```bash
# Linux SocketCAN: dump all traffic
ip link set can0 type can bitrate 500000
ip link set can0 up
candump can0           # see all frames
cansend can0 7DF#0201050000000000  # OBD-II request: engine RPM
```

### USB 1.0/1.1
Host-controlled bus. All communication is initiated by the host via polling.
Speeds: Low (1.5 Mbit/s), Full (12 Mbit/s).

Layers: physical (differential D+/D-) -> packet (SYNC, PID, data, CRC) ->
transaction (token + data + handshake) -> transfer (control/bulk/interrupt/isochronous).

Enumeration: device connects -> host resets bus -> host sends GET_DESCRIPTOR on
address 0 -> device responds with device descriptor -> host assigns address ->
host reads configuration/interface/endpoint descriptors -> host loads driver.

Descriptor hierarchy: Device -> Configuration -> Interface -> Endpoint.
Vendor ID (VID) and Product ID (PID) identify the device. Class codes
tell the host what driver to use (HID = 0x03, Mass Storage = 0x08, CDC = 0x0A).

RE perspective: USB sniffing with Wireshark + USBPcap (Windows) or usbmon (Linux).
Custom USB devices: implement descriptors + endpoint handlers on an MCU.
USB fuzzing: send malformed descriptors to discover bugs in host drivers.

### Modbus
Industrial protocol. Simple, old, widespread. Two variants:

Modbus RTU: binary framing over RS-485 serial. Frame: address(1) + function(1) +
data(N) + CRC16(2). Master-slave. Master polls slaves by address (1-247).
Common functions: 0x03 (read holding registers), 0x06 (write single register),
0x10 (write multiple registers).

Modbus TCP: same application layer, wrapped in TCP/IP. Port 502.
MBAP header replaces address/CRC: transaction ID(2) + protocol(2) + length(2) + unit(1).

Completely unencrypted, no authentication. Write to register 0x0000 on unit 1?
If you can reach the network, you can. This is why industrial control system
(ICS/SCADA) security is a field unto itself.

## Determining Data Between ICs

When two ICs communicate on a PCB and you need to know what they're saying:

1. **Identify the bus.** Trace the PCB tracks between ICs. Count the wires.
   Two wires (SDA/SCL) = I2C. Four wires (MOSI/MISO/CLK/CS) = SPI.
   Two wires (TX/RX) = UART. Two wires (CAN_H/CAN_L) = CAN.

2. **Check the datasheets.** Both ICs' datasheets describe their interfaces and protocols.
   A sensor IC's datasheet documents its register map and command set.

3. **Probe and capture.** Logic analyzer on the bus lines. Decode the protocol.
   You'll see: which device is master, what addresses/registers are accessed,
   what data is transferred, the timing of transactions.

4. **Correlate with firmware.** The captured data should match what you see in
   disassembled firmware. This validates both your RE and your capture.

## JTAG TAP Controller

JTAG (IEEE 1149.1) uses a state machine called the TAP (Test Access Port) controller.
Driven by TMS (Test Mode Select) with TCK (Test Clock).

16 states, navigated by TMS values on TCK rising edges:
```
Test-Logic-Reset -> Run-Test/Idle -> Select-DR-Scan -> Capture-DR -> Shift-DR ->
Exit1-DR -> Pause-DR -> Exit2-DR -> Update-DR -> (back to Run-Test/Idle or Select-DR)

Same structure for IR (Instruction Register):
Select-IR-Scan -> Capture-IR -> Shift-IR -> Exit1-IR -> ...
```

To read a register: navigate to Shift-DR, clock data in/out on TDI/TDO, navigate to
Update-DR. Instructions (loaded via IR) determine what data register is selected:
BYPASS (all 1s), IDCODE (device identification), EXTEST (boundary scan), DEBUG (vendor).

ARM Debug Port: JTAG-DP or SWD-DP (Serial Wire Debug, 2 wires instead of 4).
Sends requests to the Debug Access Port (DAP) which accesses the CPU's debug registers.
From there: halt, step, read/write registers and memory, set breakpoints.

## JTAGulator

Hardware tool (Parallax) for finding JTAG pinouts on unknown targets.
Problem: you found unpopulated header holes but don't know which pin is TDI, TDO, TMS, TCK.

JTAGulator: connect all candidate pins. It tries every permutation,
sends JTAG sequences, looks for valid IDCODE responses. When it finds a
valid combination, it reports the pinout.

Also finds UART: tries every pair of pins at various baud rates, looks for
printable ASCII data. Invaluable for initial hardware reconnaissance.

Alternatives: Arduino-based JTAG scanners, or manually probing with a logic analyzer
while the device boots (TMS/TCK will show activity if JTAG is in use).

## Timing Diagrams

Timing diagrams are the ground truth for digital communication. They show the exact
relationship between signals over time. Every protocol datasheet includes them.

Reading them:
- Horizontal axis: time. Vertical axis: signal level (high/low).
- Clock edges: rising (low-to-high) and falling (high-to-low). Data is sampled
  on one edge, changes on the other.
- Setup time (tsu): data must be stable before the clock edge.
- Hold time (th): data must remain stable after the clock edge.
- Propagation delay: time from input change to output change.

SPI mode is defined by timing: CPOL (clock polarity at idle) and CPHA (clock phase
for data sampling). Mode 0 (CPOL=0, CPHA=0): sample on rising edge, idle low.
Mode 3 (CPOL=1, CPHA=1): sample on rising edge, idle high. Getting this wrong
means you read garbage. The slave's datasheet specifies the required mode.

## Sniffing and Parsing Bus Traffic

### I2C Sniffing
Two wires to tap: SDA and SCL. Connect logic analyzer. Protocol decode shows:
START condition (SDA falls while SCL is high), 7-bit address + R/W bit,
ACK/NACK, data bytes, STOP condition (SDA rises while SCL is high).

```
START | ADDR(7):0x50 | W | ACK | REG(8):0x00 | ACK | START |
ADDR(7):0x50 | R | ACK | DATA:0x48 | ACK | DATA:0x65 | NACK | STOP
```
This reads two bytes from register 0x00 of device 0x50 (an EEPROM).
The data 0x48 0x65 is "He" in ASCII.

### SPI Sniffing
Tap MOSI, MISO, SCLK, CS. CS going low starts a transaction. Data on MOSI goes
master-to-slave, MISO simultaneously goes slave-to-master. Full duplex.

SPI flash read command (common W25Q):
```
CS low -> MOSI: 0x03 (read cmd) | ADDR[23:16] | ADDR[15:8] | ADDR[7:0] ->
MISO: data bytes stream continuously until CS high
```
Capturing this during boot gives you the firmware without desoldering anything.

### UART Sniffing
Single wire per direction (TX, RX). Asynchronous -- no clock. Both sides must agree
on baud rate, data bits, parity, stop bits. Common: 115200, 8N1.

Tap the TX pin from the device. Logic analyzer decodes the bit stream.
Start bit (low), 8 data bits (LSB first), stop bit (high).

If you see garbled output, try different baud rates: 9600, 19200, 38400, 57600, 115200,
230400, 460800, 921600. An oscilloscope can measure the shortest pulse width
to determine the baud rate: baud = 1 / pulse_width.
