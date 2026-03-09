# Binary Search Trees

## Trees

A tree is a connected acyclic graph where one node is designated the root. Every node has zero or more children. A node with no children is a leaf. The number of edges from root to a node is its depth. The maximum depth is the tree's height.

A **binary tree** restricts every node to at most two children: left and right. A **binary search tree** (BST) adds an ordering invariant:

- For any node N: every value in N's left subtree < N's value
- For any node N: every value in N's right subtree > N's value

This invariant makes search O(h) where h is the tree height. For a balanced tree, h = log(n). For a degenerate tree (every node has one child), h = n and you have a linked list.

```
Balanced BST (h=3):          Degenerate BST (h=5):

        50                          10
       /  \                           \
     30    70                          20
    / \   / \                            \
  20  40 60  80                          30
                                           \
                                           40
                                             \
                                             50
```

Both hold the same values. The balanced tree finds any value in 3 comparisons. The degenerate tree takes 5. Balance matters.

## Full BST Implementation

```c
/* bst.h */
#ifndef BST_H
#define BST_H

#include <stddef.h>

typedef struct bst_node {
    void            *data;
    struct bst_node *left;
    struct bst_node *right;
} bst_node_t;

typedef int  (*cmp_fn)(const void *a, const void *b);
typedef void (*free_fn)(void *data);
typedef void (*visit_fn)(const void *data);

typedef struct bst {
    bst_node_t *root;
    cmp_fn      cmp;       /* comparator: negative if a<b, 0 if equal, positive if a>b */
    size_t      count;
} bst_t;

bst_t      *bst_create(cmp_fn cmp);
bst_t      *bst_create_n(cmp_fn cmp, void **items, size_t n);
int         bst_insert(bst_t *tree, void *data);
bst_node_t *bst_find(bst_t *tree, const void *target);
int         bst_remove(bst_t *tree, const void *target, free_fn ff);
void        bst_remove_all(bst_t *tree, free_fn ff);
void        bst_destroy(bst_t *tree, free_fn ff);

void bst_inorder(bst_t *tree, visit_fn fn);
void bst_preorder(bst_t *tree, visit_fn fn);
void bst_postorder(bst_t *tree, visit_fn fn);

int  bst_height(bst_t *tree);

#endif
```

```c
/* bst.c */
#include <stdlib.h>
#include <stdio.h>
#include "bst.h"

/* 8.3a: Create empty BST */
bst_t *bst_create(cmp_fn cmp) {
    bst_t *tree = calloc(1, sizeof(bst_t));
    tree->cmp = cmp;
    return tree;
}

/* Insert a single node (recursive helper) */
static bst_node_t *insert_node(bst_node_t *node, void *data, cmp_fn cmp) {
    if (!node) {
        bst_node_t *n = malloc(sizeof(bst_node_t));
        n->data  = data;
        n->left  = NULL;
        n->right = NULL;
        return n;
    }

    int result = cmp(data, node->data);
    if (result < 0)
        node->left = insert_node(node->left, data, cmp);
    else if (result > 0)
        node->right = insert_node(node->right, data, cmp);
    /* result == 0: duplicate, do not insert */

    return node;
}

int bst_insert(bst_t *tree, void *data) {
    size_t old_count = tree->count;
    tree->root = insert_node(tree->root, data, tree->cmp);
    tree->count++;  /* simplified: always increment */
    return (tree->count != old_count) ? 0 : -1;
}

/* 8.3a: Create BST with n items */
bst_t *bst_create_n(cmp_fn cmp, void **items, size_t n) {
    bst_t *tree = bst_create(cmp);
    for (size_t i = 0; i < n; i++)
        bst_insert(tree, items[i]);
    return tree;
}

/* 8.3c: Locate an item */
bst_node_t *bst_find(bst_t *tree, const void *target) {
    bst_node_t *cur = tree->root;
    while (cur) {
        int result = tree->cmp(target, cur->data);
        if (result == 0)      return cur;
        else if (result < 0)  cur = cur->left;
        else                  cur = cur->right;
    }
    return NULL;
}

/* 8.3b: Traversals */

static void inorder_walk(bst_node_t *node, visit_fn fn) {
    if (!node) return;
    inorder_walk(node->left, fn);
    fn(node->data);
    inorder_walk(node->right, fn);
}

static void preorder_walk(bst_node_t *node, visit_fn fn) {
    if (!node) return;
    fn(node->data);
    preorder_walk(node->left, fn);
    preorder_walk(node->right, fn);
}

static void postorder_walk(bst_node_t *node, visit_fn fn) {
    if (!node) return;
    postorder_walk(node->left, fn);
    postorder_walk(node->right, fn);
    fn(node->data);
}

void bst_inorder(bst_t *tree, visit_fn fn)   { inorder_walk(tree->root, fn); }
void bst_preorder(bst_t *tree, visit_fn fn)   { preorder_walk(tree->root, fn); }
void bst_postorder(bst_t *tree, visit_fn fn)  { postorder_walk(tree->root, fn); }
```

### Traversal Order

For the tree:
```
        50
       /  \
     30    70
    / \      \
  20  40     80
```

- **In-order** (left, visit, right): 20 30 40 50 70 80 --- sorted order. This is the primary reason BSTs exist.
- **Pre-order** (visit, left, right): 50 30 20 40 70 80 --- useful for serializing a tree (rebuild by inserting in this order).
- **Post-order** (left, right, visit): 20 40 30 80 70 50 --- useful for deletion (children freed before parent).

```c
/* 8.3d: Remove an item */

/* Find the in-order successor (smallest in right subtree) */
static bst_node_t *find_min(bst_node_t *node) {
    while (node->left)
        node = node->left;
    return node;
}

static bst_node_t *remove_node(bst_node_t *node, const void *target,
                                cmp_fn cmp, free_fn ff, int *removed) {
    if (!node) return NULL;

    int result = cmp(target, node->data);
    if (result < 0) {
        node->left = remove_node(node->left, target, cmp, ff, removed);
    } else if (result > 0) {
        node->right = remove_node(node->right, target, cmp, ff, removed);
    } else {
        /* Found the node to remove */
        *removed = 1;

        /* Case 1: leaf node */
        if (!node->left && !node->right) {
            if (ff) ff(node->data);
            free(node);
            return NULL;
        }

        /* Case 2: one child */
        if (!node->left) {
            bst_node_t *right = node->right;
            if (ff) ff(node->data);
            free(node);
            return right;
        }
        if (!node->right) {
            bst_node_t *left = node->left;
            if (ff) ff(node->data);
            free(node);
            return left;
        }

        /* Case 3: two children.
         * Replace data with in-order successor, then remove the successor. */
        bst_node_t *successor = find_min(node->right);
        /* Swap data pointers (do NOT free the old data here,
         * the recursive call handles the successor node) */
        void *old_data = node->data;
        node->data = successor->data;
        successor->data = old_data;
        node->right = remove_node(node->right, old_data, cmp, ff, removed);
    }
    return node;
}

int bst_remove(bst_t *tree, const void *target, free_fn ff) {
    int removed = 0;
    tree->root = remove_node(tree->root, target, tree->cmp, ff, &removed);
    if (removed) tree->count--;
    return removed ? 0 : -1;
}

/* 8.3e: Remove all items */
static void free_subtree(bst_node_t *node, free_fn ff) {
    if (!node) return;
    free_subtree(node->left, ff);
    free_subtree(node->right, ff);
    if (ff) ff(node->data);
    free(node);
}

void bst_remove_all(bst_t *tree, free_fn ff) {
    free_subtree(tree->root, ff);
    tree->root = NULL;
    tree->count = 0;
}

/* 8.3g: Destroy */
void bst_destroy(bst_t *tree, free_fn ff) {
    bst_remove_all(tree, ff);
    free(tree);
}

/* Height calculation */
static int node_height(bst_node_t *node) {
    if (!node) return -1;  /* empty tree has height -1 */
    int lh = node_height(node->left);
    int rh = node_height(node->right);
    return 1 + (lh > rh ? lh : rh);
}

int bst_height(bst_t *tree) {
    return node_height(tree->root);
}
```

### Using It

```c
/* bst_demo.c */
#include <stdio.h>
#include "bst.h"

int int_cmp(const void *a, const void *b) {
    return *(const int *)a - *(const int *)b;
}

void int_print(const void *data) {
    printf("%d ", *(const int *)data);
}

int main(void) {
    int vals[] = {50, 30, 70, 20, 40, 80, 60};
    void *ptrs[7];
    for (int i = 0; i < 7; i++)
        ptrs[i] = &vals[i];

    bst_t *tree = bst_create_n(int_cmp, ptrs, 7);

    printf("In-order:    "); bst_inorder(tree, int_print);   printf("\n");
    printf("Pre-order:   "); bst_preorder(tree, int_print);  printf("\n");
    printf("Post-order:  "); bst_postorder(tree, int_print); printf("\n");
    printf("Height: %d\n", bst_height(tree));

    int target = 40;
    bst_node_t *found = bst_find(tree, &target);
    printf("Find 40: %s\n", found ? "found" : "not found");

    bst_remove(tree, &target, NULL);
    printf("After removing 40, in-order: ");
    bst_inorder(tree, int_print);
    printf("\n");

    /* Remove node with two children */
    int root_val = 50;
    bst_remove(tree, &root_val, NULL);
    printf("After removing 50, in-order: ");
    bst_inorder(tree, int_print);
    printf("\n");

    bst_destroy(tree, NULL);
    return 0;
}
```

## Balanced BST: The AVL Concept

An unbalanced BST is an expensive linked list. Insertion order determines shape: inserting 1, 2, 3, 4, 5 in order produces a degenerate right-spine tree with O(n) lookup.

An **AVL tree** (Adelson-Velsky and Landis, 1962) maintains balance by tracking the height difference between left and right subtrees of every node. This difference is the **balance factor**:

```
balance_factor(node) = height(node->left) - height(node->right)
```

The AVL invariant: for every node, `|balance_factor| <= 1`. When an insertion or deletion violates this, rotations restore balance.

### Rotations

There are four cases, handled by two rotation primitives:

**Right rotation** (left-heavy, balance factor = +2):
```
        y              x
       / \            / \
      x   C   →     A   y
     / \                / \
    A   B              B   C
```

**Left rotation** (right-heavy, balance factor = -2):
```
      x                y
     / \              / \
    A   y     →      x   C
       / \          / \
      B   C        A   B
```

**Left-Right** (left child is right-heavy): left-rotate the child, then right-rotate the node.

**Right-Left** (right child is left-heavy): right-rotate the child, then left-rotate the node.

```c
/* AVL rotation helpers (conceptual, integrate into insert/remove) */

static bst_node_t *rotate_right(bst_node_t *y) {
    bst_node_t *x  = y->left;
    bst_node_t *B  = x->right;
    x->right = y;
    y->left  = B;
    return x;   /* x is the new root of this subtree */
}

static bst_node_t *rotate_left(bst_node_t *x) {
    bst_node_t *y  = x->right;
    bst_node_t *B  = y->left;
    y->left  = x;
    x->right = B;
    return y;   /* y is the new root of this subtree */
}

static int balance_factor(bst_node_t *node) {
    if (!node) return 0;
    return node_height(node->left) - node_height(node->right);
}

/* After insert/remove, rebalance if needed */
static bst_node_t *rebalance(bst_node_t *node) {
    int bf = balance_factor(node);

    /* Left-heavy */
    if (bf > 1) {
        if (balance_factor(node->left) < 0)
            node->left = rotate_left(node->left);  /* left-right case */
        return rotate_right(node);
    }

    /* Right-heavy */
    if (bf < -1) {
        if (balance_factor(node->right) > 0)
            node->right = rotate_right(node->right);  /* right-left case */
        return rotate_left(node);
    }

    return node;  /* already balanced */
}
```

With rebalancing, the tree height is always O(log n). Every operation (insert, find, remove) stays O(log n) worst case. The cost: one or two rotations per insert/delete, and storing height or balance factor in each node.

Other self-balancing trees: Red-Black trees (used by Linux kernel's `rbtree`, glibc's `map`), B-trees (used by databases and filesystems), and splay trees (amortized O(log n) with no stored metadata).

## Complexity

| Operation | Balanced BST  | Unbalanced BST (worst) |
|-----------|--------------|------------------------|
| Insert    | O(log n)     | O(n)                   |
| Find      | O(log n)     | O(n)                   |
| Remove    | O(log n)     | O(n)                   |
| In-order  | O(n)         | O(n)                   |
| Space     | O(n)         | O(n)                   |

---

**You should now be able to:**

- [ ] Explain the BST ordering invariant and why it enables fast search
- [ ] Implement a BST with insert, find, remove (all three cases), and destroy
- [ ] Perform in-order, pre-order, and post-order traversals and state what each produces
- [ ] Handle BST deletion when the node has two children (in-order successor strategy)
- [ ] Explain why insertion order affects tree shape and performance
- [ ] Describe AVL balance factor and the four rotation cases
- [ ] State the complexity difference between balanced and unbalanced BSTs
- [ ] Use void* and comparator function pointers for type-generic BST operations
