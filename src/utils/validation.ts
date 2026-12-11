import type { Edge, Node } from '@xyflow/react';
import type { K8sNodeData, NodeValidationResult, ValidationIssue } from '../types/k8s';
import { resolveTemplateString } from './templateResolver';

export function validateAllNodes(
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
): Record<string, NodeValidationResult> {
  const results: Record<string, NodeValidationResult> = {};

  // Count (kind, namespace, name) occurrences for duplicate detection
  const resourceCounts = new Map<string, number>();
  for (const node of nodes) {
    const name = node.data.name.trim();
    const ns = (node.data.namespace || 'default').trim();
    if (!name) continue;
    const key = `${node.data.kind}::${ns}::${name}`;
    resourceCounts.set(key, (resourceCounts.get(key) ?? 0) + 1);
  }

  for (const node of nodes) {
    const issues: ValidationIssue[] = [];
    const data = node.data;
    const trimmedName = data.name.trim();
    const trimmedNs = (data.namespace || 'default').trim();

    if (!trimmedName) {
      issues.push({ level: 'error', message: 'Resource name is required.' });
    } else {
      const dupKey = `${data.kind}::${trimmedNs}::${trimmedName}`;
      if ((resourceCounts.get(dupKey) ?? 0) > 1) {
        issues.push({
          level: 'error',
          message: `Duplicate ${data.kind} name "${trimmedName}" in namespace "${trimmedNs}".`,
        });
      }
    }

    if (data.kind === 'ingress') {
      if (!data.host.trim()) {
        issues.push({ level: 'error', message: 'Ingress host is required.' });
      }
      const hasTarget = edges.some((e) => e.source === node.id);
      if (!hasTarget) {
        issues.push({
          level: 'error',
          message: 'Ingress must connect to a target Service.',
        });
      }
      if (data.enableTls && !data.tlsSecretName?.trim()) {
        issues.push({
          level: 'warning',
          message: 'TLS is enabled but tlsSecretName is empty.',
        });
      }
    }

    if (data.kind === 'service') {
      const hasTarget = edges.some((e) => e.source === node.id);
      if (!hasTarget) {
        issues.push({
          level: 'error',
          message: 'Service must connect to a target Deployment.',
        });
      }
    }

    if (data.kind === 'deployment') {
      const img = data.image.trim();
      if (!img) {
        issues.push({ level: 'error', message: 'Container image is required.' });
      } else if (img.endsWith(':latest') || !img.includes(':')) {
        issues.push({
          level: 'warning',
          message: 'Avoid using :latest image tag in production.',
        });
      }

      if (!data.cpuLimit?.trim() || !data.memoryLimit?.trim()) {
        issues.push({
          level: 'warning',
          message: 'Deployment is missing CPU or Memory limits.',
        });
      }

      for (const vm of data.volumeMounts ?? []) {
        const mp = vm.mountPath.trim();
        if (
          (vm.volumeType === 'configMap' || vm.volumeType === 'secret') &&
          /\.(conf|ya?ml|json|env|ini|properties|toml|xml)$/i.test(mp) &&
          !vm.subPath?.trim()
        ) {
          issues.push({
            level: 'warning',
            message: `Mount "${mp}" looks like a file without subPath; Kubernetes will mount a directory instead.`,
          });
        }
      }

      for (const entry of data.envVars ?? []) {
        const { unresolvedRefs } = resolveTemplateString(
          entry.value,
          trimmedNs,
          nodes,
          edges
        );
        for (const ref of unresolvedRefs) {
          issues.push({
            level: 'error',
            message: `Unresolved shortcut "{{${ref}}}" in env "${entry.key || '(empty)'}".`,
          });
        }
      }
    }

    if (data.kind === 'configMap' || data.kind === 'secret') {
      for (const entry of data.entries) {
        const { unresolvedRefs } = resolveTemplateString(
          entry.value,
          trimmedNs,
          nodes,
          edges
        );
        for (const ref of unresolvedRefs) {
          issues.push({
            level: 'error',
            message: `Unresolved shortcut "{{${ref}}}" in key "${entry.key || '(empty)'}".`,
          });
        }
      }
    }

    if (data.kind === 'hpa') {
      const hasTarget = edges.some((e) => e.source === node.id);
      if (!hasTarget) {
        issues.push({
          level: 'error',
          message: 'HPA must connect to a target Deployment.',
        });
      }
      if (data.minReplicas < 1) {
        issues.push({
          level: 'error',
          message: 'minReplicas must be at least 1.',
        });
      }
      if (data.maxReplicas < data.minReplicas) {
        issues.push({
          level: 'error',
          message: 'maxReplicas must be >= minReplicas.',
        });
      }
      if (!data.targetCpuUtilization && !data.targetMemoryUtilization) {
        issues.push({
          level: 'warning',
          message: 'Set at least CPU or Memory target utilization.',
        });
      }
    }

    const hasError = issues.some((i) => i.level === 'error');
    const hasWarning = issues.some((i) => i.level === 'warning');

    results[node.id] = {
      status: hasError ? 'error' : hasWarning ? 'warning' : 'valid',
      issues,
    };
  }

  return results;
}
