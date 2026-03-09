---
title: Databases
description: Data management with guarantees — storage engines, query optimization, concurrency control.
sidebar:
  order: 3
---

You could store data in flat files. For small data, that works. But when you need concurrent access by multiple users, queries more complex than "read the whole file," guarantees that data isn't corrupted by crashes, or access control — you need a database. A database is a program that manages data with guarantees.

## Relational Databases (SQL)

The workhorse. Data lives in tables (relations). Rows are records, columns are attributes. Tables connect through keys — a foreign key in one table references the primary key in another.

### CRUD — the four operations

```sql
-- Create
CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE
);
INSERT INTO users (name, email) VALUES ('hal', 'hal@example.com');

-- Read
SELECT * FROM users WHERE name = 'hal';
SELECT u.name, o.total FROM users u
  JOIN orders o ON u.id = o.user_id
  WHERE o.total > 100
  ORDER BY o.total DESC;

-- Update
UPDATE users SET email = 'new@example.com' WHERE id = 1;

-- Delete
DELETE FROM users WHERE id = 1;
```

### Joins

The most important concept in SQL. Joins combine rows from two or more tables based on a related column.

```
INNER JOIN:  only rows with matches in BOTH tables

    ┌───────┐   ┌───────┐
    │   ┌───┼───┼───┐   │
    │   │///│///│///│   │
    │   └───┼───┼───┘   │
    └───────┘   └───────┘
      Table A     Table B
              ^^^
         matched rows


LEFT JOIN:  ALL from left table, matching from right (NULLs if no match)

    ┌───────┐   ┌───────┐
    │///┌───┼───┼───┐   │
    │///│///│///│///│   │
    │///└───┼───┼───┘   │
    └───────┘   └───────┘
     all of A    matched B


RIGHT JOIN: ALL from right table, matching from left

    ┌───────┐   ┌───────┐
    │   ┌───┼───┼───┐///│
    │   │///│///│///│///│
    │   └───┼───┼───┘///│
    └───────┘   └───────┘
     matched A   all of B


FULL OUTER JOIN: ALL rows from BOTH tables (NULLs where no match)

    ┌───────┐   ┌───────┐
    │///┌───┼───┼───┐///│
    │///│///│///│///│///│
    │///└───┼───┼───┘///│
    └───────┘   └───────┘
     all of A   all of B
```

```sql
-- All users and their orders (including users with no orders)
SELECT u.name, o.total
  FROM users u
  LEFT JOIN orders o ON u.id = o.user_id;

-- Only users who HAVE orders
SELECT u.name, o.total
  FROM users u
  INNER JOIN orders o ON u.id = o.user_id;
```

### Indexes

Without an index, the database scans every row. That's O(n). An index is a B-tree that maps column values to row locations — O(log n) lookup.

```sql
-- Create index on email column
CREATE INDEX idx_users_email ON users(email);

-- Composite index — order matters
CREATE INDEX idx_orders_user_date ON orders(user_id, created_at);
-- This index helps: WHERE user_id = 1 AND created_at > '2024-01-01'
-- This index does NOT help: WHERE created_at > '2024-01-01' (no leftmost prefix)
```

Indexes speed up reads but slow down writes. Every INSERT/UPDATE/DELETE must also update every index on that table. Only index columns you actually query on.

:::tip[The leftmost prefix rule]
A composite index on `(a, b, c)` supports queries on `(a)`, `(a, b)`, and `(a, b, c)`. It does NOT help queries that only filter on `(b)` or `(c)`. The index is a sorted tree — it sorts by `a` first, then `b` within each `a`, then `c` within each `(a, b)`.
:::

### ACID Properties

The guarantees that make relational databases trustworthy.

**Atomicity** — A transaction is all-or-nothing. If step 3 of 5 fails, steps 1 and 2 are rolled back. The database never ends up in a half-finished state.

```sql
BEGIN TRANSACTION;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
-- If either UPDATE fails, BOTH are rolled back
COMMIT;
```

**Consistency** — A transaction moves the database from one valid state to another. Constraints (NOT NULL, UNIQUE, FOREIGN KEY, CHECK) are enforced. If a transaction would violate a constraint, it's rejected.

**Isolation** — Concurrent transactions don't interfere with each other. Each transaction sees a consistent snapshot of the database. The level of isolation is configurable (see below).

**Durability** — Once COMMIT returns, the data survives crashes. The database uses a write-ahead log (WAL) — changes are written to a sequential log file before modifying data pages. After a crash, replay the log to recover.

:::caution
ACID is expensive. Every guarantee costs performance. NoSQL databases often relax one or more of these properties to gain speed or scalability. Know what you're trading away.
:::

## NoSQL

When relational doesn't fit. NoSQL is not "No SQL" — it's "Not Only SQL." Different data models for different problems.

**Document stores** (MongoDB, CouchDB) — Data is JSON-like documents. No fixed schema. Each document can have different fields. Good for heterogeneous data, rapid prototyping, content management.

```json
{
  "_id": "user_123",
  "name": "hal",
  "addresses": [
    {"type": "home", "city": "Portland"},
    {"type": "work", "city": "Seattle"}
  ]
}
```

**Key-Value stores** (Redis, Memcached) — Simple: get/set by key. Blazing fast because the data model is trivial. Used for caching, session storage, rate limiting. Redis adds data structures (lists, sets, sorted sets, hashes) on top.

```
SET session:abc123 '{"user_id": 1, "role": "admin"}' EX 3600
GET session:abc123
```

**Column stores** (Cassandra, HBase) — Optimized for write-heavy, wide-row data. Partition key distributes data across nodes. Good for time series, IoT, event logging. Eventual consistency by default.

**Graph databases** (Neo4j, Amazon Neptune) — Nodes and edges with properties. Queries traverse relationships directly instead of joining tables. Natural for social networks, recommendation engines, knowledge graphs, fraud detection.

```cypher
MATCH (user:Person)-[:FOLLOWS]->(friend:Person)-[:LIKES]->(post:Post)
WHERE user.name = 'hal'
RETURN post.title, friend.name
```

### When to use what

| Need | Use | Why |
|------|-----|-----|
| Structured data with relationships | PostgreSQL | ACID, joins, mature tooling |
| Flexible/nested documents | MongoDB | Schema flexibility, developer speed |
| Caching, sessions, queues | Redis | In-memory, sub-millisecond |
| High write throughput, time series | Cassandra | Distributed writes, linear scaling |
| Complex relationship traversal | Neo4j | Direct edge traversal, no join overhead |

:::note
PostgreSQL can do most of what the others do. It has JSONB for documents, `ltree` for hierarchies, and PostGIS for geospatial. Start with PostgreSQL. Move to a specialized store when PostgreSQL becomes the bottleneck — not before.
:::

## Query Optimization

The query planner decides HOW to execute your SQL. It estimates costs based on table statistics and chooses the cheapest plan. `EXPLAIN` shows you the plan.

```sql
EXPLAIN ANALYZE SELECT * FROM users WHERE email = 'hal@example.com';

-- Without index:
-- Seq Scan on users  (cost=0.00..25.00 rows=1)
--   Filter: (email = 'hal@example.com')
--   Rows Removed by Filter: 999
--   Planning Time: 0.1 ms
--   Execution Time: 0.5 ms

-- With index:
-- Index Scan using idx_users_email on users  (cost=0.28..8.29 rows=1)
--   Index Cond: (email = 'hal@example.com')
--   Planning Time: 0.1 ms
--   Execution Time: 0.05 ms
```

**Common performance killers:**

1. **Missing indexes** — Full table scan on every query. Check `EXPLAIN` for `Seq Scan` on large tables.

2. **N+1 queries** — Fetch a list, then one query per item. Instead of 1 query for users + 100 queries for their orders, use a JOIN or `WHERE user_id IN (...)`.

3. **SELECT \*** — Fetches every column. If the index covers the columns you need, the database can answer from the index alone (index-only scan) without touching the table. `SELECT *` prevents this.

4. **Implicit type casts** — `WHERE id = '123'` (string compared to integer) can prevent index use. Match types.

5. **Functions on indexed columns** — `WHERE UPPER(email) = 'HAL@EXAMPLE.COM'` can't use an index on `email`. Create a functional index or store normalized data.

## Transactions and Concurrency

Multiple users accessing the same data simultaneously. The isolation level controls what concurrent transactions can see.

### Isolation levels

| Level | Dirty Read | Non-Repeatable Read | Phantom Read |
|-------|-----------|-------------------|-------------|
| READ UNCOMMITTED | Yes | Yes | Yes |
| READ COMMITTED | No | Yes | Yes |
| REPEATABLE READ | No | No | Yes |
| SERIALIZABLE | No | No | No |

**Dirty read** — Transaction A sees uncommitted changes from Transaction B. If B rolls back, A read data that never existed.

**Non-repeatable read** — Transaction A reads a row, Transaction B modifies it and commits, Transaction A reads the same row and gets a different value.

**Phantom read** — Transaction A queries a range, Transaction B inserts a new row in that range, Transaction A re-queries and sees a row that wasn't there before.

:::tip
PostgreSQL defaults to READ COMMITTED. Most applications don't need SERIALIZABLE — the performance cost is high. Use REPEATABLE READ for financial transactions. Use advisory locks for application-level coordination.
:::

### Locking strategies

**Pessimistic locking** — Lock rows before modifying. Other transactions wait. Simple but reduces concurrency.

```sql
-- Lock the row until this transaction commits or rolls back
SELECT * FROM accounts WHERE id = 1 FOR UPDATE;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
COMMIT;
```

**Optimistic locking** — Don't lock. Instead, check for conflicts at commit time. Use a version column:

```sql
-- Read with version
SELECT balance, version FROM accounts WHERE id = 1;
-- balance=500, version=3

-- Update only if version hasn't changed
UPDATE accounts SET balance = 400, version = 4
  WHERE id = 1 AND version = 3;
-- If 0 rows affected: someone else modified it. Retry.
```

Optimistic locking works well when conflicts are rare. Pessimistic locking works better under heavy contention.

## Storage Engines

How databases actually store data on disk. The storage engine determines write throughput, read latency, and space efficiency.

### B-trees

Most relational databases (PostgreSQL, MySQL InnoDB, SQLite). Balanced tree where each node contains sorted keys and pointers to child nodes. Leaf nodes contain the actual data (or pointers to data pages).

```
              [  30  |  60  ]              ← root node
             /        |        \
      [10|20]     [40|50]     [70|80]      ← internal nodes
      / | \       / | \       / | \
    [...] [...]  [...] [...]  [...] [...]   ← leaf nodes (data)
```

- Point lookup: O(log n) — walk from root to leaf
- Range query: O(log n + k) — find start, scan leaves sequentially
- Insert/update: O(log n) — find position, insert, possibly split nodes
- Good for: mixed read/write workloads, range queries

### LSM-trees (Log-Structured Merge-trees)

RocksDB, Cassandra, LevelDB. Write-optimized. All writes go to an in-memory buffer (memtable). When full, flush to disk as a sorted file (SSTable). Background compaction merges SSTables.

```
Write → [Memtable] → flush → [SSTable L0]
                              [SSTable L0]  → compact → [SSTable L1]
                                                         [SSTable L1] → compact → [SSTable L2]
```

- Write: O(1) amortized — just append to memtable
- Read: O(log n) worst case — check memtable, then each level
- Bloom filters reduce read amplification (quickly rule out SSTables that don't contain the key)
- Good for: write-heavy workloads, time series data

### Write-Ahead Log (WAL)

Every change is written to a sequential log file before modifying data pages. If the system crashes after the WAL write but before the data page write, the database replays the WAL on recovery. Sequential writes are fast — the disk head doesn't seek.

```
1. Write change to WAL (sequential write, fast)
2. Acknowledge to client ("committed")
3. Eventually write to data pages (random write, slower)
4. Checkpoint: mark WAL entries as applied
```

:::note
This is why `fsync` matters. The WAL is only durable if it's actually on disk, not in the OS page cache. Databases call `fsync` after WAL writes to force the data to disk. Disabling `fsync` is faster but risks data loss on crash.
:::

## Experiment

```bash
# SQLite — zero config, file-based, perfect for learning
sqlite3 test.db

# Create tables
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE);
CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, total REAL,
  FOREIGN KEY (user_id) REFERENCES users(id));

# Insert data
INSERT INTO users (name, email) VALUES ('hal', 'hal@example.com');
INSERT INTO users (name, email) VALUES ('dave', 'dave@example.com');
INSERT INTO orders (user_id, total) VALUES (1, 150.00);
INSERT INTO orders (user_id, total) VALUES (1, 75.00);
INSERT INTO orders (user_id, total) VALUES (2, 200.00);

# Joins
SELECT u.name, o.total FROM users u
  LEFT JOIN orders o ON u.id = o.user_id;

# Query plan without index
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email = 'hal@example.com';
-- SCAN users (full table scan)

# Add index and compare
CREATE INDEX idx_email ON users(email);
EXPLAIN QUERY PLAN SELECT * FROM users WHERE email = 'hal@example.com';
-- SEARCH users USING INDEX idx_email (index lookup)

# Transaction
BEGIN;
UPDATE users SET name = 'hal9000' WHERE id = 1;
SELECT * FROM users;  -- sees the change
ROLLBACK;
SELECT * FROM users;  -- change is gone
```

## Connections

- **Data structures** — B-trees and hash tables are the foundation of indexes and storage engines. Understanding them makes database behavior predictable, not magical.
- **Infrastructure / Cloud** — Distributed databases (Aurora, CockroachDB, Spanner) add replication and partitioning on top of these fundamentals. CAP theorem constrains what's possible.
- **C programming** — Storage engines (SQLite, PostgreSQL, MySQL) are written in C. Reading their source is the deepest level of understanding.
- **Networking** — Database connections use TCP. Connection pooling, wire protocols, and latency all matter at scale.
