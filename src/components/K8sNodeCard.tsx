import { useEffect } from 'react';
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import {
  AlertCircle,
  AlertTriangle,
  Box,
  CheckCircle2,
  FileCode,
  Globe,
  HardDrive,
  KeyRound,
  Network,
  TrendingUp,
} from 'lucide-react';
import type { K8sNodeData, K8sNodeKind, NodeValidationResult } from '../types/k8s';

interface K8sNodeCardProps extends NodeProps {
  data: K8sNodeData & { validation?: NodeValidationResult };
}

const KIND_META: Record<
  K8sNodeKind,
  {
    label: string;
    border: string;
    badge: string;
    icon: typeof Globe;
    hasTarget: boolean;
    hasSource: boolean;
  }
> = {
  ingress: {
    label: 'Ingress',
    border: 'border-cyan-500/50',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    icon: Globe,
    hasTarget: false,
    hasSource: true,
  },
  service: {
    label: 'Service',
    border: 'border-emerald-500/50',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    icon: Network,
    hasTarget: true,
    hasSource: true,
  },
  deployment: {
    label: 'Deployment',
    border: 'border-blue-500/50',
    badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    icon: Box,
    hasTarget: true,
    hasSource: false,
  },
  configMap: {
    label: 'ConfigMap',
    border: 'border-amber-500/50',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    icon: FileCode,
    hasTarget: false,
    hasSource: true,
  },
  secret: {
    label: 'Secret',
    border: 'border-rose-500/50',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    icon: KeyRound,
    hasTarget: false,
    hasSource: true,
  },
  pvc: {
    label: 'PVC',
    border: 'border-purple-500/50',
    badge: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    icon: HardDrive,
    hasTarget: false,
    hasSource: true,
  },
  hpa: {
    label: 'HPA',
    border: 'border-indigo-500/50',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    icon: TrendingUp,
    hasTarget: false,
    hasSource: true,
  },
};

function getSubtitle(data: K8sNodeData): string {
  switch (data.kind) {
    case 'ingress':
      return `${data.host || 'no-host'}${data.path || '/'}`;
    case 'service':
      return `${data.serviceType} :${data.port}`;
    case 'deployment':
      return `${data.image || 'no-image'} (${data.replicas}x)`;
    case 'configMap':
      return `${data.entries.length} key(s)`;
    case 'secret':
      return `${data.entries.length} secret(s)`;
    case 'pvc':
      return `${data.storageSize} -> ${data.mountPath}`;
    case 'hpa':
      return `${data.minReplicas}-${data.maxReplicas} pods${data.targetCpuUtilization ? ` • CPU ${data.targetCpuUtilization}%` : ''}`;
  }
}

export function K8sNodeCard({ id, data, selected }: K8sNodeCardProps) {
  const updateNodeInternals = useUpdateNodeInternals();

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, updateNodeInternals]);

  const meta = KIND_META[data.kind];
  const Icon = meta.icon;
  const validation = data.validation;
  const status = validation?.status ?? 'valid';

  return (
    <div
      className={`group relative min-w-[215px] max-w-[250px] rounded-xl border bg-white/95 shadow-lg transition-all dark:bg-slate-900/95 ${
        selected
          ? 'ring-2 ring-sky-500 border-sky-500 dark:ring-sky-400 dark:border-sky-400'
          : `${meta.border} hover:border-slate-400 dark:hover:border-slate-500`
      }`}
    >
      <Handle
        id="top"
        type="source"
        position={Position.Top}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-sky-400 !opacity-70 transition group-hover:!scale-125 group-hover:!opacity-100"
      />
      <Handle
        id="left"
        type="source"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-sky-400 !opacity-70 transition group-hover:!scale-125 group-hover:!opacity-100"
      />

      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}
          >
            <Icon className="h-3 w-3" />
            {meta.label}
          </span>
        </div>

        <div
          title={
            validation?.issues.map((i) => i.message).join('\n') || 'Valid'
          }
          className="flex items-center"
        >
          {status === 'error' && (
            <AlertCircle className="h-4 w-4 text-rose-400" />
          )}
          {status === 'warning' && (
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          )}
          {status === 'valid' && (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
        </div>
      </div>

      <div className="px-3 py-2.5">
        <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
          {data.name || '(unnamed)'}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
          ns: {data.namespace || 'default'}
        </div>
        <div className="mt-1.5 truncate rounded bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
          {getSubtitle(data)}
        </div>
        {data.kind === 'deployment' && (
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              :{data.containerPort}
            </span>
            {(data.envVars?.length ?? 0) > 0 && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                env:{data.envVars!.length}
              </span>
            )}
            {(data.volumeMounts?.length ?? 0) > 0 && (
              <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] text-purple-300">
                vol:{data.volumeMounts!.length}
              </span>
            )}
            {(data.nodeAffinity?.length ?? 0) > 0 && (
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                affinity
              </span>
            )}
            {(data.livenessProbe?.enabled || data.readinessProbe?.enabled) && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                probes
              </span>
            )}
          </div>
        )}
        {data.kind === 'ingress' && data.enableTls && (
          <div className="mt-2 flex flex-wrap gap-1">
            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
              TLS Enabled
            </span>
          </div>
        )}
      </div>

      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-emerald-400 !opacity-70 transition group-hover:!scale-125 group-hover:!opacity-100"
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-emerald-400 !opacity-70 transition group-hover:!scale-125 group-hover:!opacity-100"
      />
    </div>
  );
}
