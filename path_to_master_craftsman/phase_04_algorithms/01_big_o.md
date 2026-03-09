# Big-O Notation and Complexity Analysis

## What Big-O Actually Means

Big-O describes how an algorithm's resource usage grows as input size grows. Not the exact time. Not the constant factors. The **growth rate** in the **worst case**.

When we say a function is O(n), we mean: as the input doubles, the work roughly doubles. When we say O(n^2), doubling input quadruples the work. The actual wall-clock time depends on hardware, cache behavior, branch prediction --- Big-O strips all that away and asks one question: **how does it scale?**

Formal definition: f(n) is O(g(n)) if there exist constants c > 0 and n0 such that f(n) <= c * g(n) for all n >= n0. In practice: drop the constants, drop the lower-order terms, keep the dominant term.

```
3n^2 + 7n + 42  ->  O(n^2)
500n             ->  O(n)
2^n + n^3        ->  O(2^n)
```

## The Common Classes

**O(1) --- Constant.** Work does not depend on input size. Array index access. Hash table lookup (amortized). Pushing onto a stack.

**O(log n) --- Logarithmic.** Each step cuts the problem in half. Binary search. Balanced BST lookup. 1 billion elements? ~30 steps.

**O(n) --- Linear.** Touch every element once. Linear search. Summing an array. One pass through a linked list.

**O(n log n) --- Linearithmic.** Divide-and-conquer sorts. Merge sort. Heap sort. Quick sort on average. This is the theoretical lower bound for comparison-based sorting.

**O(n^2) --- Quadratic.** Nested loops over input. Bubble sort. Insertion sort worst case. Comparing every pair.

**O(2^n) --- Exponential.** Every additional element doubles the work. Brute-force subset enumeration. Recursive fibonacci without memoization. Impractical beyond ~30 elements.

```
n         O(1)    O(log n)  O(n)      O(n log n)    O(n^2)        O(2^n)
10        1       3         10        33            100           1,024
100       1       7         100       664           10,000        1.27e30
1,000     1       10        1,000     9,966         1,000,000     (heat death)
1,000,000 1       20        1,000,000 19,931,568    10^12         (universe over)
```

At n = 1,000,000 an O(n^2) algorithm does a trillion operations. At 3 GHz that is ~333 seconds. An O(n log n) algorithm does ~20 million operations --- 6.6 milliseconds. That difference is why Big-O matters.

## Analyzing a Function

Count the dominant operations as a function of input size.

```c
/* O(n) --- single loop, constant work per iteration */
int sum(int *arr, int n) {
    int total = 0;
    for (int i = 0; i < n; i++)
        total += arr[i];
    return total;
}

/* O(n^2) --- nested loops, both dependent on n */
void bubble_sort(int *arr, int n) {
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n - 1; j++)
            if (arr[j] > arr[j+1]) {
                int tmp = arr[j];
                arr[j] = arr[j+1];
                arr[j+1] = tmp;
            }
}

/* O(log n) --- halve the search space each iteration */
int binary_search(int *arr, int n, int target) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    return -1;
}
```

**Rules of thumb:**
- Sequential statements: add complexities, keep the larger. O(n) + O(n^2) = O(n^2).
- Nested loops: multiply. A loop of n containing a loop of n = O(n^2).
- If/else: take the worse branch.
- Recursion: solve the recurrence. T(n) = 2T(n/2) + O(n) solves to O(n log n) (merge sort).
- Logarithmic loops: `for (i = 1; i < n; i *= 2)` runs log2(n) times.

## Space Complexity

Same notation, applied to memory instead of time.

```c
/* O(1) space --- only a few variables regardless of n */
int sum(int *arr, int n) {
    int total = 0;
    for (int i = 0; i < n; i++)
        total += arr[i];
    return total;
}

/* O(n) space --- allocates an array proportional to input */
int *copy(int *arr, int n) {
    int *dup = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++)
        dup[i] = arr[i];
    return dup;
}

/* O(n) space from recursion --- n stack frames */
int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}
```

Recursive functions consume stack space proportional to recursion depth. Merge sort: O(n) extra space for the merge buffer. Quick sort: O(log n) stack space on average.

## Why It Matters

Choosing the wrong data structure or algorithm is the difference between "runs in milliseconds" and "runs until the heat death of the universe." When you need to look up a value:

| Structure           | Lookup    | Insert    | Delete    |
|---------------------|-----------|-----------|-----------|
| Unsorted array      | O(n)      | O(1)      | O(n)      |
| Sorted array        | O(log n)  | O(n)      | O(n)      |
| Hash table          | O(1) avg  | O(1) avg  | O(1) avg  |
| Balanced BST        | O(log n)  | O(log n)  | O(log n)  |
| Linked list         | O(n)      | O(1)      | O(1)*     |

*O(1) deletion only if you already have a pointer to the node.

Big-O tells you which tool fits the job before you write any code. It is the vocabulary you use to reason about performance at design time, not after the profiler screams at you.

## Amortized Analysis

Some operations are usually cheap but occasionally expensive. Dynamic array (like C's realloc pattern): appending is O(1) most of the time, but when the buffer is full, you allocate double the space and copy everything --- O(n). Averaged over n insertions, total work is O(n), so each insertion is O(1) amortized.

This is not the same as average case. Amortized guarantees hold for **any** sequence of operations, not just a random one.

---

**You should now be able to:**

- [ ] State the Big-O of any simple function by inspecting its loops
- [ ] Rank O(1), O(log n), O(n), O(n log n), O(n^2), O(2^n) from fastest to slowest growth
- [ ] Explain why constants and lower-order terms are dropped
- [ ] Analyze space complexity including recursion stack depth
- [ ] Choose a data structure based on the operations you need and their complexities
- [ ] Explain the difference between worst-case, average-case, and amortized analysis
