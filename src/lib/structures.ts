/** CSCE 221 priority queue: keeps the k largest items using a binary min-heap. */
export class TopK<T> {
  private heap: T[] = [];
  constructor(
    private k: number,
    private score: (value: T) => number,
  ) {
    if (k < 1) throw new Error("Positive capacity required.");
  }
  push(value: T) {
    if (this.heap.length < this.k) {
      this.heap.push(value);
      let i = this.heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (this.score(this.heap[p]) <= this.score(this.heap[i])) break;
        [this.heap[p], this.heap[i]] = [this.heap[i], this.heap[p]];
        i = p;
      }
      return;
    }
    if (this.score(value) <= this.score(this.heap[0])) return;
    this.heap[0] = value;
    let i = 0;
    while (true) {
      let c = 2 * i + 1;
      if (c >= this.heap.length) break;
      if (
        c + 1 < this.heap.length &&
        this.score(this.heap[c + 1]) < this.score(this.heap[c])
      )
        c++;
      if (this.score(this.heap[i]) <= this.score(this.heap[c])) break;
      [this.heap[i], this.heap[c]] = [this.heap[c], this.heap[i]];
      i = c;
    }
  }
  values() {
    return [...this.heap].sort((a, b) => this.score(b) - this.score(a));
  }
}
/** FIFO queue: head index avoids O(n) Array.shift; periodic compaction bounds space. */
export class Queue<T> {
  private items: T[] = [];
  private head = 0;
  enqueue(v: T) {
    this.items.push(v);
  }
  dequeue() {
    if (!this.size) return undefined;
    const v = this.items[this.head++];
    if (this.head > 128 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return v;
  }
  get size() {
    return this.items.length - this.head;
  }
}
export interface VariationNode {
  move: string;
  children: VariationNode[];
}
/** Prefix tree keeps shared PV prefixes once; DFS supplies review lines. */
export function variationTree(lines: string[][]): VariationNode {
  const root: VariationNode = { move: "", children: [] };
  for (const line of lines) {
    let node = root;
    for (const move of line) {
      let child = node.children.find((c) => c.move === move);
      if (!child) {
        child = { move, children: [] };
        node.children.push(child);
      }
      node = child;
    }
  }
  return root;
}
export function paths(root: VariationNode): string[][] {
  const out: string[][] = [];
  const stack: { node: VariationNode; line: string[] }[] = [
    { node: root, line: [] },
  ];
  while (stack.length) {
    const { node, line } = stack.pop()!;
    if (!node.children.length && line.length) out.push(line);
    for (const child of node.children)
      stack.push({ node: child, line: [...line, child.move] });
  }
  return out;
}
