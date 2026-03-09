# Infrastructure Security

## OS Attack Vectors

You studied these in Phase 9 and Phase 12. Here's the infrastructure perspective -- detecting and preventing them at scale.

**Stack buffer overflow.** A function writes past a stack buffer, overwriting the return address. Classic: `strcpy(buf, user_input)` where `user_input` exceeds `sizeof(buf)`. The attacker controls EIP/RIP, redirects execution to shellcode or a ROP chain. At the infrastructure level: this is why you run services as non-root, why you enable exploit mitigations OS-wide, and why you patch promptly.

**Heap buffer overflow.** Overflow in a heap-allocated buffer corrupts heap metadata or adjacent heap objects. Harder to exploit reliably than stack overflows (heap layout is less predictable), but heap grooming techniques can make it deterministic. Common in parsers, image decoders, protocol handlers -- any code that processes variable-length input.

## Mitigations

**Stack canaries.** A random value placed between the local variables and the saved return address. Before the function returns, it checks the canary. If corrupted, the program aborts instead of executing attacker-controlled code. GCC: `-fstack-protector-all`. Not foolproof -- canary values can be leaked via format string vulnerabilities or information disclosure bugs.

**ASLR (Address Space Layout Randomization).** Randomize the base addresses of stack, heap, libraries, and executable at load time. The attacker can't hardcode addresses for ROP gadgets or shellcode. Effective against remote attacks. Less effective against local attacks (information leaks, `/proc/self/maps`, brute forcing on 32-bit systems where the address space is small). `echo 2 > /proc/sys/kernel/randomize_va_space` for full ASLR.

Other mitigations at the OS level: NX/W^X (memory is either writable or executable, never both), PIE (Position Independent Executables -- required for full ASLR of the main binary), RELRO (Read-Only Relocations -- make GOT read-only after linking), CFI (Control Flow Integrity -- restrict indirect call targets).

## Network Threats

**Sniffing.** Capturing network traffic passively. On a hub or wireless network, all traffic is visible. On a switched network, requires ARP spoofing, MAC flooding, or access to a SPAN/mirror port. Tools: Wireshark, tcpdump, tshark. Unencrypted protocols (HTTP, FTP, Telnet, SMTP) expose credentials and data. The only defense is encryption.

**Man-in-the-Middle (MITM).** Attacker positions themselves between two communicating parties, intercepting and potentially modifying traffic. ARP spoofing on LAN (attacker sends gratuitous ARP replies, redirecting traffic through their machine). DNS spoofing (fake DNS responses redirect to attacker's server). BGP hijacking (announce someone else's IP prefix, redirect their traffic). SSL stripping (downgrade HTTPS to HTTP).

## Network Mitigations

**Encryption.** Encrypt everything in transit. TLS for HTTP, SMTP, IMAP. SSH for remote access. IPsec or WireGuard for network-level encryption. Even internal traffic between services should be encrypted (zero trust: assume the internal network is compromised).

**Message Authentication Codes (MACs).** Verify message integrity and authenticity. HMAC-SHA256: the sender computes `HMAC(key, message)` and appends it. The receiver recomputes and compares. If they match, the message was not tampered with and came from someone with the key. Used inside TLS, IPsec, SSH. Not the same as MAC addresses.

**TLS.** The foundation of secure internet communication. TLS 1.3 (current) handshake in 1 round trip: client sends supported ciphers + key share → server responds with chosen cipher + key share + certificate → encrypted communication begins. Certificate verifies server identity. Perfect forward secrecy (compromising the server's long-term key doesn't compromise past sessions because each session uses ephemeral Diffie-Hellman keys). Mutual TLS (mTLS): both sides present certificates. Used for service-to-service authentication.

**Tor.** Onion routing for anonymity. Traffic is encrypted in three layers, each removed by a different relay (entry, middle, exit). No single relay knows both the source and destination. Provides anonymity, not confidentiality (the exit node sees unencrypted traffic if not using HTTPS).

**PKI and CAs.** Public Key Infrastructure. Certificate Authorities (CAs) sign digital certificates that bind a public key to a domain name. Your browser trusts a set of root CAs. When a server presents a certificate signed by a trusted CA, your browser trusts the server's identity. Certificate Transparency logs make all issued certificates publicly auditable. Let's Encrypt automated free certificate issuance, eliminating cost as an excuse for no HTTPS.

## Container Vulnerability Remediation

Container images contain OS packages and application dependencies, each with potential vulnerabilities. Scan images with Trivy, Grype, or Snyk. Scan in the CI pipeline -- block deployment of images with critical/high CVEs.

Remediation workflow:
1. Scan base image. Use minimal base images (alpine, distroless) to reduce attack surface.
2. Update base image regularly. Pin to specific versions, not `latest`.
3. Scan application dependencies. `npm audit`, `pip-audit`, `cargo audit`.
4. Rebuild and redeploy when new CVEs are published (automated with image rebuild pipelines).
5. Runtime scanning: Falco monitors container behavior at runtime, detects anomalies (shell spawned inside a container, unexpected network connections, file access in read-only paths).

## Network Attacks

**DDoS (Distributed Denial of Service).** Overwhelm a target with traffic from many sources. The target's resources (bandwidth, CPU, connection table) are exhausted. Legitimate users can't get through.

**Botnets.** Networks of compromised devices (IoT cameras, routers, PCs) controlled by an attacker. Used to generate DDoS traffic. Mirai botnet (2016) compromised IoT devices with default credentials, generated 1+ Tbps attacks.

**HTTP flooding.** Application-layer DDoS. Send valid-looking HTTP requests at high volume. Harder to filter than volumetric attacks because each request looks legitimate. Slowloris: open many connections, send headers slowly, keep connections alive, exhaust the server's connection pool without much bandwidth.

**SYN flood.** Send TCP SYN packets with spoofed source IPs. The server allocates resources for half-open connections, waiting for ACKs that never come. Fills the SYN backlog. Mitigation: SYN cookies (encode state in the SYN-ACK sequence number, don't allocate state until ACK received), increase backlog size, rate limiting.

**Optimistic ACK attack.** Send ACKs for data not yet received, causing the sender to increase its congestion window rapidly and send data faster than the network can handle. Causes congestion, can be used to amplify traffic.

**DNS reflection/amplification.** Send DNS queries to open resolvers with a spoofed source IP (the victim's IP). The resolver sends responses to the victim. Amplification factor: a 60-byte query can generate a 4000-byte response (67x amplification). Mitigation: disable open resolvers, response rate limiting, BCP38 (ingress filtering to prevent IP spoofing).

**Router overload.** Target a router's control plane with excessive routing updates, ICMP, or management traffic. The router's CPU is consumed processing control-plane traffic, can't forward data-plane traffic. Mitigation: control-plane policing (CoPP), rate limiting management protocols.

**BGP prefix hijacking.** Announce someone else's IP prefix. Traffic destined for the victim is routed to the attacker. Can be used for traffic interception, denial of service, or credential theft. Pakistan Telecom hijacked YouTube's prefix in 2008, taking YouTube offline globally. Mitigation: RPKI (Resource Public Key Infrastructure) validates prefix ownership.

## IDS and IPS

**IDS (Intrusion Detection System).** Passive monitoring. Copies traffic (via SPAN/TAP) and analyzes it. Alerts on suspicious patterns. Does not block. Two approaches:
- Signature-based: match known attack patterns (Snort rules, Suricata). Fast, low false positives for known attacks. Misses zero-days.
- Anomaly-based: baseline normal behavior, alert on deviations. Catches novel attacks. Higher false positive rate.

**IPS (Intrusion Prevention System).** Inline -- sits in the traffic path. Detects AND blocks. Same detection methods as IDS plus active response: drop malicious packets, reset connections, block source IPs. Risk: false positives block legitimate traffic. Must be tuned carefully.

Tools: Snort (signature-based IDS/IPS), Suricata (multi-threaded, supports IDS/IPS/NSM), Zeek/Bro (network security monitor, generates rich metadata logs rather than alerts).

## Security Integration

**Vulnerability scans.** Regular scanning of infrastructure for known vulnerabilities. Network scanners (Nessus, OpenVAS) probe for open ports, outdated services, misconfigurations. Application scanners (OWASP ZAP, Burp Suite) test web applications for injection, XSS, CSRF. Host scanners (Lynis, OpenSCAP) audit OS configuration against security baselines.

**Automated scanning in CI/CD.** Integrate scanning into every pipeline run:

```
Source commit
  → SAST (static application security testing): Semgrep, CodeQL
  → Dependency check: Dependabot, Snyk, npm audit
  → Build
  → Container image scan: Trivy, Grype
  → DAST (dynamic application security testing): ZAP baseline scan
  → Deploy to staging
  → Full DAST scan against staging
  → Deploy to production (if all pass)
```

**Policy and impact levels.** NIST categorizes systems by impact (low, moderate, high) based on confidentiality, integrity, and availability. Higher impact requires more controls. FIPS 199: determine impact. NIST 800-53: select controls for that impact level. FedRAMP: cloud-specific compliance framework built on NIST. Your security posture should be proportional to the value of what you're protecting.

## CI Security Scan Implementation

```yaml
# GitHub Actions security scanning
name: Security
on: [push, pull_request]
jobs:
  sast:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run Semgrep
        uses: returntocorp/semgrep-action@v1
        with:
          config: p/security-audit

  dependency-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Check dependencies
        run: |
          pip install pip-audit
          pip-audit -r requirements.txt

  container-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Build image
        run: docker build -t myapp:scan .
      - name: Scan with Trivy
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: myapp:scan
          severity: CRITICAL,HIGH
          exit-code: 1
```

Fail the pipeline on critical/high findings. Track medium/low findings as technical debt. Exemption process: if a CVE doesn't apply to your usage, document the exemption and review periodically.

## Cloud Security

**Lateral movement detection.** Once an attacker compromises one instance, they attempt to reach other instances, databases, and services. Detect by monitoring: unusual internal network connections (VPC flow logs), instance metadata service access (169.254.169.254 -- used to steal IAM role credentials), abnormal API call patterns (CloudTrail), new outbound connections from instances that shouldn't initiate them.

GuardDuty (AWS), Security Command Center (GCP), Defender for Cloud (Azure) provide automated threat detection using ML on log data.

**IAM (Identity and Access Management).** Who can do what to which resources. Principles:
- Least privilege: grant minimum permissions needed. Start with zero access, add permissions as needed.
- Separation of duties: no single user should have all permissions.
- Use roles, not long-lived credentials. EC2 instances assume IAM roles. Humans use SSO with time-limited tokens.
- MFA everywhere. Hardware tokens > TOTP > SMS.
- Audit: CloudTrail logs every API call. Review who has access quarterly. Remove unused permissions.

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject"],
    "Resource": "arn:aws:s3:::my-bucket/data/*",
    "Condition": {
      "IpAddress": {"aws:SourceIp": "10.0.0.0/8"},
      "Bool": {"aws:SecureTransport": "true"}
    }
  }]
}
```

This policy: allow S3 reads, only from internal network, only over HTTPS. Deny everything else by default.

## Exercises

1. Set up Suricata as an IDS on a Linux machine. Feed it a PCAP with known attack traffic (from malware-traffic-analysis.net). Review the alerts.
2. Implement a CI pipeline with SAST (Semgrep), dependency scanning, and container image scanning. Introduce a known vulnerability and verify the pipeline catches it.
3. Analyze VPC flow logs for unusual traffic patterns. Write a script that flags: new destination IPs, unusual ports, high data volumes.
4. Write an IAM policy for a three-tier application following least privilege. Each tier should only be able to access the resources it needs.
