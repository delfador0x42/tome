# Testing

## Why Testing Exists

You write code. It works on your machine, with your inputs, today. Tomorrow you change a function. Something downstream breaks silently. You ship it. A user finds out.

Testing is the practice of writing code that checks your other code. Automated tests run in seconds and catch the break before it leaves your machine. Manual testing does not scale. If you can't run your full test suite in under a minute, you won't run it, and untested code is broken code you haven't discovered yet.

## Test-Driven Development (TDD)

TDD inverts the normal flow. You write the test first, watch it fail, then write the minimum code to make it pass.

The cycle:
1. **Red.** Write a test for behavior that doesn't exist yet. Run it. It fails.
2. **Green.** Write the simplest code that makes the test pass. Nothing more.
3. **Refactor.** Clean up the code. The test still passes. You haven't broken anything.

TDD forces you to think about the interface before the implementation. The test IS the specification. If you can't write a test, you don't understand the requirement.

## Continuous Integration (CI/CD)

CI means every commit triggers an automated build and test run. The pipeline:

```
commit → push → CI server pulls code → build → run tests → report pass/fail
```

If any test fails, the commit is rejected. The main branch always has passing tests. This is non-negotiable for professional software.

CD (Continuous Delivery/Deployment) extends this: passing code is automatically deployed to staging or production. But CI is the foundation. Without passing tests, CD is just automated shipping of bugs.

Tools: GitHub Actions, GitLab CI, Jenkins, Buildkite. The tool doesn't matter. The discipline does: every commit is tested, automatically, before it merges.

## Unit Tests vs Integration Tests

**Unit test:** tests one function or class in isolation. Dependencies are replaced with fakes (mocks, stubs). Fast --- thousands per second.

**Integration test:** tests multiple components working together. Uses real databases, real network calls, real file systems. Slower. Catches bugs that unit tests miss --- the components work individually but fail together.

**Functional test:** tests the system from the user's perspective. "Click this button, see that result." Slowest. Fewest of these.

The testing pyramid:

```
        /  Functional  \       few, slow, expensive
       /   Integration  \      some, moderate
      /    Unit tests     \    many, fast, cheap
     /______________________\
```

Write many unit tests, fewer integration tests, even fewer functional tests. If your unit tests are slow, something is wrong --- you're probably hitting the network or disk.

## Modular vs Monolithic Design

A monolithic function that reads a file, parses its contents, validates the data, transforms it, and writes output is impossible to unit test. You can't test the parser without the file I/O. You can't test the validator without the parser.

Modular design splits these into separate functions:

```python
def read_file(path: str) -> str: ...
def parse(raw: str) -> list[dict]: ...
def validate(records: list[dict]) -> list[dict]: ...
def transform(records: list[dict]) -> list[dict]: ...
def write_output(records: list[dict], path: str) -> None: ...
```

Now each function is independently testable. Pass in test data, check the output. No files, no network. Pure functions are the easiest to test: same input always produces the same output, no side effects.

Design rule: if a function is hard to test, it's doing too much. Split it.

## Arrange-Act-Assert

Every test has three phases:

1. **Arrange.** Set up the inputs and expected outputs.
2. **Act.** Call the function under test.
3. **Assert.** Check that the actual output matches the expected output.

```python
def test_addition():
    # Arrange
    a, b = 3, 7
    expected = 10

    # Act
    result = add(a, b)

    # Assert
    assert result == expected
```

This structure makes tests readable. Anyone can look at a test and understand what is being tested, what input was used, and what outcome was expected.

## Unit Testing in Python: pytest

`pytest` is the standard. Install with `pip install pytest`. It discovers files named `test_*.py` and functions named `test_*`. No boilerplate classes needed.

### The Module Under Test

```python
# tlv.py --- TLV encoder/decoder from our serialization module
import struct

def tlv_encode(type_id: int, value: bytes) -> bytes:
    if not (0 <= type_id <= 255):
        raise ValueError(f"type_id must fit in uint8: {type_id}")
    if len(value) > 65535:
        raise ValueError(f"value too long: {len(value)}")
    return struct.pack('!BH', type_id, len(value)) + value

def tlv_decode(data: bytes) -> list[tuple[int, bytes]]:
    entries = []
    off = 0
    while off + 3 <= len(data):
        type_id, length = struct.unpack('!BH', data[off:off+3])
        if off + 3 + length > len(data):
            raise ValueError(f"truncated TLV at offset {off}")
        entries.append((type_id, data[off+3:off+3+length]))
        off += 3 + length
    return entries

def tlv_encode_message(fields: dict[int, bytes]) -> bytes:
    return b''.join(tlv_encode(k, v) for k, v in fields.items())
```

### The Test Suite

```python
# test_tlv.py
import pytest
from tlv import tlv_encode, tlv_decode, tlv_encode_message

class TestTlvEncode:
    def test_basic_encode(self):
        result = tlv_encode(0x01, b'\xAA\xBB')
        # type=0x01, length=0x0002 (big-endian), value=0xAABB
        assert result == b'\x01\x00\x02\xAA\xBB'

    def test_empty_value(self):
        result = tlv_encode(0xFF, b'')
        assert result == b'\xFF\x00\x00'

    def test_type_out_of_range(self):
        with pytest.raises(ValueError, match="type_id must fit"):
            tlv_encode(256, b'\x00')

    def test_value_too_long(self):
        with pytest.raises(ValueError, match="value too long"):
            tlv_encode(0x01, b'\x00' * 65536)

class TestTlvDecode:
    def test_single_entry(self):
        data = b'\x01\x00\x03ABC'
        entries = tlv_decode(data)
        assert entries == [(0x01, b'ABC')]

    def test_multiple_entries(self):
        data = (
            b'\x01\x00\x02HI'
            b'\x02\x00\x01\x07'
        )
        entries = tlv_decode(data)
        assert len(entries) == 2
        assert entries[0] == (0x01, b'HI')
        assert entries[1] == (0x02, b'\x07')

    def test_truncated_raises(self):
        data = b'\x01\x00\x05AB'  # says length=5, only 2 bytes
        with pytest.raises(ValueError, match="truncated"):
            tlv_decode(data)

    def test_empty_input(self):
        assert tlv_decode(b'') == []

class TestRoundTrip:
    def test_single_field(self):
        original = b'hello world'
        encoded = tlv_encode(0x42, original)
        decoded = tlv_decode(encoded)
        assert decoded == [(0x42, original)]

    def test_multi_field(self):
        fields = {0x01: b'Alice', 0x02: bytes([30]), 0x03: b'\xDE\xAD'}
        wire = tlv_encode_message(fields)
        decoded = tlv_decode(wire)
        assert len(decoded) == 3
        decoded_dict = {t: v for t, v in decoded}
        for type_id, value in fields.items():
            assert decoded_dict[type_id] == value

    @pytest.mark.parametrize("value", [
        b'',
        b'\x00',
        b'\xFF' * 100,
        b'unicode: \xc3\xa9\xc3\xa0\xc3\xbc',
    ])
    def test_roundtrip_various_values(self, value):
        encoded = tlv_encode(0x01, value)
        decoded = tlv_decode(encoded)
        assert decoded[0][1] == value
```

Run with:

```bash
pytest test_tlv.py -v
```

### Key pytest Features Used Above

- **`pytest.raises(ExcType, match=...)`** --- assert a specific exception with a matching message.
- **`@pytest.mark.parametrize`** --- run one test function with multiple inputs. Cuts duplication.
- **Classes** --- group related tests. pytest discovers `Test*` classes automatically.
- **`-v`** --- verbose output, shows each test name and pass/fail.

### unittest (Standard Library)

`pytest` is preferred, but `unittest` ships with Python and you'll see it in older codebases.

```python
import unittest
from tlv import tlv_encode, tlv_decode

class TestTlvEncode(unittest.TestCase):
    def test_basic(self):
        result = tlv_encode(0x01, b'\xAA')
        self.assertEqual(result, b'\x01\x00\x01\xAA')

    def test_bad_type(self):
        with self.assertRaises(ValueError):
            tlv_encode(999, b'')

if __name__ == '__main__':
    unittest.main()
```

Differences from pytest: must subclass `unittest.TestCase`, use `self.assertEqual` instead of `assert`, no `parametrize` built-in.

## Code Coverage

Coverage measures which lines of code your tests execute. 100% line coverage doesn't mean your code is correct --- it means every line ran at least once. 60% coverage means 40% of your code has never been tested at all.

```bash
pip install pytest-cov
pytest --cov=tlv --cov-report=term-missing test_tlv.py
```

Output shows which lines were never hit. Focus on those. Branch coverage (`--cov-branch`) is stricter: it checks that both sides of every `if` were tested.

Coverage is a metric, not a goal. Don't write pointless tests to hit 100%. Do use it to find untested error paths. The errors you don't test are the errors that ship.

## Putting It Together

A professional test setup:

```
project/
    tlv.py
    test_tlv.py
    pyproject.toml      # or setup.cfg with [tool:pytest] section
    .github/
        workflows/
            ci.yml      # runs pytest on every push
```

```yaml
# .github/workflows/ci.yml
name: CI
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: pip install pytest pytest-cov
      - run: pytest --cov=tlv --cov-fail-under=80 -v
```

`--cov-fail-under=80` fails the CI build if coverage drops below 80%. The pipeline catches regressions before they reach main.

The cycle: write tests alongside code. Run them locally. Push. CI runs them again in a clean environment. If they pass, the code merges. If they fail, you fix before merging. This is the minimum bar for professional software. Everything else --- fuzzing, property-based testing, mutation testing --- builds on this foundation.
