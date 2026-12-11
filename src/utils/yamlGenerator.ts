import yaml from 'js-yaml';
import type { Edge, Node } from '@xyflow/react';
import type {
  ConfigMapNodeData,
  DeploymentNodeData,
  HpaNodeData,
  IngressNodeData,
  K8sNodeData,
  PvcNodeData,
  SecretNodeData,
  ServiceNodeData,
} from '../types/k8s';
import { resolveTemplateString } from './templateResolver';

function toDataRecord(
  entries: { key: string; value: string }[],
  namespace: string,
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
): Record<string, string> {
  const record: Record<string, string> = {};
  for (const entry of entries) {
    const k = entry.key.trim();
    if (k) {
      const { resolved } = resolveTemplateString(
        entry.value,
        namespace,
        nodes,
        edges
      );
      record[k] = resolved;
    }
  }
  return record;
}

function buildDeploymentDoc(
  node: Node<DeploymentNodeData>,
  incomingNodes: Node<K8sNodeData>[],
  allNodes: Node<K8sNodeData>[],
  edges: Edge[]
): Record<string, unknown> {
  const d = node.data;
  const ns = d.namespace.trim() || 'default';
  const name = d.name.trim() || 'unnamed-deployment';

  const envFrom: Record<string, unknown>[] = [];
  const volumes: Record<string, unknown>[] = [];
  const volumeMounts: Record<string, unknown>[] = [];

  for (const src of incomingNodes) {
    if (src.data.kind === 'configMap') {
      envFrom.push({
        configMapRef: { name: src.data.name.trim() || 'unnamed-configmap' },
      });
    } else if (src.data.kind === 'secret') {
      envFrom.push({
        secretRef: { name: src.data.name.trim() || 'unnamed-secret' },
      });
    } else if (src.data.kind === 'pvc') {
      const pvcName = src.data.name.trim() || 'unnamed-pvc';
      const volName = `${pvcName}-vol`;
      volumes.push({
        name: volName,
        persistentVolumeClaim: { claimName: pvcName },
      });
      volumeMounts.push({
        name: volName,
        mountPath: src.data.mountPath.trim() || '/data',
      });
    }
  }

  for (const vm of d.volumeMounts ?? []) {
    const volName = vm.name.trim();
    const mountPath = vm.mountPath.trim();
    if (!volName || !mountPath) continue;

    const subPath = vm.subPath?.trim();
    volumeMounts.push({
      name: volName,
      mountPath,
      ...(subPath ? { subPath } : {}),
    });

    if (vm.volumeType === 'emptyDir') {
      volumes.push({ name: volName, emptyDir: {} });
    } else if (vm.volumeType === 'hostPath') {
      volumes.push({
        name: volName,
        hostPath: { path: vm.source?.trim() || '/tmp' },
      });
    } else if (vm.volumeType === 'configMap') {
      volumes.push({
        name: volName,
        configMap: { name: vm.source?.trim() || 'unnamed-configmap' },
      });
    } else if (vm.volumeType === 'secret') {
      volumes.push({
        name: volName,
        secret: { secretName: vm.source?.trim() || 'unnamed-secret' },
      });
    } else if (vm.volumeType === 'nfs') {
      volumes.push({
        name: volName,
        nfs: {
          server: vm.nfsServer?.trim() || '127.0.0.1',
          path: vm.source?.trim() || '/NFS',
          readOnly: Boolean(vm.nfsReadOnly),
        },
      });
    }
  }

  const resources: Record<string, Record<string, string>> = {};
  if (d.cpuRequest?.trim() || d.memoryRequest?.trim()) {
    resources.requests = {};
    if (d.cpuRequest?.trim()) resources.requests.cpu = d.cpuRequest.trim();
    if (d.memoryRequest?.trim()) resources.requests.memory = d.memoryRequest.trim();
  }
  if (d.cpuLimit?.trim() || d.memoryLimit?.trim()) {
    resources.limits = {};
    if (d.cpuLimit?.trim()) resources.limits.cpu = d.cpuLimit.trim();
    if (d.memoryLimit?.trim()) resources.limits.memory = d.memoryLimit.trim();
  }

  const container: Record<string, unknown> = {
    name,
    image: d.image.trim() || 'nginx:latest',
    ...(d.imagePullPolicy ? { imagePullPolicy: d.imagePullPolicy } : {}),
    ports: [{ containerPort: Number(d.containerPort) || 8080 }],
  };

  if (d.command?.trim()) {
    container.command = d.command.trim().split(/\s+/);
  }
  if (d.args?.trim()) {
    container.args = d.args.trim().split(/\s+/);
  }

  const buildProbe = (p?: DeploymentNodeData['livenessProbe']) => {
    if (!p?.enabled) return undefined;
    const probePort = Number(p.port) || Number(d.containerPort) || 8080;
    const base: Record<string, unknown> =
      p.type === 'tcpSocket'
        ? { tcpSocket: { port: probePort } }
        : { httpGet: { path: p.path.trim() || '/healthz', port: probePort } };
    base.initialDelaySeconds = Number(p.initialDelaySeconds) || 10;
    base.periodSeconds = Number(p.periodSeconds) || 10;
    return base;
  };

  const liveness = buildProbe(d.livenessProbe);
  const readiness = buildProbe(d.readinessProbe);
  if (liveness) container.livenessProbe = liveness;
  if (readiness) container.readinessProbe = readiness;

  const env = (d.envVars ?? [])
    .filter((e) => e.key.trim().length > 0)
    .map((e) => ({
      name: e.key.trim(),
      value: resolveTemplateString(e.value, ns, allNodes, edges).resolved,
    }));

  if (env.length > 0) container.env = env;
  if (envFrom.length > 0) container.envFrom = envFrom;
  if (volumeMounts.length > 0) container.volumeMounts = volumeMounts;
  if (Object.keys(resources).length > 0) container.resources = resources;

  const podSpec: Record<string, unknown> = {
    containers: [container],
  };
  if (d.imagePullSecret?.trim()) {
    podSpec.imagePullSecrets = [{ name: d.imagePullSecret.trim() }];
  }
  if (volumes.length > 0) podSpec.volumes = volumes;

  const affinityRules = (d.nodeAffinity ?? []).filter((r) => r.key.trim());
  if (affinityRules.length > 0) {
    const toExpr = (r: NonNullable<DeploymentNodeData['nodeAffinity']>[number]) => {
      const expr: Record<string, unknown> = {
        key: r.key.trim(),
        operator: r.operator,
      };
      if (r.operator !== 'Exists' && r.operator !== 'DoesNotExist') {
        const vals = r.values
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean);
        if (vals.length > 0) {
          expr.values = vals;
        }
      }
      return expr;
    };

    const requiredRules = affinityRules.filter((r) => r.type === 'required');
    const preferredRules = affinityRules.filter((r) => r.type === 'preferred');
    const nodeAffinity: Record<string, unknown> = {};

    if (requiredRules.length > 0) {
      nodeAffinity.requiredDuringSchedulingIgnoredDuringExecution = {
        nodeSelectorTerms: [
          {
            matchExpressions: requiredRules.map(toExpr),
          },
        ],
      };
    }

    if (preferredRules.length > 0) {
      nodeAffinity.preferredDuringSchedulingIgnoredDuringExecution =
        preferredRules.map((r) => ({
          weight: Math.min(100, Math.max(1, Number(r.weight) || 1)),
          preference: {
            matchExpressions: [toExpr(r)],
          },
        }));
    }

    if (Object.keys(nodeAffinity).length > 0) {
      podSpec.affinity = { nodeAffinity };
    }
  }

  const hasHpa = incomingNodes.some((n) => n.data.kind === 'hpa');
  const shouldOmitReplicas = hasHpa && d.omitReplicasWhenHpa !== false;

  const deploySpec: Record<string, unknown> = {};
  if (!shouldOmitReplicas) {
    deploySpec.replicas = Number(d.replicas) || 1;
  }
  if (d.revisionHistoryLimit != null && Number.isFinite(Number(d.revisionHistoryLimit))) {
    deploySpec.revisionHistoryLimit = Number(d.revisionHistoryLimit);
  }
  deploySpec.selector = {
    matchLabels: { app: name },
  };
  if (d.strategy?.type === 'Recreate') {
    deploySpec.strategy = { type: 'Recreate' };
  } else if (d.strategy?.type === 'RollingUpdate') {
    const rollingUpdate: Record<string, unknown> = {};
    const normalizeRollVal = (v?: string | number) => {
      if (v === undefined || v === '') return undefined;
      if (typeof v === 'number') return v;
      const trimmed = v.trim();
      if (!trimmed) return undefined;
      return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
    };
    const maxUnavailable = normalizeRollVal(d.strategy.maxUnavailable);
    const maxSurge = normalizeRollVal(d.strategy.maxSurge);
    if (maxUnavailable !== undefined) rollingUpdate.maxUnavailable = maxUnavailable;
    if (maxSurge !== undefined) rollingUpdate.maxSurge = maxSurge;
    deploySpec.strategy =
      Object.keys(rollingUpdate).length > 0
        ? { type: 'RollingUpdate', rollingUpdate }
        : { type: 'RollingUpdate' };
  }
  deploySpec.template = {
    metadata: {
      labels: { app: name },
    },
    spec: podSpec,
  };

  return {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: {
      name,
      namespace: ns,
      labels: { app: name },
    },
    spec: deploySpec,
  };
}

function buildServiceDoc(
  node: Node<ServiceNodeData>,
  targetDeployment?: Node<DeploymentNodeData>
): Record<string, unknown> {
  const d = node.data;
  const ns = d.namespace.trim() || 'default';
  const name = d.name.trim() || 'unnamed-service';

  const portObj: Record<string, unknown> = {
    port: Number(d.port) || 80,
    targetPort: targetDeployment
      ? Number(targetDeployment.data.containerPort) || 8080
      : Number(d.port) || 80,
  };

  if (d.serviceType === 'NodePort' && d.nodePort) {
    portObj.nodePort = Number(d.nodePort);
  }

  return {
    apiVersion: 'v1',
    kind: 'Service',
    metadata: {
      name,
      namespace: ns,
    },
    spec: {
      type: d.serviceType,
      selector: {
        app: targetDeployment ? targetDeployment.data.name.trim() || 'unnamed-deployment' : 'unassigned',
      },
      ports: [portObj],
    },
  };
}

function buildIngressDoc(
  node: Node<IngressNodeData>,
  targetService?: Node<ServiceNodeData>
): Record<string, unknown> {
  const d = node.data;
  const ns = d.namespace.trim() || 'default';
  const name = d.name.trim() || 'unnamed-ingress';
  const host = d.host.trim() || 'example.com';

  const spec: Record<string, unknown> = {};
  if (d.ingressClassName?.trim()) {
    spec.ingressClassName = d.ingressClassName.trim();
  }

  if (d.enableTls) {
    spec.tls = [
      {
        hosts: [host],
        secretName: d.tlsSecretName?.trim() || `${name}-tls`,
      },
    ];
  }

  spec.rules = [
    {
      host,
      http: {
        paths: [
          {
            path: d.path.trim() || '/',
            pathType: 'Prefix',
            backend: {
              service: {
                name: targetService ? targetService.data.name.trim() || 'unnamed-service' : 'unassigned',
                port: {
                  number: targetService ? Number(targetService.data.port) || 80 : 80,
                },
              },
            },
          },
        ],
      },
    },
  ];

  return {
    apiVersion: 'networking.k8s.io/v1',
    kind: 'Ingress',
    metadata: {
      name,
      namespace: ns,
    },
    spec,
  };
}

function buildConfigMapDoc(
  node: Node<ConfigMapNodeData>,
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
): Record<string, unknown> {
  const d = node.data;
  const ns = d.namespace.trim() || 'default';
  return {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata: {
      name: d.name.trim() || 'unnamed-configmap',
      namespace: ns,
    },
    data: toDataRecord(d.entries, ns, nodes, edges),
  };
}

function buildSecretDoc(
  node: Node<SecretNodeData>,
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
): Record<string, unknown> {
  const d = node.data;
  const ns = d.namespace.trim() || 'default';
  return {
    apiVersion: 'v1',
    kind: 'Secret',
    metadata: {
      name: d.name.trim() || 'unnamed-secret',
      namespace: ns,
    },
    type: 'Opaque',
    stringData: toDataRecord(d.entries, ns, nodes, edges),
  };
}

function buildPvcDoc(node: Node<PvcNodeData>): Record<string, unknown> {
  const d = node.data;
  return {
    apiVersion: 'v1',
    kind: 'PersistentVolumeClaim',
    metadata: {
      name: d.name.trim() || 'unnamed-pvc',
      namespace: d.namespace.trim() || 'default',
    },
    spec: {
      accessModes: [d.accessMode],
      resources: {
        requests: {
          storage: d.storageSize.trim() || '5Gi',
        },
      },
    },
  };
}

function buildHpaDoc(
  node: Node<HpaNodeData>,
  targetDeployment?: Node<DeploymentNodeData>
): Record<string, unknown> {
  const d = node.data;
  const metrics: Record<string, unknown>[] = [];

  if (d.targetCpuUtilization) {
    metrics.push({
      type: 'Resource',
      resource: {
        name: 'cpu',
        target: {
          type: 'Utilization',
          averageUtilization: Number(d.targetCpuUtilization),
        },
      },
    });
  }

  if (d.targetMemoryUtilization) {
    metrics.push({
      type: 'Resource',
      resource: {
        name: 'memory',
        target: {
          type: 'Utilization',
          averageUtilization: Number(d.targetMemoryUtilization),
        },
      },
    });
  }

  const spec: Record<string, unknown> = {
    scaleTargetRef: {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      name: targetDeployment
        ? targetDeployment.data.name.trim() || 'unnamed-deployment'
        : 'unassigned',
    },
    minReplicas: Math.max(1, Number(d.minReplicas) || 1),
    maxReplicas: Math.max(1, Number(d.maxReplicas) || 5),
  };

  if (metrics.length > 0) {
    spec.metrics = metrics;
  }

  return {
    apiVersion: 'autoscaling/v2',
    kind: 'HorizontalPodAutoscaler',
    metadata: {
      name: d.name.trim() || 'unnamed-hpa',
      namespace: d.namespace.trim() || 'default',
    },
    spec,
  };
}

export function generateManifest(
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
): string {
  if (nodes.length === 0) {
    return '# Drag components onto the canvas to generate Kubernetes YAML.\n';
  }

  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  const order: Record<string, number> = {
    configMap: 1,
    secret: 2,
    pvc: 3,
    deployment: 4,
    service: 5,
    ingress: 6,
    hpa: 7,
  };

  const sortedNodes = [...nodes].sort(
    (a, b) => (order[a.data.kind] ?? 99) - (order[b.data.kind] ?? 99)
  );

  const docs: Record<string, unknown>[] = [];

  for (const node of sortedNodes) {
    switch (node.data.kind) {
      case 'configMap':
        docs.push(buildConfigMapDoc(node as Node<ConfigMapNodeData>, nodes, edges));
        break;
      case 'secret':
        docs.push(buildSecretDoc(node as Node<SecretNodeData>, nodes, edges));
        break;
      case 'pvc':
        docs.push(buildPvcDoc(node as Node<PvcNodeData>));
        break;
      case 'deployment': {
        const incoming = edges
          .filter((e) => e.target === node.id)
          .map((e) => nodeById.get(e.source))
          .filter((n): n is Node<K8sNodeData> => Boolean(n));
        docs.push(
          buildDeploymentDoc(
            node as Node<DeploymentNodeData>,
            incoming,
            nodes,
            edges
          )
        );
        break;
      }
      case 'service': {
        const targetEdge = edges.find((e) => e.source === node.id);
        const targetNode = targetEdge ? nodeById.get(targetEdge.target) : undefined;
        const targetDeployment =
          targetNode?.data.kind === 'deployment'
            ? (targetNode as Node<DeploymentNodeData>)
            : undefined;
        docs.push(buildServiceDoc(node as Node<ServiceNodeData>, targetDeployment));
        break;
      }
      case 'ingress': {
        const targetEdge = edges.find((e) => e.source === node.id);
        const targetNode = targetEdge ? nodeById.get(targetEdge.target) : undefined;
        const targetService =
          targetNode?.data.kind === 'service'
            ? (targetNode as Node<ServiceNodeData>)
            : undefined;
        docs.push(buildIngressDoc(node as Node<IngressNodeData>, targetService));
        break;
      }
      case 'hpa': {
        const targetEdge = edges.find((e) => e.source === node.id);
        const targetNode = targetEdge ? nodeById.get(targetEdge.target) : undefined;
        const targetDeployment =
          targetNode?.data.kind === 'deployment'
            ? (targetNode as Node<DeploymentNodeData>)
            : undefined;
        docs.push(buildHpaDoc(node as Node<HpaNodeData>, targetDeployment));
        break;
      }
    }
  }

  return docs
    .map((doc) => yaml.dump(doc, { noRefs: true, lineWidth: -1 }).trimEnd())
    .join('\n---\n')
    .concat('\n');
}
