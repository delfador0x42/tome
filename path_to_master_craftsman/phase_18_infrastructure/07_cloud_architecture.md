# Cloud Architecture

## Service Models

Four layers of abstraction. Each trades control for convenience.

**IaaS (Infrastructure as a Service).** The cloud gives you virtual machines, virtual networks, and block storage. You manage everything above the hypervisor: OS, runtime, application, data. You choose the OS image, patch it, configure networking, install software. Maximum control, maximum responsibility. AWS EC2, GCP Compute Engine, Azure VMs.

**PaaS (Platform as a Service).** The cloud manages the OS and runtime. You provide the application code. The platform handles scaling, patching, load balancing, SSL termination. You don't SSH into servers. AWS Elastic Beanstalk, Google App Engine, Azure App Service, Heroku. Good for web applications where you don't need OS-level control.

**SaaS (Software as a Service).** The cloud provides the complete application. You are a user, not a developer. Gmail, Salesforce, Slack, Office 365. No infrastructure to manage. Configuration, not code.

**BPaaS (Business Process as a Service).** Complete business processes delivered as a service. Payroll processing (ADP), payment processing (Stripe), customer support (Zendesk). The provider runs the entire business function. You integrate via API.

```
         You manage ←──────────────────→ Provider manages
IaaS:    [App | Data | Runtime | OS]     [Virtualization | Hardware | Network]
PaaS:    [App | Data]                    [Runtime | OS | Virtualization | ...]
SaaS:    [nothing]                       [everything]
```

## Cloud Architecture Costs and Benefits

**Benefits.** No upfront capital expenditure (OpEx vs CapEx). Provision in minutes, not months. Scale up for demand spikes, scale down when idle. Global reach (deploy to any region). Managed services reduce operational burden (the cloud provider manages database backups, OS patches, hardware failures).

**Costs.** Ongoing operational expense (can exceed owning hardware for steady-state workloads). Vendor lock-in (services designed to be sticky). Data transfer costs (egress fees, often surprisingly high). Complexity of cost management (hundreds of billing line items). Loss of physical control over data (regulatory implications).

**The crossover point.** If your servers run at >70% utilization 24/7, owning hardware is cheaper. If utilization is bursty or unpredictable, cloud is cheaper. Most workloads are bursty. The real value of cloud is speed of provisioning, not cost of compute.

## APIs

**REST (Representational State Transfer).** Resources identified by URLs. Operations mapped to HTTP methods: GET (read), POST (create), PUT (replace), PATCH (partial update), DELETE (remove). Stateless -- each request contains all information needed. JSON payloads typical. Versioned via URL path (`/api/v2/users`) or headers. The dominant API style.

**GraphQL.** Client specifies exactly what data it needs in the query. No over-fetching (REST returns entire objects) or under-fetching (REST requires multiple requests). Single endpoint. Server resolves the query against a schema. Good for complex data with many relationships. More complex server implementation. Facebook's creation.

```graphql
query {
  user(id: "123") {
    name
    posts(last: 5) {
      title
      comments { author { name } }
    }
  }
}
```

**SOAP (Simple Object Access Protocol).** XML-based. WSDL describes the service. Envelopes wrap requests/responses. WS-Security for message-level encryption/signing. Enterprise, verbose, declining. Still used in banking, healthcare, government systems that standardized on it decades ago.

**JSON-RPC.** Remote procedure calls encoded as JSON. Simple: method name + parameters + id. No resource concept (unlike REST). Lightweight. Used by Ethereum (blockchain node API), some microservice architectures. Simpler than REST when you're modeling actions, not resources.

## Cloud CLI Usage

Every cloud provider has a CLI. These are your primary tools for automation.

```bash
# AWS CLI
aws ec2 describe-instances --filters "Name=tag:Env,Values=prod"
aws s3 cp local-file.tar.gz s3://my-bucket/backups/
aws iam list-users --output table

# GCP CLI
gcloud compute instances list --filter="zone:us-central1-a"
gcloud storage cp local-file.tar.gz gs://my-bucket/backups/
gcloud iam service-accounts list

# Azure CLI
az vm list --resource-group mygroup --output table
az storage blob upload --file local.tar.gz --container backups --name local.tar.gz
az ad user list
```

CLI commands map directly to API calls. The CLI handles authentication, pagination, retries. Scriptable. Every action you can do in the console, you can do in the CLI. The CLI is how you automate.

## Requirements to Infrastructure

**Requirements gathering.** Start with functional requirements (what the system does) and non-functional requirements (how well it does it). Non-functional requirements drive infrastructure decisions:

```
Availability: 99.9% → multi-AZ deployment, load balancer, health checks
Latency: <100ms p99 → CDN, regional deployment, caching layer
Throughput: 10k req/s → auto-scaling group, load balancer, connection pooling
Data durability: zero loss → replicated storage, cross-region backup
Compliance: HIPAA → encryption at rest/transit, audit logging, access controls
```

**Infrastructure diagrams.** Draw before you build. Use standard notation: VPC boundary, subnets (public/private), availability zones, security group boundaries, arrows for traffic flow. Tools: draw.io, Lucidchart, AWS Architecture Icons. The diagram IS the documentation. Update it when infrastructure changes.

## VPC and VPN

**VPC (Virtual Private Cloud).** Your private network in the cloud. You define the IP address range (CIDR block), create subnets (public and private), configure route tables, and control traffic with security groups and NACLs.

```
VPC: 10.0.0.0/16

  Public subnet (10.0.1.0/24)       Private subnet (10.0.2.0/24)
  ┌──────────────────────┐          ┌──────────────────────┐
  │  Web servers          │          │  Database servers     │
  │  NAT Gateway          │          │  Application servers  │
  │  Bastion host         │          │  Internal services    │
  └──────────┬───────────┘          └──────────┬───────────┘
             │                                  │
  Internet Gateway                   Route to NAT Gateway
  (direct internet access)           (outbound only via NAT)
```

Public subnets have routes to an Internet Gateway. Private subnets route outbound traffic through a NAT Gateway (private instances can reach the internet for updates but can't be reached from outside).

**VPN.** Connect your on-premises network to your VPC. Site-to-site VPN creates an encrypted IPsec tunnel. AWS VPN Gateway handles the cloud side. Your on-premises router handles the local side. For higher bandwidth, AWS Direct Connect provides a dedicated physical connection (not over the internet).

## Security Groups and Least Privilege

**Security groups.** Stateful firewalls attached to instances. Rules specify allowed inbound and outbound traffic by protocol, port, and source/destination. Stateful: if you allow inbound TCP/443, the response traffic is automatically allowed.

**Least privilege design:**

```
Web server SG:      inbound TCP/443 from 0.0.0.0/0 (HTTPS from anywhere)
                    inbound TCP/80 from 0.0.0.0/0 (HTTP, redirect to HTTPS)
                    outbound TCP/5432 to DB SG only

App server SG:      inbound TCP/8080 from Web SG only
                    outbound TCP/5432 to DB SG only

DB SG:              inbound TCP/5432 from App SG only
                    no outbound to internet

Bastion SG:         inbound TCP/22 from corporate IP range only
                    outbound TCP/22 to all internal SGs
```

Each security group allows only the minimum traffic required. A compromised web server can reach the database on port 5432 but nothing else. A compromised database cannot reach the internet. Defense in depth through network segmentation.

## Elasticity and Auto-Scaling

**Elasticity.** The ability to automatically expand and contract infrastructure based on demand. Cloud's defining advantage over fixed infrastructure.

**Auto-scaling configuration:**

```
Scaling policy:
  Metric:     average CPU utilization
  Target:     60%
  Min size:   2 instances
  Max size:   20 instances
  Cool-down:  300 seconds (prevent rapid oscillation)
  Scale out:  add 2 instances when CPU > 70% for 5 minutes
  Scale in:   remove 1 instance when CPU < 40% for 10 minutes
```

Scale-out is fast (add capacity quickly). Scale-in is slow (drain connections gracefully, avoid killing in-progress requests). Always have at least 2 instances across 2 availability zones for redundancy.

Predictive scaling: if you know demand patterns (e.g., traffic peaks at 9 AM), pre-scale before the demand hits. Scheduled scaling handles known events (product launch, end-of-month processing).

## Cloud Storage and Databases

**Object storage.** S3, GCS, Azure Blob. Store arbitrary files (images, backups, logs, data lakes). Virtually unlimited capacity. High durability (99.999999999% -- 11 nines). Not a filesystem (no directories, no append, no partial update). Access via HTTP API. Tiered pricing: hot (frequent access), warm (infrequent), cold (archive, retrieval takes hours).

**Block storage.** EBS, Persistent Disk, Azure Managed Disk. Virtual hard drives attached to VMs. Low latency, consistent IOPS. SSD (gp3/io2) for databases, HDD (st1) for sequential workloads. Snapshots for point-in-time backup (incremental, stored in object storage).

**Managed databases.** RDS (PostgreSQL, MySQL, MariaDB), Cloud SQL, Azure SQL. The cloud handles backups, patching, replication, failover. You manage schema, queries, tuning. Aurora: AWS's MySQL/PostgreSQL-compatible database with 5x throughput improvement and storage auto-scaling. DynamoDB, CosmosDB: managed NoSQL with single-digit millisecond latency at any scale.

## Economic Considerations

**Reserved instances / Savings Plans.** Commit to 1-3 years of usage, get 30-72% discount vs on-demand. Good for steady-state baseline workloads. Combine with on-demand for burst capacity and spot/preemptible for fault-tolerant batch workloads (70-90% discount, but instances can be terminated with 2 minutes notice).

**Right-sizing.** Most instances are over-provisioned. Monitor actual CPU, memory, and network utilization. Downsize instances that consistently run under 20% utilization. AWS Compute Optimizer and similar tools recommend right-sizing based on historical data.

**Data transfer costs.** Inbound is free. Outbound is expensive ($0.09/GB on AWS). Cross-region transfer costs money. Cross-AZ transfer costs money (less). Design to minimize data transfer: cache at the edge (CDN), process data where it lives (move compute to data, not data to compute), use VPC endpoints for AWS service access (avoids NAT Gateway data processing charges).

## Performance Monitoring for Cost Management

Monitor performance metrics and correlate with cost. A 10% reduction in latency from adding a caching layer might reduce compute costs by 40% (fewer instances needed for the same throughput). An over-provisioned database running at 5% CPU is pure waste.

Cost allocation tags on every resource. Cost dashboards broken down by team, environment, service. Alerts when spending exceeds budget. The most expensive instance is the one that's running but unused. Automated cleanup of orphaned resources (unattached EBS volumes, unused Elastic IPs, old snapshots).

## Exercises

1. Design a three-tier architecture (web, app, database) in a VPC. Draw the diagram with subnets, security groups, and traffic flows.
2. Deploy it using Terraform or CloudFormation. Include auto-scaling for the web tier.
3. Set up cost allocation tags. Enable billing alerts. After one week, analyze where the money went.
4. Implement a REST API (Flask, Express, or Go) and deploy it to a PaaS (Elastic Beanstalk, App Engine, or Heroku). Compare the deployment experience to deploying on IaaS (EC2 + nginx + manual setup).
