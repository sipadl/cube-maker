import type { Edge, Node } from '@xyflow/react';
import type {
  IngressNodeData,
  K8sNodeData,
  ServiceNodeData,
} from '../types/k8s';

export interface TemplateSuggestion {
  token: string;
  kind: 'service' | 'ingress';
  label: string;
  preview: string;
}

export interface ResolveResult {
  resolved: string;
  unresolvedRefs: string[];
}

function formatServiceHost(
  svc: ServiceNodeData,
  callerNamespace: string
): string {
  const svcName = svc.name.trim();
  const svcNs = (svc.namespace || 'default').trim();
  const callerNs = (callerNamespace || 'default').trim();
  if (svcNs && callerNs && svcNs !== callerNs) {
    return `${svcName}.${svcNs}.svc.cluster.local`;
  }
  return svcName;
}

function findTargetForRef(
  refName: string,
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
):
  | { type: 'service'; data: ServiceNodeData }
  | { type: 'ingress'; data: IngressNodeData }
  | null {
  // 1. Exact match on Service
  const svcNode = nodes.find(
    (n) => n.data.kind === 'service' && n.data.name.trim() === refName
  );
  if (svcNode) {
    return { type: 'service', data: svcNode.data as ServiceNodeData };
  }

  // 2. Exact match on Ingress
  const ingNode = nodes.find(
    (n) => n.data.kind === 'ingress' && n.data.name.trim() === refName
  );
  if (ingNode) {
    return { type: 'ingress', data: ingNode.data as IngressNodeData };
  }

  // 3. Fallback: match Deployment name and find a Service connected to it
  const depNode = nodes.find(
    (n) => n.data.kind === 'deployment' && n.data.name.trim() === refName
  );
  if (depNode) {
    const incomingServiceEdge = edges.find((e) => {
      if (e.target !== depNode.id) return false;
      const src = nodes.find((n) => n.id === e.source);
      return src?.data.kind === 'service';
    });
    if (incomingServiceEdge) {
      const connectedSvc = nodes.find(
        (n) => n.id === incomingServiceEdge.source
      );
      if (connectedSvc?.data.kind === 'service') {
        return { type: 'service', data: connectedSvc.data as ServiceNodeData };
      }
    }
  }

  return null;
}

export function resolveTemplateString(
  rawValue: string,
  callerNamespace: string,
  nodes: Node<K8sNodeData>[],
  edges: Edge[]
): ResolveResult {
  if (!rawValue.includes('{{')) {
    return { resolved: rawValue, unresolvedRefs: [] };
  }

  const unresolvedRefs: string[] = [];

  const resolved = rawValue.replace(
    /\{\{\s*([a-zA-Z0-9._-]+)\s*\}\}/g,
    (fullMatch, expr: string) => {
      const dotIdx = expr.lastIndexOf('.');
      let refName = expr;
      let prop: string | null = null;

      if (dotIdx > 0) {
        const candidateProp = expr.slice(dotIdx + 1).toLowerCase();
        if (['host', 'port', 'url'].includes(candidateProp)) {
          refName = expr.slice(0, dotIdx);
          prop = candidateProp;
        }
      }

      const target = findTargetForRef(refName, nodes, edges);
      if (!target) {
        unresolvedRefs.push(expr);
        return fullMatch;
      }

      if (target.type === 'service') {
        const host = formatServiceHost(target.data, callerNamespace);
        const port = Number(target.data.port) || 80;
        if (prop === 'host') return host;
        if (prop === 'port') return String(port);
        if (prop === 'url') return `http://${host}:${port}`;
        return `${host}:${port}`;
      }

      // Ingress
      const host = target.data.host.trim() || 'example.com';
      const scheme = target.data.enableTls ? 'https' : 'http';
      const path =
        target.data.path && target.data.path !== '/' ? target.data.path : '';
      if (prop === 'host') return host;
      if (prop === 'port') return target.data.enableTls ? '443' : '80';
      return `${scheme}://${host}${path}`;
    }
  );

  return { resolved, unresolvedRefs };
}

export function getAvailableRefSuggestions(
  callerNamespace: string,
  nodes: Node<K8sNodeData>[]
): TemplateSuggestion[] {
  const suggestions: TemplateSuggestion[] = [];

  for (const node of nodes) {
    const name = node.data.name.trim();
    if (!name) continue;

    if (node.data.kind === 'service') {
      const host = formatServiceHost(node.data, callerNamespace);
      const port = Number(node.data.port) || 80;
      suggestions.push({
        token: `{{${name}}}`,
        kind: 'service',
        label: name,
        preview: `${host}:${port}`,
      });
      suggestions.push({
        token: `{{${name}.url}}`,
        kind: 'service',
        label: `${name}.url`,
        preview: `http://${host}:${port}`,
      });
    } else if (node.data.kind === 'ingress') {
      const host = node.data.host.trim() || 'example.com';
      const scheme = node.data.enableTls ? 'https' : 'http';
      suggestions.push({
        token: `{{${name}}}`,
        kind: 'ingress',
        label: name,
        preview: `${scheme}://${host}`,
      });
    }
  }

  return suggestions;
}
