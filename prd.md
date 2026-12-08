# Product Requirements Document (PRD): KubeCanvas

**Version:** 1.0 (MVP)  
**Type:** Open-Source, 100% Client-Side Visual Kubernetes Manifest Builder  
**Target Output:** Single-file multi-document Kubernetes YAML (`manifest.yaml`)

---

## 1. Problem Statement
Menulis file manifest Kubernetes secara manual (atau mengedit hasil generate mentah) sering menyebabkan:
1. **Port & Selector Mismatch:** `containerPort` di `Deployment`, `targetPort`/`port` di `Service`, dan `backend.service.port` di `Ingress` sering tidak sinkron saat diedit manual.
2. **Broken References:** Typo pada `selector` label, nama `ConfigMap`/`Secret` di `envFrom`, atau nama `PVC` di `volumeMounts` baru ketahuan setelah `kubectl apply` atau saat Pod gagal jalan.
3. **Struktur Berantakan:** Banyak file YAML terpisah yang sulit dibaca sekilas oleh tim.

**Solusi:** Aplikasi web drag-and-drop berbasis canvas di mana user cukup menyusun komponen dan menarik garis koneksi. Port, label selector, dan referensi antar-resource disinkronkan secara otomatis, lalu di-export menjadi **1 file YAML bersih** yang siap dijalankan dengan `kubectl apply -f manifest.yaml`.

---

## 2. Target Users & Value Proposition
* **Developer / Fullstack Engineer:** Ingin menyusun manifest Kubernetes tanpa hafal boilerplate YAML dan tanpa risiko typo port/selector.
* **DevOps / Platform Engineer:** Butuh prototyping cepat atau visualisasi arsitektur aplikasi yang bisa langsung di-export ke YAML standar.
* **Keunggulan Utama:**
  * **Auto-Wiring:** Ubah port di satu node, node yang terhubung otomatis ikut berubah.
  * **100% Client-Side (Privacy-First):** Tidak ada data `Secret`, `ConfigMap`, atau konfigurasi server yang dikirim ke backend eksternal.
  * **Zero-Friction:** Tidak butuh login, tidak butuh install CLI, langsung jalan di browser.

---

## 3. Tech Stack
* **Framework:** Vite + React + TypeScript
* **Styling:** Tailwind CSS
* **Canvas / Drag & Drop:** `@xyflow/react` (React Flow)
* **YAML Serializer:** `js-yaml`
* **Icons:** `lucide-react`
* **Hosting (Live Demo):** Cloudflare Pages / Vercel / GitHub Pages (Static)

---

## 4. Functional Requirements

### 4.1. Layout 3 Panel
1. **Left Sidebar (Component Palette):**
   * Daftar node yang dapat di-drag ke canvas: `Ingress`, `Service`, `Deployment`, `ConfigMap`, `Secret`, `PVC`.
   * Tombol preset **"Load Example Stack"** (memuat 1 contoh arsitektur lengkap siap pakai).
   * Tombol **"Clear Canvas"**.
2. **Center Panel (Visual Canvas):**
   * Mendukung drag-and-drop dari sidebar, zoom, pan, dan mini-map.
   * Mendukung tarik garis koneksi (`Edge`) antar node dengan validasi aturan koneksi.
   * Menampilkan badge status validasi pada setiap node (Valid / Warning / Error).
3. **Right Sidebar (Inspector & Output):**
   * **Tab 1 — Properties:** Form dinamis sesuai node yang sedang dipilih di canvas.
   * **Tab 2 — YAML Preview:** Live preview single-file YAML dengan pemisah `---`, dilengkapi tombol **Copy YAML** dan **Download `manifest.yaml`**.

---

### 4.2. Core Nodes & Fields (MVP)

| Node Type | Field Utama |
| :--- | :--- |
| **Ingress** | `name`, `namespace`, `ingressClassName` (opsional), `host` (domain), `path` (default `/`), `enableTls` (boolean), `tlsSecretName` |
| **Service** | `name`, `namespace`, `type` (`ClusterIP` \| `NodePort` \| `LoadBalancer`), `port` (default `80`), `nodePort` (jika `NodePort`) |
| **Deployment** | `name`, `namespace`, `image`, `replicas` (default `1`), `containerPort` (default `8080`), `cpuRequest`, `memoryRequest`, `cpuLimit`, `memoryLimit` |
| **ConfigMap** | `name`, `namespace`, `entries` (`Array<{ key: string; value: string }>`) |
| **Secret** | `name`, `namespace`, `type` (`Opaque`), `entries` (`Array<{ key: string; value: string }>`) |
| **PVC** | `name`, `namespace`, `storageSize` (default `5Gi`), `accessMode` (`ReadWriteOnce`), `mountPath` (default `/data`) |

---

### 4.3. Auto-Wiring Rules (Inti Sistem)
Koneksi hanya diizinkan untuk pasangan berikut; selain itu ditolak saat user menarik garis:

1. **`Ingress` ➔ `Service`**
   * `Ingress` otomatis mengisi `spec.rules[].http.paths[].backend.service.name` dengan `Service.name`.
   * `backend.service.port.number` otomatis mengikuti `Service.port`.
2. **`Service` ➔ `Deployment`**
   * `Service.spec.selector.app` otomatis disamakan dengan `Deployment.metadata.labels.app` (`Deployment.name`).
   * `Service.spec.targetPort` otomatis mengikuti `Deployment.containerPort`.
3. **`ConfigMap` ➔ `Deployment`**
   * `Deployment` otomatis menambahkan `{ configMapRef: { name: ConfigMap.name } }` ke dalam `spec.template.spec.containers[0].envFrom`.
4. **`Secret` ➔ `Deployment`**
   * `Deployment` otomatis menambahkan `{ secretRef: { name: Secret.name } }` ke dalam `spec.template.spec.containers[0].envFrom`.
5. **`PVC` ➔ `Deployment`**
   * `Deployment` otomatis menambahkan blok `volumes` (`persistentVolumeClaim.claimName: PVC.name`) dan `volumeMounts` (`mountPath: PVC.mountPath`).

---

### 4.4. Validation Rules (Visual Error Handling)
Setiap node divalidasi secara real-time sebelum export:
* **Error (Merah):**
  * Field wajib kosong (`name` atau `image` pada Deployment, `host` pada Ingress).
  * Nama resource duplikat untuk `kind` dan `namespace` yang sama.
  * `Ingress` atau `Service` tidak memiliki koneksi target.
* **Warning (Kuning):**
  * `Deployment` belum memiliki `resources.limits` (CPU/Memory).
  * `Deployment` menggunakan tag `:latest` pada image.

---

### 4.5. Persistence & Project State
* **Auto-Save:** State `nodes` dan `edges` otomatis tersimpan di `localStorage`.
* **Export / Import Layout (`.json`):** User dapat mengunduh state canvas sebagai file `.json` dan membukanya kembali di lain waktu.

---

## 5. Data Schema (TypeScript Reference)

```ts
export type K8sNodeKind =
  | 'ingress'
  | 'service'
  | 'deployment'
  | 'configMap'
  | 'secret'
  | 'pvc';

export interface BaseNodeData {
  kind: K8sNodeKind;
  name: string;
  namespace: string;
}

export interface DeploymentNodeData extends BaseNodeData {
  kind: 'deployment';
  image: string;
  replicas: number;
  containerPort: number;
  cpuRequest?: string;
  memoryRequest?: string;
  cpuLimit?: string;
  memoryLimit?: string;
}

export interface ServiceNodeData extends BaseNodeData {
  kind: 'service';
  serviceType: 'ClusterIP' | 'NodePort' | 'LoadBalancer';
  port: number;
  nodePort?: number;
}

export interface IngressNodeData extends BaseNodeData {
  kind: 'ingress';
  host: string;
  path: string;
  ingressClassName?: string;
  enableTls: boolean;
  tlsSecretName?: string;
}

export interface KeyValueEntry {
  key: string;
  value: string;
}

export interface ConfigMapNodeData extends BaseNodeData {
  kind: 'configMap';
  entries: KeyValueEntry[];
}

export interface SecretNodeData extends BaseNodeData {
  kind: 'secret';
  entries: KeyValueEntry[];
}

export interface PvcNodeData extends BaseNodeData {
  kind: 'pvc';
  storageSize: string;
  accessMode: 'ReadWriteOnce' | 'ReadOnlyMany' | 'ReadWriteMany';
  mountPath: string;
}
```

---

## 6. Non-Functional Requirements
* **K8s Compatibility:** Output YAML harus mengikuti API Kubernetes modern (`apps/v1` untuk Deployment, `v1` untuk Service/ConfigMap/Secret/PVC, `networking.k8s.io/v1` untuk Ingress) dan valid saat diuji dengan `kubectl apply --dry-run=client -f manifest.yaml`.
* **Performance:** Live YAML preview harus ter-update di bawah `50ms` saat user mengedit form atau menggeser koneksi untuk canvas hingga 30 node.
* **Zero Backend Dependency:** Semua logic berjalan di browser.

---

## 7. Phased Roadmap
* **Phase 1 — Fondasi UI & Canvas:** Setup Vite + React + Tailwind + React Flow, layout 3 panel, drag-and-drop node dasar, dan custom node cards.
* **Phase 2 — Auto-Wiring & YAML Compiler:** Implementasi aturan koneksi (`isValidConnection`) dan engine `generateManifest(nodes, edges)` menggunakan `js-yaml` dengan pemisah `---`.
* **Phase 3 — Inspector Form, Validasi & Export:** Form properties dinamis, visual error/warning badges, live YAML preview, Copy/Download `manifest.yaml`, dan tombol *Load Example Stack*.
* **Phase 4 — Persistence & Polish:** `localStorage` auto-save, Export/Import JSON, keyboard shortcuts (`Delete`, `Ctrl+S`).
* **Phase 5 — Launch & Showcase:** Deploy static demo, buat `README.md` dengan GIF demo 15 detik, link Live Demo, dan CTA untuk consulting/jasa setup Kubernetes.

---

## 8. Out of Scope (v1.0)
Hal-hal berikut sengaja **tidak** dimasukkan di MVP agar cepat rilis:
* Import/reverse-parse dari file YAML mentah menjadi diagram canvas (two-way sync).
* Koneksi langsung ke Kubernetes cluster live (`kubeconfig` / proxy backend).
* Export ke Helm Chart atau Kustomize multi-folder (v1.0 fokus ke single-file `manifest.yaml`).
* Resource lanjutan seperti `StatefulSet`, `DaemonSet`, `CronJob`, `HPA`, dan `NetworkPolicy` (masuk backlog v1.1+).
