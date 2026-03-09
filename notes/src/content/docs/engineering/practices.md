---
title: Software Engineering Practices
description: How teams build software without destroying each other.
sidebar:
  order: 1
---

Code is easy. Coordinating humans writing code together is hard. One developer can keep an entire project in their head. Two developers can talk at a whiteboard. Ten developers need a system, or they'll build the same thing three times, break each other's code daily, and ship nothing.

Software engineering practices exist because teams fail without them. Not bureaucracy — survival.

## Agile and Scrum

### The philosophy

Deliver working software in small increments. Get feedback early. Adapt.

The old way (Waterfall): spend months writing requirements, months designing, months building, then discover you built the wrong thing. The Agile response: deliver something every two weeks. If it's wrong, you've lost two weeks, not two years.

:::note
The Agile Manifesto (2001) boils down to four preferences:
- **Individuals and interactions** over processes and tools
- **Working software** over comprehensive documentation
- **Customer collaboration** over contract negotiation
- **Responding to change** over following a plan

The items on the right have value. The items on the left have *more* value.
:::

### Scrum events

Scrum is one implementation of Agile. It structures work into fixed-length **sprints** (usually 2 weeks).

```
Sprint (2 weeks)
├── Sprint Planning    → What will we build this sprint?
├── Daily Standup      → What did I do? What will I do? What's blocking me?
├── Sprint Review       → Demo working software to stakeholders
└── Sprint Retrospective → What went well? What didn't? How do we improve?
```

**Sprint Planning**: The team pulls items from the backlog into the sprint. Each item should be small enough to finish within the sprint. If it's not, break it down.

**Daily Standup**: 15 minutes, standing up (to keep it short). Three questions per person. Not a status report to management — a sync among teammates. If you're blocked, say so. If you can unblock someone, offer.

**Sprint Review**: Show working software. Not slides. Not plans. Running code that stakeholders can see, touch, and react to.

**Sprint Retrospective**: The most important ceremony. The team reflects honestly. What process is helping? What's wasting time? Change one thing next sprint.

### User stories and backlog

User stories capture requirements from the user's perspective:

```
As a [network analyst],
I want [automated alerts when traffic exceeds thresholds],
so that [I can respond to anomalies before they become incidents].
```

The **backlog** is the prioritized list of all user stories. **Backlog refinement** (grooming) is the ongoing process of clarifying, estimating, and prioritizing stories. A well-refined backlog means sprint planning takes 30 minutes, not 3 hours.

**Sprint velocity**: how many story points the team completes per sprint. Track it over time. It stabilizes after a few sprints and becomes your best predictor of future capacity. Don't game it — it's a planning tool, not a performance metric.

## Version control

Git is not optional. It's the foundation of everything else in this section.

### Git internals (the minimum you need)

A **commit** is a snapshot of your entire project at a point in time. Not a diff — a snapshot. (Git stores it efficiently using deltas, but conceptually it's a snapshot.)

A **branch** is a pointer to a commit. That's all. Creating a branch is instant — it just writes 40 bytes (the commit hash) to a file.

**HEAD** points to your current branch, which points to the latest commit.

```
main ────●────●────●────●  (HEAD)
                         ↑
                       main (branch = pointer to this commit)
```

### Branching strategies

**Feature branches** — one branch per feature, merge back to main when done:

```
main ─────●─────●─────●─────●──── (stable, always deployable)
           \         /
feature ────●───●───●  (work happens here, merged back)
```

**Trunk-based development** — short-lived branches (hours, not weeks), merge frequently. Preferred for CI/CD because main is always close to deployable.

**Gitflow** — `main` for releases, `develop` for integration, feature branches off develop, release branches for stabilization. More ceremony, useful for projects with formal release cycles.

:::tip
The best branching strategy is the simplest one that works for your team. Feature branches with a 1-3 day lifespan, merged via pull request, is the sweet spot for most teams. Long-lived branches are where merge conflicts breed.
:::

### Merge conflicts

Two people edit the same lines. Git can't decide which version to keep.

```
<<<<<<< HEAD
    timeout = 30
=======
    timeout = 60
>>>>>>> feature/increase-timeout
```

Between `<<<<<<<` and `=======` is your version. Between `=======` and `>>>>>>>` is theirs. You decide which to keep (or combine), remove the markers, commit.

Prevention is better than resolution:
- Small, frequent merges
- Don't edit the same files in parallel if you can avoid it
- Communicate who's working on what

### Tags

Mark specific commits for releases:

```bash
git tag -a v1.0.0 -m "First stable release"
git push origin v1.0.0
```

Semantic versioning: `MAJOR.MINOR.PATCH`. Major = breaking changes. Minor = new features, backwards-compatible. Patch = bug fixes.

## CI/CD pipeline

### Continuous Integration (CI)

Every commit triggers an automated build and test. The entire team integrates their work multiple times per day.

The rule: **never break main**. If your commit fails the build, you fix it immediately. Everything stops until main is green.

### Continuous Delivery vs Continuous Deployment

**Continuous Delivery**: code is always in a deployable state. Deploying to production is a manual decision, but it could happen at any moment.

**Continuous Deployment**: code deploys automatically after passing all tests. No human gatekeeping.

```
Developer pushes code
        │
        ▼
┌──────────────┐
│   Build      │ ← compile, resolve dependencies
└──────┬───────┘
       ▼
┌──────────────┐
│  Unit Tests  │ ← fast, isolated, run in seconds
└──────┬───────┘
       ▼
┌──────────────┐
│  Lint / SAST │ ← code quality, static security analysis
└──────┬───────┘
       ▼
┌──────────────┐
│ Integration  │ ← tests that hit real databases, APIs
│    Tests     │
└──────┬───────┘
       ▼
┌──────────────┐
│  Security    │ ← dependency scanning, DAST
│    Scan      │
└──────┬───────┘
       ▼
┌──────────────┐
│  Deploy to   │ ← identical to production
│   Staging    │
└──────┬───────┘
       ▼
┌──────────────┐
│  Deploy to   │ ← CD: automatic. Delivery: manual approval.
│  Production  │
└──────────────┘
```

:::caution
A pipeline that takes 45 minutes means developers context-switch while waiting. A pipeline that takes 5 minutes means developers stay engaged. Speed matters. Parallelize test stages. Cache dependencies. Run the fastest tests first to fail fast.
:::

### Deployment strategies

| Strategy | How it works | Risk level |
|----------|-------------|------------|
| **Rolling** | Replace instances gradually, one at a time | Low — partial rollback possible |
| **Blue-Green** | Run two identical environments, switch traffic | Low — instant rollback |
| **Canary** | Route small % of traffic to new version first | Very low — catch issues early |
| **A/B** | Different versions for different user segments | Used for feature experiments |

Blue-green is the simplest to reason about: "green" is live, "blue" has the new code. Test blue. Switch the load balancer. If something breaks, switch back.

## DevOps and DevSecOps

### DevOps

The old model: developers write code, throw it over the wall to operations, operations deploys it and gets paged at 3 AM when it breaks. Developers don't feel the pain of their code in production. Operations doesn't understand the code they're running.

DevOps: the team that builds it runs it. Shared responsibility from code to production. Faster feedback, fewer handoffs, better software.

Core practices:
- Infrastructure as code (below)
- CI/CD pipelines
- Monitoring and alerting
- Automated incident response
- Blameless postmortems

### DevSecOps

Security shifted left — integrated at every stage instead of bolted on at the end.

```
Traditional:  Code → Build → Test → Deploy → [Security Audit] → Production
DevSecOps:    Code → [SAST] → Build → [SCA] → Test → [DAST] → Deploy → [Monitor]
```

- **SAST** — Static Application Security Testing. Scans source code for vulnerabilities.
- **SCA** — Software Composition Analysis. Checks dependencies for known CVEs.
- **DAST** — Dynamic Application Security Testing. Tests the running application.

:::danger
Security as an afterthought is no security at all. A vulnerability found in production costs 100x more to fix than one found during development. Every pipeline should include dependency scanning at minimum.
:::

### SRE — Site Reliability Engineering

Treat operations as a software problem. Core concepts:

**SLO** (Service Level Objective) — target reliability. "99.9% of requests complete in under 200ms." Not 100% — that's impossible and not worth pursuing.

**Error budget** — if your SLO is 99.9%, you have 0.1% budget for errors. When the budget is spent, freeze feature work and focus on reliability. When there's budget remaining, ship features faster.

**Toil** — manual, repetitive work that should be automated. SRE's job is to eliminate toil through software.

## Configuration management and IaC

### Infrastructure as Code

Define your entire infrastructure — servers, networks, databases, load balancers — in version-controlled files.

```hcl
# Terraform — declarative infrastructure
resource "aws_instance" "web" {
  ami           = "ami-0c55b159cbfafe1f0"
  instance_type = "t3.micro"

  tags = {
    Name        = "web-server"
    Environment = "production"
  }
}
```

Why code instead of clicking through a console?
- **Reproducible** — spin up identical environments in minutes
- **Version controlled** — see who changed what, when, and why
- **Reviewable** — infrastructure changes go through pull requests
- **Testable** — validate configurations before applying them

Tools by category:
| Category | Tools | Approach |
|----------|-------|----------|
| Provisioning | Terraform, CloudFormation, Pulumi | Create/destroy infrastructure |
| Configuration | Ansible, Puppet, Chef, Salt | Configure existing machines |
| Containers | Docker, Podman | Package applications with their dependencies |
| Orchestration | Kubernetes, Docker Compose | Manage containerized applications |

### Configuration management

Ensure all machines have the correct state — packages installed, configs in place, services running.

```yaml
# Ansible playbook — configure a web server
- hosts: webservers
  tasks:
    - name: Install nginx
      apt:
        name: nginx
        state: present

    - name: Deploy configuration
      template:
        src: nginx.conf.j2
        dest: /etc/nginx/nginx.conf
      notify: restart nginx

  handlers:
    - name: restart nginx
      service:
        name: nginx
        state: restarted
```

The key property: **idempotent**. Run it once or run it ten times — the result is the same. The system converges to the desired state.

## Release process

A release is not "push to main and hope." It's a checklist.

### Release checklist

```
□ All tests pass (unit, integration, end-to-end)
□ Security scan clean (no critical/high vulnerabilities)
□ Code review completed (at least one approval)
□ Documentation updated (API docs, changelog, user-facing docs)
□ Changelog written (what changed, what's fixed, what's new)
□ Version bumped (semantic versioning)
□ Tagged in git (git tag -a v1.2.0 -m "Release 1.2.0")
□ Build artifact produced (Docker image, tarball, package)
□ Deployed to staging and smoke tested
□ Stakeholder sign-off (if required)
□ Deployed to production
□ Monitoring confirms healthy (error rates, latency, resource usage)
□ Rollback plan verified (you CAN go back if needed)
```

### Package formats

| Format | Use case |
|--------|----------|
| Docker image | Containerized applications, microservices |
| Tarball (`.tar.gz`) | Source distributions, simple deployments |
| `.deb` / `.rpm` | Linux system packages |
| `.whl` / PyPI | Python packages |
| Flatpak / Snap | Desktop Linux applications |
| `.app` / `.dmg` | macOS applications |

:::tip
The best release process is one that can be triggered by a single command or a merged PR. If releasing requires a 15-step manual process, it won't happen often enough. Automate everything up to the final approval.
:::

## Experiment

Create a minimal CI pipeline. This can be a GitHub Actions workflow or a local Makefile — the concept is the same.

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Lint
        run: python -m flake8 src/

      - name: Test
        run: python -m pytest tests/ -v

      - name: Security scan
        run: pip install safety && safety check
```

Or the local equivalent:

```makefile
# Makefile
.PHONY: lint test security all

all: lint test security

lint:
	python -m flake8 src/

test:
	python -m pytest tests/ -v

security:
	pip install safety && safety check

clean:
	find . -name __pycache__ -exec rm -rf {} +
	find . -name "*.pyc" -delete
```

Run `make all`. If any step fails, the pipeline fails. That's CI — automated quality gates that run on every change.

## Connections

- **[Python Fundamentals](/python/fundamentals/)** — the language these practices are applied to
- **[Project Management](/engineering/project-management/)** — the human coordination layer above engineering practices
- **[Secure Coding](/security/secure-coding/)** — security practices that integrate into every stage described here
- **[Operating Systems Overview](/os/overview/)** — understanding the platform your CI/CD pipeline runs on
