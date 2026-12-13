/**
 * 会话树：把扁平的会话列表整理成父子层级。
 *
 * DSH 的会话可以有父会话（分支与子代理）。侧栏按树展示，面板若只列平表，
 * 用户会看到一堆同名条目却分不清谁是谁的分支。
 */

/**
 * 构造会话索引。
 * @param rows - 行数组。
 * @returns `{ byId, childrenOf }`。
 */
function indexRows(rows) {
  const byId = new Map();
  const childrenOf = new Map();
  for (const row of rows) byId.set(row.id, row);
  for (const row of rows) {
    const parent = row.parentSession;
    if (parent === null || !byId.has(parent)) continue;
    const children = childrenOf.get(parent);
    if (children === undefined) childrenOf.set(parent, [row]);
    else children.push(row);
  }
  return { byId, childrenOf };
}

/**
 * 计算每个会话的深度。
 *
 * 用迭代而非递归：异常数据可能构成环，递归会栈溢出。
 * @param rows - 行数组。
 * @returns `id → depth` 映射。
 */
function depthOf(rows) {
  const { byId } = indexRows(rows);
  const depths = new Map();
  for (const row of rows) {
    let depth = 0;
    let cursor = row.parentSession;
    const seen = new Set([row.id]);
    while (cursor !== null && byId.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor);
      depth += 1;
      cursor = byId.get(cursor).parentSession;
    }
    depths.set(row.id, depth);
  }
  return depths;
}

/**
 * 把行按树顺序排列：父在前，子紧随其后。
 *
 * 顶部会话按当前排序键排序，子会话保持同样的排序规则，使层级与顺序都可预测。
 * @param rows - 已筛选的行。
 * @param filters - 筛选（读取排序键）。
 * @returns 树顺序的行数组。
 */
function treeOrder(rows, filters) {
  const { byId, childrenOf } = indexRows(rows);
  const roots = rows.filter((row) => row.parentSession === null || !byId.has(row.parentSession));
  const ordered = [];
  const visited = new Set();

  const walk = (row) => {
    if (visited.has(row.id)) return;
    visited.add(row.id);
    ordered.push(row);
    const children = childrenOf.get(row.id);
    if (children === undefined) return;
    for (const child of sortRows(children, filters)) walk(child);
  };

  for (const root of sortRows(roots, filters)) walk(root);
  // 环上的行不会被任何根触达，补在末尾，保证一条都不丢。
  for (const row of sortRows(rows, filters)) if (!visited.has(row.id)) ordered.push(row);
  return ordered;
}
