# KubeCanvas (cube-maker)

**100% Client-Side Visual Kubernetes Manifest Builder.**  
Design Kubernetes architectures with drag-and-drop, auto-wire ports, selectors, env references, and volumes, and export a clean single-file multi-document `manifest.yaml` ready for `kubectl apply -f manifest.yaml`.

---

## Features

- **3-Panel Visual Editor:**
  - **Component Palette:** `Ingress`, `Service`, `Deployment`, `ConfigMap`, `Secret`, `PVC`, and `HPA` (`HorizontalPodAutoscaler`).
  - **Interactive Canvas:** Drag-and-drop, zoom/pan, MiniMap, Auto-Layout, Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), and real-time node validation badges.
  - **Inspector & Live YAML Preview:** Dynamic properties form and instant multi-document YAML preview (`---`) with **Copy** and **Download `manifest.yaml`** (`Ctrl+S`).
- **Auto-Wiring Rules:**
  - `Ingress ➔ Service` (syncs `backend.service.name` and `port.number`)
  - `Service ➔ Deployment` (syncs `selector.app` and `targetPort`)
  - `ConfigMap` / `Secret ➔ Deployment` (syncs `envFrom`)
  - `PVC ➔ Deployment` (syncs `volumes` and `volumeMounts`)
  - `HPA ➔ Deployment` (syncs `scaleTargetRef`)
- **Dynamic `{{service}}` Shortcuts:**
  - Type `{{service-name}}` (or use the `{ }` searchable picker) in `ConfigMap`, `Secret`, or `Deployment` `env` values to auto-resolve host & port (including cross-namespace `.svc.cluster.local`).
- **Production-Ready Deployment Options:**
  - Resource requests/limits, inline `env`, custom `volumeMounts` (`emptyDir`, `hostPath`, `configMap`, `secret`), `nodeAffinity` (`Required` / `Preferred`), `livenessProbe` / `readinessProbe`, `command` / `args`, and `imagePullSecrets`.
- **Import / Export:**
  - **Import YAML (`.yaml` / `.yml`):** Reverse-parse existing multi-document Kubernetes manifests back onto the canvas with automatic edge wiring.
  - **JSON Layout & `localStorage` Auto-Save:** Save/load `.json` layouts and persist work locally in the browser.

---

## Tech Stack

- **Frontend:** Vite + React + TypeScript
- **Styling:** Tailwind CSS v4
- **Canvas:** `@xyflow/react` (React Flow)
- **YAML:** `js-yaml`
- **Icons:** `lucide-react`

---

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
