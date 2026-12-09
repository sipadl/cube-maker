import type { Node } from '@xyflow/react';
import type { K8sNodeData, K8sNodeKind } from '../types/k8s';

const COLUMN_BY_KIND: Record<K8sNodeKind, number> = {
  ingress: 0,
  hpa: 0,
  service: 1,
  configMap: 1,
  secret: 1,
  pvc: 1,
  deployment: 2,
};

const KIND_ORDER: Record<K8sNodeKind, number> = {
  ingress: 1,
  hpa: 2,
  configMap: 1,
  service: 2,
  secret: 3,
  pvc: 4,
  deployment: 1,
};

export function autoLayoutNodes(
  nodes: Node<K8sNodeData>[]
): Node<K8sNodeData>[] {
  const columns: [Node<K8sNodeData>[], Node<K8sNodeData>[], Node<K8sNodeData>[]] = [
    [],
    [],
    [],
  ];

  for (const node of nodes) {
    const col = COLUMN_BY_KIND[node.data.kind] ?? 1;
    columns[col].push(node);
  }

  for (const colNodes of columns) {
    colNodes.sort((a, b) => {
      const orderDiff =
        (KIND_ORDER[a.data.kind] ?? 99) - (KIND_ORDER[b.data.kind] ?? 99);
      if (orderDiff !== 0) return orderDiff;
      return a.data.name.localeCompare(b.data.name);
    });
  }

  const posById = new Map<string, { x: number; y: number }>();
  const colX = [60, 380, 700];
  const rowHeight = 180;

  columns.forEach((colNodes, colIdx) => {
    colNodes.forEach((node, rowIdx) => {
      posById.set(node.id, {
        x: colX[colIdx],
        y: 50 + rowIdx * rowHeight,
      });
    });
  });

  return nodes.map((node) => ({
    ...node,
    position: posById.get(node.id) ?? node.position,
  }));
}
