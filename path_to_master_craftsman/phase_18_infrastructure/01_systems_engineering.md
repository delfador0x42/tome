# Systems Engineering

## Design Approaches

Five approaches to building and operating infrastructure. Each evolved from the failures of what came before.

**Infrastructure as Code (IaC).** Describe your infrastructure in version-controlled files instead of clicking through GUIs or running ad-hoc commands. A server config is a text file. You diff it, review it, roll it back. The config file IS the documentation. If the datacenter burns down, you run the config file again. Tools: Terraform, CloudFormation, Pulumi.

**CI/CD (Continuous Integration / Continuous Delivery).** Every code change is automatically built, tested, and potentially deployed. CI means every push triggers a build and test suite. CD means passing builds automatically deploy (or stage for one-click deploy). The pipeline catches bugs at the point of introduction, not three months later in integration testing. Tools: Jenkins, GitLab CI, GitHub Actions, ArgoCD.

**DevOps.** Development and Operations are one team, not two. The people who write the code also deploy, monitor, and debug it in production. This eliminates the "throw it over the wall" dynamic where developers write code that operations can't run and operations impose constraints that developers don't understand. DevOps is a culture, not a tool.

**DevSecOps.** Security is not a gate at the end. Security checks run in the CI pipeline: static analysis, dependency scanning, container image scanning, secret detection. Every build is security-tested. If you find a vulnerability two weeks before release, you're already too late. Find it at the commit.

**SRE (Site Reliability Engineering).** Google's answer to operations. Treat operations problems as software engineering problems. Define Service Level Objectives (SLOs): "99.9% of requests complete in under 200ms." Measure them. Budget for unreliability -- an error budget. If you're within budget, ship features fast. If you've burned the budget, freeze features and fix reliability. SRE formalized what good ops teams already knew: reliability is a feature.

Key SRE concepts:
- SLI (Service Level Indicator): a metric (request latency, error rate, throughput).
- SLO (Service Level Objective): a target value for an SLI (99.9% of requests under 200ms).
- SLA (Service Level Agreement): a contract with consequences if the SLO is breached.
- Error budget: 100% - SLO = allowed unreliability. 99.9% SLO = 0.1% error budget = 43.8 minutes of downtime per month. Spend it on deploying risky features. When it's gone, stop deploying.
- Toil: repetitive, manual, automatable operational work. SRE's job is to eliminate toil through engineering.

## Process Models

**Waterfall.** Sequential phases: requirements, design, implementation, testing, deployment. Each phase completes before the next begins. Works when requirements are perfectly understood upfront (embedded avionics, hardware, nuclear controls). Fails when requirements change, which is most software.

**Spiral.** Each iteration cycles through: determine objectives, identify risks, develop/test, plan next iteration. Risk-driven -- the riskiest parts get built and tested first. If the project will fail, spiral finds out early. Good for large, complex, high-risk projects. More overhead than agile for small projects.

**INCOSE VEE Model.** Systems engineering standard. Left side descends from stakeholder requirements through system requirements through architecture through detailed design. Bottom is implementation. Right side ascends through unit test, integration test, system verification, validation -- each test level corresponds to a requirements level. The "V" shape maps every requirement to a test.

```
Stakeholder Needs ─────────────────────── Validation (does it meet needs?)
  └─ System Requirements ────────────── System Verification (does it meet spec?)
      └─ Architecture Design ──────── Integration Testing (do parts work together?)
          └─ Detailed Design ────── Unit Testing (does each part work?)
              └─ Implementation ─┘
```

The left side decomposes. The right side verifies. Every artifact on the left has a corresponding test on the right. This traceability is the VEE model's core contribution.

## Requirements Engineering

**Elaboration.** Start with vague stakeholder needs: "We need the system to be fast." Decompose into measurable requirements: "API responses shall complete within 100ms at the 99th percentile under 1000 concurrent connections." Each level of decomposition adds precision and testability. A requirement you can't test isn't a requirement -- it's a wish.

**Stakeholder analysis.** Identify everyone affected by the system. Users, operators, maintainers, adjacent system owners, security, compliance. Each has different requirements that may conflict. The operator needs detailed logging; the security team needs minimal data retention. Document the conflicts. Resolve them explicitly, not by accident.

**Traceability.** Every requirement traces forward to implementation and test. Every test traces back to a requirement. If you can't trace a piece of code back to a requirement, either the requirement is missing or the code shouldn't exist. Traceability matrices are tedious. They also catch "we built a feature nobody asked for" and "we forgot to test this requirement."

```
Requirement ID  │ Description              │ Implementation       │ Test Case
────────────────┼──────────────────────────┼──────────────────────┼──────────
REQ-001         │ Encrypt all data in      │ src/crypto.c:        │ test_encryption_
                │ transit with TLS 1.3     │ tls_connect()        │ roundtrip()
REQ-002         │ Response time < 100ms    │ src/server.c:        │ test_latency_
                │ at p99                   │ handle_request()     │ under_load()
```

When a requirement changes, the matrix tells you exactly what code and tests to update. When a test fails, the matrix tells you which requirement is at risk.

## Reducing Complexity

Every complex system that works evolved from a simple system that worked.

**Modularity.** Divide the system into components with well-defined interfaces. Each module can be understood, tested, and replaced independently. The interface contract is sacred -- internals can change freely. Good module boundaries follow natural fault lines in the domain.

**Abstraction.** Hide implementation details behind stable interfaces. A database connection pool exposes "get connection" and "return connection." The caller doesn't know about TCP keepalives, health checks, or retry logic. Abstraction lets you change the mechanism without changing every caller.

**Layering.** Stack abstractions. Each layer uses only the layer below it. Network stack: physical, data link, network, transport, application. Each layer has a clear contract with its neighbors. Layering prevents the application from needing to understand ethernet frame formats.

**Hierarchy.** Decompose systems into trees. An organization has divisions, divisions have teams, teams have members. A server cluster has racks, racks have servers, servers have containers. Hierarchy limits what you need to understand at any level -- just this node and its children.

All four techniques serve one goal: making a complex system fit in one human's head at a time. You can't hold the whole system in your head, but you can hold one module, one layer, one level of the hierarchy. That's sufficient to reason about it, debug it, and modify it without breaking something else.

## Process Improvement

**Bottleneck identification.** The system is only as fast as its slowest stage. Find it. Measure every stage of your pipeline: build time, test time, deploy time, approval wait time. The longest wait is the bottleneck. Improving anything else is waste until the bottleneck is fixed. Theory of Constraints: identify, exploit, subordinate, elevate, repeat.

**Batch size reduction.** Small batches flow faster. Deploy 10 changes in 10 deploys, not 10 changes in 1 deploy. Small batches mean: faster feedback, easier rollback, smaller blast radius, easier debugging (which of 10 changes caused the failure vs. which single change caused it).

**Work in Progress (WIP) limits.** Limit how many tasks are active simultaneously. Too much WIP means constant context switching, nothing finishing, and long cycle times. Little's Law: cycle time = WIP / throughput. Reduce WIP, reduce cycle time. Kanban boards with WIP limits enforce this.

**Metrics.** Measure lead time (idea to production), cycle time (work started to work done), deployment frequency, change failure rate, mean time to recovery. These are the DORA metrics. They correlate with organizational performance. If you're not measuring, you're guessing.

```
Metric                    │ Elite         │ Low Performer
──────────────────────────┼───────────────┼──────────────
Lead time for changes     │ < 1 hour      │ 1-6 months
Deployment frequency      │ on-demand     │ 1-6 months
Change failure rate       │ 0-15%         │ 46-60%
Mean time to recovery     │ < 1 hour      │ 1-6 months
```

The gap between elite and low performers is not talent. It's process, automation, and feedback loops.

## Value Stream Mapping

Map every step from customer request to delivered value. Include process time (time spent working) and wait time (time spent queuing).

```
Step              │ Process Time  │ Wait Time
──────────────────┼───────────────┼──────────
Ticket created    │               │ 3 days (in backlog)
Work started      │ 2 days        │
Code review req   │               │ 1 day (waiting for reviewer)
Code review done  │ 2 hours       │
Merge             │ 5 min         │
Deploy queued     │               │ 2 days (waiting for release window)
Deploy executed   │ 10 min        │
──────────────────┼───────────────┼──────────
Total             │ ~2.5 days     │ ~6 days
```

Total lead time: 8.5 days. Process efficiency: 2.5/8.5 = 29%. The 71% waste is waiting. Attack the waits: automate code review assignment, eliminate the release window (deploy continuously), reduce backlog queue time with better prioritization. Value stream mapping makes waste visible.

## System Design and Communication

**Architecture documentation.** Describe the system at multiple levels: context (what systems interact with this one), container (what major components exist), component (what's inside each container). C4 model: Context, Container, Component, Code. Each level answers questions at different zoom levels.

**Interface contracts.** Document every interface: inputs, outputs, error conditions, performance requirements, versioning. An interface contract is a promise. Breaking it breaks every consumer. APIs should be versioned from day one.

**Design trade-off documentation.** Record why you chose approach A over approach B. Future maintainers will ask "why didn't they just...?" The answer should be in the design doc. ADRs (Architecture Decision Records) are lightweight: title, status, context, decision, consequences.

**Communication patterns.** Synchronous (request-response, RPC) vs. asynchronous (message queues, events). Synchronous is simpler but creates coupling and cascading failures. Service A calls Service B, which calls Service C. If C is slow, B is slow, A is slow. The failure cascades. Asynchronous: Service A publishes a message to a queue and moves on. Service B processes it when ready. A doesn't know or care if B is slow. Harder to debug (where's my message?), harder to trace (distributed tracing helps), but more resilient.

**Stakeholder communication.** Different audiences need different views. Engineers need architecture diagrams and interface specs. Management needs timelines and risk assessments. Security needs threat models and data flow diagrams. One document doesn't fit all audiences. The C4 model (Context, Container, Component, Code) provides four zoom levels. Level 1 for executives, Level 4 for developers. Use the right level for the audience.

## Exercises

1. Map the value stream of your current development process. Calculate process efficiency.
2. Write an ADR for a technical decision you made recently. Include the alternatives you rejected and why.
3. Take a monolithic application and draw a modular decomposition. Identify the interfaces between modules.
4. Set up a CI pipeline (GitHub Actions or GitLab CI) that runs tests on every push. Measure the time from push to green/red result.
