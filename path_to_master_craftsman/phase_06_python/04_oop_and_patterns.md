# OOP and Design Patterns

## Classes and Objects (7.8a-c)

A class is a blueprint. An object is an instance. Same concept as C structs with function pointers, except Python bakes it into the language.

```python
class Socket:
    def __init__(self, host, port):   # constructor (7.8g)
        self.host = host              # instance attributes
        self.port = port
        self._connected = False       # convention: _ prefix = "private"

    def connect(self):                # method: first param is always self (7.8h)
        self._connected = True
        print(f"connected to {self.host}:{self.port}")

    def send(self, data):
        if not self._connected:
            raise RuntimeError("not connected")
        print(f"sent {len(data)} bytes")

sock = Socket("10.0.0.1", 4444)      # __init__ called automatically
sock.connect()
sock.send(b"\x90" * 100)
```

**`self` (7.8h):** Every method receives the instance as the first argument. It's explicit, not hidden like C++'s `this`. The name `self` is convention, not syntax --- but always use it.

**`__init__` (7.8g):** The initializer, not the constructor. `__new__` is the actual constructor (creates the object). `__init__` sets up state on the already-created object. In practice, you only write `__init__`.

## Why OOP (7.8d)

Encapsulation: group data and behavior. A `Socket` carries its host, port, and connection state together. Inheritance: build specialized types from general ones. Polymorphism: different types, same interface.

OOP is not the goal. Clear, maintainable code is. Use classes when state and behavior belong together. Use plain functions when they don't.

## Inheritance and super() (7.8e-f)

```python
class Transport:
    def __init__(self, host, port):
        self.host = host
        self.port = port

    def connect(self):
        raise NotImplementedError   # abstract method

    def close(self):
        print("closed")

class TCPTransport(Transport):
    def __init__(self, host, port, timeout=30):
        super().__init__(host, port)  # call parent __init__
        self.timeout = timeout

    def connect(self):                # override parent method
        print(f"TCP connect to {self.host}:{self.port} (timeout={self.timeout})")

class UDPTransport(Transport):
    def connect(self):
        print(f"UDP connect to {self.host}:{self.port}")
```

`super()` returns a proxy to the parent class. Use it to call overridden methods. Python supports multiple inheritance (MRO --- Method Resolution Order, C3 linearization), but keep it simple: prefer single inheritance or composition.

```python
# Polymorphism: same interface, different behavior
def establish(transport):
    transport.connect()       # works with TCP, UDP, or any subclass

establish(TCPTransport("10.0.0.1", 443))
establish(UDPTransport("10.0.0.1", 53))
```

## Getters, Setters, and @property (7.8i)

Python doesn't have `private`. Convention: `_name` means "don't touch from outside." Enforce access control with `@property`:

```python
class Config:
    def __init__(self, port):
        self._port = port     # internal storage

    @property
    def port(self):           # getter: accessed as config.port
        return self._port

    @port.setter
    def port(self, value):    # setter: config.port = 8080
        if not 0 <= value <= 65535:
            raise ValueError(f"invalid port: {value}")
        self._port = value

    @port.deleter
    def port(self):           # deleter: del config.port
        self._port = 0

config = Config(8080)
print(config.port)     # calls getter: 8080
config.port = 443      # calls setter
config.port = -1       # raises ValueError
```

This is Python's answer to Java-style getters/setters. The caller uses attribute syntax. The class controls access.

## Class Attributes (7.8j)

Instance attributes live on `self`. Class attributes live on the class and are shared by all instances.

```python
class Connection:
    max_connections = 100         # class attribute
    _active = 0

    def __init__(self, host):
        self.host = host          # instance attribute
        Connection._active += 1

    def close(self):
        Connection._active -= 1

    @classmethod
    def active_count(cls):        # class method: receives class, not instance
        return cls._active

    @staticmethod
    def is_valid_host(host):      # static method: no self, no cls
        return len(host) > 0

c1 = Connection("A")
c2 = Connection("B")
Connection.active_count()         # 2
Connection.max_connections        # 100
```

## Dunder Methods (Magic Methods)

Methods surrounded by double underscores customize object behavior.

```python
class Packet:
    def __init__(self, data):
        self.data = data

    def __len__(self):
        return len(self.data)

    def __repr__(self):              # for developers: unambiguous
        return f"Packet({self.data!r})"

    def __str__(self):               # for users: readable
        return f"Packet({len(self.data)} bytes)"

    def __add__(self, other):        # p1 + p2
        return Packet(self.data + other.data)

    def __eq__(self, other):         # p1 == p2
        return self.data == other.data

    def __hash__(self):              # required if __eq__ is defined and you want dict keys
        return hash(self.data)

p = Packet(b"\x41\x41")
len(p)                               # calls __len__: 2
print(p)                             # calls __str__
```

## Design Patterns

### Factory Pattern (7.8k)

A function or method that creates objects without exposing the exact class. Decouples creation from usage.

```python
class Payload:
    def __init__(self, data):
        self.data = data
    def execute(self):
        raise NotImplementedError

class ShellPayload(Payload):
    def execute(self):
        print(f"exec shell: {self.data}")

class MeterpreterPayload(Payload):
    def execute(self):
        print(f"exec meterpreter: {self.data}")

def create_payload(ptype, data):
    """Factory function --- caller doesn't need to know the classes."""
    registry = {
        "shell": ShellPayload,
        "meterpreter": MeterpreterPayload,
    }
    cls = registry.get(ptype)
    if cls is None:
        raise ValueError(f"unknown payload type: {ptype}")
    return cls(data)

payload = create_payload("shell", "/bin/sh")
payload.execute()
```

### Singleton Pattern (7.8l)

Exactly one instance of a class. Useful for configuration, connection pools, or shared state.

```python
class Database:
    _instance = None

    def __new__(cls, *args, **kwargs):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self, dsn="default"):
        self.dsn = dsn

db1 = Database("postgres://localhost/ops")
db2 = Database("postgres://localhost/other")
print(db1 is db2)   # True --- same object
print(db1.dsn)       # "postgres://localhost/other" --- __init__ ran twice
```

Note: `__init__` runs every time. Guard against re-initialization if needed:

```python
class Database:
    _instance = None

    def __new__(cls, *args, **kwargs):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self, dsn="default"):
        if self._initialized:
            return
        self.dsn = dsn
        self._initialized = True
```

### Adapter Pattern (7.8m)

Wraps an incompatible interface so it can be used where a different interface is expected. Translates calls.

```python
class OldLogger:
    """Legacy interface you can't change."""
    def write_log(self, level, message):
        print(f"[{level}] {message}")

class NewLoggerInterface:
    """Interface your code expects."""
    def info(self, msg): raise NotImplementedError
    def error(self, msg): raise NotImplementedError

class LoggerAdapter(NewLoggerInterface):
    """Adapts OldLogger to NewLoggerInterface."""
    def __init__(self, old_logger):
        self._logger = old_logger

    def info(self, msg):
        self._logger.write_log("INFO", msg)

    def error(self, msg):
        self._logger.write_log("ERROR", msg)

# Usage: your code only knows NewLoggerInterface
logger = LoggerAdapter(OldLogger())
logger.info("operation complete")
logger.error("connection lost")
```

### Bridge Pattern (7.8n)

Separates abstraction from implementation. The abstraction holds a reference to an implementation object, delegating work to it. This lets both vary independently.

```python
# Implementation hierarchy
class Encryptor:
    def encrypt(self, data): raise NotImplementedError
    def decrypt(self, data): raise NotImplementedError

class XOREncryptor(Encryptor):
    def __init__(self, key):
        self.key = key
    def encrypt(self, data):
        return bytes(b ^ self.key for b in data)
    def decrypt(self, data):
        return self.encrypt(data)  # XOR is its own inverse

class AESEncryptor(Encryptor):
    def __init__(self, key):
        self.key = key
    def encrypt(self, data):
        print(f"AES encrypt {len(data)} bytes")
        return data  # placeholder
    def decrypt(self, data):
        print(f"AES decrypt {len(data)} bytes")
        return data

# Abstraction hierarchy
class Channel:
    def __init__(self, encryptor):
        self._enc = encryptor       # bridge to implementation

    def send(self, data):
        encrypted = self._enc.encrypt(data)
        self._transmit(encrypted)

    def _transmit(self, data):
        raise NotImplementedError

class TCPChannel(Channel):
    def _transmit(self, data):
        print(f"TCP send {len(data)} bytes")

class UDPChannel(Channel):
    def _transmit(self, data):
        print(f"UDP send {len(data)} bytes")

# Any channel with any encryptor --- both dimensions are independent
tcp_xor = TCPChannel(XOREncryptor(0x42))
udp_aes = UDPChannel(AESEncryptor(b"key"))

tcp_xor.send(b"hello")
udp_aes.send(b"hello")
```

The bridge pattern differs from adapter: adapter makes an existing interface compatible. Bridge designs the separation upfront, allowing both sides to evolve independently.
