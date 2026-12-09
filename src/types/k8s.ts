export type K8sNodeKind =
  | 'ingress'
  | 'service'
  | 'deployment'
  | 'configMap'
  | 'secret'
  | 'pvc'
  | 'hpa';

export interface BaseNodeData extends Record<string, unknown> {
  kind: K8sNodeKind;
  name: string;
  namespace: string;
}

export interface VolumeMountEntry {
  name: string;
  mountPath: string;
  volumeType: 'emptyDir' | 'hostPath' | 'configMap' | 'secret';
  source?: string;
}

export type NodeAffinityOperator =
  | 'In'
  | 'NotIn'
  | 'Exists'
  | 'DoesNotExist'
  | 'Gt'
  | 'Lt';

export interface NodeAffinityRule {
  type: 'required' | 'preferred';
  weight?: number;
  key: string;
  operator: NodeAffinityOperator;
  values: string;
}

export interface ProbeConfig {
  enabled: boolean;
  type: 'httpGet' | 'tcpSocket';
  path: string;
  port?: number;
  initialDelaySeconds: number;
  periodSeconds: number;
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
  imagePullSecret?: string;
  command?: string;
  args?: string;
  livenessProbe?: ProbeConfig;
  readinessProbe?: ProbeConfig;
  envVars?: KeyValueEntry[];
  volumeMounts?: VolumeMountEntry[];
  nodeAffinity?: NodeAffinityRule[];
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

export interface HpaNodeData extends BaseNodeData {
  kind: 'hpa';
  minReplicas: number;
  maxReplicas: number;
  targetCpuUtilization?: number;
  targetMemoryUtilization?: number;
}

export type K8sNodeData =
  | DeploymentNodeData
  | ServiceNodeData
  | IngressNodeData
  | ConfigMapNodeData
  | SecretNodeData
  | PvcNodeData
  | HpaNodeData;

export type ValidationLevel = 'valid' | 'warning' | 'error';

export interface ValidationIssue {
  level: 'warning' | 'error';
  message: string;
}

export interface NodeValidationResult {
  status: ValidationLevel;
  issues: ValidationIssue[];
}
