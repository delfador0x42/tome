# Distributed Systems

## Design Concepts

A distributed system is a collection of independent computers that appears as a single coherent system to users. The fundamental challenge: partial failure. In a single machine, either everything works or the machine is down. In a distributed system, some nodes can fail while others keep running. Your software must handle this.

**Atomicity.** An operation either completes entirely or has no effect. There is no halfway. A bank transfer debits account A and credits account B. If the system crashes between debit and credit, the money vanished. Atomicity means: either both happen, or neither happens. In distributed systems, this is hard because the debit and credit may be on different machines.

**Enforced modularity.** In a single process, modularity is a convention -- any code CAN reach into any module's internals. In a distributed system, modules run on separate machines. They CAN'T reach into each other's memory. The network boundary enforces the module boundary. This is why microservices enforce better modularity than monoliths -- not because of design discipline, but because of physics.

**Fault tolerance.** The system continues operating correctly when components fail. Requires redundancy (multiple copies of data, multiple instances of services) and detection (heartbeats, health checks, timeouts). Fault tolerance is not fault prevention. Components WILL fail. Design for it.

**Consistency models.** What guarantees do readers get about the data they see?

```
Strong consistency     every read returns the most recent write.
                       Expensive. Requires coordination.
Linearizability        strongest form: operations appear instantaneous
                       at some point between invocation and response.
Sequential consistency operations appear in some total order consistent
                       with each process's local order.
Causal consistency     causally related operations appear in order.
                       Concurrent operations may appear in any order.
Eventual consistency   all replicas converge to the same value eventually.
                       No guarantee when. Used by DNS, Dynamo.
```

**CAP theorem.** A distributed system can provide at most two of three: Consistency (every read sees the latest write), Availability (every request gets a response), Partition tolerance (system operates despite network splits). Since network partitions are unavoidable, you choose between CP (consistent but may reject requests during partition -- e.g., distributed locks) and AP (available but may return stale data during partition -- e.g., DNS, shopping carts).

## Models

**Client-server.** One or more servers provide services. Clients request them. The server is the authority. Simple, well-understood. Scaling: add more servers behind a load balancer. Failure: the server is a single point of failure unless replicated.

**Peer-to-peer.** Every node is both client and server. No central authority. Scaling: adding nodes adds capacity. Resilience: no single point of failure. Complexity: discovery, consistency, and free-rider problems. Two types:
- Structured: nodes organized by key space (DHT). O(log n) lookups. Chord, Kademlia, Pastry.
- Unstructured: nodes connect to random peers. Queries flood outward. Simple but wasteful. Gnutella.

**Proxies and caches.** Intermediaries that store copies of data closer to consumers. Forward proxy (acts on behalf of client), reverse proxy (acts on behalf of server, also load balances). CDNs are geographically distributed caches. Cache invalidation is one of the two hard problems in computer science.

**Edge computing.** Push computation to the network edge, near the data source. Instead of sending raw sensor data to a central cloud, process it at the edge device or a nearby edge server. Reduces latency, bandwidth, and central processing costs. Use cases: IoT, autonomous vehicles, AR/VR, factory automation.

## Database Management

**Atomicity and isolation.** Transactions group multiple operations into an atomic unit. Isolation levels control what concurrent transactions can see:

```
Read uncommitted    can see other transactions' uncommitted writes (dirty reads)
Read committed      only sees committed data (no dirty reads, but non-repeatable reads possible)
Repeatable read     locks read data until transaction completes (no non-repeatable reads)
Serializable        transactions execute as if serial. Strongest. Slowest.
```

Higher isolation = more correct, more locking, less throughput. Most systems default to read committed. Use serializable only when correctness requires it.

**Atomic commits.** How to commit a transaction that spans multiple nodes. Two-Phase Commit (2PC): coordinator sends "prepare" to all participants. If all vote "yes," coordinator sends "commit." If any votes "no," coordinator sends "abort." Problem: if the coordinator crashes after sending "prepare" but before sending "commit," participants are stuck holding locks, waiting. 2PC blocks on coordinator failure.

Three-Phase Commit (3PC) adds a "pre-commit" phase to reduce blocking but doesn't eliminate it under network partitions. In practice, most systems use 2PC with timeout-based recovery.

**Shadow copy.** Before modifying a page (database page, not OS page), write the new version to a shadow location. When the transaction commits, atomically swap the pointer from the old page to the shadow page. If the transaction aborts, discard the shadow. SQLite uses this approach (rollback journal). Simple but doesn't scale well with concurrent writes.

**Write-ahead logging (WAL).** Before modifying data, write the intended change to a sequential log. If the system crashes, replay the log to recover. The log is append-only (fast sequential I/O). Data pages are updated lazily. Crash recovery: replay all committed transactions from the log, undo all uncommitted transactions. Used by PostgreSQL, MySQL/InnoDB, nearly every modern database.

## Database Models

**Object-Oriented Database (OODB).** Stores objects directly -- classes, inheritance, references between objects. No impedance mismatch between application objects and database storage. Never achieved mainstream adoption. ObjectStore, db4o. The ideas live on in ORMs, which bridge relational databases and object-oriented code (poorly).

**Relational.** Tables with rows and columns. Relationships via foreign keys. SQL for queries. Normalization to eliminate redundancy. ACID transactions. The dominant model since the 1970s. PostgreSQL, MySQL, Oracle, SQL Server. Strengths: flexible queries, strong consistency, mature tooling. Weaknesses: rigid schema, horizontal scaling is hard (sharding is manual).

**Network model.** Records connected by explicit links (pointers). Like a graph database before graph databases existed. CODASYL standard. Fast traversal of known relationships. Terrible for ad-hoc queries. Obsolete but the concepts reappear in graph databases (Neo4j).

**Hierarchical model.** Tree structure. Each record has one parent. IBM's IMS. Fast for tree-structured data (org charts, bill of materials). Can't represent many-to-many relationships without duplication. Largely obsolete. XML and JSON documents are conceptually hierarchical.

**Multi-model databases.** Support multiple data models in one system. ArangoDB (document + graph + key-value), CosmosDB (document + graph + key-value + column-family), PostgreSQL with extensions (relational + JSON document + full-text search). Reduce the need for separate specialized databases.

## Implementing a Distributed Database with CRUD

Build a key-value store replicated across three nodes.

```python
# Simplified replicated key-value store using sockets
# Each node stores a local dict, replicates writes to peers

import socket, json, threading

store = {}
peers = [("10.0.0.2", 9000), ("10.0.0.3", 9000)]

def handle_client(conn):
    data = json.loads(conn.recv(4096).decode())
    op = data["op"]
    if op == "PUT":
        store[data["key"]] = data["value"]
        if not data.get("replicated"):
            for peer in peers:
                replicate(peer, data["key"], data["value"])
        conn.sendall(b'{"status":"ok"}')
    elif op == "GET":
        val = store.get(data["key"])
        conn.sendall(json.dumps({"value": val}).encode())
    elif op == "DELETE":
        store.pop(data["key"], None)
        conn.sendall(b'{"status":"ok"}')
    conn.close()

def replicate(peer, key, value):
    try:
        s = socket.socket()
        s.settimeout(2)
        s.connect(peer)
        msg = json.dumps({"op":"PUT","key":key,"value":value,"replicated":True})
        s.sendall(msg.encode())
        s.recv(1024)
        s.close()
    except Exception:
        pass  # peer is down; in production, queue for retry

# server loop: socket.bind, listen, accept, spawn handle_client threads
```

This is intentionally naive. It has no conflict resolution, no consensus, no ordering guarantees. Building the naive version first shows you exactly why you need Raft/Paxos.

## Distributed Algorithms

**Consensus: Raft.** A leader-based consensus algorithm. One leader, multiple followers. The leader accepts writes, replicates to followers, commits when a majority acknowledges. If the leader fails, followers hold an election (randomized timeouts prevent split votes). Raft is designed for understandability. Read the paper: "In Search of an Understandable Consensus Algorithm."

Key mechanisms: leader election (term numbers, majority vote), log replication (leader appends to log, sends to followers), safety (a candidate can only win if its log is at least as up-to-date as a majority).

**Consensus: Paxos.** Older, more general, harder to understand. Three roles: proposers, acceptors, learners. Phase 1: proposer sends "prepare" with proposal number. Acceptors promise not to accept lower-numbered proposals. Phase 2: proposer sends "accept" with value. Acceptors accept if they haven't promised a higher number. Paxos guarantees agreement but the basic protocol handles only a single value. Multi-Paxos extends it to a log of values. Most practical systems (Chubby, Spanner) use Multi-Paxos or Raft.

**Consistent hashing.** Distribute keys across nodes evenly, with minimal redistribution when nodes join or leave. Hash both keys and nodes onto a ring. A key maps to the first node clockwise from its hash position. When a node joins, it takes a range from its neighbor. When a node leaves, its range shifts to its neighbor. Only O(K/N) keys move (K=total keys, N=nodes). Used by DynamoDB, Cassandra, memcached.

**Load balancing.** Distribute requests across backend servers. Algorithms: round-robin, weighted round-robin, least connections, IP hash (sticky sessions), random. Layer 4 (TCP level, fast, no request inspection) vs. Layer 7 (HTTP level, can route by URL/header, more flexible). Tools: HAProxy, nginx, AWS ALB/NLB, envoy.

**Distributed read/write: GFS and HDFS.** Google File System (GFS) and its open-source clone Hadoop Distributed File System (HDFS). Design for large sequential reads/writes, not small random I/O. Files split into large chunks (64-128 MB). Each chunk replicated 3x on different nodes. A single master (NameNode in HDFS) tracks chunk locations. Clients read/write directly to chunk servers, not through the master. The master is a single point of failure (HDFS solved with standby NameNode and journal nodes).

**MapReduce.** Process large datasets across a cluster. Two phases: Map (apply a function to each input record, emit key-value pairs) and Reduce (group by key, apply aggregation function). The framework handles distribution, fault tolerance, and shuffling.

```
Input: web server logs (terabytes)
Map:    for each log line, emit (url, 1)
Shuffle: group all (url, count) pairs by url
Reduce: for each url, sum the counts
Output: (url, total_hits)
```

MapReduce is batch processing. For stream processing, see Apache Kafka + Flink/Spark Streaming. MapReduce is largely superseded by Spark (in-memory, faster) but the concepts are fundamental.

## Exercises

1. Implement the naive replicated key-value store above. Then try to break it: kill one node during a write, read from a different node. Observe the inconsistency. Then add a simple majority-write quorum.
2. Implement consistent hashing with virtual nodes. Add and remove nodes, verify that only the expected fraction of keys are redistributed.
3. Read the Raft paper (raft.github.io). Implement leader election only (no log replication). Use the Raft visualization to verify your understanding.
4. Write a MapReduce word-count in Python using multiprocessing. Split input across worker processes, shuffle, reduce.
