import { MarkerType, type Edge, type Node } from '@xyflow/react';
import type { K8sNodeData, K8sNodeKind } from '../types/k8s';

const ALLOWED_TARGETS: Record<K8sNodeKind, K8sNodeKind[]> = {
  ingress: ['service'],
  service: ['deployment'],
  configMap: ['deployment'],
  secret: ['deployment'],
  pvc: ['deployment'],
  hpa: ['deployment'],
  deployment: [],
};

export function isValidK8sConnection(
  sourceKind?: K8sNodeKind,
  targetKind?: K8sNodeKind
): boolean {
  if (!sourceKind || !targetKind) return false;
  return ALLOWED_TARGETS[sourceKind]?.includes(targetKind) ?? false;
}

export function getConnectionLabel(
  sourceKind: K8sNodeKind,
  targetKind: K8sNodeKind
): string {
  if (sourceKind === 'ingress' && targetKind === 'service') return 'routes to';
  if (sourceKind === 'service' && targetKind === 'deployment') return 'selects';
  if (sourceKind === 'configMap' && targetKind === 'deployment') return 'envFrom';
  if (sourceKind === 'secret' && targetKind === 'deployment') return 'envFrom';
  if (sourceKind === 'pvc' && targetKind === 'deployment') return 'mounts';
  if (sourceKind === 'hpa' && targetKind === 'deployment') return 'autoscales';
  return '';
}

const EDGE_COLOR_BY_SOURCE: Record<K8sNodeKind, string> = {
  ingress: '#22d3ee', // cyan-400
  service: '#34d399', // emerald-400
  configMap: '#fbbf24', // amber-400
  secret: '#fb7185', // rose-400
  pvc: '#c084fc', // purple-400
  hpa: '#818cf8', // indigo-400
  deployment: '#60a5fa', // blue-400
};

export function styleK8sEdge(
  edge: Edge,
  nodes: Node<K8sNodeData>[]
): Edge {
  const srcNode = nodes.find((n) => n.id === edge.source);
  const tgtNode = nodes.find((n) => n.id === edge.target);
  const srcKind = srcNode?.data.kind ?? 'deployment';
  const color = EDGE_COLOR_BY_SOURCE[srcKind] ?? '#64748b';

  let autoSourceHandle = 'right';
  let autoTargetHandle = 'left';
  if (srcNode && tgtNode) {
    const dx = tgtNode.position.x - srcNode.position.x;
    const dy = tgtNode.position.y - srcNode.position.y;
    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy > 0) {
        autoSourceHandle = 'bottom';
        autoTargetHandle = 'top';
      } else {
        autoSourceHandle = 'top';
        autoTargetHandle = 'bottom';
      }
    } else if (dx < 0) {
      autoSourceHandle = 'left';
      autoTargetHandle = 'right';
    }
  }

  const validHandles = new Set(['top', 'right', 'bottom', 'left']);
  const sourceHandle =
    edge.sourceHandle && validHandles.has(edge.sourceHandle)
      ? edge.sourceHandle
      : autoSourceHandle;
  const targetHandle =
    edge.targetHandle && validHandles.has(edge.targetHandle)
      ? edge.targetHandle
      : autoTargetHandle;

  return {
    ...edge,
    sourceHandle,
    targetHandle,
    type: 'smoothstep',
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color,
      width: 16,
      height: 16,
    },
    style: {
      stroke: color,
      strokeWidth: 2,
    },
    labelStyle: {
      fill: '#e2e8f0',
      fontSize: 10,
      fontWeight: 600,
    },
    labelBgStyle: {
      fill: '#0f172a',
      fillOpacity: 0.92,
      stroke: color,
      strokeWidth: 1,
    },
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 6,
  };
}

const DEFAULT_PREFIX: Record<K8sNodeKind, string> = {
  ingress: 'app-ingress',
  service: 'app-service',
  deployment: 'app-deploy',
  configMap: 'app-config',
  secret: 'app-secret',
  pvc: 'app-pvc',
  hpa: 'app-hpa',
};

function nextUniqueName(kind: K8sNodeKind, existingNodes: Node<K8sNodeData>[]): string {
  const prefix = DEFAULT_PREFIX[kind];
  const existingNames = new Set(
    existingNodes.filter((n) => n.data.kind === kind).map((n) => n.data.name)
  );
  if (!existingNames.has(prefix)) return prefix;
  let i = 2;
  while (existingNames.has(`${prefix}-${i}`)) {
    i += 1;
  }
  return `${prefix}-${i}`;
}

export function createDefaultNodeData(
  kind: K8sNodeKind,
  existingNodes: Node<K8sNodeData>[],
  defaultNamespace = 'default'
): K8sNodeData {
  const name = nextUniqueName(kind, existingNodes);
  const namespace = defaultNamespace.trim() || 'default';

  switch (kind) {
    case 'ingress':
      return {
        kind: 'ingress',
        name,
        namespace,
        host: 'app.example.com',
        path: '/',
        ingressClassName: 'nginx',
        enableTls: false,
        tlsSecretName: '',
      };
    case 'service':
      return {
        kind: 'service',
        name,
        namespace,
        serviceType: 'ClusterIP',
        port: 80,
      };
    case 'deployment':
      return {
        kind: 'deployment',
        name,
        namespace,
        image: 'nginx:1.27-alpine',
        replicas: 1,
        containerPort: 8080,
        cpuRequest: '100m',
        memoryRequest: '128Mi',
        cpuLimit: '500m',
        memoryLimit: '512Mi',
      };
    case 'configMap':
      return {
        kind: 'configMap',
        name,
        namespace,
        entries: [{ key: 'APP_ENV', value: 'production' }],
      };
    case 'secret':
      return {
        kind: 'secret',
        name,
        namespace,
        entries: [{ key: 'API_KEY', value: 'changeme' }],
      };
    case 'pvc':
      return {
        kind: 'pvc',
        name,
        namespace,
        storageSize: '5Gi',
        accessMode: 'ReadWriteOnce',
        mountPath: '/data',
      };
    case 'hpa':
      return {
        kind: 'hpa',
        name,
        namespace,
        minReplicas: 1,
        maxReplicas: 5,
        targetCpuUtilization: 80,
      };
  }
}
