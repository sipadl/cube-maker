import { useState } from 'react';
import type { Edge, Node } from '@xyflow/react';
import { AlertCircle, AlertTriangle, Braces, Plus, Trash2 } from 'lucide-react';
import type {
  K8sNodeData,
  KeyValueEntry,
  NodeAffinityOperator,
  NodeAffinityRule,
  NodeValidationResult,
  ProbeConfig,
  PvcNodeData,
  VolumeMountEntry,
} from '../types/k8s';
import {
  getAvailableRefSuggestions,
  resolveTemplateString,
} from '../utils/templateResolver';

interface PropertiesPanelProps {
  selectedNode: Node<K8sNodeData> | null;
  allNodes: Node<K8sNodeData>[];
  edges: Edge[];
  validation?: NodeValidationResult;
  onUpdateData: (nodeId: string, patch: Partial<K8sNodeData>) => void;
  onDeleteNode: (nodeId: string) => void;
}

function InputField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string | number;
  onChange: (val: string) => void;
  type?: 'text' | 'number';
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-600"
      />
    </label>
  );
}

function KeyValueEditor({
  title = 'Data Entries',
  entries,
  namespace,
  allNodes,
  edges,
  onChange,
}: {
  title?: string;
  entries: KeyValueEntry[];
  namespace: string;
  allNodes: Node<K8sNodeData>[];
  edges: Edge[];
  onChange: (next: KeyValueEntry[]) => void;
}) {
  const [openPickerIdx, setOpenPickerIdx] = useState<number | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const suggestions = getAvailableRefSuggestions(namespace, allNodes);

  const updateEntry = (idx: number, field: 'key' | 'value', val: string) => {
    const next = entries.map((item, i) =>
      i === idx ? { ...item, [field]: val } : item
    );
    onChange(next);

    if (field === 'value') {
      const unclosedMatch = val.match(/\{\{([^}]*)$/);
      if (unclosedMatch) {
        setOpenPickerIdx(idx);
        setPickerSearch(unclosedMatch[1].trim());
      } else if (openPickerIdx === idx) {
        setOpenPickerIdx(null);
        setPickerSearch('');
      }
    }
  };

  const insertToken = (idx: number, token: string) => {
    const current = entries[idx]?.value ?? '';
    const nextVal = /\{\{[^}]*$/.test(current)
      ? current.replace(/\{\{[^}]*$/, token)
      : current + token;
    const next = entries.map((item, i) =>
      i === idx ? { ...item, value: nextVal } : item
    );
    onChange(next);
    setOpenPickerIdx(null);
    setPickerSearch('');
  };

  const removeEntry = (idx: number) => {
    onChange(entries.filter((_, i) => i !== idx));
    if (openPickerIdx === idx) setOpenPickerIdx(null);
  };

  const addEntry = () => {
    onChange([...entries, { key: '', value: '' }]);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-medium text-slate-300">{title}</span>
          <p className="text-[10px] text-slate-500">
            Use <code className="text-sky-400">{'{{service-name}}'}</code> for auto URL &amp; port
          </p>
        </div>
        {entries.length === 0 && (
          <button
            type="button"
            onClick={addEntry}
            className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-800 px-3 py-2.5 text-center text-[11px] text-slate-500">
          No entries yet. Click Add to create one.
        </p>
      ) : (
        <div className="overflow-visible rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60">
          <div className="grid grid-cols-[1fr_1.25fr_auto] gap-1.5 border-b border-slate-200 bg-slate-100 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400">
            <span>Key</span>
            <span>Value</span>
            <span className="w-12 text-right">Act</span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800/70">
            {entries.map((entry, idx) => {
              const hasTemplate = entry.value.includes('{{');
              const preview = hasTemplate
                ? resolveTemplateString(entry.value, namespace, allNodes, edges)
                : null;
              const query = pickerSearch.toLowerCase();
              const filteredSuggestions =
                openPickerIdx === idx
                  ? suggestions.filter(
                      (s) =>
                        !query ||
                        s.label.toLowerCase().includes(query) ||
                        s.preview.toLowerCase().includes(query)
                    )
                  : [];

              return (
                <div
                  key={idx}
                  className={`space-y-1 p-1.5 ${idx % 2 === 1 ? 'bg-slate-50 dark:bg-slate-900/30' : ''}`}
                >
                  <div className="relative grid grid-cols-[1fr_1.25fr_auto] items-center gap-1.5">
                    <input
                      type="text"
                      value={entry.key}
                      placeholder="KEY"
                      onChange={(e) => updateEntry(idx, 'key', e.target.value)}
                      className="min-w-0 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={entry.value}
                      placeholder="value or {{"
                      onChange={(e) => updateEntry(idx, 'value', e.target.value)}
                      className="min-w-0 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (openPickerIdx === idx) {
                            setOpenPickerIdx(null);
                            setPickerSearch('');
                          } else {
                            setOpenPickerIdx(idx);
                            setPickerSearch('');
                          }
                        }}
                        className={`rounded border p-1 transition ${
                          openPickerIdx === idx
                            ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-sky-300'
                        }`}
                        title="Insert Service/Ingress shortcut"
                      >
                        <Braces className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeEntry(idx)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                        title="Remove entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {openPickerIdx === idx && (
                      <div className="absolute right-0 top-8 z-20 w-64 rounded-lg border border-slate-700 bg-slate-900 p-1.5 shadow-xl">
                        <div className="px-1.5 pb-1.5 pt-0.5">
                          <input
                            type="text"
                            value={pickerSearch}
                            onChange={(e) => setPickerSearch(e.target.value)}
                            placeholder="Search service / ingress..."
                            className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                        {suggestions.length === 0 ? (
                          <div className="px-2 py-2 text-[11px] text-slate-500">
                            No Services or Ingresses on canvas yet.
                          </div>
                        ) : filteredSuggestions.length === 0 ? (
                          <div className="px-2 py-2 text-[11px] text-slate-500">
                            No matching shortcuts for "{pickerSearch}".
                          </div>
                        ) : (
                          <div className="max-h-44 space-y-0.5 overflow-y-auto">
                            {filteredSuggestions.map((s) => (
                              <button
                                key={s.token}
                                type="button"
                                onClick={() => insertToken(idx, s.token)}
                                className="flex w-full flex-col rounded px-2 py-1.5 text-left hover:bg-slate-800"
                              >
                                <span className="font-mono text-[11px] font-medium text-sky-300">
                                  {s.token}
                                </span>
                                <span className="truncate font-mono text-[10px] text-slate-400">
                                  ➔ {s.preview}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {preview && (
                    <div
                      className={`truncate rounded px-2 py-0.5 font-mono text-[10px] ${
                        preview.unresolvedRefs.length > 0
                          ? 'bg-rose-500/10 text-rose-300'
                          : 'bg-emerald-500/10 text-emerald-300'
                      }`}
                    >
                      {preview.unresolvedRefs.length > 0
                        ? `⚠ Unresolved: ${preview.unresolvedRefs.map((r) => `{{${r}}}`).join(', ')}`
                        : `➔ ${preview.resolved}`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {entries.length > 0 && (
        <button
          type="button"
          onClick={addEntry}
          className="flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-slate-700 bg-slate-900/60 py-1.5 text-[11px] font-medium text-sky-300 transition hover:border-sky-500/50 hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Entry
        </button>
      )}
    </div>
  );
}

function VolumeMountsEditor({
  mounts,
  connectedPvcs,
  allNodes,
  onChange,
}: {
  mounts: VolumeMountEntry[];
  connectedPvcs: PvcNodeData[];
  allNodes: Node<K8sNodeData>[];
  onChange: (next: VolumeMountEntry[]) => void;
}) {
  const configMaps = allNodes
    .filter((n) => n.data.kind === 'configMap')
    .map((n) => n.data.name)
    .filter(Boolean);
  const secrets = allNodes
    .filter((n) => n.data.kind === 'secret')
    .map((n) => n.data.name)
    .filter(Boolean);

  const addMount = () => {
    onChange([
      ...mounts,
      {
        name: `vol-${mounts.length + 1}`,
        mountPath: '/mnt/data',
        volumeType: 'emptyDir',
        source: '',
      },
    ]);
  };

  const updateMount = (idx: number, patch: Partial<VolumeMountEntry>) => {
    onChange(mounts.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const removeMount = (idx: number) => {
    onChange(mounts.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2 border-t border-slate-800 pt-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-300">
          Volume Mounts
        </span>
        <button
          type="button"
          onClick={addMount}
          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700"
        >
          <Plus className="h-3 w-3" />
          Add Mount
        </button>
      </div>

      {connectedPvcs.length > 0 && (
        <div className="space-y-1">
          {connectedPvcs.map((pvc, idx) => (
            <div
              key={`${pvc.name}-${idx}`}
              className="flex items-center justify-between rounded border border-purple-500/30 bg-purple-500/10 px-2 py-1 text-[11px] text-purple-200"
            >
              <span className="truncate font-mono">
                {pvc.name} ➔ {pvc.mountPath || '/data'}
              </span>
              <span className="ml-2 shrink-0 text-[10px] text-purple-300">
                PVC
              </span>
            </div>
          ))}
        </div>
      )}

      {mounts.length === 0 && connectedPvcs.length === 0 && (
        <p className="text-[11px] text-slate-500">
          No volume mounts. Connect a PVC node or click Add Mount.
        </p>
      )}

      {mounts.map((vm, idx) => {
        const sourceSuggestions =
          vm.volumeType === 'configMap'
            ? configMaps
            : vm.volumeType === 'secret'
              ? secrets
              : [];

        return (
          <div
            key={idx}
            className="space-y-1.5 rounded-md border border-slate-800 bg-slate-950/70 p-2"
          >
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={vm.name}
                placeholder="volume name"
                onChange={(e) => updateMount(idx, { name: e.target.value })}
                className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <select
                value={vm.volumeType}
                onChange={(e) =>
                  updateMount(idx, {
                    volumeType: e.target.value as VolumeMountEntry['volumeType'],
                    source: '',
                  })
                }
                className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="emptyDir">emptyDir</option>
                <option value="hostPath">hostPath</option>
                <option value="configMap">configMap</option>
                <option value="secret">secret</option>
                <option value="nfs">nfs</option>
              </select>
              <button
                type="button"
                onClick={() => removeMount(idx)}
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                title="Remove volume mount"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <input
              type="text"
              value={vm.mountPath}
              placeholder="Mount path (e.g. /app/config)"
              onChange={(e) => updateMount(idx, { mountPath: e.target.value })}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            />

            <input
              type="text"
              value={vm.subPath ?? ''}
              placeholder="subPath (optional, e.g. nginx.conf)"
              onChange={(e) =>
                updateMount(idx, { subPath: e.target.value || undefined })
              }
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            />

            {vm.volumeType === 'nfs' ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={vm.nfsServer ?? ''}
                    placeholder="NFS server (172.16.55.37)"
                    onChange={(e) =>
                      updateMount(idx, { nfsServer: e.target.value })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={vm.source ?? ''}
                    placeholder="NFS path (/NFS)"
                    onChange={(e) => updateMount(idx, { source: e.target.value })}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-400">
                  <input
                    type="checkbox"
                    checked={Boolean(vm.nfsReadOnly)}
                    onChange={(e) =>
                      updateMount(idx, { nfsReadOnly: e.target.checked })
                    }
                    className="rounded border-slate-700 bg-slate-950 text-sky-500"
                  />
                  readOnly
                </label>
              </div>
            ) : (
              vm.volumeType !== 'emptyDir' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={vm.source ?? ''}
                    placeholder={
                      vm.volumeType === 'hostPath'
                        ? 'Host path (e.g. /var/log)'
                        : `${vm.volumeType} name`
                    }
                    onChange={(e) => updateMount(idx, { source: e.target.value })}
                    list={`vm-src-${idx}`}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  {sourceSuggestions.length > 0 && (
                    <datalist id={`vm-src-${idx}`}>
                      {sourceSuggestions.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  )}
                </div>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

function NodeAffinityEditor({
  rules,
  onChange,
}: {
  rules: NodeAffinityRule[];
  onChange: (next: NodeAffinityRule[]) => void;
}) {
  const addRule = () => {
    onChange([
      ...rules,
      {
        type: 'required',
        weight: 10,
        key: 'kubernetes.io/hostname',
        operator: 'In',
        values: '',
      },
    ]);
  };

  const updateRule = (idx: number, patch: Partial<NodeAffinityRule>) => {
    onChange(rules.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRule = (idx: number) => {
    onChange(rules.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2 border-t border-slate-800 pt-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-300">
          Node Affinity
        </span>
        <button
          type="button"
          onClick={addRule}
          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700"
        >
          <Plus className="h-3 w-3" />
          Add Rule
        </button>
      </div>

      {rules.length === 0 && (
        <p className="text-[11px] text-slate-500">
          No node affinity rules configured.
        </p>
      )}

      {rules.map((rule, idx) => {
        const needsValues =
          rule.operator !== 'Exists' && rule.operator !== 'DoesNotExist';

        return (
          <div
            key={idx}
            className="space-y-1.5 rounded-md border border-slate-800 bg-slate-950/70 p-2"
          >
            <div className="flex items-center gap-1.5">
              <select
                value={rule.type}
                onChange={(e) =>
                  updateRule(idx, {
                    type: e.target.value as 'required' | 'preferred',
                  })
                }
                className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="required">Required (Hard)</option>
                <option value="preferred">Preferred (Soft)</option>
              </select>

              {rule.type === 'preferred' && (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={rule.weight ?? 10}
                  onChange={(e) =>
                    updateRule(idx, {
                      weight: Math.min(100, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                  title="Weight (1-100)"
                  placeholder="Weight"
                  className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              )}

              <button
                type="button"
                onClick={() => removeRule(idx)}
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                title="Remove rule"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={rule.key}
                placeholder="Label key (e.g. node-role)"
                onChange={(e) => updateRule(idx, { key: e.target.value })}
                className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <select
                value={rule.operator}
                onChange={(e) =>
                  updateRule(idx, {
                    operator: e.target.value as NodeAffinityOperator,
                  })
                }
                className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="In">In</option>
                <option value="NotIn">NotIn</option>
                <option value="Exists">Exists</option>
                <option value="DoesNotExist">DoesNotExist</option>
                <option value="Gt">Gt</option>
                <option value="Lt">Lt</option>
              </select>
            </div>

            {needsValues && (
              <input
                type="text"
                value={rule.values}
                placeholder="Values comma-separated (e.g. worker-1, worker-2)"
                onChange={(e) => updateRule(idx, { values: e.target.value })}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function ProbeEditor({
  title,
  probe,
  defaultPort,
  onChange,
}: {
  title: string;
  probe?: ProbeConfig;
  defaultPort: number;
  onChange: (next: ProbeConfig) => void;
}) {
  const value: ProbeConfig = probe ?? {
    enabled: false,
    type: 'httpGet',
    path: '/healthz',
    port: defaultPort,
    initialDelaySeconds: 10,
    periodSeconds: 10,
  };

  return (
    <div className="rounded-md border border-slate-800 bg-slate-950/60 p-2">
      <label className="flex items-center justify-between text-xs font-medium text-slate-300">
        <span>{title}</span>
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
          className="rounded border-slate-700 bg-slate-950 text-sky-500"
        />
      </label>

      {value.enabled && (
        <div className="mt-2 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={value.type}
              onChange={(e) =>
                onChange({
                  ...value,
                  type: e.target.value as 'httpGet' | 'tcpSocket',
                })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              <option value="httpGet">httpGet</option>
              <option value="tcpSocket">tcpSocket</option>
            </select>
            <input
              type="number"
              value={value.port ?? defaultPort}
              placeholder={String(defaultPort)}
              onChange={(e) =>
                onChange({
                  ...value,
                  port: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              title="Probe port"
            />
          </div>

          {value.type === 'httpGet' && (
            <input
              type="text"
              value={value.path}
              placeholder="/healthz"
              onChange={(e) => onChange({ ...value, path: e.target.value })}
              className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="number"
              min={0}
              value={value.initialDelaySeconds}
              onChange={(e) =>
                onChange({
                  ...value,
                  initialDelaySeconds: Math.max(0, Number(e.target.value) || 0),
                })
              }
              placeholder="Initial delay (s)"
              title="initialDelaySeconds"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              value={value.periodSeconds}
              onChange={(e) =>
                onChange({
                  ...value,
                  periodSeconds: Math.max(1, Number(e.target.value) || 10),
                })
              }
              placeholder="Period (s)"
              title="periodSeconds"
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function PropertiesPanel({
  selectedNode,
  allNodes,
  edges,
  validation,
  onUpdateData,
  onDeleteNode,
}: PropertiesPanelProps) {
  if (!selectedNode) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-400">No node selected</p>
        <p className="mt-1">
          Click any resource card on the canvas to edit its properties.
        </p>
      </div>
    );
  }

  const data = selectedNode.data;
  const update = (patch: Partial<K8sNodeData>) =>
    onUpdateData(selectedNode.id, patch);

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            {data.kind}
          </span>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {data.name || '(unnamed)'}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onDeleteNode(selectedNode.id)}
          className="rounded-md border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
          title="Delete node"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {validation && validation.issues.length > 0 && (
        <div className="space-y-1.5">
          {validation.issues.map((issue, idx) => (
            <div
              key={idx}
              className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-[11px] ${
                issue.level === 'error'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {issue.level === 'error' ? (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span>{issue.message}</span>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <InputField
          label="Name"
          value={data.name}
          onChange={(name) => update({ name })}
          placeholder="my-resource"
        />
        <InputField
          label="Namespace"
          value={data.namespace}
          onChange={(namespace) => update({ namespace })}
          placeholder="default"
        />

        {data.kind === 'ingress' && (
          <>
            <InputField
              label="Host"
              value={data.host}
              onChange={(host) => update({ host })}
              placeholder="app.example.com"
            />
            <InputField
              label="Path"
              value={data.path}
              onChange={(path) => update({ path })}
              placeholder="/"
            />
            <InputField
              label="Ingress Class (optional)"
              value={data.ingressClassName ?? ''}
              onChange={(ingressClassName) => update({ ingressClassName })}
              placeholder="nginx"
            />
            <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={data.enableTls}
                onChange={(e) => update({ enableTls: e.target.checked })}
                className="rounded border-slate-700 bg-slate-950 text-sky-500"
              />
              Enable TLS
            </label>
            {data.enableTls && (
              <InputField
                label="TLS Secret Name"
                value={data.tlsSecretName ?? ''}
                onChange={(tlsSecretName) => update({ tlsSecretName })}
                placeholder={`${data.name || 'app'}-tls`}
              />
            )}
          </>
        )}

        {data.kind === 'service' && (
          <>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-300">
                Service Type
              </span>
              <select
                value={data.serviceType}
                onChange={(e) =>
                  update({
                    serviceType: e.target.value as
                      | 'ClusterIP'
                      | 'NodePort'
                      | 'LoadBalancer',
                  })
                }
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="ClusterIP">ClusterIP</option>
                <option value="NodePort">NodePort</option>
                <option value="LoadBalancer">LoadBalancer</option>
              </select>
            </label>
            <InputField
              label="Port"
              type="number"
              value={data.port}
              onChange={(val) => update({ port: Number(val) || 80 })}
            />
            {data.serviceType === 'NodePort' && (
              <InputField
                label="NodePort (30000-32767)"
                type="number"
                value={data.nodePort ?? ''}
                onChange={(val) =>
                  update({ nodePort: val ? Number(val) : undefined })
                }
                placeholder="30080"
              />
            )}
          </>
        )}

        {data.kind === 'deployment' && (
          <>
            <InputField
              label="Container Image"
              value={data.image}
              onChange={(image) => update({ image })}
              placeholder="nginx:1.27-alpine"
            />
            <div className="grid grid-cols-2 gap-2">
              <InputField
                label="Replicas"
                type="number"
                value={data.replicas}
                onChange={(val) => update({ replicas: Math.max(1, Number(val) || 1) })}
              />
              <InputField
                label="Container Port"
                type="number"
                value={data.containerPort}
                onChange={(val) =>
                  update({ containerPort: Number(val) || 8080 })
                }
              />
            </div>
            {edges.some(
              (e) =>
                e.target === selectedNode.id &&
                allNodes.find((n) => n.id === e.source)?.data.kind === 'hpa'
            ) && (
              <label className="flex items-center gap-2 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                <input
                  type="checkbox"
                  checked={data.omitReplicasWhenHpa !== false}
                  onChange={(e) =>
                    update({ omitReplicasWhenHpa: e.target.checked })
                  }
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500"
                />
                Omit spec.replicas in YAML (managed by HPA)
              </label>
            )}
            <div className="grid grid-cols-2 gap-2">
              <InputField
                label="CPU Request"
                value={data.cpuRequest ?? ''}
                onChange={(cpuRequest) => update({ cpuRequest })}
                placeholder="100m"
              />
              <InputField
                label="Memory Request"
                value={data.memoryRequest ?? ''}
                onChange={(memoryRequest) => update({ memoryRequest })}
                placeholder="128Mi"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <InputField
                label="CPU Limit"
                value={data.cpuLimit ?? ''}
                onChange={(cpuLimit) => update({ cpuLimit })}
                placeholder="500m"
              />
              <InputField
                label="Memory Limit"
                value={data.memoryLimit ?? ''}
                onChange={(memoryLimit) => update({ memoryLimit })}
                placeholder="512Mi"
              />
            </div>
            <div className="space-y-2 border-t border-slate-800 pt-3">
              <span className="block text-xs font-medium text-slate-300">
                Runtime &amp; Rollout
              </span>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="block text-xs font-medium text-slate-400">
                    Image Pull Policy
                  </span>
                  <select
                    value={data.imagePullPolicy ?? ''}
                    onChange={(e) =>
                      update({
                        imagePullPolicy: (e.target.value || undefined) as
                          | 'Always'
                          | 'IfNotPresent'
                          | 'Never'
                          | undefined,
                      })
                    }
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">Default</option>
                    <option value="IfNotPresent">IfNotPresent</option>
                    <option value="Always">Always</option>
                    <option value="Never">Never</option>
                  </select>
                </label>
                <InputField
                  label="Revision History Limit"
                  type="number"
                  value={data.revisionHistoryLimit ?? ''}
                  onChange={(val) =>
                    update({
                      revisionHistoryLimit:
                        val === '' ? undefined : Math.max(0, Number(val) || 0),
                    })
                  }
                  placeholder="3"
                />
              </div>
              <label className="block space-y-1">
                <span className="block text-xs font-medium text-slate-400">
                  Rollout Strategy
                </span>
                <select
                  value={data.strategy?.type ?? ''}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    if (!nextType) {
                      update({ strategy: undefined });
                    } else if (nextType === 'Recreate') {
                      update({ strategy: { type: 'Recreate' } });
                    } else {
                      update({
                        strategy: {
                          type: 'RollingUpdate',
                          maxUnavailable: data.strategy?.maxUnavailable ?? 0,
                          maxSurge: data.strategy?.maxSurge ?? 1,
                        },
                      });
                    }
                  }}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                >
                  <option value="">Default (Kubernetes)</option>
                  <option value="RollingUpdate">RollingUpdate</option>
                  <option value="Recreate">Recreate</option>
                </select>
              </label>
              {data.strategy?.type === 'RollingUpdate' && (
                <div className="grid grid-cols-2 gap-2">
                  <InputField
                    label="maxUnavailable"
                    value={data.strategy.maxUnavailable ?? ''}
                    onChange={(val) =>
                      update({
                        strategy: {
                          type: 'RollingUpdate',
                          maxUnavailable: val === '' ? undefined : val,
                          maxSurge: data.strategy?.maxSurge,
                        },
                      })
                    }
                    placeholder="0 or 25%"
                  />
                  <InputField
                    label="maxSurge"
                    value={data.strategy.maxSurge ?? ''}
                    onChange={(val) =>
                      update({
                        strategy: {
                          type: 'RollingUpdate',
                          maxUnavailable: data.strategy?.maxUnavailable,
                          maxSurge: val === '' ? undefined : val,
                        },
                      })
                    }
                    placeholder="1 or 25%"
                  />
                </div>
              )}
              <InputField
                label="Image Pull Secret (optional)"
                value={data.imagePullSecret ?? ''}
                onChange={(imagePullSecret) => update({ imagePullSecret })}
                placeholder="regcred"
              />
              <InputField
                label="Command (space-separated)"
                value={data.command ?? ''}
                onChange={(command) => update({ command })}
                placeholder="/bin/sh -c"
              />
              <InputField
                label="Args (space-separated)"
                value={data.args ?? ''}
                onChange={(args) => update({ args })}
                placeholder="--port 8080"
              />
            </div>
            <div className="space-y-2 border-t border-slate-800 pt-3">
              <span className="block text-xs font-medium text-slate-300">
                Health Probes
              </span>
              <ProbeEditor
                title="Liveness Probe"
                probe={data.livenessProbe}
                defaultPort={data.containerPort}
                onChange={(livenessProbe) => update({ livenessProbe })}
              />
              <ProbeEditor
                title="Readiness Probe"
                probe={data.readinessProbe}
                defaultPort={data.containerPort}
                onChange={(readinessProbe) => update({ readinessProbe })}
              />
            </div>
            <div className="border-t border-slate-800 pt-3">
              <KeyValueEditor
                title="Environment Variables (env)"
                entries={data.envVars ?? []}
                namespace={data.namespace}
                allNodes={allNodes}
                edges={edges}
                onChange={(envVars) => update({ envVars })}
              />
            </div>
            <VolumeMountsEditor
              mounts={data.volumeMounts ?? []}
              connectedPvcs={edges
                .filter((e) => e.target === selectedNode.id)
                .map((e) => allNodes.find((n) => n.id === e.source))
                .filter((n): n is Node<PvcNodeData> => n?.data.kind === 'pvc')
                .map((n) => n.data)}
              allNodes={allNodes}
              onChange={(volumeMounts) => update({ volumeMounts })}
            />
            <NodeAffinityEditor
              rules={data.nodeAffinity ?? []}
              onChange={(nodeAffinity) => update({ nodeAffinity })}
            />
          </>
        )}

        {(data.kind === 'configMap' || data.kind === 'secret') && (
          <KeyValueEditor
            entries={data.entries}
            namespace={data.namespace}
            allNodes={allNodes}
            edges={edges}
            onChange={(entries) => update({ entries })}
          />
        )}

        {data.kind === 'pvc' && (
          <>
            <InputField
              label="Storage Size"
              value={data.storageSize}
              onChange={(storageSize) => update({ storageSize })}
              placeholder="5Gi"
            />
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-300">
                Access Mode
              </span>
              <select
                value={data.accessMode}
                onChange={(e) =>
                  update({
                    accessMode: e.target.value as
                      | 'ReadWriteOnce'
                      | 'ReadOnlyMany'
                      | 'ReadWriteMany',
                  })
                }
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="ReadWriteOnce">ReadWriteOnce</option>
                <option value="ReadOnlyMany">ReadOnlyMany</option>
                <option value="ReadWriteMany">ReadWriteMany</option>
              </select>
            </label>
            <InputField
              label="Mount Path"
              value={data.mountPath}
              onChange={(mountPath) => update({ mountPath })}
              placeholder="/data"
            />
          </>
        )}

        {data.kind === 'hpa' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <InputField
                label="Min Replicas"
                type="number"
                value={data.minReplicas}
                onChange={(val) =>
                  update({ minReplicas: Math.max(1, Number(val) || 1) })
                }
              />
              <InputField
                label="Max Replicas"
                type="number"
                value={data.maxReplicas}
                onChange={(val) =>
                  update({ maxReplicas: Math.max(1, Number(val) || 1) })
                }
              />
            </div>
            <InputField
              label="Target CPU Utilization (%)"
              type="number"
              value={data.targetCpuUtilization ?? ''}
              onChange={(val) =>
                update({
                  targetCpuUtilization: val ? Number(val) : undefined,
                })
              }
              placeholder="80"
            />
            <InputField
              label="Target Memory Utilization (%)"
              type="number"
              value={data.targetMemoryUtilization ?? ''}
              onChange={(val) =>
                update({
                  targetMemoryUtilization: val ? Number(val) : undefined,
                })
              }
              placeholder="Optional (e.g. 75)"
            />
          </>
        )}
      </div>
    </div>
  );
}
