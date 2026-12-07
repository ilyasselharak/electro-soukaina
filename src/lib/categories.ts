import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";

export type CategoryItem = FunctionReturnType<typeof api.categories.listPublic>[number];
export type CategoryNode = CategoryItem & { children: CategoryNode[] };

/**
 * Published products per category slug, sub-categories included (the same set a
 * category page lists). A slug that is missing from the map has no product.
 */
export function categoryTreeCounts(list: CategoryItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  const visit = (node: CategoryNode): number => {
    const total = node.productCount + node.children.reduce((sum, child) => sum + visit(child), 0);
    counts.set(node.slug, total);
    return total;
  };
  buildTree(list).forEach(visit);
  return counts;
}

export function buildTree(list: CategoryItem[]): CategoryNode[] {
  const map = new Map<string, CategoryNode>();
  list.forEach((c) => map.set(c._id, { ...c, children: [] }));
  const roots: CategoryNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) map.get(node.parentId)!.children.push(node);
    else roots.push(node);
  }
  const sort = (arr: CategoryNode[]) => {
    arr.sort((a, b) => a.order - b.order);
    arr.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
}
