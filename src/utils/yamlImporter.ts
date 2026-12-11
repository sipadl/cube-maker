import yaml from 'js-yaml';
import type { Edge, Node } from '@xyflow/react';
import type {
  ConfigMapNodeData,
  DeploymentNodeData,
  DeploymentStrategyConfig,
  HpaNodeData,
  IngressNodeData,
  K8sNodeData,
  KeyValueEntry,
  NodeAffinityOperator,
  NodeAffinityRule,
  ProbeConfig,
  PvcNodeData,
  SecretNodeData,
  ServiceNodeData,
  VolumeMountEntry,
} from '../types/k8s';

type RawDoc = Record<string, unknown>;

function asObj(val: unknown): RawDoc {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as RawDoc)
    : {};
}

function asArr(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : val != null ? String(val) : fallback;
}

function asNum(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function decodeBase64(str: string): string {
  try {
    return atob(str);
  } catch {
    return str;
  }
}

export function importManifestYaml(yamlText: string): {
  nodes: Node<K8sNodeData>[];
  edges: Edge[];
  skippedKinds: string[];
} {
  const rawDocs: RawDoc[] = [];
  yaml.loadAll(yamlText, (doc) => {
    if (doc && typeof doc === 'object' && !Array.isArray(doc)) {
      rawDocs.push(doc as RawDoc);
    }
  });

  const nodes: Node<K8sNodeData>[] = [];
  const edges: Edge[] = [];
  const skippedKinds: string[] = [];

  // Track references to wire edges after all nodes are created
  const deployEnvFromRefs: { deployId: string; ns: string; kind: 'configMap' | 'secret'; refName: string }[] = [];
  const deployPvcRefs: { deployId: string; ns: string; claimName: string; mountPath: string }[] = [];
  const serviceSelectors: { svcId: string; ns: string; appLabel: string }[] = [];
  const ingressTargets: { ingId: string; ns: string; serviceName: string }[] = [];
  const hpaTargets: { hpaId: string; ns: string; deployName: string }[] = [];
  const deployLabels: Map<string, string> = new Map(); // deployId -> app label

  const colCount: Record<number, number> = { 0: 0, 1: 0, 2: 0 };
  const nextPos = (col: 0 | 1 | 2) => {
    const row = colCount[col]++;
    return { x: 60 + col * 300, y: 40 + row * 185 };
  };

  rawDocs.forEach((doc, idx) => {
    const kind = asStr(doc.kind);
    const metadata = asObj(doc.metadata);
    const spec = asObj(doc.spec);
    const name = asStr(metadata.name, `resource-${idx + 1}`);
    const namespace = asStr(metadata.namespace, 'default');
    const id = `imp-${kind.toLowerCase()}-${idx}-${Date.now()}`;

    if (kind === 'ConfigMap') {
      const dataObj = asObj(doc.data);
      const entries: KeyValueEntry[] = Object.entries(dataObj).map(([k, v]) => ({
        key: k,
        value: asStr(v),
      }));
      const data: ConfigMapNodeData = {
        kind: 'configMap',
        name,
        namespace,
        entries,
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(1), data });
    } else if (kind === 'Secret') {
      const stringData = asObj(doc.stringData);
      const b64Data = asObj(doc.data);
      const entries: KeyValueEntry[] = [
        ...Object.entries(stringData).map(([k, v]) => ({
          key: k,
          value: asStr(v),
        })),
        ...Object.entries(b64Data).map(([k, v]) => ({
          key: k,
          value: decodeBase64(asStr(v)),
        })),
      ];
      const data: SecretNodeData = {
        kind: 'secret',
        name,
        namespace,
        entries,
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(1), data });
    } else if (kind === 'PersistentVolumeClaim') {
      const accessModes = asArr(spec.accessModes);
      const resources = asObj(spec.resources);
      const requests = asObj(resources.requests);
      const mode = asStr(accessModes[0], 'ReadWriteOnce') as PvcNodeData['accessMode'];
      const data: PvcNodeData = {
        kind: 'pvc',
        name,
        namespace,
        storageSize: asStr(requests.storage, '5Gi'),
        accessMode: ['ReadWriteOnce', 'ReadOnlyMany', 'ReadWriteMany'].includes(mode)
          ? mode
          : 'ReadWriteOnce',
        mountPath: '/data',
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(1), data });
    } else if (kind === 'Deployment') {
      const template = asObj(spec.template);
      const tplMeta = asObj(template.metadata);
      const tplLabels = asObj(tplMeta.labels);
      const metaLabels = asObj(metadata.labels);
      const appLabel = asStr(tplLabels.app || metaLabels.app, name);
      deployLabels.set(id, appLabel);

      const podSpec = asObj(template.spec);
      const containers = asArr(podSpec.containers);
      const c0 = asObj(containers[0]);
      const ports = asArr(c0.ports);
      const p0 = asObj(ports[0]);
      const resources = asObj(c0.resources);
      const reqs = asObj(resources.requests);
      const lims = asObj(resources.limits);

      const envVars: KeyValueEntry[] = asArr(c0.env).map((e) => {
        const eo = asObj(e);
        return { key: asStr(eo.name), value: asStr(eo.value) };
      });

      for (const ef of asArr(c0.envFrom)) {
        const efo = asObj(ef);
        if (efo.configMapRef) {
          const refName = asStr(asObj(efo.configMapRef).name);
          if (refName) deployEnvFromRefs.push({ deployId: id, ns: namespace, kind: 'configMap', refName });
        }
        if (efo.secretRef) {
          const refName = asStr(asObj(efo.secretRef).name);
          if (refName) deployEnvFromRefs.push({ deployId: id, ns: namespace, kind: 'secret', refName });
        }
      }

      const mountInfoByVol = new Map<string, { mountPath: string; subPath?: string }>();
      for (const vm of asArr(c0.volumeMounts)) {
        const vmo = asObj(vm);
        const vName = asStr(vmo.name);
        if (vName) {
          const subPath = asStr(vmo.subPath).trim() || undefined;
          mountInfoByVol.set(vName, {
            mountPath: asStr(vmo.mountPath, '/data'),
            ...(subPath ? { subPath } : {}),
          });
        }
      }

      const volumeMounts: VolumeMountEntry[] = [];
      for (const v of asArr(podSpec.volumes)) {
        const vo = asObj(v);
        const vName = asStr(vo.name);
        const mountInfo = mountInfoByVol.get(vName);
        const mountPath = mountInfo?.mountPath ?? '/data';
        const subPath = mountInfo?.subPath;
        if (vo.persistentVolumeClaim) {
          const claimName = asStr(asObj(vo.persistentVolumeClaim).claimName);
          if (claimName) {
            deployPvcRefs.push({ deployId: id, ns: namespace, claimName, mountPath });
          }
        } else if (vo.emptyDir !== undefined) {
          volumeMounts.push({ name: vName, mountPath, ...(subPath ? { subPath } : {}), volumeType: 'emptyDir' });
        } else if (vo.hostPath) {
          volumeMounts.push({
            name: vName,
            mountPath,
            ...(subPath ? { subPath } : {}),
            volumeType: 'hostPath',
            source: asStr(asObj(vo.hostPath).path),
          });
        } else if (vo.configMap) {
          volumeMounts.push({
            name: vName,
            mountPath,
            ...(subPath ? { subPath } : {}),
            volumeType: 'configMap',
            source: asStr(asObj(vo.configMap).name),
          });
        } else if (vo.secret) {
          volumeMounts.push({
            name: vName,
            mountPath,
            ...(subPath ? { subPath } : {}),
            volumeType: 'secret',
            source: asStr(asObj(vo.secret).secretName),
          });
        } else if (vo.nfs) {
          const nfsObj = asObj(vo.nfs);
          volumeMounts.push({
            name: vName,
            mountPath,
            ...(subPath ? { subPath } : {}),
            volumeType: 'nfs',
            nfsServer: asStr(nfsObj.server),
            source: asStr(nfsObj.path, '/NFS'),
            nfsReadOnly: Boolean(nfsObj.readOnly),
          });
        }
      }

      const nodeAffinity: NodeAffinityRule[] = [];
      const affinity = asObj(asObj(podSpec.affinity).nodeAffinity);
      const reqAff = asObj(affinity.requiredDuringSchedulingIgnoredDuringExecution);
      for (const term of asArr(reqAff.nodeSelectorTerms)) {
        for (const expr of asArr(asObj(term).matchExpressions)) {
          const eo = asObj(expr);
          nodeAffinity.push({
            type: 'required',
            key: asStr(eo.key),
            operator: asStr(eo.operator, 'In') as NodeAffinityOperator,
            values: asArr(eo.values).map((v) => asStr(v)).join(', '),
          });
        }
      }
      for (const pref of asArr(affinity.preferredDuringSchedulingIgnoredDuringExecution)) {
        const po = asObj(pref);
        const weight = asNum(po.weight, 10);
        for (const expr of asArr(asObj(po.preference).matchExpressions)) {
          const eo = asObj(expr);
          nodeAffinity.push({
            type: 'preferred',
            weight,
            key: asStr(eo.key),
            operator: asStr(eo.operator, 'In') as NodeAffinityOperator,
            values: asArr(eo.values).map((v) => asStr(v)).join(', '),
          });
        }
      }

      const pullSecrets = asArr(podSpec.imagePullSecrets);
      const imagePullSecret = asStr(asObj(pullSecrets[0]).name) || undefined;
      const command = asArr(c0.command).map((x) => asStr(x)).join(' ') || undefined;
      const args = asArr(c0.args).map((x) => asStr(x)).join(' ') || undefined;

      const parseProbe = (raw: unknown): ProbeConfig | undefined => {
        const po = asObj(raw);
        if (Object.keys(po).length === 0) return undefined;
        if (po.httpGet) {
          const hg = asObj(po.httpGet);
          return {
            enabled: true,
            type: 'httpGet',
            path: asStr(hg.path, '/healthz'),
            port: hg.port != null ? asNum(hg.port, 8080) : undefined,
            initialDelaySeconds: asNum(po.initialDelaySeconds, 10),
            periodSeconds: asNum(po.periodSeconds, 10),
          };
        }
        if (po.tcpSocket) {
          const ts = asObj(po.tcpSocket);
          return {
            enabled: true,
            type: 'tcpSocket',
            path: '/',
            port: ts.port != null ? asNum(ts.port, 8080) : undefined,
            initialDelaySeconds: asNum(po.initialDelaySeconds, 10),
            periodSeconds: asNum(po.periodSeconds, 10),
          };
        }
        return undefined;
      };

      const rawPullPolicy = asStr(c0.imagePullPolicy);
      const imagePullPolicy =
        rawPullPolicy === 'Always' || rawPullPolicy === 'IfNotPresent' || rawPullPolicy === 'Never'
          ? rawPullPolicy
          : undefined;
      const revisionHistoryLimit =
        spec.revisionHistoryLimit != null && Number.isFinite(Number(spec.revisionHistoryLimit))
          ? Number(spec.revisionHistoryLimit)
          : undefined;
      const rawStrategy = asObj(spec.strategy);
      const stratType = asStr(rawStrategy.type);
      let strategy: DeploymentStrategyConfig | undefined;
      if (stratType === 'Recreate') {
        strategy = { type: 'Recreate' };
      } else if (stratType === 'RollingUpdate' || rawStrategy.rollingUpdate) {
        const ru = asObj(rawStrategy.rollingUpdate);
        const parseRollVal = (v: unknown): string | number | undefined => {
          if (v == null || v === '') return undefined;
          const n = Number(v);
          return typeof v === 'number' ||
            (typeof v === 'string' && /^\d+$/.test(v.trim()) && Number.isFinite(n))
            ? n
            : asStr(v);
        };
        strategy = {
          type: 'RollingUpdate',
          maxUnavailable: parseRollVal(ru.maxUnavailable),
          maxSurge: parseRollVal(ru.maxSurge),
        };
      }

      const data: DeploymentNodeData = {
        kind: 'deployment',
        name,
        namespace,
        image: asStr(c0.image, 'nginx:1.27-alpine'),
        imagePullPolicy,
        replicas: asNum(spec.replicas, 1),
        omitReplicasWhenHpa: spec.replicas == null ? true : undefined,
        revisionHistoryLimit,
        strategy,
        containerPort: asNum(p0.containerPort, 8080),
        cpuRequest: asStr(reqs.cpu) || undefined,
        memoryRequest: asStr(reqs.memory) || undefined,
        cpuLimit: asStr(lims.cpu) || undefined,
        memoryLimit: asStr(lims.memory) || undefined,
        imagePullSecret,
        command,
        args,
        livenessProbe: parseProbe(c0.livenessProbe),
        readinessProbe: parseProbe(c0.readinessProbe),
        envVars: envVars.length > 0 ? envVars : undefined,
        volumeMounts: volumeMounts.length > 0 ? volumeMounts : undefined,
        nodeAffinity: nodeAffinity.length > 0 ? nodeAffinity : undefined,
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(2), data });
    } else if (kind === 'Service') {
      const ports = asArr(spec.ports);
      const p0 = asObj(ports[0]);
      const selector = asObj(spec.selector);
      const svcType = asStr(spec.type, 'ClusterIP') as ServiceNodeData['serviceType'];
      const data: ServiceNodeData = {
        kind: 'service',
        name,
        namespace,
        serviceType: ['ClusterIP', 'NodePort', 'LoadBalancer'].includes(svcType)
          ? svcType
          : 'ClusterIP',
        port: asNum(p0.port, 80),
        nodePort: p0.nodePort ? asNum(p0.nodePort, 30080) : undefined,
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(1), data });
      const appLabel = asStr(selector.app);
      if (appLabel) {
        serviceSelectors.push({ svcId: id, ns: namespace, appLabel });
      }
    } else if (kind === 'Ingress') {
      const rules = asArr(spec.rules);
      const r0 = asObj(rules[0]);
      const paths = asArr(asObj(r0.http).paths);
      const p0 = asObj(paths[0]);
      const backendSvc = asObj(asObj(p0.backend).service);
      const tlsArr = asArr(spec.tls);
      const t0 = asObj(tlsArr[0]);
      const data: IngressNodeData = {
        kind: 'ingress',
        name,
        namespace,
        host: asStr(r0.host, 'example.com'),
        path: asStr(p0.path, '/'),
        ingressClassName: asStr(spec.ingressClassName) || undefined,
        enableTls: tlsArr.length > 0,
        tlsSecretName: asStr(t0.secretName) || undefined,
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(0), data });
      const serviceName = asStr(backendSvc.name);
      if (serviceName) {
        ingressTargets.push({ ingId: id, ns: namespace, serviceName });
      }
    } else if (kind === 'HorizontalPodAutoscaler') {
      const targetRef = asObj(spec.scaleTargetRef);
      let targetCpuUtilization: number | undefined;
      let targetMemoryUtilization: number | undefined;

      for (const m of asArr(spec.metrics)) {
        const mo = asObj(m);
        const res = asObj(mo.resource);
        const resName = asStr(res.name);
        const avg = asObj(res.target).averageUtilization;
        if (resName === 'cpu' && avg != null) targetCpuUtilization = asNum(avg, 80);
        if (resName === 'memory' && avg != null) targetMemoryUtilization = asNum(avg, 80);
      }

      const data: HpaNodeData = {
        kind: 'hpa',
        name,
        namespace,
        minReplicas: asNum(spec.minReplicas, 1),
        maxReplicas: asNum(spec.maxReplicas, 5),
        targetCpuUtilization,
        targetMemoryUtilization,
      };
      nodes.push({ id, type: 'k8sNode', position: nextPos(0), data });
      const deployName = asStr(targetRef.name);
      if (deployName) {
        hpaTargets.push({ hpaId: id, ns: namespace, deployName });
      }
    } else if (kind) {
      skippedKinds.push(kind);
    }
  });

  // Wire edges
  for (const ref of ingressTargets) {
    const svc = nodes.find(
      (n) =>
        n.data.kind === 'service' &&
        n.data.name === ref.serviceName &&
        n.data.namespace === ref.ns
    );
    if (svc) {
      edges.push({
        id: `e-${ref.ingId}-${svc.id}`,
        source: ref.ingId,
        target: svc.id,
        animated: true,
        label: 'routes to',
      });
    }
  }

  for (const sel of serviceSelectors) {
    const dep = nodes.find(
      (n) =>
        n.data.kind === 'deployment' &&
        n.data.namespace === sel.ns &&
        (deployLabels.get(n.id) === sel.appLabel || n.data.name === sel.appLabel)
    );
    if (dep) {
      edges.push({
        id: `e-${sel.svcId}-${dep.id}`,
        source: sel.svcId,
        target: dep.id,
        animated: true,
        label: 'selects',
      });
    }
  }

  for (const ref of deployEnvFromRefs) {
    const src = nodes.find(
      (n) =>
        n.data.kind === ref.kind &&
        n.data.name === ref.refName &&
        n.data.namespace === ref.ns
    );
    if (src) {
      edges.push({
        id: `e-${src.id}-${ref.deployId}`,
        source: src.id,
        target: ref.deployId,
        label: 'envFrom',
      });
    }
  }

  for (const ref of deployPvcRefs) {
    const pvc = nodes.find(
      (n) =>
        n.data.kind === 'pvc' &&
        n.data.name === ref.claimName &&
        n.data.namespace === ref.ns
    );
    if (pvc && pvc.data.kind === 'pvc') {
      pvc.data.mountPath = ref.mountPath;
      edges.push({
        id: `e-${pvc.id}-${ref.deployId}`,
        source: pvc.id,
        target: ref.deployId,
        label: 'mounts',
      });
    }
  }

  for (const ref of hpaTargets) {
    const dep = nodes.find(
      (n) =>
        n.data.kind === 'deployment' &&
        n.data.name === ref.deployName &&
        n.data.namespace === ref.ns
    );
    if (dep) {
      edges.push({
        id: `e-${ref.hpaId}-${dep.id}`,
        source: ref.hpaId,
        target: dep.id,
        label: 'autoscales',
      });
    }
  }

  return { nodes, edges, skippedKinds };
}
