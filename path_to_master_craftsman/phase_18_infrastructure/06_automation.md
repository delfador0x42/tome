# Infrastructure Automation

## Configuration Management

**Purpose.** Define the desired state of every server, enforce it continuously, detect drift. Without configuration management, servers are snowflakes -- each configured by hand, each slightly different, each impossible to reproduce. With configuration management, servers are cattle: identical, replaceable, rebuilt from code.

**Puppet.** Declarative. You describe WHAT the system should look like in Puppet's DSL. Puppet figures out HOW to get there. Agent on each node polls the Puppet master for its catalog (compiled configuration), applies changes. Model: manifest → catalog → apply. Good for large, heterogeneous environments. Ruby-based.

**Chef.** Imperative-ish (recipes are Ruby code describing steps). More flexible, more rope to hang yourself. Cookbooks contain recipes. Chef client pulls from Chef server. "Infrastructure as code" -- literally code, with all the testing/debugging that implies.

**Salt (SaltStack).** Event-driven, fast. Uses ZeroMQ for communication. Master pushes states to minions. Can also operate agentless via SSH. Jinja2 templating. YAML state files. Faster than Puppet/Chef for large-scale orchestration due to its message bus architecture.

**Ansible.** Agentless. Connects via SSH, pushes changes. Playbooks in YAML. Modules handle idempotent operations (install package if not present, create user if not exists). No agent to install, no master server to maintain. Lowest barrier to entry. Slower at scale than agent-based tools (SSH connection overhead per host). The default choice for most teams.

```yaml
# Ansible playbook: configure a web server
- hosts: webservers
  become: yes
  tasks:
    - name: Install nginx
      apt: name=nginx state=present update_cache=yes

    - name: Copy config
      copy: src=nginx.conf dest=/etc/nginx/nginx.conf
      notify: restart nginx

    - name: Ensure running
      service: name=nginx state=started enabled=yes

  handlers:
    - name: restart nginx
      service: name=nginx state=restarted
```

## Infrastructure as Code

**Purpose.** Define cloud infrastructure (VPCs, subnets, instances, databases, load balancers) as code. Version-controlled, reviewed, tested, reproducible.

**CloudFormation.** AWS-only. JSON or YAML templates. Declares resources and their properties. AWS creates a "stack" from the template, manages dependencies, and handles rollback on failure. Tightly integrated with AWS services. Vendor lock-in.

**Terraform.** Cloud-agnostic. HashiCorp Configuration Language (HCL). Providers for AWS, GCP, Azure, and hundreds of others. `terraform plan` shows what will change. `terraform apply` makes the changes. State file tracks what exists. Multi-cloud support is its key advantage.

```hcl
# Terraform: create a VPC with a subnet
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  tags       = { Name = "main-vpc" }
}

resource "aws_subnet" "web" {
  vpc_id     = aws_vpc.main.id
  cidr_block = "10.0.1.0/24"
  tags       = { Name = "web-subnet" }
}

resource "aws_instance" "web" {
  ami           = "ami-0abcdef1234567890"
  instance_type = "t3.micro"
  subnet_id     = aws_subnet.web.id
}
```

## Container Orchestration

**Microservices.** Decompose a monolith into independently deployable services. Each service does one thing, has its own data store, communicates via APIs. Benefits: independent scaling, independent deployment, technology diversity. Costs: distributed system complexity, network latency, data consistency challenges, operational overhead.

**Messaging.** Services communicate asynchronously via message brokers. RabbitMQ (AMQP, traditional message queue), Apache Kafka (distributed log, event streaming, high throughput), NATS (lightweight, cloud-native). Messaging decouples producers from consumers: the producer doesn't know or care who consumes the message.

**Control plane vs data plane.** The control plane makes decisions: which pods run where, what routes exist, what policies apply. The data plane executes those decisions: forwards packets, runs containers, serves requests. In Kubernetes: the API server, scheduler, and controller manager are control plane. Kubelets and kube-proxy on worker nodes are data plane.

**Service mesh.** A dedicated infrastructure layer for service-to-service communication. Sidecar proxies (Envoy) run alongside each service, handling: mutual TLS (encryption between services), load balancing, circuit breaking (stop sending to unhealthy services), observability (metrics, tracing, logging). Istio and Linkerd are the major service meshes. Adds complexity. Use only when the observability and security benefits justify the overhead.

## Implementing Orchestration

**Kubernetes (K8s).** The standard container orchestrator. Core abstractions:

```
Pod            one or more containers sharing network/storage. Smallest deployable unit.
Deployment     manages pod replicas. Handles rolling updates.
Service        stable network endpoint for a set of pods. Load balances.
ConfigMap      configuration data, injected as env vars or files.
Secret         like ConfigMap but base64-encoded (not encrypted at rest by default!).
Ingress        HTTP routing from external traffic to services.
Namespace      logical isolation within a cluster.
```

**Serverless (Lambda, Cloud Functions).** No servers to manage. Upload a function. It runs when triggered (HTTP request, queue message, schedule). Scales to zero when idle. Pay per invocation. Cold start latency is the downside. Good for event-driven, bursty workloads. Bad for steady-state, latency-sensitive workloads.

**OpenShift.** Red Hat's Kubernetes distribution. Adds: integrated CI/CD (Tekton), built-in container registry, stricter security defaults (no running as root by default), a web console. Enterprise Kubernetes.

**Docker Swarm.** Docker's built-in orchestrator. Simpler than Kubernetes. `docker swarm init`, `docker service create`. Good for small deployments where K8s is overkill. Limited ecosystem compared to K8s.

## Deployment Techniques

**Rolling update.** Replace instances one at a time. Old and new versions coexist during rollout. No downtime. Rollback by reversing direction. Must handle version compatibility (old and new versions must work with the same database schema).

**A/B testing.** Route a percentage of traffic to the new version. Compare metrics (conversion rate, error rate, latency). Data-driven decision about whether to roll forward. Requires traffic splitting infrastructure.

**Blue-green.** Run two identical environments: blue (current) and green (new). Deploy to green. Test green. Switch traffic from blue to green (DNS swap or load balancer change). If green fails, switch back to blue. Instant rollback. Requires 2x infrastructure during transition.

**Canary.** Deploy new version to a small subset of instances (the canary). Monitor for errors. If healthy, gradually increase traffic. If unhealthy, route all traffic back to the old version. Like blue-green but more gradual.

## CI/CD Pipeline

**Stages.** Source → Build → Test → Package → Deploy to staging → Integration test → Deploy to production → Monitor.

Each stage gates the next. If tests fail, the pipeline stops. Automated all the way to production (CD) or automated to staging with manual approval for production (continuous delivery vs. continuous deployment).

**Test coverage integration.** Measure code coverage in the CI pipeline. Set a threshold (e.g., 80% line coverage). Fail the build if coverage drops below the threshold. Coverage is necessary but not sufficient -- 100% coverage doesn't mean bug-free. Combine with mutation testing (introduce bugs, check if tests catch them) for stronger guarantees.

```yaml
# GitHub Actions CI pipeline
name: CI
on: [push, pull_request]
jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build
        run: make build
      - name: Test with coverage
        run: make test-coverage
      - name: Check coverage threshold
        run: |
          coverage=$(make coverage-report | tail -1)
          if [ "$coverage" -lt 80 ]; then exit 1; fi
      - name: Security scan
        run: make security-scan
      - name: Build container
        run: docker build -t myapp:${{ github.sha }} .
      - name: Push container
        run: docker push myapp:${{ github.sha }}
```

## Monitoring

**Telemetry.** Collect metrics (numeric time-series: CPU, memory, request rate, error rate, latency percentiles), logs (structured events with timestamps), and traces (request flow across services with timing). The three pillars of observability.

**Feedback loops.** Monitoring data must reach the people who can act on it. Alerts fire when metrics cross thresholds. Dashboards provide at-a-glance status. On-call rotations ensure someone is always watching. Alert fatigue is real -- too many alerts means all alerts are ignored.

**Continuous improvement.** After every incident: blameless postmortem. What happened, why, what do we change? Update monitoring to catch this class of failure earlier. Update runbooks with the resolution steps. The monitoring system should get smarter after every incident.

**Error reaction.** Automated responses: auto-scaling when CPU exceeds 80%, auto-restart on crash, circuit breaker when error rate exceeds 5%, auto-rollback when canary metrics degrade. Manual responses for unknown failures: page the on-call, they investigate. The goal is to shrink the set of failures that require human intervention.

**Cloud logging.** Centralized log aggregation. All services emit structured logs (JSON). A log shipper (Fluentd, Filebeat) forwards them to a central store. Searchable, correlatable, retained per policy.

## Monitoring Tools

**Prometheus.** Pull-based metrics collection. Scrapes /metrics endpoints on services. Time-series database. PromQL for querying. Alertmanager for routing alerts. Grafana for visualization. The standard for Kubernetes monitoring.

**Nagios.** Legacy monitoring. Agent-based checks. Simple: is the service up? Is disk usage below 90%? Plugin ecosystem. Reliable but dated interface and configuration model.

**ELK Stack (Elasticsearch, Logstash, Kibana).** Elasticsearch indexes and searches logs. Logstash (or Fluentd) ingests and transforms logs. Kibana visualizes. Powerful for log analysis and full-text search across millions of log lines.

**CloudWatch / CloudTrail (AWS).** CloudWatch: metrics, logs, alarms, dashboards for AWS resources. CloudTrail: audit log of every API call made in your AWS account (who did what, when, from where). Essential for security auditing and compliance.

## Exercises

1. Write an Ansible playbook that configures a fresh Ubuntu server: installs packages, creates a user, sets up SSH key auth, configures a firewall.
2. Write Terraform config to create a VPC with public and private subnets, a NAT gateway, and a bastion host. Plan and apply.
3. Deploy a multi-container application to Kubernetes. Use a Deployment, Service, and ConfigMap. Perform a rolling update.
4. Set up Prometheus and Grafana to monitor a service. Create an alert that fires when error rate exceeds 1%.
