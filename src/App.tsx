import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import {
  Boxes,
  Code2,
  LayoutGrid,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  SlidersHorizontal,
  Sun,
  Undo2,
} from 'lucide-react';
import { K8sNodeCard } from './components/K8sNodeCard';
import { LeftSidebar } from './components/LeftSidebar';
import { PropertiesPanel } from './components/PropertiesPanel';
import { YamlPreviewPanel } from './components/YamlPreviewPanel';
import type { K8sNodeData, K8sNodeKind } from './types/k8s';
import { getExampleStack } from './utils/exampleStack';
import { validateAllNodes } from './utils/validation';
import {
  createDefaultNodeData,
  getConnectionLabel,
  isValidK8sConnection,
  styleK8sEdge,
} from './utils/wiring';
import { generateManifest } from './utils/yamlGenerator';
import { importManifestYaml } from './utils/yamlImporter';
import { autoLayoutNodes } from './utils/autoLayout';

const STORAGE_KEY = 'kubecanvas.v1.state';
const UI_STORAGE_KEY = 'kubecanvas.v1.ui';

type ThemeMode = 'dark' | 'light' | 'auto';

function loadUiPrefs(): {
  showLeftSidebar: boolean;
  showRightSidebar: boolean;
  themeMode: ThemeMode;
} {
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        showLeftSidebar: parsed.showLeftSidebar ?? true,
        showRightSidebar: parsed.showRightSidebar ?? true,
        themeMode:
          parsed.themeMode === 'light' ||
          parsed.themeMode === 'dark' ||
          parsed.themeMode === 'auto'
            ? parsed.themeMode
            : 'dark',
      };
    }
  } catch {
    // ignore
  }
  return { showLeftSidebar: true, showRightSidebar: true, themeMode: 'dark' };
}

const nodeTypes = {
  k8sNode: K8sNodeCard,
};

function loadInitialState(): {
  nodes: Node<K8sNodeData>[];
  edges: Edge[];
  defaultNamespace: string;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
        return {
          nodes: parsed.nodes,
          edges: parsed.edges,
          defaultNamespace:
            typeof parsed.defaultNamespace === 'string' &&
            parsed.defaultNamespace.trim()
              ? parsed.defaultNamespace
              : 'default',
        };
      }
    }
  } catch {
    // Ignore malformed localStorage
  }
  const ex = getExampleStack();
  return { ...ex, defaultNamespace: 'production' };
}

function KubeCanvasApp() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialUi = useMemo(() => loadUiPrefs(), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<K8sNodeData>>(
    initial.nodes
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [defaultNamespace, setDefaultNamespace] = useState<string>(
    initial.defaultNamespace
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initial.nodes[0]?.id ?? null
  );
  const [activeTab, setActiveTab] = useState<'properties' | 'yaml'>('properties');
  const [toast, setToast] = useState<string | null>(null);
  const [showLeftSidebar, setShowLeftSidebar] = useState(
    initialUi.showLeftSidebar
  );
  const [showRightSidebar, setShowRightSidebar] = useState(
    initialUi.showRightSidebar
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialUi.themeMode);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'dark' | 'light' =
    themeMode === 'auto' ? (systemDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(
        UI_STORAGE_KEY,
        JSON.stringify({ showLeftSidebar, showRightSidebar, themeMode })
      );
    } catch {
      // ignore
    }
  }, [showLeftSidebar, showRightSidebar, themeMode]);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, fitView } = useReactFlow();

  // Undo / Redo history for structural & data changes
  const historyRef = useRef<{ nodes: Node<K8sNodeData>[]; edges: Edge[] }[]>([]);
  const redoRef = useRef<{ nodes: Node<K8sNodeData>[]; edges: Edge[] }[]>([]);
  const isRestoringRef = useRef(false);
  const lastSnapshotRef = useRef<string>('');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.length > 1);
    setCanRedo(redoRef.current.length > 0);
  }, []);

  useEffect(() => {
    const cleanNodes = nodes.map((n) => {
      const { validation: _ignored, ...restData } = n.data as K8sNodeData & {
        validation?: unknown;
      };
      return { ...n, data: restData as K8sNodeData };
    });
    const serialized = JSON.stringify({ nodes: cleanNodes, edges });

    if (isRestoringRef.current) {
      isRestoringRef.current = false;
      lastSnapshotRef.current = serialized;
      return;
    }

    if (serialized !== lastSnapshotRef.current) {
      lastSnapshotRef.current = serialized;
      historyRef.current.push({ nodes: cleanNodes, edges });
      if (historyRef.current.length > 40) {
        historyRef.current.shift();
      }
      redoRef.current = [];
      syncHistoryFlags();
    }
  }, [nodes, edges, syncHistoryFlags]);

  const handleUndo = useCallback(() => {
    if (historyRef.current.length <= 1) return;
    const current = historyRef.current.pop()!;
    redoRef.current.push(current);
    const prev = historyRef.current[historyRef.current.length - 1];
    isRestoringRef.current = true;
    setNodes(prev.nodes);
    setEdges(prev.edges);
    syncHistoryFlags();
  }, [setNodes, setEdges, syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    if (redoRef.current.length === 0) return;
    const next = redoRef.current.pop()!;
    historyRef.current.push(next);
    isRestoringRef.current = true;
    setNodes(next.nodes);
    setEdges(next.edges);
    syncHistoryFlags();
  }, [setNodes, setEdges, syncHistoryFlags]);

  const handleAutoLayout = useCallback(() => {
    setNodes((nds) => autoLayoutNodes(nds));
    setTimeout(() => fitView({ padding: 0.15, duration: 250 }), 30);
    showToast('Auto-layout applied');
  }, [setNodes, fitView]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  // Auto-save to localStorage
  useEffect(() => {
    try {
      const cleanNodes = nodes.map((n) => {
        const { validation: _ignored, ...restData } = n.data as K8sNodeData & {
          validation?: unknown;
        };
        return { ...n, data: restData };
      });
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ nodes: cleanNodes, edges, defaultNamespace })
      );
    } catch {
      // Ignore quota errors
    }
  }, [nodes, edges, defaultNamespace]);

  const validationMap = useMemo(
    () => validateAllNodes(nodes, edges),
    [nodes, edges]
  );

  const nodesWithValidation = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          validation: validationMap[node.id],
        },
      })),
    [nodes, validationMap]
  );

  const styledEdges = useMemo(
    () => edges.map((edge) => styleK8sEdge(edge, nodes)),
    [edges, nodes]
  );

  const yamlText = useMemo(() => generateManifest(nodes, edges), [nodes, edges]);

  const { errorCount, warningCount } = useMemo(() => {
    let errors = 0;
    let warnings = 0;
    for (const res of Object.values(validationMap)) {
      for (const issue of res.issues) {
        if (issue.level === 'error') errors += 1;
        else warnings += 1;
      }
    }
    return { errorCount: errors, warningCount: warnings };
  }, [validationMap]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const isValidConnection = useCallback(
    (connection: Edge | Connection) => {
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);
      if (!sourceNode || !targetNode) return false;
      if (sourceNode.id === targetNode.id) return false;
      return isValidK8sConnection(sourceNode.data.kind, targetNode.data.kind);
    },
    [nodes]
  );

  const onConnect = useCallback(
    (params: Connection) => {
      const sourceNode = nodes.find((n) => n.id === params.source);
      const targetNode = nodes.find((n) => n.id === params.target);
      if (!sourceNode || !targetNode) return;

      if (!isValidK8sConnection(sourceNode.data.kind, targetNode.data.kind)) {
        showToast(
          `Invalid connection: ${sourceNode.data.kind} cannot connect to ${targetNode.data.kind}`
        );
        return;
      }

      const label = getConnectionLabel(
        sourceNode.data.kind,
        targetNode.data.kind
      );
      const animated =
        sourceNode.data.kind === 'ingress' || sourceNode.data.kind === 'service';

      setEdges((eds) =>
        addEdge(
          {
            ...params,
            label,
            animated,
          },
          eds
        )
      );
    },
    [nodes, setEdges, showToast]
  );

  const addNodeAtPosition = useCallback(
    (kind: K8sNodeKind, position: { x: number; y: number }) => {
      const id = `${kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const data = createDefaultNodeData(kind, nodes, defaultNamespace);
      const newNode: Node<K8sNodeData> = {
        id,
        type: 'k8sNode',
        position,
        data,
      };
      setNodes((nds) => [...nds, newNode]);
      setSelectedNodeId(id);
      setActiveTab('properties');
    },
    [nodes, defaultNamespace, setNodes]
  );

  const handleAddNodeClick = useCallback(
    (kind: K8sNodeKind) => {
      const offset = (nodes.length % 6) * 28;
      addNodeAtPosition(kind, { x: 180 + offset, y: 120 + offset });
    },
    [nodes.length, addNodeAtPosition]
  );

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const kind = event.dataTransfer.getData(
        'application/kubecanvas-kind'
      ) as K8sNodeKind;
      if (!kind) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      addNodeAtPosition(kind, position);
    },
    [screenToFlowPosition, addNodeAtPosition]
  );

  const handleUpdateNodeData = useCallback(
    (nodeId: string, patch: Partial<K8sNodeData>) => {
      setNodes((nds) =>
        nds.map((node) =>
          node.id === nodeId
            ? { ...node, data: { ...node.data, ...patch } as K8sNodeData }
            : node
        )
      );
    },
    [setNodes]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) =>
        eds.filter((e) => e.source !== nodeId && e.target !== nodeId)
      );
      if (selectedNodeId === nodeId) {
        setSelectedNodeId(null);
      }
    },
    [selectedNodeId, setNodes, setEdges]
  );

  const handleApplyNamespaceToAll = useCallback(() => {
    const ns = defaultNamespace.trim() || 'default';
    setNodes((nds) =>
      nds.map((node) => ({
        ...node,
        data: { ...node.data, namespace: ns } as K8sNodeData,
      }))
    );
    showToast(`Applied namespace "${ns}" to all resources`);
  }, [defaultNamespace, setNodes, showToast]);

  const handleLoadExample = useCallback(() => {
    const example = getExampleStack();
    setNodes(example.nodes);
    setEdges(example.edges);
    setSelectedNodeId(example.nodes[0]?.id ?? null);
    showToast('Loaded example Kubernetes stack');
  }, [setNodes, setEdges, showToast]);

  const handleClearCanvas = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    showToast('Canvas cleared');
  }, [setNodes, setEdges, showToast]);

  const handleDownloadYaml = useCallback(() => {
    const blob = new Blob([yamlText], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'manifest.yaml';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded manifest.yaml');
  }, [yamlText, showToast]);

  const handleExportJson = useCallback(() => {
    const payload = JSON.stringify({ nodes, edges }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kubecanvas-layout.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported kubecanvas-layout.json');
  }, [nodes, edges, showToast]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges)) {
          setNodes(parsed.nodes);
          setEdges(parsed.edges);
          setSelectedNodeId(parsed.nodes[0]?.id ?? null);
          showToast('Imported layout JSON');
        } else {
          showToast('Invalid layout JSON format');
        }
      } catch {
        showToast('Failed to parse JSON file');
      }
    },
    [setNodes, setEdges, showToast]
  );

  const handleImportYaml = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const result = importManifestYaml(text);
        if (result.nodes.length === 0) {
          showToast('No supported Kubernetes resources found in YAML');
          return;
        }
        setNodes(result.nodes);
        setEdges(result.edges);
        setSelectedNodeId(result.nodes[0]?.id ?? null);
        const firstNs = result.nodes[0]?.data.namespace;
        if (firstNs) setDefaultNamespace(firstNs);
        const skippedMsg =
          result.skippedKinds.length > 0
            ? ` (skipped: ${result.skippedKinds.join(', ')})`
            : '';
        showToast(
          `Imported ${result.nodes.length} resources, ${result.edges.length} links${skippedMsg}`
        );
      } catch (err) {
        const reason =
          err instanceof Error ? err.message.split('\n')[0] : 'Unknown error';
        showToast(`Failed to parse YAML: ${reason}`);
      }
    },
    [setNodes, setEdges, showToast]
  );

  // Ctrl+S, Ctrl+Z, Ctrl+Y shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;
      const key = e.key.toLowerCase();

      if (key === 's') {
        e.preventDefault();
        handleDownloadYaml();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDownloadYaml, handleUndo, handleRedo]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-3 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLeftSidebar((v) => !v)}
            className={`rounded border p-1.5 transition ${
              showLeftSidebar
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
            title={showLeftSidebar ? 'Hide Left Sidebar' : 'Show Left Sidebar'}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400">
            <Boxes className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            KubeCanvas
          </span>
          <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            v1.0 MVP
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="rounded border border-slate-300 bg-slate-100 p-1.5 text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="rounded border border-slate-300 bg-slate-100 p-1.5 text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleAutoLayout}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Auto-arrange nodes on canvas"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
              Auto-Layout
            </button>
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 dark:border-slate-700 dark:bg-slate-950/80">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Namespace:</span>
            <input
              type="text"
              value={defaultNamespace}
              onChange={(e) => setDefaultNamespace(e.target.value)}
              placeholder="default"
              className="w-20 bg-transparent font-mono text-xs text-sky-600 focus:outline-none dark:text-sky-300"
              title="Default namespace for new resources"
            />
            <button
              type="button"
              onClick={handleApplyNamespaceToAll}
              className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Apply this namespace to all existing nodes"
            >
              Apply all
            </button>
          </div>
          <div
            className="flex items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
            title="Theme mode"
          >
            <button
              type="button"
              onClick={() => setThemeMode('light')}
              className={`rounded p-1 transition ${
                themeMode === 'light'
                  ? 'bg-white text-amber-500 shadow-sm dark:bg-slate-900'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title="Light Mode"
            >
              <Sun className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('dark')}
              className={`rounded p-1 transition ${
                themeMode === 'dark'
                  ? 'bg-white text-sky-400 shadow-sm dark:bg-slate-900'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title="Dark Mode"
            >
              <Moon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('auto')}
              className={`rounded p-1 transition ${
                themeMode === 'auto'
                  ? 'bg-white text-emerald-500 shadow-sm dark:bg-slate-900'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title="Auto (Follow System)"
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
          </div>
          <span className="hidden md:inline">{nodes.length} resources</span>
          <button
            type="button"
            onClick={() => setShowRightSidebar((v) => !v)}
            className={`rounded border p-1.5 transition ${
              showRightSidebar
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
            title={showRightSidebar ? 'Hide Right Sidebar' : 'Show Right Sidebar'}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main 3-Panel Layout */}
      <div className="flex min-h-0 flex-1">
        {showLeftSidebar && (
          <LeftSidebar
            onAddNode={handleAddNodeClick}
            onLoadExample={handleLoadExample}
            onClearCanvas={handleClearCanvas}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onImportYaml={handleImportYaml}
          />
        )}

        {/* Center Canvas */}
        <main ref={wrapperRef} className="relative flex-1 bg-slate-100 dark:bg-slate-950">
          <ReactFlow
            nodes={nodesWithValidation}
            edges={styledEdges}
            connectionMode={ConnectionMode.Loose}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => setSelectedNodeId(null)}
            onDragOver={onDragOver}
            onDrop={onDrop}
            nodeTypes={nodeTypes}
            fitView
            deleteKeyCode={['Backspace', 'Delete']}
            colorMode={resolvedTheme}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={18}
              size={1}
              color={resolvedTheme === 'dark' ? '#334155' : '#cbd5e1'}
            />
            <Controls
              className={
                resolvedTheme === 'dark'
                  ? '!border-slate-800 !bg-slate-900'
                  : '!border-slate-300 !bg-white'
              }
            />
            <MiniMap
              className={
                resolvedTheme === 'dark'
                  ? '!border !border-slate-800 !bg-slate-900'
                  : '!border !border-slate-300 !bg-white'
              }
              nodeColor="#38bdf8"
              maskColor={
                resolvedTheme === 'dark'
                  ? 'rgba(2, 6, 23, 0.7)'
                  : 'rgba(241, 245, 249, 0.75)'
              }
            />
          </ReactFlow>

          {toast && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-lg border border-slate-300 bg-white/95 px-3.5 py-2 text-xs font-medium text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100">
              {toast}
            </div>
          )}
        </main>

        {/* Right Sidebar: Inspector & YAML Preview */}
        {showRightSidebar && (
          <aside className="flex w-[430px] shrink-0 flex-col border-l border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('properties')}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition ${
                  activeTab === 'properties'
                    ? 'border-b-2 border-sky-500 bg-slate-50 text-sky-600 dark:border-sky-400 dark:bg-slate-900 dark:text-sky-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Properties
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('yaml')}
                className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition ${
                  activeTab === 'yaml'
                    ? 'border-b-2 border-sky-500 bg-slate-50 text-sky-600 dark:border-sky-400 dark:bg-slate-900 dark:text-sky-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                YAML Preview
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {activeTab === 'properties' ? (
                <PropertiesPanel
                  selectedNode={selectedNode}
                  allNodes={nodes}
                  edges={edges}
                  validation={selectedNode ? validationMap[selectedNode.id] : undefined}
                  onUpdateData={handleUpdateNodeData}
                  onDeleteNode={handleDeleteNode}
                />
              ) : (
                <YamlPreviewPanel
                  yamlText={yamlText}
                  errorCount={errorCount}
                  warningCount={warningCount}
                  onDownload={handleDownloadYaml}
                />
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <KubeCanvasApp />
    </ReactFlowProvider>
  );
}
