import { useRef, type DragEvent } from 'react';
import {
  Box,
  Download,
  FileCode,
  FileUp,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Network,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type { K8sNodeKind } from '../types/k8s';

interface LeftSidebarProps {
  onAddNode: (kind: K8sNodeKind) => void;
  onLoadExample: () => void;
  onClearCanvas: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onImportYaml: (file: File) => void;
}

const PALETTE_ITEMS: {
  kind: K8sNodeKind;
  label: string;
  desc: string;
  color: string;
  icon: typeof Globe;
}[] = [
  {
    kind: 'ingress',
    label: 'Ingress',
    desc: 'HTTP/TLS routing',
    color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    icon: Globe,
  },
  {
    kind: 'service',
    label: 'Service',
    desc: 'ClusterIP / NodePort',
    color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    icon: Network,
  },
  {
    kind: 'deployment',
    label: 'Deployment',
    desc: 'Container workload',
    color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    icon: Box,
  },
  {
    kind: 'configMap',
    label: 'ConfigMap',
    desc: 'Env configuration',
    color: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    icon: FileCode,
  },
  {
    kind: 'secret',
    label: 'Secret',
    desc: 'Sensitive env vars',
    color: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    icon: KeyRound,
  },
  {
    kind: 'pvc',
    label: 'PVC',
    desc: 'Persistent storage',
    color: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
    icon: HardDrive,
  },
  {
    kind: 'hpa',
    label: 'HPA',
    desc: 'Autoscale Deployment',
    color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
    icon: TrendingUp,
  },
];

export function LeftSidebar({
  onAddNode,
  onLoadExample,
  onClearCanvas,
  onExportJson,
  onImportJson,
  onImportYaml,
}: LeftSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const yamlInputRef = useRef<HTMLInputElement>(null);

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, kind: K8sNodeKind) => {
    event.dataTransfer.setData('application/kubecanvas-kind', kind);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white/95 dark:border-slate-800 dark:bg-slate-900/80">
      <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Components
        </h2>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Drag onto canvas or click to add
        </p>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {PALETTE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.kind}
              type="button"
              draggable
              onDragStart={(e) => handleDragStart(e, item.kind)}
              onClick={() => onAddNode(item.kind)}
              className="flex w-full cursor-grab items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-left transition hover:border-slate-300 hover:bg-slate-100 active:cursor-grabbing dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
            >
              <div className={`rounded-md border p-2 ${item.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">{item.label}</div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{item.desc}</div>
              </div>
            </button>
          );
        })}

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-slate-800/80 dark:bg-slate-950/40 dark:text-slate-400">
          <div className="font-semibold text-slate-800 dark:text-slate-300">Auto-Wiring Rules</div>
          <ul className="mt-1.5 space-y-1">
            <li>Ingress ➔ Service</li>
            <li>Service ➔ Deployment</li>
            <li>ConfigMap / Secret ➔ Deployment</li>
            <li>PVC ➔ Deployment</li>
            <li>HPA ➔ Deployment</li>
          </ul>
        </div>
      </div>

      <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onLoadExample}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
        >
          <Layers className="h-3.5 w-3.5" />
          Load Example Stack
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Save JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Load JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => yamlInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <FileUp className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
          Import YAML (.yaml)
        </button>
        <input
          ref={yamlInputRef}
          type="file"
          accept=".yaml,.yml,text/yaml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportYaml(file);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={onClearCanvas}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Canvas
        </button>
      </div>
    </aside>
  );
}
