# RTOS (Real-Time Operating Systems)

## Purpose

A bare-metal system runs one main loop. When you need to service a UART, sample an ADC,
run a control algorithm, and update a display -- all with different timing requirements --
the main loop becomes a tangled mess of state machines and flags.

An RTOS provides: tasks (threads), scheduling, synchronization primitives, and timing
services. Each job gets its own task with its own stack and priority.
The RTOS decides who runs when.

Common RTOS: FreeRTOS (dominant in MCU space, open source), Zephyr (Linux Foundation,
growing fast), ThreadX (Microsoft, now Azure RTOS), VxWorks (Wind River, aerospace/defense),
QNX (BlackBerry, automotive/medical), RTEMS (space/aerospace).

## Common Considerations

**Memory footprint.** FreeRTOS kernel: ~5-10KB flash, ~1KB RAM minimum.
Each task needs its own stack: 256 bytes to 4KB+ depending on nesting depth and
local variables. On a 32KB RAM MCU, you're counting bytes.

**Determinism.** The kernel itself must have bounded worst-case execution time.
Interrupt latency, context switch time, and kernel service call time must be
documented with worst-case numbers, not averages.

**Priority inversion.** Task A (low priority) holds a mutex. Task C (high priority)
needs it. Task C blocks. Task B (medium priority) runs instead of A, indirectly
blocking C. Solution: priority inheritance (A temporarily gets C's priority while
holding the mutex). This bug crashed the Mars Pathfinder.

**Stack overflow.** No MMU means no guard pages. Stack overflow silently corrupts
adjacent memory. FreeRTOS provides stack overflow detection hooks (checks stack
watermark on context switch). Always enable this during development.

## Time Sharing vs Event Driven

### Time Sharing (Preemptive)
Tasks run for a time slice (tick), then the scheduler preempts and picks the next
ready task. Round-robin among equal priorities. Higher priority always preempts lower.
The tick interrupt fires periodically (1-10ms typical), triggering the scheduler.

Good for: systems where multiple tasks need fair CPU time and responsiveness matters.
Overhead: tick interrupt every 1ms is 1000 context switches per second minimum.

### Event Driven (Tickless)
No periodic tick. Tasks run to completion or block on an event (semaphore, queue, timer).
The scheduler runs only when an event wakes a task. CPU sleeps between events.

Good for: battery-powered devices where the CPU must sleep most of the time.
FreeRTOS supports tickless idle: reprograms a timer to wake at the next scheduled
event, then enters low-power sleep mode.

Many systems use both: preemptive scheduling with tickless idle. Tasks can be
preempted when running, but the tick only fires when tasks are actually ready.

## Hard vs Soft Deadlines

**Hard real-time:** Missing the deadline is system failure. Airbag deployment,
anti-lock braking, pacemaker pacing, flight control surface actuation.
The system must *guarantee* worst-case response time through analysis.
WCET (Worst-Case Execution Time) analysis of every code path.

**Soft real-time:** Missing the deadline degrades quality but isn't catastrophic.
Video frame dropped: visible glitch. Audio buffer underrun: audible pop.
Statistical guarantees (99.9% of deadlines met) are usually sufficient.

**Firm real-time:** Late results have no value but don't cause failure.
Sensor reading that arrives after the control loop tick is discarded.

The distinction determines your RTOS choice and your verification effort.
Hard real-time: formal analysis, certified RTOS (DO-178C for aviation).
Soft real-time: test thoroughly, profile, add margins.

## Scheduling Algorithms

### Earliest Deadline First (EDF)
Dynamic priority. The task with the nearest deadline gets highest priority.
Priorities change at runtime as deadlines approach.

Optimal for single-processor: if any algorithm can schedule a task set without
missing deadlines, EDF can too. Utilization bound: 100% (theoretical maximum).

Downside: harder to implement, harder to analyze. Under overload, behavior is
unpredictable -- any task might miss its deadline.

### Rate Monotonic Scheduling (RMS)
Static priority. Highest priority goes to the task with the shortest period.
A 10ms task has higher priority than a 50ms task. Priorities fixed at design time.

Utilization bound: n * (2^(1/n) - 1). For large n, converges to ~69.3%.
If total utilization < 69.3%, RMS guarantees all deadlines are met.
Higher utilization is possible with harmonic periods (periods are multiples of each other).

Simpler to implement and analyze than EDF. Most RTOS use fixed-priority preemptive
scheduling which supports RMS directly.

## Context Switching

When the scheduler decides to run a different task, it must:
1. Save the current task's CPU state (registers, stack pointer, status register).
2. Save the stack pointer in the task's control block (TCB).
3. Select the next task (traverse the ready list by priority).
4. Load the new task's stack pointer from its TCB.
5. Restore the new task's CPU state from its stack.
6. Return from the scheduler -- execution continues in the new task.

On ARM Cortex-M, the PendSV exception handles context switches at the lowest
exception priority, ensuring it runs after all other interrupts:

```
/* Simplified PendSV handler (ARM Cortex-M) */
PendSV_Handler:
    MRS    R0, PSP           /* Get current task's stack pointer       */
    STMDB  R0!, {R4-R11}     /* Push R4-R11 (R0-R3 auto-saved by HW)  */
    STR    R0, [current_tcb] /* Save SP in current task's TCB          */

    BL     scheduler         /* Pick next task, update current_tcb     */

    LDR    R0, [current_tcb] /* Load new task's SP from TCB            */
    LDMIA  R0!, {R4-R11}     /* Pop R4-R11                             */
    MSR    PSP, R0           /* Set new stack pointer                  */
    BX     LR                /* Return: HW restores R0-R3, PC, xPSR   */
```

Context switch time on Cortex-M4 at 72MHz: ~2-5 microseconds.
This is your scheduling overhead. Too many task switches waste CPU time.

## Message Queues and Messaging

Tasks communicate through kernel objects, not shared globals (which need careful locking).

**Message queues:** FIFO buffer managed by the kernel. Producer task writes messages,
consumer task reads them. Blocking: if the queue is full, the producer blocks
(or returns error). If empty, the consumer blocks until data arrives.

```c
/* FreeRTOS example */
QueueHandle_t q = xQueueCreate(10, sizeof(sensor_data_t));

/* Producer task */
void sensor_task(void *arg) {
    sensor_data_t data;
    for (;;) {
        data.temperature = read_adc(TEMP_CHANNEL);
        data.timestamp   = xTaskGetTickCount();
        xQueueSend(q, &data, portMAX_DELAY); /* Block if full */
    }
}

/* Consumer task */
void process_task(void *arg) {
    sensor_data_t data;
    for (;;) {
        xQueueReceive(q, &data, portMAX_DELAY); /* Block if empty */
        run_control_algorithm(&data);
    }
}
```

**Semaphores:** Binary (mutex alternative) or counting (resource pool). Binary semaphore:
signal from ISR to task. ISR gives the semaphore, task takes it.
Do not call blocking functions from ISRs -- use the `FromISR` variants in FreeRTOS.

**Event groups / flags:** Bitmask of events. A task can wait for any combination
(OR) or all (AND) of a set of flags. Lightweight notification mechanism.

**Direct task notifications:** FreeRTOS-specific. Each task has a built-in 32-bit
notification value. Lighter than semaphores/queues. Use for simple signaling
where you don't need data transfer, just a wake-up.

Design rule: minimize shared state. If two tasks need the same data, one task owns
it and the other requests it via a queue. This eliminates most synchronization bugs.
