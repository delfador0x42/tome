---
title: Project Management
description: Turning vague ideas into shipped software without losing your mind.
sidebar:
  order: 2
---

The most common cause of software project failure is not bad code. It's building the wrong thing. Second most common: building the right thing too slowly because nobody coordinated. Project management is the discipline of making sure the right thing gets built, on time, by humans who don't read each other's minds.

## Requirements

### The gap that kills projects

Stakeholders know what they want. They don't know how to describe it. They'll say "I need a dashboard" and mean 47 different things depending on which stakeholder you ask. Your job is to close the gap between what they say and what they mean.

```
What stakeholder says:     "I need real-time monitoring"
What stakeholder means:     "I need to see metrics from the last 5 minutes
                             refreshed every 30 seconds with alerts for
                             anomalies on these 12 specific data points"
What developer builds
without clarifying:         A live websocket feed of raw log data
```

### Requirements process

**Gather** — Interview stakeholders. Watch them work. Ask "show me how you do this today." The current workflow reveals requirements that no one thinks to mention because they're obvious to the user and invisible to you.

**Validate** — Repeat back what you heard. Write it down. "So you need X that does Y when Z happens — is that right?" Get explicit confirmation. Prototypes and mockups validate faster than documents.

**Prioritize** — Not everything matters equally. Use impact vs effort:

```
                 High Impact
                     │
        ┌────────────┼────────────┐
        │  DO FIRST  │  SCHEDULE  │
        │ high value │ high value │
        │ low effort │ high effort│
Low ────┼────────────┼────────────┼──── High
Effort  │   MAYBE    │   AVOID    │    Effort
        │ low value  │ low value  │
        │ low effort │ high effort│
        └────────────┼────────────┘
                     │
                 Low Impact
```

**Decompose** — Break large requirements into tasks small enough to estimate, assign, and complete within a sprint. "Build a monitoring dashboard" becomes: design data schema, build API endpoint, create chart component, add alerting logic, write tests.

**Assign** — Match tasks to people based on skills and availability. Don't assign critical-path work to the person who's also on-call this week.

:::caution
Requirements change. Accept this. The question is not "how do we prevent change" but "how do we handle change cheaply." Small iterations, modular architecture, and automated testing make change cheap. Big upfront design makes change expensive.
:::

### Stakeholder acceptance

Acceptance criteria define "done" in stakeholder terms, not developer terms.

```
User story: As an analyst, I want automated daily reports.

Acceptance criteria:
- Report generated at 0600 UTC daily
- Includes metrics A, B, C for the previous 24 hours
- Delivered via email to distribution list
- Report loads in under 3 seconds in a browser
- Missing data is flagged, not silently omitted
```

If the software meets every acceptance criterion, the stakeholder accepts it. If criteria are vague ("the report should be useful"), you'll argue forever about whether it's done. Write criteria that a machine could verify.

## Estimation

### Why estimates are wrong

Humans are systematically optimistic about time. Studies show developers underestimate by 25-50% on average. Reasons:

- **Optimism bias** — we imagine the happy path
- **Scope creep** — "while you're at it, could you also..."
- **Unknown unknowns** — problems we didn't know existed
- **Anchoring** — someone says "two weeks" and that number sticks, regardless of reality
- **Confusion between effort and duration** — 8 hours of work takes 3 days when you have meetings, interruptions, and context-switching

### Better estimation

**Estimate in ranges, not points.** "3-5 days" is more honest than "4 days." The range communicates uncertainty.

**Use relative sizing.** Comparing tasks to each other is easier than estimating absolute time. "This task is twice as big as the login page we built last sprint." Story points measure relative size, not hours.

**Track velocity.** After a few sprints, you know the team completes ~30 story points per sprint. Now estimation isn't guessing — it's arithmetic.

**Account for estimation factors:**

| Factor | Effect on estimate |
|--------|-------------------|
| Team familiarity with the problem | Low familiarity = 2x the estimate |
| Technical risk / unknowns | High risk = add research spike first |
| Dependencies on other teams | Add buffer for coordination overhead |
| Available tools and infrastructure | Missing tools = build time before feature time |
| Quality of requirements | Vague requirements = more rework cycles |

:::tip
When someone asks "how long will this take?" the honest answer is usually "I need 2 hours to investigate before I can estimate." A spike (time-boxed research) before estimation prevents the 10x blowup of discovering complexity mid-sprint.
:::

### Time management

Maker's schedule vs manager's schedule. A developer needs 3-4 hour uninterrupted blocks to do deep work. A 30-minute meeting in the middle of the afternoon doesn't cost 30 minutes — it costs the entire afternoon, because it fragments the focus block.

Protect focus time. Batch meetings. A one-hour morning standup plus a one-hour afternoon review destroys less focus time than four 30-minute meetings scattered across the day.

## Technical debt

Shortcuts that save time now and cost time later. Like financial debt — sometimes worth taking on, always needs a plan to repay.

### When debt is acceptable

- **Prototype / MVP** — prove the concept works before investing in quality
- **Time-critical delivery** — ship now, fix next sprint (with a ticket)
- **Temporary workaround** — bridge solution while the real fix is designed

### When debt is not acceptable

- **Core architecture** — debt here multiplies across every feature
- **Security** — there is no "we'll add authentication later"
- **Without a plan to repay** — that's not debt, that's negligence

```
Healthy:    "We're using a flat file instead of a database for the MVP.
             Ticket DB-001 tracks migration to PostgreSQL in Sprint 4."

Unhealthy:  "We hardcoded the credentials because we were in a hurry."
```

:::danger
Technical debt compounds. A quick hack in module A forces a workaround in module B, which makes module C's design worse, which slows down every future feature. Track it explicitly. Allocate 15-20% of every sprint to debt reduction. If you don't, velocity will drop to zero over time as the team spends all its energy fighting the codebase.
:::

### Identifying debt

Signs of accumulated debt:
- Simple changes take days instead of hours
- Developers are afraid to touch certain files
- "It works, but nobody knows why"
- Onboarding new developers takes weeks
- Test suite takes 45 minutes (so people skip it)

## Milestones and tracking

### Milestones

A milestone is a visible deliverable that stakeholders can see, touch, or test. Not "50% of backend complete" — that means nothing to a stakeholder. Instead: "API endpoint returns real data" or "user can log in and see the dashboard."

Good milestones:
- Demonstrate working functionality
- Are independently testable
- Build on each other toward the final product
- Are spaced evenly (every 2-4 weeks)

### Tracking progress

**Burn-down chart** — shows remaining work over time. The slope tells you whether you'll finish on time.

```
Story points │
remaining    │\
             │ \
             │  \    ← ideal
             │   \
             │  ╲ ╲
             │   ╲  ← actual (falling behind)
             │    ╲
             └──────────── Time
```

**Kanban board** — columns of work states. Cards move left to right.

```
┌──────────┬───────────┬──────────┬──────────┐
│ Backlog  │ In Prog   │ Review   │   Done   │
├──────────┼───────────┼──────────┼──────────┤
│ Story-5  │ Story-3   │ Story-2  │ Story-1  │
│ Story-6  │ Story-4   │          │          │
│ Story-7  │           │          │          │
└──────────┴───────────┴──────────┴──────────┘
```

**WIP limits** (Work In Progress) — cap the number of items in each column. If "In Progress" has a WIP limit of 3 and there are already 3 items, you can't start a new one. Finish something first. This prevents the illusion of progress where 10 things are "in progress" and nothing is done.

:::tip
Track progress honestly. Bad news early is infinitely better than bad news late. If you're falling behind on day 3 of a 10-day sprint, the team can adjust. If you report it on day 9, there's nothing anyone can do.
:::

## Communication

### Structure beats frequency

Random updates help nobody. Predictable rhythms help everyone.

| Audience | Cadence | Content |
|----------|---------|---------|
| Development team | Daily (standup) | What's done, what's next, what's blocked |
| Stakeholders | Weekly | Progress toward milestones, risks, decisions needed |
| Leadership | Biweekly/monthly | High-level status, budget, timeline, blockers requiring escalation |

### Escalation

Escalate when you're blocked and can't unblock yourself. Escalate early. The worst thing is sitting blocked for three days before telling anyone.

What to escalate:
- Dependency on another team that isn't responding
- Requirements conflict between stakeholders
- Technical risk that could blow the timeline
- Resource constraints (people, infrastructure, budget)

### Design communication

Complex systems need visual communication. Text descriptions of architecture are ambiguous. Diagrams are not.

**Architecture diagram** — boxes and arrows showing components and how they communicate.

```
┌──────────┐     HTTP      ┌──────────┐     SQL       ┌──────────┐
│  Client  │──────────────►│   API    │──────────────►│    DB    │
│ (browser)│◄──────────────│  Server  │◄──────────────│ (Postgres)│
└──────────┘    JSON       └──────────┘   Results     └──────────┘
                                │
                                │ pub/sub
                                ▼
                           ┌──────────┐
                           │  Message │
                           │  Queue   │
                           └──────────┘
```

**Sequence diagram** — shows the order of interactions between components over time.

```
Client          API Server        Database
  │                 │                 │
  │─── GET /data ──►│                 │
  │                 │── SELECT * ────►│
  │                 │◄── rows ────────│
  │◄── JSON ────────│                 │
  │                 │                 │
```

**State diagram** — shows the states a system can be in and the transitions between them.

```
            start
              │
              ▼
         ┌─────────┐   submit    ┌──────────┐
         │  Draft   │───────────►│ Pending  │
         └─────────┘             │  Review  │
              ▲                  └──────────┘
              │ reject               │
              │                approve│
              │                      ▼
              │               ┌──────────┐
              └───────────────│ Approved │
                              └──────────┘
```

## System design process

### The process

1. **Define the system** — what problem does it solve? What are the boundaries? What's in scope and out of scope?
2. **Describe characteristics** — performance requirements, scalability, availability, security constraints
3. **Decompose into components** — each component has one job. Components communicate through defined interfaces.
4. **Set design goals** — maintainability, testability, simplicity. Rank them — you can't optimize for everything.
5. **Integrate security** — at every stage, not at the end. Authentication, authorization, input validation, encryption.

### Process models

**Waterfall** — sequential phases: Requirements, Design, Implementation, Testing, Deployment. Each phase completes before the next begins. Simple to understand, terrible for uncertain requirements. Works for well-understood problems with stable requirements (rare).

**Spiral** — iterative. Each cycle: determine objectives, identify risks, develop and test, plan next cycle. Risk-driven — the riskiest parts get addressed first. Good for large, complex projects.

**VEE model** — requirements flow down the left side (decomposition), implementation happens at the bottom, verification flows up the right side (integration and testing). Each level of requirements has a corresponding level of testing.

```
Requirements ───────────────────────── Acceptance Testing
    │                                         ▲
    ▼                                         │
  System Design ─────────────── System Testing
      │                                 ▲
      ▼                                 │
    Detailed Design ─── Unit Testing
            │                 ▲
            ▼                 │
          Implementation ─────┘
```

### Reducing complexity

Every system wants to become complex. Fight it.

**Modularity** — divide the system into independent modules. Each module can be understood, built, tested, and replaced independently.

**Abstraction** — hide implementation details behind interfaces. The caller doesn't need to know how the database stores data, just that `save(record)` works.

**Layering** — organize modules into layers where each layer only depends on the layer below it. UI → Business Logic → Data Access → Storage.

**Hierarchy** — decompose components into sub-components. Navigate the system top-down: system → subsystem → module → function.

:::note
Complexity is the ultimate enemy of software. A system that nobody can understand is a system that nobody can fix, extend, or secure. Every design decision should be evaluated against: "Does this make the system simpler or more complex?" Complexity must justify itself.
:::

### Value stream mapping

Trace the entire flow from "customer request" to "delivered value." Every step is either adding value or adding waste. Map it:

```
Request → Triage (2h) → Assign (1d) → Design (2d) → Build (3d) →
Review (1d) → Test (1d) → Deploy (4h) → Verify (2h)

Total: ~10 days
Value-adding time: ~6 days (Design, Build, Test)
Wait time: ~4 days (Triage queue, Assignment, Review queue, Deploy queue)
```

The waste is in the waiting. Automate handoffs. Reduce queue times. Eliminate manual steps that a machine could do. The goal: shorten the time from "idea" to "running in production."

## Connections

- **[Software Engineering Practices](/engineering/practices/)** — the technical practices (CI/CD, version control, testing) that project management coordinates
- **[Secure Coding](/security/secure-coding/)** — security requirements that must be integrated from the start, not added as an afterthought
- **[Operating Systems Overview](/os/overview/)** — understanding the systems your software runs on informs realistic estimation and design
