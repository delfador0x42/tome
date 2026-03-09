---
title: Cloud and Distributed Systems
description: Cloud service models, distributed systems fundamentals, network security, infrastructure automation.
sidebar:
  order: 2
---

## Cloud Service Models

| Model | You manage | Provider manages | Example |
|-------|-----------|-----------------|---------|
| IaaS | OS, runtime, app, data | Hardware, networking, storage | EC2, GCE |
| PaaS | App, data | Everything else | Heroku, App Engine |
| SaaS | Nothing | Everything | Gmail, Slack |
| BPaaS | Nothing (outsource business process) | Everything | ADP payroll |

The tradeoff: more abstraction = less control = less cost = less flexibility. Choose based on what you need to own.

## Distributed Systems

Multiple computers working together as one system. The fundamental challenge: partial failure. Some nodes fail while others keep running. No shared clock. Messages get lost or delayed.

### Atomicity and ACID

Operations must be all-or-nothing. In databases, this is ACID:

- **Atomicity**: transaction either fully completes or fully rolls back
- **Consistency**: database moves from one valid state to another
- **Isolation**: concurrent transactions don't interfere
- **Durability**: committed data survives crashes

Implementation strategies:
- **Shadow copy**: write to a copy, swap atomically on commit
- **Write-ahead logging (WAL)**: log the operation before performing it. On crash, replay the log. PostgreSQL, SQLite use this.
- **Two-phase commit**: coordinator asks all participants to prepare, then commit. If any says no, all abort. Blocking protocol — coordinator failure stalls everything.

### Consistency and CAP

CAP theorem: a distributed system can provide at most 2 of 3:
- **Consistency**: every read gets the most recent write
- **Availability**: every request gets a response
- **Partition tolerance**: system works despite network splits

:::note
You can't avoid network partitions in a real distributed system. So the real choice is: during a partition, do you sacrifice consistency (serve stale data) or availability (refuse requests)? Most web apps choose availability (AP). Banks choose consistency (CP).
:::

### Consensus

How do distributed nodes agree on a value?

**Raft**: designed to be understandable. Leader election → log replication → safety. One leader accepts writes, replicates to followers. If leader dies, followers elect a new one. Majority must agree. Used in etcd, Consul.

**Paxos**: provably correct, famously hard to understand or implement. Proposers, acceptors, learners. Multiple rounds of voting.

**Consistent hashing**: distribute data across nodes in a ring. When a node joins/leaves, only its neighbors are affected — not the whole cluster. Used in DynamoDB, Cassandra.

### Models and Patterns

- **Client-Server**: most web apps. Client requests, server responds. Simple, centralized.
- **Peer-to-Peer**: no central authority. BitTorrent uses consistent hashing to distribute chunks across peers.
- **Edge computing**: process data close to the source. Reduce latency and bandwidth. CDNs, IoT gateways.
- **MapReduce**: process massive datasets in parallel. Map (transform each record independently) → Shuffle (group by key) → Reduce (aggregate groups). Hadoop, Spark.

### Database Models

| Model | Structure | Strength | Example |
|-------|-----------|----------|---------|
| Relational | Tables, rows, joins | Strong consistency, complex queries | PostgreSQL, MySQL |
| Document | JSON-like documents | Flexible schema, nested data | MongoDB, CouchDB |
| Key-Value | Simple key → value | Fastest lookups, caching | Redis, DynamoDB |
| Graph | Nodes + edges | Relationship queries | Neo4j |
| Column-family | Columns grouped by access pattern | Wide rows, time-series | Cassandra, HBase |

:::tip
Choose based on data shape and access patterns, not hype. If your data is relational, use a relational database. Document stores aren't "better" — they're better at different things.
:::

### Load Balancing

Distribute incoming requests across multiple servers.

- **Round-robin**: rotate through servers sequentially
- **Least connections**: send to server with fewest active connections
- **Consistent hashing**: route by request key (sticky sessions)
- **Layer 4 (TCP)**: fast, routes by IP/port
- **Layer 7 (HTTP)**: slower, routes by URL path, headers, cookies

## Cloud Architecture

### VPC and Networking

**VPC** (Virtual Private Cloud): your isolated network in the cloud. You define the IP range, subnets, route tables, gateways.

- **Public subnet**: has a route to an internet gateway. Web servers go here.
- **Private subnet**: no direct internet access. Databases go here. Use NAT gateway for outbound.
- **Security groups**: stateful firewall rules per instance. Allow inbound on port 443 from anywhere, allow outbound to database subnet on port 5432. Default deny.
- **VPN**: encrypted tunnel between your network and the VPC. Site-to-site or client VPN.

### Auto-scaling

Automatically add or remove instances based on load. Define scaling policies based on CPU, memory, request count, or custom metrics. The load balancer distributes traffic across all instances.

Elasticity = pay for what you use. Scale out (more instances) for stateless services. Scale up (bigger instance) for stateful services.

### APIs

| Style | Format | Strength | When to use |
|-------|--------|----------|-------------|
| REST | HTTP verbs + JSON | Simple, cacheable, ubiquitous | Most APIs |
| GraphQL | Query language | Client specifies exact data shape | Complex, nested data |
| gRPC | Protobuf over HTTP/2 | Fast, typed, streaming | Service-to-service |
| SOAP | XML + WSDL | Formal contracts, WS-Security | Enterprise legacy |
| JSON-RPC | JSON | Simple RPC, no REST ceremony | Internal services |

REST constraints: stateless, cacheable, uniform interface (resources identified by URLs, manipulated via representations, self-descriptive messages, HATEOAS).

### Cloud Encryption

- **At rest**: encrypt data on disk. AWS KMS, Azure Key Vault manage keys.
- **In transit**: TLS for all network communication. Mutual TLS (mTLS) for service-to-service.
- **Client-side**: encrypt before sending to cloud. You hold the keys. Cloud provider can't read your data.

### Cost Management

Cloud bills grow fast. Control them:
- Right-size instances (most are over-provisioned)
- Use reserved instances or savings plans for steady workloads
- Spot/preemptible instances for fault-tolerant batch jobs (60-90% cheaper)
- Set billing alerts
- Tag everything for cost attribution

## Network Security

### Attack Vectors

**Sniffing**: capture network traffic on shared media. Defense: encrypt everything (TLS).

**MITM** (Man-in-the-Middle): intercept and modify traffic between two parties. Defense: TLS with certificate validation, certificate pinning.

**DDoS**: overwhelm a target with traffic.
- **SYN flood**: send SYN packets, never complete handshake, fill connection table
- **DNS amplification**: small DNS query with spoofed source → large response sent to victim
- **Application layer**: HTTP floods that look like legitimate traffic

Defense: rate limiting, CDN absorption, IDS/IPS, anycast distribution.

### TLS and PKI

TLS encrypts traffic. PKI provides trust.

1. Server presents certificate signed by a Certificate Authority (CA)
2. Client trusts the CA (pre-installed root certificates)
3. Client verifies certificate chain: server cert → intermediate CA → root CA
4. Key exchange (ECDHE) establishes shared secret
5. Symmetric encryption (AES-GCM) for actual data

:::caution
**Tor**: onion routing — traffic bounces through 3 relays, each peeling one layer of encryption. Entry node knows who you are but not where you're going. Exit node knows where you're going but not who you are. Provides anonymity, not security — exit node sees unencrypted traffic if you're not using TLS.
:::

### IDS and IPS

- **IDS** (Intrusion Detection System): monitors traffic, alerts on suspicious patterns. Passive.
- **IPS** (Intrusion Prevention System): monitors AND blocks. Inline, active.
- **Signature-based**: match known attack patterns. Fast, misses novel attacks.
- **Anomaly-based**: detect deviations from baseline. Catches novel attacks, more false positives.

### Routing Protocols

| Protocol | Type | Scope | Convergence | Notes |
|----------|------|-------|-------------|-------|
| OSPF | Link-state | Intra-AS | Fast | Each router knows full topology |
| BGP | Path-vector | Inter-AS | Slow | The internet's routing protocol |
| RIP | Distance-vector | Intra-AS | Slow | Max 15 hops, mostly obsolete |
| EIGRP | Advanced distance-vector | Intra-AS | Fast | Cisco proprietary |

**VLANs**: segment a physical network into logical networks. Traffic between VLANs must go through a router. Isolates broadcast domains.

**Overlay networks**: virtual networks on top of physical ones. VPNs, CDNs, SDN (Software-Defined Networking — control plane separated from data plane, programmatically managed).

## Infrastructure Automation

### Infrastructure as Code (IaC)

Define infrastructure in version-controlled code. Two approaches:

- **Provisioning** (Terraform, CloudFormation): create and manage cloud resources. Declarative — describe desired state, tool figures out how to get there.
- **Configuration management** (Ansible, Puppet, Chef): configure servers after they exist. Install packages, write config files, start services.

:::tip
Terraform for "what exists" (servers, networks, databases). Ansible for "what's on it" (packages, config, services). Use both.
:::

### Kubernetes

Container orchestration. Deploy, scale, and manage containers across a cluster.

Core concepts:
- **Pod**: smallest deployable unit. One or more containers sharing network and storage.
- **Deployment**: declares desired state (3 replicas of this container image). Controller makes it so.
- **Service**: stable network endpoint for a set of pods. Load balances across them.
- **Ingress**: HTTP routing from outside the cluster to services inside.
- **ConfigMap/Secret**: inject configuration without rebuilding images.

### CI/CD

Continuous Integration / Continuous Deployment. Automate the path from code to production.

```
Push code → Build → Test → Scan → Stage → Deploy
              │       │       │
              │       │       └─ SAST, dependency audit, container scan
              │       └─ Unit, integration, e2e
              └─ Compile, Docker build
```

### Monitoring

- **Metrics**: Prometheus collects time-series data (CPU, memory, request rate, error rate). Grafana visualizes it.
- **Logs**: ELK stack (Elasticsearch, Logstash, Kibana) or Loki. Centralize logs from all services.
- **Traces**: Jaeger, Zipkin. Follow a request across multiple services.
- **Alerting**: PagerDuty, OpsGenie. Alert on symptoms (high error rate), not causes (high CPU).

## Experiment

1. Deploy a simple app to a cloud provider free tier (AWS, GCP, or Azure). Set up a VPC with a public subnet (web server) and private subnet (database).
2. Write a Terraform config that creates the same infrastructure. Destroy and recreate it.
3. Set up a GitHub Actions pipeline: push → build Docker image → run tests → deploy.

## Connections

- [Systems and Virtualization](/infrastructure/systems) — containers, VMs, the foundations cloud runs on
- [Serialization](/craft/serialization) — JSON/protobuf for APIs, YAML for config
- [Regular Expressions](/craft/regex) — log parsing, monitoring alert rules
