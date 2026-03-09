---
title: Serialization
description: Data serialization and deserialization — formats, tradeoffs, security.
sidebar:
  order: 4
---

## What is Serialization?

Converting in-memory data structures into a byte stream for storage or transmission. Deserialization is the reverse. Every API response, config file, database write, and network message involves serialization. It's plumbing — invisible until it breaks.

```
In-Memory Object  →  serialize  →  Bytes  →  deserialize  →  In-Memory Object
  (structured)         (encode)     (flat)      (decode)        (structured)
```

## Text Formats

### JSON

Human-readable, ubiquitous. The lingua franca of web APIs.

```json
{
  "name": "hal",
  "age": 30,
  "skills": ["python", "rust"],
  "active": true,
  "address": null
}
```

Types: string, number, boolean, null, array, object. That's it.

Limitations: no comments, no binary data (must base64-encode), no date type, no schema enforcement, no trailing commas. Numbers are IEEE 754 floats — integers above 2^53 lose precision.

:::note
JSON's simplicity is its strength. It's good enough for most things, and everything can parse it. Don't fight JSON's limitations — if you need schema enforcement, add a schema validator (JSON Schema). If you need binary, use a binary format.
:::

### XML

Verbose, self-describing. Supports schemas (XSD), namespaces, attributes, and CDATA sections.

```xml
<person>
  <name>hal</name>
  <age>30</age>
  <skills>
    <skill>python</skill>
    <skill>rust</skill>
  </skills>
</person>
```

Still used in SOAP APIs, RSS/Atom feeds, SVG, enterprise systems, Android layouts. Being replaced by JSON in new projects, but billions of lines of XML aren't going away.

### YAML

Human-friendly JSON superset. Indentation-based. The config file format for Docker Compose, Kubernetes, GitHub Actions, Ansible.

```yaml
name: hal
age: 30
skills:
  - python
  - rust
active: true
address: ~
```

:::caution
YAML's gotchas:
- `NO` is boolean false, `yes` is boolean true. So is `on`/`off`. Quote strings that could be misinterpreted.
- Indentation errors are silent and produce wrong structure.
- `Norway: NO` → `{"Norway": false}`. Quote it: `Norway: "NO"`.
- Complex YAML is harder to read than the JSON it replaces. Keep it flat.
:::

### CSV

Tabular data. Simple but ambiguous.

```
name,age,city
hal,30,"New York"
"O'Brien, Jim",45,Boston
```

Problems: no standard for escaping commas inside fields, newlines in quoted fields, encoding. RFC 4180 tries to standardize but not all tools follow it. Fine for simple data exchange, dangerous for anything complex.

### TOML

Explicit, unambiguous config format. Rust's `Cargo.toml`, Python's `pyproject.toml`.

```toml
[package]
name = "myapp"
version = "0.1.0"

[dependencies]
serde = { version = "1.0", features = ["derive"] }
```

TOML is what YAML should have been: explicit types, no ambiguous booleans, clear nesting. Good for config. Not designed for data exchange.

## Binary Formats

### Protocol Buffers (protobuf)

Google's schema-defined binary format. Fast, compact, strongly typed.

```protobuf
syntax = "proto3";

message Person {
  string name = 1;
  int32 age = 2;
  repeated string skills = 3;
}
```

Requires a `.proto` schema file. Compile to language-specific code with `protoc`. Field numbers (not names) are encoded — this is how backward compatibility works. Add new fields with new numbers, never reuse old numbers.

Used in gRPC for service-to-service communication. 3-10x smaller and faster than JSON.

### MessagePack

Binary JSON. Same data model (maps, arrays, strings, numbers, booleans, nil), smaller encoding.

```python
import msgpack
data = {"name": "hal", "age": 30}
packed = msgpack.packb(data)    # 18 bytes vs ~27 bytes JSON
unpacked = msgpack.unpackb(packed)
```

No schema required. Drop-in replacement for JSON when you need speed and don't need human readability.

### CBOR (Concise Binary Object Representation)

Binary JSON standardized by IETF (RFC 8949). Designed for constrained environments — IoT, embedded. Self-describing, no schema needed. Supports binary data natively (unlike JSON).

### BSON (Binary JSON)

MongoDB's wire format. Extends JSON with date, binary, ObjectId types. Designed for fast traversal — you can skip fields without parsing them.

## Key Concepts

### Schema vs Schema-less

| | Schema (protobuf, XML+XSD) | Schema-less (JSON, MessagePack) |
|---|---|---|
| Safety | Compiler catches type errors | Runtime errors |
| Evolution | Explicit versioning rules | Hope for the best |
| Documentation | Schema IS the docs | Need separate docs |
| Flexibility | Add fields carefully | Add anything anytime |

:::tip
Use schema-defined formats (protobuf) for service boundaries — where one team's output is another team's input. Use schema-less formats (JSON) for internal, rapidly-changing data where flexibility matters more than safety.
:::

### Versioning and Compatibility

What happens when the schema changes?

- **Backward compatible**: new code can read old data. Add fields with defaults, never remove required fields.
- **Forward compatible**: old code can read new data. Ignore unknown fields, don't fail on missing optional fields.
- **Protobuf**: both, by design. Field numbers are stable. New fields get new numbers. Old code ignores unknown numbers.
- **JSON**: forward compatible if you ignore unknown keys (most parsers do). Backward compatible if you handle missing keys.

### Endianness

Byte order for multi-byte values. `0x01020304` stored as:
- **Big-endian**: `01 02 03 04` (network byte order)
- **Little-endian**: `04 03 02 01` (x86, ARM in default mode)

Binary formats must specify endianness. Network protocols use big-endian (RFC 1700). Protobuf uses varint encoding (variable-length, avoids the problem entirely).

### Security

:::danger
**Never deserialize untrusted data into executable objects.**

- **Python `pickle`**: arbitrary code execution by design. `pickle.loads(untrusted)` = RCE.
- **Java `ObjectInputStream`**: decades of CVEs. Deserialization of untrusted data triggers gadget chains.
- **YAML `yaml.load()`**: can instantiate arbitrary Python objects. Use `yaml.safe_load()`.
- **PHP `unserialize()`**: object injection attacks.

Safe formats for untrusted data: JSON (parsed to primitives), protobuf (schema-constrained), MessagePack (to primitives). The format must produce only data, never code.
:::

## When to Use What

| Need | Use | Why |
|------|-----|-----|
| Human-readable API | JSON | Universal support, readable, good enough |
| Config files | TOML or YAML | Human-writable, supports comments |
| High-performance RPC | Protobuf + gRPC | 3-10x faster than JSON, typed, streaming |
| Tabular data | CSV (simple) or Parquet (large) | CSV is universal; Parquet is columnar, compressed |
| Embedded/IoT | CBOR or MessagePack | Small, fast, low memory |
| Document database | BSON | MongoDB native, fast field access |
| Cross-language data exchange | JSON or Protobuf | Widest language support |

## Size Comparison

Same data (`{"name":"hal","age":30,"active":true}`):

| Format | Approximate size |
|--------|-----------------|
| JSON | 38 bytes |
| MessagePack | 24 bytes |
| Protobuf | 12 bytes |
| CBOR | 25 bytes |
| XML | 75 bytes |

Protobuf wins on size because field names are replaced by 1-byte field numbers and values use varint encoding. The tradeoff: you need the schema to decode it.

## Experiment

1. Serialize the same data structure in JSON, YAML, MessagePack, and protobuf. Compare byte sizes.
2. Measure parse speed: deserialize each format 100,000 times. JSON will be slowest. Protobuf fastest.
3. Try `pickle.loads()` on a crafted payload to see why it's dangerous (in a sandbox).
4. Add a field to a protobuf schema and verify old serialized data still decodes correctly.

## Connections

- [Cloud and Distributed Systems](/infrastructure/cloud) — APIs use JSON, gRPC uses protobuf, config uses YAML
- [Regular Expressions](/craft/regex) — parsing text-serialized data
- Networking — every protocol defines its wire format (HTTP headers are text-serialized, TCP is binary)
- Python / C — serialization libraries, memory layout vs wire format
