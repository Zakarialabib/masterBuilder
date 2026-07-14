/// Topological boot ordering for modules (frontend display helper).
///
/// Pure, dependency-free implementation of Kahn's algorithm. Given a list of
/// modules with optional `depends_on`, it returns a dependency-ordered id list
/// suitable for sequential startup (dependencies first). It is the UI's mirror
/// of the authoritative Rust `topo_order`; the backend remains the source of
/// truth at runtime.
///
/// Guarantees:
/// - Never throws. A cyclic dependency (or a dep on a missing module) is
///   handled gracefully: nodes that can never be satisfied are appended to the
///   result in their original stable order so every module id still appears.
/// - Output is a permutation of the input ids.

export interface TopoNode {
  id: string;
  depends_on?: string[];
}

/**
 * Kahn's algorithm.
 *
 * @param modules modules with id + optional depends_on
 * @returns ordered module ids (dependencies before dependents)
 */
export function topoOrder(modules: TopoNode[]): string[] {
  const ids = modules.map((m) => m.id);
  const present = new Set(ids);
  // Preserve first-seen index for stable tie-breaking + cycle fallback.
  const indexOf = new Map(ids.map((id, i) => [id, i]));

  const indegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const id of ids) {
    indegree.set(id, 0);
    if (!dependents.has(id)) dependents.set(id, []);
  }

  for (const m of modules) {
    const deps = (m.depends_on ?? []).filter((d) => present.has(d) && d !== m.id);
    for (const d of deps) {
      indegree.set(m.id, (indegree.get(m.id) ?? 0) + 1);
      dependents.get(d)!.push(m.id);
    }
  }

  // Seed queue with zero-indegree nodes in original stable order.
  const queue: string[] = ids
    .filter((id) => (indegree.get(id) ?? 0) === 0)
    .sort((a, b) => (indexOf.get(a)! - indexOf.get(b)!));

  const ordered: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    ordered.push(id);
    const next = (dependents.get(id) ?? [])
      .filter((d) => present.has(d))
      .sort((a, b) => indexOf.get(a)! - indexOf.get(b)!);
    for (const d of next) {
      const deg = (indegree.get(d) ?? 0) - 1;
      indegree.set(d, deg);
      if (deg === 0) queue.push(d);
    }
  }

  if (ordered.length === ids.length) return ordered;

  // Cycle / unreachable fallback: append remaining nodes in stable order.
  const placed = new Set(ordered);
  const remaining = ids
    .filter((id) => !placed.has(id))
    .sort((a, b) => indexOf.get(a)! - indexOf.get(b)!);
  return [...ordered, ...remaining];
}
