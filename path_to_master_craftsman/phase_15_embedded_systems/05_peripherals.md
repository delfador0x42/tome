# Peripherals

## Core Peripheral Types

Every MCU peripheral is a block of hardware controlled through memory-mapped registers.
The CPU writes to an address, that address maps to a register in the peripheral block,
and the hardware responds. No magic. Just bits in registers controlling transistors.

### I/O Ports (GPIO)
Digital pins. Each port controls 8-32 pins. Registers per port:
- **Direction register** (DDR/MODER): input or output per pin.
- **Output register** (PORT/ODR): set pin high or low.
- **Input register** (PIN/IDR): read current pin state.
- **Alternate function**: multiplex pins between GPIO and peripherals (UART TX, SPI MOSI).
- **Pull-up/pull-down**: internal resistors to bias floating inputs.
- **Drive strength/slew rate**: how fast and hard the pin switches.

### Timers/Counters
A register that increments on each clock tick (or external event). When it hits a
compare value, it triggers an action (interrupt, output toggle, DMA request).

Uses: PWM generation, input capture (measure pulse width), event counting,
periodic interrupts (system tick), watchdog (reset if firmware hangs).

Key registers: counter (CNT), prescaler (PSC), auto-reload (ARR), capture/compare (CCR).
Timer frequency = clock / (PSC + 1). Overflow period = (ARR + 1) / timer_freq.

### Interrupt Controller (NVIC on ARM)
Prioritizes and dispatches hardware interrupts. When a peripheral (UART, timer, GPIO)
signals an event, the NVIC decides whether to preempt the current code.

ARM Cortex-M NVIC: up to 240 interrupt sources, 8-bit priority (often only top 3-4 bits used).
Registers: ISER (enable), ICER (disable), ISPR (set pending), ICPR (clear pending),
IPR (priority). Vector table in memory starting at address 0x00000000
(or relocated via VTOR register).

### ADC (Analog-to-Digital Converter)
Converts analog voltage to a digital value. 10-16 bit resolution typical.
Successive approximation register (SAR) is the most common architecture.
Sample rate: 100Ksps to 5Msps. Conversion time depends on resolution and clock.

Key registers: control (start conversion, continuous/single mode), channel select,
data register (conversion result), calibration.

Formula: digital_value = (Vin / Vref) * (2^resolution - 1).
12-bit ADC with 3.3V reference: 1.65V reads as 2048.

### DAC (Digital-to-Analog Converter)
The reverse. Writes a digital value, outputs a voltage.
Typical: 8-12 bit, one or two channels. Used for audio, control signals, waveform generation.
Output = (digital_value / (2^resolution - 1)) * Vref.

### GPIO as Bit-Banged Interface
When you don't have a dedicated peripheral, you can implement protocols in software
by toggling GPIO pins. Slow but flexible. Bit-banged I2C, SPI, UART are common
on parts with limited peripherals. Timing is critical -- use cycle-counted loops
or timer interrupts.

## Direct Register Interface (No HAL)

Hardware Abstraction Layers (HAL) hide register details behind function calls.
For RE and low-level work, you need to talk directly to registers.

On ARM Cortex-M (STM32F4 example), peripheral registers are memory-mapped:

```c
/* Define register addresses from the datasheet memory map */
#define GPIOA_BASE   0x40020000
#define GPIOA_MODER  (*(volatile uint32_t *)(GPIOA_BASE + 0x00))
#define GPIOA_ODR    (*(volatile uint32_t *)(GPIOA_BASE + 0x14))
#define GPIOA_IDR    (*(volatile uint32_t *)(GPIOA_BASE + 0x10))

#define RCC_BASE     0x40023800
#define RCC_AHB1ENR  (*(volatile uint32_t *)(RCC_BASE + 0x30))

void gpio_init(void) {
    RCC_AHB1ENR |= (1 << 0);          /* Enable GPIOA clock                */
    GPIOA_MODER &= ~(3 << (5 * 2));   /* Clear mode bits for pin 5         */
    GPIOA_MODER |=  (1 << (5 * 2));   /* Set pin 5 as output (mode = 01)   */
}

void led_on(void)  { GPIOA_ODR |=  (1 << 5); }
void led_off(void) { GPIOA_ODR &= ~(1 << 5); }

/* Configure USART2: 115200 baud, 8N1 */
#define USART2_BASE  0x40004400
#define USART2_SR    (*(volatile uint32_t *)(USART2_BASE + 0x00))
#define USART2_DR    (*(volatile uint32_t *)(USART2_BASE + 0x04))
#define USART2_BRR   (*(volatile uint32_t *)(USART2_BASE + 0x08))
#define USART2_CR1   (*(volatile uint32_t *)(USART2_BASE + 0x0C))

void uart_init(uint32_t pclk, uint32_t baud) {
    /* Baud rate: USARTDIV = fck / (16 * baud) */
    /* For 16MHz pclk, 115200 baud: USARTDIV = 8.6875 */
    /* BRR = mantissa << 4 | fraction                   */
    /* mantissa = 8, fraction = 0.6875 * 16 = 11 = 0xB  */
    USART2_BRR = (pclk + baud / 2) / baud;
    USART2_CR1 = (1 << 13) | (1 << 3) | (1 << 2); /* UE | TE | RE */
}

void uart_putc(char c) {
    while (!(USART2_SR & (1 << 7))); /* Wait for TXE */
    USART2_DR = c;
}
```

The `volatile` keyword is non-negotiable. Without it, the compiler may optimize away
register reads/writes, cache values in CPU registers, or reorder accesses.
Every hardware register access must be `volatile`.

## Identifying Peripheral Usage in Firmware

When RE'ing a binary, you need to map register accesses to peripheral functions.

1. **Find the base addresses.** Look for loads of constants in the 0x40000000-0x50000000
   range (ARM peripheral bus). Cross-reference with the datasheet memory map.

2. **Identify the peripheral.** 0x40020000 = GPIOA. 0x40004400 = USART2.
   The datasheet's memory map table is your decoder ring.

3. **Decode register offsets.** Function writes to base + 0x0C? That's the control register.
   Check what each bit field does. A write of 0x200C to USART_CR1 enables UART with
   TX/RX and sets word length.

4. **Trace initialization sequences.** Firmware typically configures clocks first
   (RCC registers), then pin muxing (GPIO MODER/AFR), then peripheral-specific registers.
   This sequence tells you exactly what peripherals are used and how they're configured.

5. **Find interrupt handlers.** The vector table maps interrupt numbers to handler addresses.
   Interrupt number 53 on STM32F4 = USART2 global interrupt. The handler at that vector
   offset processes UART receive/transmit events.

6. **DMA usage.** Look for writes to DMA controller registers (stream configuration,
   memory/peripheral addresses, transfer counts). DMA transfers between peripherals
   and memory without CPU intervention -- common for high-speed ADC, UART, SPI.
