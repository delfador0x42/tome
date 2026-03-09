# State Machines

## What a State Machine Is

A finite state machine (FSM) is a model of computation with a finite number of states, transitions between those states triggered by inputs, and outputs produced during transitions. At any moment, the machine is in exactly one state. An input arrives, the machine transitions to a new state (or stays), and optionally produces output.

This is not an academic abstraction. Every protocol you will ever parse, every command handler you will ever write, every lexer and every packet processor --- these are state machines. If you do not design them explicitly, you build them accidentally (and badly) with tangled if/else chains.

## Designing States

A state represents a **mode of operation** --- what the system is doing right now and what inputs it expects. Each state should answer: "what am I waiting for?"

Example: a line-based text protocol (like SMTP or HTTP).

```
States:
  IDLE        -- waiting for connection
  CONNECTED   -- connection established, waiting for command
  READING_HDR -- reading header lines
  READING_BODY-- reading message body
  DONE        -- message complete
  ERROR       -- unrecoverable error
```

Good state design follows from asking: what are the distinct situations where the system behaves differently? If two situations handle inputs the same way, they are the same state. If they handle inputs differently, they are different states.

## State Transition Criteria

A transition is a triple: (current_state, input, next_state). The transition fires when the machine is in `current_state` and receives `input`.

```
(IDLE,         connection_accepted, CONNECTED)
(CONNECTED,    valid_command,       READING_HDR)
(CONNECTED,    "QUIT",             DONE)
(READING_HDR,  header_line,         READING_HDR)
(READING_HDR,  blank_line,          READING_BODY)
(READING_BODY, data_line,           READING_BODY)
(READING_BODY, end_marker,          DONE)
(*,            invalid_input,       ERROR)
```

## Input and Output During Transitions

Transitions can produce output --- this is a **Mealy machine** (output depends on current state AND input). Alternatively, output can be associated with the state itself --- a **Moore machine** (output depends only on current state).

In practice, Mealy machines are more common because you often need different outputs for different transitions from the same state.

```
(CONNECTED, "HELO name", READING_HDR)  -> output: "250 OK\r\n"
(CONNECTED, "QUIT",      DONE)         -> output: "221 Bye\r\n"
(CONNECTED, garbage,     ERROR)        -> output: "500 Error\r\n"
```

## Initial and Final States

**Initial state:** where the machine starts. There is exactly one. It must be defined explicitly. For a protocol handler, this is typically IDLE or INIT.

**Final states (accepting states):** states where the machine has completed its work. There can be multiple. DONE and ERROR are both final --- but with different meanings. The machine does not process further input once in a final state.

## State Relationships

States can have hierarchical relationships. A group of states might share common transitions (e.g., "any input error in any active state goes to ERROR"). This is how you avoid duplicating error-handling transitions across every state.

In implementation, this often means: check for global transitions first (timeout, disconnect, fatal error), then check state-specific transitions.

## Error Conditions

Every state must handle unexpected input. If you do not explicitly design error transitions, your state machine has undefined behavior for unexpected inputs. This is a security vulnerability in protocol implementations.

Rules:
- Every state must account for every possible input class.
- Unexpected input should transition to an error state or be explicitly ignored.
- The error state should clean up resources and produce a meaningful error message.
- Timeouts are inputs too --- if no input arrives within a deadline, transition.

## Implementation in C

A state machine is a loop with a switch statement. The state is an enum. Transitions are cases.

```c
#include <stdio.h>
#include <string.h>
#include <stdbool.h>

typedef enum {
    STATE_IDLE,
    STATE_CONNECTED,
    STATE_AUTH,
    STATE_READY,
    STATE_DONE,
    STATE_ERROR
} state_t;

typedef enum {
    EVT_CONNECT,
    EVT_AUTH_OK,
    EVT_AUTH_FAIL,
    EVT_COMMAND,
    EVT_QUIT,
    EVT_TIMEOUT,
    EVT_INVALID
} event_t;

typedef struct {
    state_t state;
    int     auth_attempts;
} session_t;

/* Transition function: returns output string, updates session */
const char *session_handle(session_t *s, event_t evt) {
    switch (s->state) {

    case STATE_IDLE:
        if (evt == EVT_CONNECT) {
            s->state = STATE_CONNECTED;
            s->auth_attempts = 0;
            return "220 Ready\r\n";
        }
        return NULL;  /* ignore everything else in IDLE */

    case STATE_CONNECTED:
        if (evt == EVT_AUTH_OK) {
            s->state = STATE_AUTH;
            return "235 Authenticated\r\n";
        }
        if (evt == EVT_AUTH_FAIL) {
            s->auth_attempts++;
            if (s->auth_attempts >= 3) {
                s->state = STATE_ERROR;
                return "421 Too many failures\r\n";
            }
            return "535 Auth failed\r\n";
        }
        if (evt == EVT_QUIT) {
            s->state = STATE_DONE;
            return "221 Bye\r\n";
        }
        if (evt == EVT_TIMEOUT) {
            s->state = STATE_ERROR;
            return "421 Timeout\r\n";
        }
        return "500 Unknown command\r\n";

    case STATE_AUTH:
        if (evt == EVT_COMMAND) {
            s->state = STATE_READY;
            return "250 OK\r\n";
        }
        if (evt == EVT_QUIT) {
            s->state = STATE_DONE;
            return "221 Bye\r\n";
        }
        if (evt == EVT_TIMEOUT) {
            s->state = STATE_ERROR;
            return "421 Timeout\r\n";
        }
        return "503 Bad sequence\r\n";

    case STATE_READY:
        if (evt == EVT_COMMAND) {
            return "250 OK\r\n";  /* stay in READY */
        }
        if (evt == EVT_QUIT) {
            s->state = STATE_DONE;
            return "221 Bye\r\n";
        }
        if (evt == EVT_TIMEOUT) {
            s->state = STATE_ERROR;
            return "421 Timeout\r\n";
        }
        return "500 Unknown\r\n";

    case STATE_DONE:
    case STATE_ERROR:
        return NULL;  /* terminal states, no further processing */
    }
    return NULL;
}

/* Example driver */
int main(void) {
    session_t sess = { .state = STATE_IDLE };

    event_t events[] = {
        EVT_CONNECT, EVT_AUTH_FAIL, EVT_AUTH_OK,
        EVT_COMMAND, EVT_COMMAND, EVT_QUIT
    };
    int n = sizeof(events) / sizeof(events[0]);

    for (int i = 0; i < n; i++) {
        const char *out = session_handle(&sess, events[i]);
        if (out) printf("%s", out);
        if (sess.state == STATE_DONE || sess.state == STATE_ERROR)
            break;
    }
    return 0;
}
```

### Table-Driven Alternative

For complex state machines, encode transitions in a table instead of a switch:

```c
typedef struct {
    state_t current;
    event_t event;
    state_t next;
    const char *output;
} transition_t;

transition_t table[] = {
    { STATE_IDLE,      EVT_CONNECT,   STATE_CONNECTED, "220 Ready\r\n"   },
    { STATE_CONNECTED, EVT_AUTH_OK,   STATE_AUTH,       "235 Auth OK\r\n" },
    { STATE_CONNECTED, EVT_QUIT,     STATE_DONE,       "221 Bye\r\n"     },
    { STATE_AUTH,      EVT_COMMAND,   STATE_READY,      "250 OK\r\n"      },
    { STATE_READY,     EVT_COMMAND,   STATE_READY,      "250 OK\r\n"      },
    { STATE_READY,     EVT_QUIT,     STATE_DONE,       "221 Bye\r\n"     },
};

const char *table_lookup(session_t *s, event_t evt) {
    int n = sizeof(table) / sizeof(table[0]);
    for (int i = 0; i < n; i++) {
        if (table[i].current == s->state && table[i].event == evt) {
            s->state = table[i].next;
            return table[i].output;
        }
    }
    s->state = STATE_ERROR;
    return "500 Invalid\r\n";
}
```

Table-driven machines are easier to modify, easier to generate from specifications, and easier to verify (just inspect the table). Use them when the number of transitions grows large.

---

**You should now be able to:**

- [ ] Define a finite state machine: states, transitions, inputs, outputs
- [ ] Design states for a protocol or application by asking "what am I waiting for?"
- [ ] Specify transition criteria, inputs, and outputs for each state
- [ ] Identify initial and final states
- [ ] Handle error conditions and unexpected input in every state
- [ ] Implement a state machine in C using switch/case
- [ ] Implement a table-driven state machine
- [ ] Explain the difference between Mealy and Moore machines
