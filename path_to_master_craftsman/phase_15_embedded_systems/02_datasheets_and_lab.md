# Datasheets and Lab Equipment

## Datasheets

### What They Are
A datasheet is the contract between the silicon manufacturer and you. It defines every
register, every timing requirement, every electrical characteristic. Not a tutorial --
a specification. 500-3000 pages for a complex SoC.

Key sections you'll live in:
- **Pin descriptions.** What each pin does, alternate functions.
- **Memory map.** Where every peripheral lives in address space.
- **Register definitions.** Bit fields, reset values, read/write permissions.
- **Electrical characteristics.** Voltage levels, current limits, timing.
- **Peripheral descriptions.** How each block (UART, SPI, DMA) works.

### Why They Matter
Without the datasheet, you're guessing. You can't configure a PLL without knowing
the multiplier/divider register fields. You can't debug a UART without knowing the
baud rate divisor formula. You can't RE firmware without knowing what address 0x40011000 maps to.

For RE work, the datasheet is your Rosetta Stone. Firmware writes 0x03 to offset 0x00
of a peripheral base? The datasheet tells you that's enabling TX and RX on USART_CR1.

### Where to Find Them
- Manufacturer websites: st.com, ti.com, nxp.com, microchip.com, infineon.com
- Search "[part number] datasheet" -- the exact marking on the IC.
- For Chinese parts: lcsc.com, szlcsc.com often have datasheets Western sites lack.
- Reference manuals vs datasheets: STM32 has both. The "reference manual" (RM) has
  peripheral register details. The "datasheet" has pinout and electrical specs. Get both.
- Errata sheets: manufacturer-published lists of silicon bugs. Always check these.

When the part marking is obscured or custom: decap the chip, photograph the die,
match die markings to known designs. Or just try JTAG/SWD and see what responds.

## Lab Equipment

### Oscilloscope
Measures voltage over time. Essential for debugging timing, signal integrity, power analysis.

**What to look for:** 100MHz+ bandwidth, 1GSa/s+ sample rate, 2-4 channels.
Rigol DS1054Z is the entry point (~$400, hackable to 100MHz). Siglent SDS1104X-E is solid.
Keysight/Tektronix for professional work.

**Practical use in embedded RE:**
- Verify clock frequencies. Probe the crystal, confirm it matches expectations.
- Debug communication. UART at wrong baud rate? See the bit timing on the scope.
- Trigger on events. Set trigger on CS line going low, capture the SPI transaction.
- Power analysis. Measure current draw over time to identify boot stages.
  Insert a small shunt resistor (1-10 ohm) in the power line, measure voltage across it.
- Glitching. Inject voltage glitches during boot to bypass secure boot checks.
  Need precise trigger timing -- the scope provides it.

**Key skill:** Setting triggers correctly. Edge trigger on a digital signal,
pulse width trigger to catch anomalies, protocol decode for serial data.

### Logic Analyzer
Captures digital signals across many channels simultaneously. Where a scope shows
analog waveforms on 2-4 channels, a logic analyzer shows digital states on 8-32+ channels.

**What to get:** Saleae Logic Pro 8/16 for professional work. DSLogic for budget.
Software matters as much as hardware -- Saleae's protocol decoders are excellent.
PulseView (open source, sigrok) works with many cheap analyzers.

**Practical use:**
- Decode SPI/I2C/UART traffic between ICs without software access.
- Capture entire boot sequences -- what talks to what, in what order.
- Debug firmware by toggling GPIO pins at key points (poor man's trace).
- Reverse engineer proprietary protocols between ICs.

Clip leads onto the target traces. Set sample rate to at least 4x the signal frequency.
Capture. Decode. For SPI flash reads during boot: this gives you the firmware without
even removing the chip.

### Soldering Iron
You will solder. Headers onto JTAG pads. Wires onto test points. Bodge wires for rerouting.
Chips off boards for reading. Chips back on after modification.

**What to get:** Hakko FX-888D or Pinecil (portable, USB-C powered) for through-hole
and basic SMD. Hot air rework station (Quick 861DW or similar) for removing/replacing
SMD ICs. Solder paste + stencil + hot plate for BGA rework.

**Essential supplies:**
- Flux. Kester 951 or similar no-clean. Makes everything flow.
- Solder wick and solder sucker for desoldering.
- Fine tips (conical and chisel) for different work.
- PCB holder/third hand. You need both hands free.
- Magnification. Stereo microscope or digital microscope for fine-pitch work.
- ESD protection. Wrist strap, grounded mat. Static kills chips.

**Key skills:**
- Drag soldering fine-pitch QFP (0.5mm pitch). Flux heavily, drag a loaded iron across pins.
- Reflowing BGA with hot air. Even heat, correct temperature profile.
- Soldering wires to 0402 pads for signal tapping. Steady hands or microscope.
- Reading schematics to know what connects where before you probe.
