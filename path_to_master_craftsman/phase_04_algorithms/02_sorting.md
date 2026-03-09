# Sorting: From Insertion to Quick Sort

## Why Study Sorting

Sorting is the most studied problem in computer science because it appears everywhere: binary search requires sorted data, databases index sorted keys, network packets need ordered reassembly. More importantly, sorting algorithms teach you the core algorithmic techniques --- brute force, divide and conquer, heaps --- that apply to every other problem.

The theoretical lower bound for comparison-based sorting is O(n log n). You cannot sort n items by comparing pairs in fewer than n log n comparisons. Any algorithm that achieves this is optimal.

## Insertion Sort

Walk through the array left to right. For each element, slide it backward into its correct position among the already-sorted prefix.

```c
void insertion_sort(int *arr, int n) {
    for (int i = 1; i < n; i++) {
        int key = arr[i];
        int j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }
}
```

**Time:** O(n^2) worst/average. O(n) best case (already sorted --- inner loop never executes).
**Space:** O(1).
**Stable:** Yes (equal elements maintain original order).

When it is good: nearly-sorted data, very small arrays (n < 20). The constant factors are tiny and it has excellent cache behavior. Many optimized sort implementations switch to insertion sort for small partitions.

## Selection Sort

Find the minimum element in the unsorted portion, swap it to the front. Repeat.

```c
void selection_sort(int *arr, int n) {
    for (int i = 0; i < n - 1; i++) {
        int min_idx = i;
        for (int j = i + 1; j < n; j++)
            if (arr[j] < arr[min_idx])
                min_idx = j;
        int tmp = arr[i];
        arr[i] = arr[min_idx];
        arr[min_idx] = tmp;
    }
}
```

**Time:** O(n^2) always. Even on sorted input, it still scans the entire unsorted portion.
**Space:** O(1).
**Stable:** No (the swap can reorder equal elements).

Selection sort has no best case. It does O(n^2) comparisons regardless. Its only virtue: it minimizes the number of swaps (exactly n-1). Useful when writes are expensive (flash memory), but otherwise never the right choice.

## Merge Sort

Divide the array in half. Recursively sort each half. Merge the two sorted halves.

```c
static void merge(int *arr, int *tmp, int lo, int mid, int hi) {
    int i = lo, j = mid + 1, k = lo;

    while (i <= mid && j <= hi) {
        if (arr[i] <= arr[j])
            tmp[k++] = arr[i++];
        else
            tmp[k++] = arr[j++];
    }
    while (i <= mid)  tmp[k++] = arr[i++];
    while (j <= hi)   tmp[k++] = arr[j++];

    for (int x = lo; x <= hi; x++)
        arr[x] = tmp[x];
}

static void msort(int *arr, int *tmp, int lo, int hi) {
    if (lo >= hi) return;
    int mid = lo + (hi - lo) / 2;
    msort(arr, tmp, lo, mid);
    msort(arr, tmp, mid + 1, hi);
    merge(arr, tmp, lo, mid, hi);
}

void merge_sort(int *arr, int n) {
    int *tmp = malloc(n * sizeof(int));
    msort(arr, tmp, 0, n - 1);
    free(tmp);
}
```

**Time:** O(n log n) always. The divide step is O(1), the merge step is O(n), and the recursion depth is log n. Recurrence: T(n) = 2T(n/2) + O(n).
**Space:** O(n) for the temporary buffer.
**Stable:** Yes (the `<=` in the merge preserves order of equal elements).

Merge sort is the go-to when you need a guaranteed O(n log n) stable sort. It is the standard sort for linked lists (no random access needed, merge is trivial). Downside: the O(n) extra space.

## Heap Sort

Build a max-heap from the array. Repeatedly extract the maximum (swap root to end, shrink heap, sift down).

```c
static void sift_down(int *arr, int n, int i) {
    while (1) {
        int largest = i;
        int left  = 2 * i + 1;
        int right = 2 * i + 2;
        if (left < n  && arr[left]  > arr[largest]) largest = left;
        if (right < n && arr[right] > arr[largest]) largest = right;
        if (largest == i) break;
        int tmp = arr[i]; arr[i] = arr[largest]; arr[largest] = tmp;
        i = largest;
    }
}

void heap_sort(int *arr, int n) {
    /* Build max-heap: sift down from last parent to root */
    for (int i = n / 2 - 1; i >= 0; i--)
        sift_down(arr, n, i);

    /* Extract max repeatedly */
    for (int i = n - 1; i > 0; i--) {
        int tmp = arr[0]; arr[0] = arr[i]; arr[i] = tmp;
        sift_down(arr, i, 0);
    }
}
```

**Time:** O(n log n) always. Building the heap is O(n). Each of n extractions is O(log n).
**Space:** O(1) --- sorts in place.
**Stable:** No.

Heap sort gives you O(n log n) worst-case with O(1) extra space. But in practice it is slower than quicksort due to poor cache locality --- it jumps around the array following heap indices instead of accessing sequential memory.

## Quick Sort

Pick a pivot. Partition the array: elements < pivot go left, elements > pivot go right. Recursively sort each side.

```c
static int partition(int *arr, int lo, int hi) {
    int pivot = arr[hi];  /* last element as pivot */
    int i = lo - 1;

    for (int j = lo; j < hi; j++) {
        if (arr[j] <= pivot) {
            i++;
            int tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
        }
    }
    int tmp = arr[i + 1]; arr[i + 1] = arr[hi]; arr[hi] = tmp;
    return i + 1;
}

void quick_sort(int *arr, int lo, int hi) {
    if (lo >= hi) return;
    int p = partition(arr, lo, hi);
    quick_sort(arr, lo, p - 1);
    quick_sort(arr, p + 1, hi);
}
```

**Time:** O(n log n) average. O(n^2) worst case (already sorted with bad pivot choice).
**Space:** O(log n) average stack depth. O(n) worst case.
**Stable:** No (the partition swaps distant elements).

Quick sort is the fastest comparison sort in practice. Why? Cache locality. The partition step scans sequentially through memory. The constant factor is small. The O(n^2) worst case is avoidable with good pivot selection:

- **Median-of-three:** pick median of first, middle, last elements.
- **Random pivot:** swap a random element to the pivot position.
- **Introsort:** start with quicksort, switch to heapsort if recursion depth exceeds 2*log(n). This is what most standard library sort functions use (glibc's qsort, C++ std::sort).

## Comparison Table

| Algorithm      | Best      | Average   | Worst     | Space  | Stable |
|----------------|-----------|-----------|-----------|--------|--------|
| Insertion sort | O(n)      | O(n^2)   | O(n^2)   | O(1)   | Yes    |
| Selection sort | O(n^2)   | O(n^2)   | O(n^2)   | O(1)   | No     |
| Merge sort     | O(n lg n) | O(n lg n) | O(n lg n) | O(n)   | Yes    |
| Heap sort      | O(n lg n) | O(n lg n) | O(n lg n) | O(1)   | No     |
| Quick sort     | O(n lg n) | O(n lg n) | O(n^2)   | O(lg n)| No     |

**When to use what:**

- **Small arrays (n < 20):** Insertion sort. Tiny overhead, great cache behavior.
- **Need guaranteed O(n log n):** Merge sort or heap sort.
- **Need stability:** Merge sort.
- **General purpose, fastest in practice:** Quick sort (with median-of-three or introsort).
- **Memory constrained, need worst-case guarantee:** Heap sort.
- **Linked lists:** Merge sort (no random access needed).

## Non-Comparison Sorts

You can break the O(n log n) barrier if you exploit the structure of the keys.

- **Counting sort:** O(n + k) where k is the range. Count occurrences. Works for small integer ranges.
- **Radix sort:** O(d * (n + k)) where d is digit count. Sort by each digit using counting sort. Good for fixed-width integers.

These are not comparison-based, so the O(n log n) lower bound does not apply.

---

**You should now be able to:**

- [ ] Implement insertion sort, selection sort, merge sort, heap sort, and quick sort in C
- [ ] State the time and space complexity of each
- [ ] Explain why O(n log n) is the lower bound for comparison sorts
- [ ] Explain when insertion sort beats quick sort (small/nearly-sorted data)
- [ ] Explain why quick sort is fastest in practice despite O(n^2) worst case
- [ ] Describe introsort and why standard libraries use it
- [ ] Know that merge sort is preferred for linked lists and when stability matters
