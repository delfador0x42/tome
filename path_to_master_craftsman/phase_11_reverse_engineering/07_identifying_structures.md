# Identifying Data Structures in Disassembly

The compiler does not emit type information in stripped binaries.
You reconstruct types by observing access patterns. This is one of
the most important RE skills.

## Identifying Structs

A struct is a contiguous block of memory accessed at fixed offsets
from a base pointer.

```asm
; C equivalent:
; struct conn { int fd; char *buf; size_t len; int flags; };
; void process(struct conn *c) {
;     read(c->fd, c->buf, c->len);
;     c->flags |= 1;
; }

process:
    push rbx
    mov  rbx, rdi              ; rbx = struct conn *c
    mov  edi, [rbx]            ; arg1 = c->fd     (offset 0x00, 4 bytes)
    mov  rsi, [rbx+0x8]        ; arg2 = c->buf    (offset 0x08, 8 bytes)
    mov  rdx, [rbx+0x10]       ; arg3 = c->len    (offset 0x10, 8 bytes)
    call read
    or   dword [rbx+0x18], 1   ; c->flags |= 1    (offset 0x18, 4 bytes)
    pop  rbx
    ret
```

**Recovery process:**
1. Find a register that serves as a base pointer across multiple accesses
2. List every offset used with that base: 0x00, 0x08, 0x10, 0x18
3. Determine size of each access (dword=4, qword=8)
4. Note the gaps — padding from alignment
5. Name the fields based on how they are used

```
 Offset | Size | Access pattern       | Likely field
--------+------+----------------------+------------------
 0x00   | 4    | passed to read() fd  | int fd
 0x04   | 4    | (padding)            | —
 0x08   | 8    | passed as pointer    | char *buf
 0x10   | 8    | passed as size       | size_t len
 0x18   | 4    | OR'd with bitmask    | int flags
```

Total struct size: at least 0x1C (28 bytes), likely padded to 0x20 (32).

## Identifying Arrays

Arrays are accessed with a base + index * scale pattern:

```asm
; int arr[N]; sum = 0; for(i=0; i<n; i++) sum += arr[i];
    xor  eax, eax            ; sum = 0
    xor  ecx, ecx            ; i = 0
.loop:
    add  eax, [rdi+rcx*4]   ; sum += arr[i] (scale=4 → int array)
    inc  ecx
    cmp  ecx, esi            ; i < n
    jl   .loop
```

**Key indicators:**
- `scale * index` addressing: `[base + reg*4]` is int array,
  `[base + reg*8]` is pointer/long array, `[base + reg*1]` is byte array
- A loop counter that increments and is compared to a bound
- Same base register, varying index register

**Array of structs:**

```asm
; struct point { int x, y; };  points[i].y
    imul rax, rcx, 8          ; i * sizeof(struct point)
    mov  eax, [rdi+rax+4]     ; points[i].y (offset 4 within struct)
```

The `imul` by a non-power-of-2 or a multiply that does not match
standard scales (1, 2, 4, 8) suggests an array of structs where
the struct size is the multiplier.

## Identifying Linked Lists

A linked list node contains a pointer to the next node. In a loop,
the pointer is dereferenced and becomes the new base:

```asm
; struct node { int data; struct node *next; };
; while (node != NULL) { process(node->data); node = node->next; }
    test rdi, rdi             ; node == NULL?
    jz   .done
.loop:
    mov  edi_save, [rdi]      ; node->data (offset 0)
    ; ... use data ...
    mov  rdi, [rdi+0x8]       ; node = node->next (offset 8)
    test rdi, rdi
    jnz  .loop
.done:
```

**Key indicator:** `mov reg, [reg+offset]` where the same register
is both source and destination of the pointer chain. The offset is
the position of the "next" pointer within the node struct.

Doubly-linked lists have two pointer fields (next and prev). You
will see two adjacent pointer-sized slots in the struct layout.

## Identifying Vtables (C++ Virtual Dispatch)

C++ objects with virtual methods store a pointer to a vtable as
their first field (offset 0). The vtable is a read-only array
of function pointers in the .rodata section.

```asm
; obj->virtual_method(arg)
    mov  rax, [rdi]            ; rax = vtable pointer (first 8 bytes of object)
    mov  rax, [rax+0x10]       ; rax = vtable[2] (third virtual method)
    call rax                   ; indirect call through vtable
```

**Pattern:** Load a pointer from offset 0 of an object, use it as
a base to load a function pointer, then call that function pointer.
The first argument (RDI) is the `this` pointer.

```
 Object in memory          Vtable (.rodata)
 ┌──────────────┐          ┌──────────────┐
 │  vtable ptr ──────────→ │  ~Destructor │  [vtable+0x00]
 ├──────────────┤          ├──────────────┤
 │  field1      │          │  method1     │  [vtable+0x08]
 ├──────────────┤          ├──────────────┤
 │  field2      │          │  method2     │  [vtable+0x10]
 └──────────────┘          └──────────────┘
```

This is critical for exploitation: if you can overwrite the vtable
pointer or the vtable entries, you control the next virtual call.

## Recognizing String Operations

String operations have distinctive patterns:

```asm
; strlen — scan for zero byte
    xor  ecx, ecx
.scan:
    cmp  byte [rdi+rcx], 0
    je   .done
    inc  rcx
    jmp  .scan
.done:                        ; rcx = length
```

```asm
; strcmp — byte-by-byte comparison
.cmp_loop:
    movzx eax, byte [rdi]
    movzx ecx, byte [rsi]
    cmp   al, cl
    jne   .not_equal
    test  al, al
    jz    .equal              ; both reached null terminator
    inc   rdi
    inc   rsi
    jmp   .cmp_loop
```

```asm
; memcpy — often rep movsb or rep movsq
    mov  rcx, rdx             ; count
    rep  movsb                ; copy [rsi] → [rdi], rcx bytes
```

Compilers often inline these for small known sizes. For larger sizes,
they call libc functions — look for PLT calls to strlen, strcmp,
memcpy, memset.

## Pattern Recognition Summary

```
 Pattern in Assembly              | Data Structure
----------------------------------+-----------------------------
 Fixed offsets from base reg      | Struct
 base + reg*scale in a loop       | Array
 reg = [reg + offset] in a loop   | Linked list
 [obj+0] → pointer → func call   | Vtable (C++ virtual)
 Byte-by-byte scan for 0x00       | C string operation
 rep movsb/stosb                  | memcpy / memset
 Two pointers at adjacent offsets | Doubly-linked list node
 Function pointer at known offset | Callback / handler table
```

The more binaries you read, the faster these patterns become automatic.
There is no shortcut — read disassembly every day until the patterns
are reflexive.
