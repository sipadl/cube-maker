# KubeCanvas (cube-maker)

**Stop mistyping Kubernetes ports, selectors, and service references by hand.**  
**KubeCanvas** is a 100% client-side, visual Kubernetes manifest builder. Design your architecture with drag-and-drop, auto-wire ports and references, or import existing YAML files to visualize and fix them—then export a clean, single-file `manifest.yaml` ready for `kubectl apply`.

> **Live Demo:** `[Add your Vercel / Cloudflare Pages URL here]`  
> *(100% client-side — your Secrets, ConfigMaps, and manifests never leave your browser.)*

<!-- Record a 15-second GIF: drag nodes -> connect edges -> change port -> live YAML updates -> download -->
<!-- ![KubeCanvas Demo](./docs/demo.gif) -->

---

## Why KubeCanvas?

Writing or maintaining Kubernetes YAML manually often leads to silent, frustrating errors:
- Changing `containerPort` in a `Deployment` and forgetting to update `targetPort` in its `Service`
- Typos in `selector.app` labels or `ConfigMap` / `Secret` key references
- Hardcoding internal service URLs across namespaces instead of clean `.svc.cluster.local` addresses
- Reviewing hundreds of lines of YAML just to trace which `Ingress` routes to which `Deployment`

KubeCanvas solves this by turning relationships into visual connections—**change a port or name once, and every connected resource updates automatically.**

---

## Key Features

- **Auto-Wiring Connections:**
  - `Ingress ➔ Service` — automatically syncs `backend.service.name` and `port.number`
  - `Service ➔ Deployment` — automatically syncs `selector.app` and `targetPort`
  - `ConfigMap / Secret ➔ Deployment` — automatically wires `envFrom`
  - `PVC ➔ Deployment` — automatically wires `volumes` and `volumeMounts`
  - `HPA ➔ Deployment` — automatically wires `scaleTargetRef`
- **Dynamic `{{service}}` Shortcuts:**
  - Type `{{service-name}}` (or use the `{ }` searchable picker) inside `ConfigMap`, `Secret`, or `Deployment` `env` values to auto-resolve internal hostnames and ports (including cross-namespace `.svc.cluster.local`).
- **Import Existing YAML Back to Canvas:**
  - Upload or paste existing multi-document `.yaml` / `.yml` files and reverse-parse them onto the canvas with automatic edge wiring.
- **Production-Ready Deployment Options:**
  - Configure CPU/Memory `requests` & `limits`, inline `env`, custom `volumeMounts` (`emptyDir`, `hostPath`, `configMap`, `secret`), `nodeAffinity` (`Required` / `Preferred`), `livenessProbe` / `readinessProbe`, `command` / `args`, and `imagePullSecrets`.
- **3-Panel Interactive Editor:**
  - **Component Palette:** `Ingress`, `Service`, `Deployment`, `ConfigMap`, `Secret`, `PVC`, and `HPA` (`HorizontalPodAutoscaler`).
  - **Canvas:** Drag-and-drop, zoom/pan, MiniMap, Auto-Layout, Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), and real-time node validation badges.
  - **Inspector & Live YAML Preview:** Dynamic properties form and instant multi-document YAML preview (`---`) with **Copy** and **Download `manifest.yaml`** (`Ctrl+S`).
- **Local Persistence:**
  - Auto-saves your workspace to `localStorage` and supports JSON layout export/import.

---

## Tech Stack

- **Frontend:** Vite + React 18 + TypeScript
- **Styling:** Tailwind CSS v4
- **Canvas:** `@xyflow/react` (React Flow)
- **YAML Engine:** `js-yaml`
- **Icons:** `lucide-react`

---

## Getting Started

```bash
git clone https://github.com/sipadl/cube-maker.git
cd cube-maker
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

---

## Roadmap

- [ ] Preset stack templates (e.g., Web App + Postgres + Redis)
- [ ] Additional workloads (`StatefulSet`, `CronJob`, `NetworkPolicy`)
- [ ] Export to Kustomize / Helm chart structure

Contributions, issues, and feature requests are welcome!

---

## License

MIT © 2026 [Padel Muhammad](https://github.com/sipadl)

---

## Need Help With Kubernetes or Fullstack Infrastructure?

Built by **Padel Muhammad** — Fullstack & Infrastructure Engineer.  
If you need help architecting Kubernetes setups, cleaning up deployment pipelines, or building custom internal developer tools, feel free to reach out:

- **LinkedIn:** `[Your LinkedIn URL]`
- **Email:** `[Your Email]`
