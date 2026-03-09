# Linked Lists and Circular Linked Lists

## The Core Idea

An array stores elements contiguously in memory. Insert in the middle? Shift everything after it. Delete from the middle? Shift everything after it. O(n) cost for structural changes.

A linked list stores each element in its own heap-allocated node, connected by pointers. Insert or delete anywhere by rewiring pointers. O(1) structural changes once you have a pointer to the location. The tradeoff: you lose O(1) random access and pay a pointer per node in overhead.

## Singly Linked List Node

```c
typedef struct node {
    void        *data;   /* generic: point to any type */
    struct node *next;
} node_t;
```

`void *data` makes this generic. The list does not know or care what type it holds. The caller passes comparison functions when needed.

## Circular Linked List: Full Implementation

A circular linked list has no NULL terminator. The last node's `next` points back to the first. This enables continuous traversal and is used in schedulers, round-robin systems, and ring buffers.

We track a single `tail` pointer. `tail->next` is always the head. This gives O(1) access to both ends.

```c
/* circular_list.h */
#ifndef CIRCULAR_LIST_H
#define CIRCULAR_LIST_H

#include <stddef.h>

typedef struct cnode {
    void         *data;
    struct cnode *next;
} cnode_t;

typedef struct clist {
    cnode_t *tail;    /* tail->next == head */
    size_t   count;
} clist_t;

/* Function pointer types for generic operations */
typedef int  (*cmp_fn)(const void *a, const void *b);
typedef void (*free_fn)(void *data);
typedef void (*print_fn)(const void *data);

clist_t *clist_create(void);
void     clist_append(clist_t *list, void *data);
clist_t *clist_create_n(void **items, size_t n);
void     clist_traverse(clist_t *list, print_fn pf);
cnode_t *clist_find(clist_t *list, const void *target, cmp_fn cmp);
void     clist_sort(clist_t *list, cmp_fn cmp);
int      clist_remove(clist_t *list, const void *target, cmp_fn cmp, free_fn ff);
int      clist_insert_after(clist_t *list, const void *target, void *data, cmp_fn cmp);
void     clist_remove_all(clist_t *list, free_fn ff);
void     clist_destroy(clist_t *list, free_fn ff);

#endif
```

```c
/* circular_list.c */
#include <stdlib.h>
#include <stdio.h>
#include "circular_list.h"

/* 8.2a: Create empty list */
clist_t *clist_create(void) {
    clist_t *list = calloc(1, sizeof(clist_t));
    return list;  /* tail is NULL, count is 0 */
}

/* Append one item (used by create_n and general insertion) */
void clist_append(clist_t *list, void *data) {
    cnode_t *node = malloc(sizeof(cnode_t));
    node->data = data;

    if (!list->tail) {
        node->next = node;      /* single node points to itself */
        list->tail = node;
    } else {
        node->next = list->tail->next;  /* new node points to head */
        list->tail->next = node;        /* old tail points to new node */
        list->tail = node;              /* new node becomes tail */
    }
    list->count++;
}

/* 8.2a: Create with n items */
clist_t *clist_create_n(void **items, size_t n) {
    clist_t *list = clist_create();
    for (size_t i = 0; i < n; i++)
        clist_append(list, items[i]);
    return list;
}

/* 8.2b: Navigate/traverse - visit every node exactly once */
void clist_traverse(clist_t *list, print_fn pf) {
    if (!list->tail) return;
    cnode_t *cur = list->tail->next;  /* start at head */
    do {
        pf(cur->data);
        cur = cur->next;
    } while (cur != list->tail->next);  /* stop when we wrap */
}

/* 8.2c: Find first occurrence */
cnode_t *clist_find(clist_t *list, const void *target, cmp_fn cmp) {
    if (!list->tail) return NULL;
    cnode_t *cur = list->tail->next;
    do {
        if (cmp(cur->data, target) == 0)
            return cur;
        cur = cur->next;
    } while (cur != list->tail->next);
    return NULL;
}

/* 8.2d: Sort using function pointer (insertion sort - simple, stable) */
void clist_sort(clist_t *list, cmp_fn cmp) {
    if (!list->tail || list->count < 2) return;

    /* Detach into a regular linked list for sorting */
    cnode_t *head = list->tail->next;
    list->tail->next = NULL;  /* break the circle */

    cnode_t *sorted = NULL;
    cnode_t *cur = head;

    while (cur) {
        cnode_t *next = cur->next;

        if (!sorted || cmp(cur->data, sorted->data) <= 0) {
            cur->next = sorted;
            sorted = cur;
        } else {
            cnode_t *s = sorted;
            while (s->next && cmp(cur->data, s->next->data) > 0)
                s = s->next;
            cur->next = s->next;
            s->next = cur;
        }
        cur = next;
    }

    /* Rebuild circle: find new tail, link it to head */
    head = sorted;
    cnode_t *tail = sorted;
    while (tail->next)
        tail = tail->next;
    tail->next = head;
    list->tail = tail;
}

/* 8.2e: Remove first item matching target. Returns 1 if found, 0 if not. */
int clist_remove(clist_t *list, const void *target, cmp_fn cmp, free_fn ff) {
    if (!list->tail) return 0;

    cnode_t *prev = list->tail;
    cnode_t *cur  = list->tail->next;  /* head */

    do {
        if (cmp(cur->data, target) == 0) {
            if (list->count == 1) {
                /* Removing the only node */
                list->tail = NULL;
            } else {
                prev->next = cur->next;
                if (cur == list->tail)
                    list->tail = prev;
            }
            if (ff) ff(cur->data);
            free(cur);
            list->count--;
            return 1;
        }
        prev = cur;
        cur  = cur->next;
    } while (cur != list->tail->next);

    return 0;
}

/* 8.2f: Insert new data after the first node matching target */
int clist_insert_after(clist_t *list, const void *target, void *data, cmp_fn cmp) {
    cnode_t *found = clist_find(list, target, cmp);
    if (!found) return 0;

    cnode_t *node = malloc(sizeof(cnode_t));
    node->data = data;
    node->next = found->next;
    found->next = node;

    if (found == list->tail)
        list->tail = node;   /* inserted after tail = new tail */

    list->count++;
    return 1;
}

/* 8.2g: Remove all items (list remains usable, just empty) */
void clist_remove_all(clist_t *list, free_fn ff) {
    if (!list->tail) return;
    cnode_t *cur = list->tail->next;  /* head */
    list->tail->next = NULL;          /* break circle */

    while (cur) {
        cnode_t *next = cur->next;
        if (ff) ff(cur->data);
        free(cur);
        cur = next;
    }
    list->tail = NULL;
    list->count = 0;
}

/* 8.2h: Destroy the list entirely (free the list struct too) */
void clist_destroy(clist_t *list, free_fn ff) {
    clist_remove_all(list, ff);
    free(list);
}
```

### Using It

```c
/* main.c */
#include <stdio.h>
#include <stdlib.h>
#include "circular_list.h"

int int_cmp(const void *a, const void *b) {
    return *(const int *)a - *(const int *)b;
}

void int_print(const void *data) {
    printf("%d ", *(const int *)data);
}

int main(void) {
    int vals[] = {50, 20, 40, 10, 30};
    void *ptrs[5];
    for (int i = 0; i < 5; i++)
        ptrs[i] = &vals[i];

    clist_t *list = clist_create_n(ptrs, 5);

    printf("Original:  ");
    clist_traverse(list, int_print);
    printf("\n");

    clist_sort(list, int_cmp);
    printf("Sorted:    ");
    clist_traverse(list, int_print);
    printf("\n");

    int target = 30;
    cnode_t *found = clist_find(list, &target, int_cmp);
    if (found) printf("Found: %d\n", *(int *)found->data);

    int new_val = 25;
    clist_insert_after(list, &target, &new_val, int_cmp);
    printf("After insert 25 after 30: ");
    clist_traverse(list, int_print);
    printf("\n");

    clist_remove(list, &target, int_cmp, NULL);
    printf("After remove 30: ");
    clist_traverse(list, int_print);
    printf("\n");

    clist_destroy(list, NULL);  /* NULL free_fn: data is stack-allocated */
    return 0;
}
```

## Doubly Linked List

Each node has both `next` and `prev` pointers. This enables O(1) removal when you have a pointer to the node (no need to search for the predecessor) and backward traversal.

```c
typedef struct dnode {
    void         *data;
    struct dnode *next;
    struct dnode *prev;
} dnode_t;

typedef struct dlist {
    dnode_t *head;
    dnode_t *tail;
    size_t   count;
} dlist_t;

dlist_t *dlist_create(void) {
    return calloc(1, sizeof(dlist_t));
}

void dlist_push_back(dlist_t *list, void *data) {
    dnode_t *node = malloc(sizeof(dnode_t));
    node->data = data;
    node->next = NULL;
    node->prev = list->tail;

    if (list->tail)
        list->tail->next = node;
    else
        list->head = node;

    list->tail = node;
    list->count++;
}

/* O(1) removal when you have the node pointer */
void dlist_remove_node(dlist_t *list, dnode_t *node, free_fn ff) {
    if (node->prev)
        node->prev->next = node->next;
    else
        list->head = node->next;

    if (node->next)
        node->next->prev = node->prev;
    else
        list->tail = node->prev;

    if (ff) ff(node->data);
    free(node);
    list->count--;
}

void dlist_destroy(dlist_t *list, free_fn ff) {
    dnode_t *cur = list->head;
    while (cur) {
        dnode_t *next = cur->next;
        if (ff) ff(cur->data);
        free(cur);
        cur = next;
    }
    free(list);
}
```

The cost: two pointers per node instead of one. For a list of 8-byte pointers on 64-bit, that is 16 bytes of overhead per node (next + prev) versus 8 bytes for singly linked. When your data is small (an int), the overhead dominates. When your data is large (a struct with hundreds of bytes), it is negligible.

## Common Pitfalls

**Memory leaks**: every `malloc` needs a `free`. If you lose the pointer to a node (overwrite it, return without freeing), that memory is gone until the process exits.

**Dangling pointers**: after `free(node)`, the pointer still holds the old address. Dereferencing it is undefined behavior. Set pointers to NULL after freeing.

**Off-by-one in circular lists**: forgetting the `do...while` pattern. A `while (cur != head)` loop starting at head executes zero times. You must do at least one iteration, then check.

**Forgetting to update tail**: when removing the tail node in a circular list, you must update `list->tail`. When inserting after the tail, the new node becomes the tail.

**Not handling the single-node case**: a circular list with one node has `node->next == node`. Removing it must set `tail = NULL`, not leave a dangling self-reference.

**Using after free**: traversing a list while freeing its nodes. Save `next` before freeing `cur`:

```c
/* WRONG: */
while (cur) { free(cur); cur = cur->next; }  /* cur->next reads freed memory */

/* RIGHT: */
while (cur) { cnode_t *next = cur->next; free(cur); cur = next; }
```

---

**You should now be able to:**

- [ ] Implement a singly linked list with void* data from scratch
- [ ] Implement a circular linked list with all operations: create, traverse, find, sort, insert, remove, destroy
- [ ] Implement a doubly linked list and explain when it is preferable to singly linked
- [ ] Explain why circular lists need a do...while traversal pattern
- [ ] Identify and avoid the common linked list pitfalls: leaks, dangling pointers, off-by-one
- [ ] Use function pointers to make list operations generic (comparator, free, print)
- [ ] State the time complexity of insert, delete, and search for each list variant
