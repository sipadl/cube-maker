import type { Edge, Node } from '@xyflow/react';
import type { K8sNodeData } from '../types/k8s';

export function getExampleStack(): {
  nodes: Node<K8sNodeData>[];
  edges: Edge[];
} {
  const nodes: Node<K8sNodeData>[] = [
    {
      id: 'ex-ingress',
      type: 'k8sNode',
      position: { x: 60, y: 180 },
      data: {
        kind: 'ingress',
        name: 'api-ingress',
        namespace: 'production',
        host: 'api.kubecanvas.dev',
        path: '/',
        ingressClassName: 'nginx',
        enableTls: true,
        tlsSecretName: 'api-tls-cert',
      },
    },
    {
      id: 'ex-service',
      type: 'k8sNode',
      position: { x: 350, y: 180 },
      data: {
        kind: 'service',
        name: 'api-service',
        namespace: 'production',
        serviceType: 'ClusterIP',
        port: 80,
      },
    },
    {
      id: 'ex-deployment',
      type: 'k8sNode',
      position: { x: 640, y: 180 },
      data: {
        kind: 'deployment',
        name: 'api-server',
        namespace: 'production',
        image: 'ghcr.io/kubecanvas/api:1.4.2',
        replicas: 2,
        containerPort: 8080,
        cpuRequest: '100m',
        memoryRequest: '128Mi',
        cpuLimit: '500m',
        memoryLimit: '512Mi',
      },
    },
    {
      id: 'ex-configmap',
      type: 'k8sNode',
      position: { x: 350, y: 20 },
      data: {
        kind: 'configMap',
        name: 'api-config',
        namespace: 'production',
        entries: [
          { key: 'LOG_LEVEL', value: 'info' },
          { key: 'PORT', value: '8080' },
        ],
      },
    },
    {
      id: 'ex-secret',
      type: 'k8sNode',
      position: { x: 350, y: 340 },
      data: {
        kind: 'secret',
        name: 'api-secrets',
        namespace: 'production',
        entries: [
          { key: 'DATABASE_URL', value: 'postgres://user:pass@db:5432/app' },
          { key: 'JWT_SECRET', value: 'super-secret-token' },
        ],
      },
    },
    {
      id: 'ex-pvc',
      type: 'k8sNode',
      position: { x: 640, y: 390 },
      data: {
        kind: 'pvc',
        name: 'api-uploads',
        namespace: 'production',
        storageSize: '10Gi',
        accessMode: 'ReadWriteOnce',
        mountPath: '/app/uploads',
      },
    },
  ];

  const edges: Edge[] = [
    { id: 'e-ing-svc', source: 'ex-ingress', target: 'ex-service', animated: true, label: 'routes to' },
    { id: 'e-svc-dep', source: 'ex-service', target: 'ex-deployment', animated: true, label: 'selects' },
    { id: 'e-cm-dep', source: 'ex-configmap', target: 'ex-deployment', label: 'envFrom' },
    { id: 'e-sec-dep', source: 'ex-secret', target: 'ex-deployment', label: 'envFrom' },
    { id: 'e-pvc-dep', source: 'ex-pvc', target: 'ex-deployment', label: 'mounts' },
  ];

  return { nodes, edges };
}
