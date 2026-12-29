/**
 * Pure TypeScript simulated `kubectl` command handler operating against the
 * shared `ClusterBridge`. Executes zero network or OS calls.
 */

import type {
  ClusterBridge,
  ClusterState,
  PodState,
  ReplicaSetState,
  WorkerNodeState,
} from './kubectlAdapter.ts'
import type { ParsedSegment } from './commandParser.ts'

export type TerminalTone =
  | 'plain'
  | 'muted'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'dir'
  | 'file'
  | 'header'
  | 'accent'

export interface TerminalLine {
  text: string
  tone?: TerminalTone
}

export interface KubectlResult {
  lines: TerminalLine[]
  exitCode: number
}

function formatAge(ageTicks: number): string {
  const seconds = Math.max(0, Math.round(ageTicks * 2))
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const rem = seconds % 60
  if (mins < 60) return rem === 0 ? `${mins}m` : `${mins}m${rem}s`
  const hours = Math.floor(mins / 60)
  return `${hours}h${mins % 60}m`
}

function padRight(value: string, width: number): string {
  return value.length >= width ? `${value}  ` : value.padEnd(width + 2, ' ')
}

function renderTable(headers: string[], rows: string[][], rowTones?: TerminalTone[]): TerminalLine[] {
  const widths = headers.map((h, col) =>
    Math.max(h.length, ...rows.map((r) => (r[col] ?? '').length)),
  )
  const out: TerminalLine[] = [
    {
      text: headers.map((h, i) => padRight(h, widths[i])).join('').trimEnd(),
      tone: 'header',
    },
  ]
  rows.forEach((row, idx) => {
    out.push({
      text: row.map((cell, i) => padRight(cell, widths[i])).join('').trimEnd(),
      tone: rowTones?.[idx] ?? 'plain',
    })
  })
  return out
}

function normalizeResourceAlias(raw: string): string {
  const lower = raw.toLowerCase()
  if (lower === 'po' || lower === 'pod' || lower === 'pods') return 'pods'
  if (lower === 'no' || lower === 'node' || lower === 'nodes') return 'nodes'
  if (lower === 'svc' || lower === 'service' || lower === 'services') return 'services'
  if (lower === 'deploy' || lower === 'deployment' || lower === 'deployments') return 'deployments'
  if (lower === 'rs' || lower === 'replicaset' || lower === 'replicasets') return 'replicasets'
  if (lower === 'ev' || lower === 'event' || lower === 'events') return 'events'
  return lower
}

function splitResourceTarget(positionals: string[]): { resource: string; name?: string } {
  if (positionals.length === 0) return { resource: '' }
  const first = positionals[0]
  const slashIdx = first.indexOf('/')
  if (slashIdx !== -1) {
    return {
      resource: normalizeResourceAlias(first.slice(0, slashIdx)),
      name: first.slice(slashIdx + 1),
    }
  }
  return {
    resource: normalizeResourceAlias(first),
    name: positionals[1],
  }
}

function getPodStatus(pod: PodState): string {
  if (pod.waitingReason) {
    return pod.waitingReason
  }
  if (pod.phase === 'Running' && !pod.ready && pod.readinessFailed) {
    return 'Unready'
  }
  return pod.phase
}

function getPodTone(pod: PodState): TerminalTone {
  if (pod.phase === 'Running' && pod.ready) return 'success'
  if (pod.phase === 'Pending' || pod.phase === 'Starting' || pod.phase === 'Terminating') return 'warning'
  return 'error'
}

export function generateDeploymentYamlFromState(state: ClusterState): string {
  const readyCount = state.pods.filter((p) => p.phase === 'Running' && p.ready).length
  const updatedCount = state.pods.filter(
    (p) => p.version === state.targetVersion && p.phase !== 'Terminating',
  ).length
  const availableCount = state.pods.filter((p) => p.phase === 'Running' && p.ready).length
  const rsSummary = state.replicaSets.find((rs) => rs.isActive)

  return [
    'apiVersion: apps/v1',
    'kind: Deployment',
    'metadata:',
    `  name: ${state.deploymentName}`,
    `  namespace: ${state.namespace}`,
    '  annotations:',
    `    deployment.kubernetes.io/revision: "${state.revision}"`,
    '    mayur-lab.dev/simulation: "browser-local-educational"',
    '  labels:',
    `    app: ${state.deploymentName}`,
    'spec:',
    `  replicas: ${state.desiredReplicas}`,
    '  selector:',
    '    matchLabels:',
    `      app: ${state.deploymentName}`,
    '  strategy:',
    '    type: RollingUpdate',
    '    rollingUpdate:',
    `      maxSurge: ${state.maxSurge}`,
    `      maxUnavailable: ${state.maxUnavailable}`,
    '  template:',
    '    metadata:',
    '      labels:',
    `        app: ${state.deploymentName}`,
    `        version: ${state.targetVersion}`,
    '    spec:',
    '      containers:',
    `        - name: ${state.deploymentName}`,
    `          image: mayur-lab/${state.deploymentName}:${state.targetVersion}`,
    '          ports:',
    '            - containerPort: 80',
    '          readinessProbe:',
    '            httpGet:',
    '              path: /health',
    '              port: 80',
    'status:',
    `  observedGeneration: ${state.revision}`,
    `  replicas: ${state.pods.filter((p) => p.phase !== 'Terminating').length}`,
    `  updatedReplicas: ${updatedCount}`,
    `  readyReplicas: ${readyCount}`,
    `  availableReplicas: ${availableCount}`,
    `  conditions: # rolloutStatus=${state.rolloutStatus}${rsSummary ? ` activeRS=${rsSummary.name}` : ''}`,
  ].join('\n')
}

export function generateServiceYamlFromState(state: ClusterState): string {
  const readyEndpoints = state.pods.filter((p) => p.phase === 'Running' && p.ready).length
  return [
    'apiVersion: v1',
    'kind: Service',
    'metadata:',
    `  name: ${state.serviceName}`,
    `  namespace: ${state.namespace}`,
    'spec:',
    '  type: LoadBalancer',
    '  selector:',
    `    app: ${state.deploymentName}`,
    '  ports:',
    '    - name: http',
    '      port: 80',
    '      targetPort: 80',
    '      nodePort: 30080',
    'status:',
    `  readyEndpoints: ${readyEndpoints}`,
  ].join('\n')
}

export function generatePodYamlFromState(state: ClusterState, pod: PodState): string {
  return [
    'apiVersion: v1',
    'kind: Pod',
    'metadata:',
    `  name: ${pod.name}`,
    `  namespace: ${state.namespace}`,
    '  labels:',
    `    app: ${state.deploymentName}`,
    `    version: ${pod.version}`,
    'spec:',
    `  nodeName: ${pod.nodeId ?? '<unscheduled>'}`,
    '  containers:',
    `    - name: ${state.deploymentName}`,
    `      image: mayur-lab/${state.deploymentName}:${pod.version}`,
    'status:',
    `  phase: ${pod.phase}`,
    `  ready: ${pod.ready}`,
    `  readinessFailed: ${pod.readinessFailed}`,
    `  restarts: ${pod.restarts}`,
  ].join('\n')
}

export function generateNodeYamlFromState(node: WorkerNodeState, pods: PodState[]): string {
  const allocated = pods.filter((p) => p.nodeId === node.id && p.phase !== 'Terminating').length
  return [
    'apiVersion: v1',
    'kind: Node',
    'metadata:',
    `  name: ${node.name}`,
    '  labels:',
    `    topology.kubernetes.io/zone: ${node.zone}`,
    'status:',
    `  ready: ${node.ready}`,
    '  capacity:',
    `    pods: "${node.capacity}"`,
    '  allocatable:',
    `    podsAvailable: "${Math.max(0, node.capacity - allocated)}"`,
  ].join('\n')
}

export function generateReplicaSetYamlFromState(
  state: ClusterState,
  rs: ReplicaSetState,
): string {
  const owned = state.pods.filter((p) => p.replicaSetId === rs.id && p.phase !== 'Terminating')
  const ready = owned.filter((p) => p.phase === 'Running' && p.ready).length
  return [
    'apiVersion: apps/v1',
    'kind: ReplicaSet',
    'metadata:',
    `  name: ${rs.name}`,
    `  namespace: ${state.namespace}`,
    '  labels:',
    `    app: ${state.deploymentName}`,
    `    version: ${rs.version}`,
    'spec:',
    `  replicas: ${rs.desiredReplicas}`,
    'status:',
    `  replicas: ${owned.length}`,
    `  readyReplicas: ${ready}`,
  ].join('\n')
}

function getRequestedNamespace(flags: Record<string, string | boolean>): string | null {
  const val = flags.namespace ?? flags.n
  return typeof val === 'string' ? val : null
}

function getOutputFormat(flags: Record<string, string | boolean>): string | null {
  const val = flags.output ?? flags.o
  return typeof val === 'string' ? val.toLowerCase() : null
}

function findPodByNameOrId(state: ClusterState, target: string): PodState | undefined {
  return state.pods.find((p) => p.name === target || p.id === target)
}

function findNodeName(state: ClusterState, nodeId: string | null): string {
  if (!nodeId) return '<none>'
  return state.nodes.find((n) => n.id === nodeId)?.name ?? nodeId
}

function formatRolloutStatus(state: ClusterState): KubectlResult {
  const targetPods = state.pods.filter(
    (p) => p.version === state.targetVersion && p.phase !== 'Terminating',
  )
  const readyTarget = targetPods.filter((p) => p.phase === 'Running' && p.ready).length
  const totalActive = state.pods.filter((p) => p.phase !== 'Terminating').length

  if (state.rolloutStatus === 'paused') {
    return {
      exitCode: 0,
      lines: [
        {
          text: `deployment "${state.deploymentName}" rollout is paused (${readyTarget}/${state.desiredReplicas} ${state.targetVersion} ready, ${totalActive} active pods).`,
          tone: 'warning',
        },
        {
          text: `Run \`kubectl rollout resume deployment/${state.deploymentName}\` to continue.`,
          tone: 'muted',
        },
      ],
    }
  }

  if (state.rolloutStatus === 'stalled') {
    return {
      exitCode: 1,
      lines: [
        {
          text: `error: deployment "${state.deploymentName}" exceeded its progress deadline (stalled on ${state.targetVersion}).`,
          tone: 'error',
        },
        {
          text: `Inspect failing pods with \`kubectl get pods\` or roll back with \`kubectl rollout undo deployment/${state.deploymentName}\`.`,
          tone: 'warning',
        },
      ],
    }
  }

  if (state.rolloutStatus === 'rolling') {
    return {
      exitCode: 0,
      lines: [
        {
          text: `Waiting for deployment "${state.deploymentName}" rollout to finish: ${readyTarget} of ${state.desiredReplicas} updated replicas are available...`,
          tone: 'warning',
        },
      ],
    }
  }

  return {
    exitCode: 0,
    lines: [
      {
        text: `deployment "${state.deploymentName}" successfully rolled out (${readyTarget}/${state.desiredReplicas} ${state.targetVersion} ready).`,
        tone: 'success',
      },
    ],
  }
}

export function executeKubectl(segment: ParsedSegment, bridge: ClusterBridge): KubectlResult {
  const { state, dispatch } = bridge
  const sub = segment.positionals[0]?.toLowerCase()
  const rest = segment.positionals.slice(1)
  const ns = getRequestedNamespace(segment.flags)
  const outputFmt = getOutputFormat(segment.flags)

  if (!sub || segment.flags.help || segment.flags.h) {
    return {
      exitCode: 0,
      lines: [
        { text: 'kubectl — Simulated Kubernetes CLI (cluster: mayur-lab, namespace: demo)', tone: 'header' },
        { text: '  kubectl get pods|nodes|services|deployments|replicasets|events' },
        { text: '  kubectl get deployment web-app -o yaml' },
        { text: '  kubectl describe pod <name>' },
        { text: '  kubectl describe deployment web-app' },
        { text: '  kubectl scale deployment web-app --replicas=<0-12>' },
        { text: '  kubectl rollout status|history|undo|pause|resume deployment/web-app' },
        { text: '  kubectl delete pod <simulated-pod-name>' },
        { text: '  kubectl logs <pod-name-or-prefix> [--tail=N] [--previous]' },
        { text: '  kubectl top pods|nodes' },
        { text: 'Note: executes locally against the shared browser simulation state.', tone: 'muted' },
      ],
    }
  }

  if (ns && ns !== state.namespace && ns !== 'all') {
    return {
      exitCode: 1,
      lines: [
        {
          text: `Error from server (NotFound): namespaces "${ns}" not found in simulated cluster '${state.clusterName}'.`,
          tone: 'error',
        },
        { text: `Available namespace: ${state.namespace}`, tone: 'muted' },
      ],
    }
  }

  switch (sub) {
    case 'get': {
      const { resource, name } = splitResourceAliasAndName(rest)
      if (!resource) {
        return {
          exitCode: 1,
          lines: [
            { text: 'error: you must specify the type of resource to get.', tone: 'error' },
            {
              text: 'Supported: pods, nodes, services, deployments, replicasets, events',
              tone: 'muted',
            },
          ],
        }
      }

      if (outputFmt && outputFmt !== 'yaml' && outputFmt !== 'wide') {
        return {
          exitCode: 1,
          lines: [
            {
              text: `error: unsupported output format "${outputFmt}". Supported formats: wide, yaml.`,
              tone: 'error',
            },
          ],
        }
      }

      if (resource === 'pods') {
        const list = name ? state.pods.filter((p) => p.name === name || p.id === name) : state.pods
        if (name && list.length === 0) {
          return {
            exitCode: 1,
            lines: [
              { text: `Error from server (NotFound): pods "${name}" not found`, tone: 'error' },
            ],
          }
        }
        if (outputFmt === 'yaml') {
          const text = name
            ? generatePodYamlFromState(state, list[0])
            : list.map((p) => generatePodYamlFromState(state, p)).join('\n---\n')
          return { exitCode: 0, lines: text.split('\n').map((l) => ({ text: l, tone: 'plain' })) }
        }
        if (list.length === 0) {
          return {
            exitCode: 0,
            lines: [{ text: `No resources found in ${state.namespace} namespace.`, tone: 'muted' }],
          }
        }
        const headers =
          outputFmt === 'wide'
            ? ['NAME', 'READY', 'STATUS', 'RESTARTS', 'AGE', 'VERSION', 'NODE']
            : ['NAME', 'READY', 'STATUS', 'RESTARTS', 'AGE']
        const rows = list.map((p) => {
          const base = [
            p.name,
            p.ready ? '1/1' : '0/1',
            getPodStatus(p),
            String(p.restarts),
            formatAge(p.ageTicks),
          ]
          return outputFmt === 'wide'
            ? [...base, p.version, findNodeName(state, p.nodeId)]
            : base
        })
        return {
          exitCode: 0,
          lines: renderTable(headers, rows, list.map(getPodTone)),
        }
      }

      if (resource === 'nodes') {
        const list = name ? state.nodes.filter((n) => n.name === name || n.id === name) : state.nodes
        if (name && list.length === 0) {
          return {
            exitCode: 1,
            lines: [{ text: `Error from server (NotFound): nodes "${name}" not found`, tone: 'error' }],
          }
        }
        if (outputFmt === 'yaml') {
          const text = list.map((n) => generateNodeYamlFromState(n, state.pods)).join('\n---\n')
          return { exitCode: 0, lines: text.split('\n').map((l) => ({ text: l, tone: 'plain' })) }
        }
        const headers =
          outputFmt === 'wide'
            ? ['NAME', 'STATUS', 'ROLES', 'ZONE', 'PODS/CAP']
            : ['NAME', 'STATUS', 'ROLES', 'ZONE', 'CAPACITY']
        const rows = list.map((n) => {
          const used = state.pods.filter((p) => p.nodeId === n.id && p.phase !== 'Terminating').length
          return [
            n.name,
            n.ready ? 'Ready' : 'NotReady',
            'worker',
            n.zone,
            `${used}/${n.capacity}`,
          ]
        })
        return {
          exitCode: 0,
          lines: renderTable(
            headers,
            rows,
            list.map((n) => (n.ready ? 'success' : 'error')),
          ),
        }
      }

      if (resource === 'services') {
        if (name && name !== state.serviceName) {
          return {
            exitCode: 1,
            lines: [
              { text: `Error from server (NotFound): services "${name}" not found`, tone: 'error' },
            ],
          }
        }
        if (outputFmt === 'yaml') {
          const yaml =
            bridge.generateYaml?.({ kind: 'Service', id: state.serviceName }) ||
            generateServiceYamlFromState(state)
          return { exitCode: 0, lines: yaml.split('\n').map((l) => ({ text: l, tone: 'plain' })) }
        }
        const readyEndpoints = state.pods.filter((p) => p.phase === 'Running' && p.ready).length
        return {
          exitCode: 0,
          lines: renderTable(
            ['NAME', 'TYPE', 'CLUSTER-IP', 'PORT(S)', 'ENDPOINTS', 'SELECTOR'],
            [
              [
                state.serviceName,
                'LoadBalancer',
                '10.96.42.80',
                '80:30080/TCP',
                `${readyEndpoints} ready`,
                `app=${state.deploymentName}`,
              ],
            ],
            [readyEndpoints > 0 ? 'success' : 'warning'],
          ),
        }
      }

      if (resource === 'deployments') {
        if (name && name !== state.deploymentName) {
          return {
            exitCode: 1,
            lines: [
              {
                text: `Error from server (NotFound): deployments.apps "${name}" not found`,
                tone: 'error',
              },
              { text: `Available deployment: ${state.deploymentName}`, tone: 'muted' },
            ],
          }
        }
        if (outputFmt === 'yaml') {
          const yaml =
            bridge.generateYaml?.({ kind: 'Deployment', id: state.deploymentName }) ||
            generateDeploymentYamlFromState(state)
          return { exitCode: 0, lines: yaml.split('\n').map((l) => ({ text: l, tone: 'plain' })) }
        }
        const ready = state.pods.filter((p) => p.phase === 'Running' && p.ready).length
        const upToDate = state.pods.filter(
          (p) => p.version === state.targetVersion && p.phase !== 'Terminating',
        ).length
        const available = ready
        const tone: TerminalTone =
          state.rolloutStatus === 'stalled'
            ? 'error'
            : ready === state.desiredReplicas && state.rolloutStatus !== 'rolling'
              ? 'success'
              : 'warning'
        return {
          exitCode: 0,
          lines: renderTable(
            ['NAME', 'READY', 'UP-TO-DATE', 'AVAILABLE', 'VERSION', 'ROLLOUT'],
            [
              [
                state.deploymentName,
                `${ready}/${state.desiredReplicas}`,
                String(upToDate),
                String(available),
                state.targetVersion,
                state.rolloutStatus,
              ],
            ],
            [tone],
          ),
        }
      }

      if (resource === 'replicasets') {
        const list = name
          ? state.replicaSets.filter((rs) => rs.name === name || rs.id === name)
          : state.replicaSets
        if (name && list.length === 0) {
          return {
            exitCode: 1,
            lines: [
              {
                text: `Error from server (NotFound): replicasets.apps "${name}" not found`,
                tone: 'error',
              },
            ],
          }
        }
        if (outputFmt === 'yaml') {
          const text = list.map((rs) => generateReplicaSetYamlFromState(state, rs)).join('\n---\n')
          return { exitCode: 0, lines: text.split('\n').map((l) => ({ text: l, tone: 'plain' })) }
        }
        if (list.length === 0) {
          return { exitCode: 0, lines: [{ text: 'No ReplicaSets found.', tone: 'muted' }] }
        }
        const rows = list.map((rs) => {
          const owned = state.pods.filter((p) => p.replicaSetId === rs.id && p.phase !== 'Terminating')
          const ready = owned.filter((p) => p.phase === 'Running' && p.ready).length
          return [rs.name, rs.version, String(rs.desiredReplicas), String(owned.length), String(ready)]
        })
        return {
          exitCode: 0,
          lines: renderTable(
            ['NAME', 'VERSION', 'DESIRED', 'CURRENT', 'READY'],
            rows,
            list.map((rs) => (rs.isActive ? 'success' : 'muted')),
          ),
        }
      }

      if (resource === 'events') {
        if (state.events.length === 0) {
          return {
            exitCode: 0,
            lines: [{ text: `No events found in ${state.namespace} namespace.`, tone: 'muted' }],
          }
        }
        const recent = state.events.slice(-20)
        return {
          exitCode: 0,
          lines: renderTable(
            ['LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'],
            recent.map((e) => [e.timestamp, e.type, e.reason, e.object, e.message]),
            recent.map((e) => (e.type === 'Warning' ? 'warning' : 'plain')),
          ),
        }
      }

      return {
        exitCode: 1,
        lines: [
          { text: `error: the server doesn't have a resource type "${resource}"`, tone: 'error' },
          {
            text: 'Supported resources: pods, nodes, services, deployments, replicasets, events',
            tone: 'muted',
          },
        ],
      }
    }

    case 'describe': {
      const { resource, name } = splitResourceAliasAndName(rest)
      if (!resource) {
        return {
          exitCode: 1,
          lines: [
            { text: 'error: usage: kubectl describe <pod|deployment> <name>', tone: 'error' },
          ],
        }
      }

      if (resource === 'pods') {
        if (!name) {
          return {
            exitCode: 1,
            lines: [
              { text: 'error: specify a pod name (e.g. `kubectl describe pod <name>`).', tone: 'error' },
              { text: 'Run `kubectl get pods` to list current pod names.', tone: 'muted' },
            ],
          }
        }
        const pod = findPodByNameOrId(state, name)
        if (!pod) {
          return {
            exitCode: 1,
            lines: [
              { text: `Error from server (NotFound): pods "${name}" not found`, tone: 'error' },
              { text: 'Run `kubectl get pods` to list current pod names.', tone: 'muted' },
            ],
          }
        }
        const podEvents = state.events
          .filter((e) => e.object.includes(pod.name) || e.message.includes(pod.name))
          .slice(-6)
        const lines: TerminalLine[] = [
          { text: `Name:         ${pod.name}`, tone: 'header' },
          { text: `Namespace:    ${state.namespace}` },
          { text: `Node:         ${findNodeName(state, pod.nodeId)}` },
          { text: `Status:       ${getPodStatus(pod)}`, tone: getPodTone(pod) },
          { text: `Version:      ${pod.version}` },
          { text: `ReplicaSet:   ${pod.replicaSetId}` },
          { text: `Ready:        ${pod.ready ? 'True (1/1)' : 'False (0/1)'}`, tone: pod.ready ? 'success' : 'warning' },
          { text: `Readiness:    ${pod.readinessFailed ? 'FAILED (/health check simulated failure)' : 'Passing'}`, tone: pod.readinessFailed ? 'error' : 'success' },
          { text: `Restarts:     ${pod.restarts}` },
          { text: `Age:          ${formatAge(pod.ageTicks)}` },
          { text: 'Containers:' },
          { text: `  ${state.deploymentName}:` },
          { text: `    Image:    mayur-lab/${state.deploymentName}:${pod.version}` },
          { text: '    Port:     80/TCP' },
          { text: 'Events:', tone: 'header' },
        ]
        if (podEvents.length === 0) {
          lines.push({ text: '  <none>', tone: 'muted' })
        } else {
          for (const ev of podEvents) {
            lines.push({
              text: `  ${ev.type.padEnd(8)} ${ev.reason.padEnd(18)} ${ev.message}`,
              tone: ev.type === 'Warning' ? 'warning' : 'plain',
            })
          }
        }
        return { exitCode: 0, lines }
      }

      if (resource === 'deployments') {
        const targetName = name ?? state.deploymentName
        if (targetName !== state.deploymentName) {
          return {
            exitCode: 1,
            lines: [
              {
                text: `Error from server (NotFound): deployments.apps "${targetName}" not found`,
                tone: 'error',
              },
            ],
          }
        }
        const ready = state.pods.filter((p) => p.phase === 'Running' && p.ready).length
        const updated = state.pods.filter(
          (p) => p.version === state.targetVersion && p.phase !== 'Terminating',
        ).length
        const unavailable = state.pods.filter(
          (p) => p.phase === 'Unavailable' || p.phase === 'Pending' || (p.phase === 'Running' && !p.ready),
        ).length
        const lines: TerminalLine[] = [
          { text: `Name:               ${state.deploymentName}`, tone: 'header' },
          { text: `Namespace:          ${state.namespace}` },
          { text: `Revision:           ${state.revision}` },
          { text: `Selector:           app=${state.deploymentName}` },
          {
            text: `Replicas:           ${state.desiredReplicas} desired | ${updated} updated | ${ready} ready | ${unavailable} unavailable`,
          },
          { text: `Active Version:     ${state.activeVersion}` },
          { text: `Target Version:     ${state.targetVersion}` },
          { text: `Previous Version:   ${state.previousVersion ?? '<none>'}` },
          {
            text: `Rollout Status:     ${state.rolloutStatus}`,
            tone:
              state.rolloutStatus === 'stalled'
                ? 'error'
                : state.rolloutStatus === 'rolling' || state.rolloutStatus === 'paused'
                  ? 'warning'
                  : 'success',
          },
          {
            text: `StrategyType:       RollingUpdate (maxSurge: ${state.maxSurge}, maxUnavailable: ${state.maxUnavailable})`,
          },
          { text: 'Pod Template:' },
          { text: `  Labels:           app=${state.deploymentName}, version=${state.targetVersion}` },
          { text: `  Image:            mayur-lab/${state.deploymentName}:${state.targetVersion}` },
          { text: 'ReplicaSets:', tone: 'header' },
        ]
        for (const rs of state.replicaSets) {
          lines.push({
            text: `  ${rs.name} (version=${rs.version}, desired=${rs.desiredReplicas}, active=${rs.isActive})`,
            tone: rs.isActive ? 'success' : 'muted',
          })
        }
        return { exitCode: 0, lines }
      }

      return {
        exitCode: 1,
        lines: [
          {
            text: `error: describe is supported for 'pod' and 'deployment' (got '${resource}').`,
            tone: 'error',
          },
        ],
      }
    }

    case 'scale': {
      const { resource, name } = splitResourceAliasAndName(rest)
      if (resource !== 'deployments' || (name && name !== state.deploymentName)) {
        return {
          exitCode: 1,
          lines: [
            {
              text: `error: usage: kubectl scale deployment ${state.deploymentName} --replicas=<0-12>`,
              tone: 'error',
            },
          ],
        }
      }
      const rawReplicas = segment.flags.replicas
      if (typeof rawReplicas !== 'string' || !/^-?\d+$/.test(rawReplicas)) {
        return {
          exitCode: 1,
          lines: [
            {
              text: 'error: --replicas must be an integer between 0 and 12 (example: `--replicas=6`).',
              tone: 'error',
            },
          ],
        }
      }
      const replicas = Number.parseInt(rawReplicas, 10)
      if (replicas < 0 || replicas > 12) {
        return {
          exitCode: 1,
          lines: [
            {
              text: `error: invalid replica count ${replicas}. Allowed educational range is 0 to 12.`,
              tone: 'error',
            },
          ],
        }
      }
      if (
        state.rolloutStatus === 'rolling' ||
        state.rolloutStatus === 'paused' ||
        state.rolloutStatus === 'stalled'
      ) {
        return {
          exitCode: 1,
          lines: [
            {
              text: `warning: cannot scale while deployment/${state.deploymentName} rollout is '${state.rolloutStatus}'.`,
              tone: 'warning',
            },
            {
              text: 'Wait for completion, run `kubectl rollout resume`, or `kubectl rollout undo` first.',
              tone: 'muted',
            },
          ],
        }
      }

      const prev = state.desiredReplicas
      dispatch({ type: 'SET_REPLICAS', replicas })
      const totalCapacity = state.nodes.reduce((sum, n) => sum + (n.ready ? n.capacity : 0), 0)
      const lines: TerminalLine[] = [
        {
          text: `deployment.apps/${state.deploymentName} scaled (${prev} -> ${replicas})`,
          tone: 'success',
        },
      ]
      if (replicas > totalCapacity) {
        lines.push({
          text: `note: desired replicas (${replicas}) exceed cluster capacity (${totalCapacity}); extra pods will stay Pending.`,
          tone: 'warning',
        })
      }
      return { exitCode: 0, lines }
    }

    case 'rollout': {
      const action = rest[0]?.toLowerCase()
      const { resource, name } = splitResourceAliasAndName(rest.slice(1))
      if (!action) {
        return {
          exitCode: 1,
          lines: [
            {
              text: `error: usage: kubectl rollout <status|history|undo|pause|resume> deployment/${state.deploymentName}`,
              tone: 'error',
            },
          ],
        }
      }
      if (resource !== 'deployments' || (name && name !== state.deploymentName)) {
        return {
          exitCode: 1,
          lines: [
            {
              text: `error: specify deployment/${state.deploymentName} (got '${rest.slice(1).join(' ') || '<missing>'}').`,
              tone: 'error',
            },
          ],
        }
      }

      switch (action) {
        case 'status':
          return formatRolloutStatus(state)
        case 'history': {
          const lines: TerminalLine[] = [
            { text: `deployment.apps/${state.deploymentName}`, tone: 'header' },
            { text: 'REVISION  VERSION  TICK  CHANGE-CAUSE', tone: 'header' },
          ]
          for (const entry of state.rolloutHistory) {
            lines.push({
              text: `${String(entry.revision).padEnd(10)}${entry.version.padEnd(9)}${String(entry.atTick).padEnd(6)}${entry.note}`,
            })
          }
          return { exitCode: 0, lines }
        }
        case 'undo': {
          if (!state.previousVersion && state.rolloutHistory.length < 2) {
            return {
              exitCode: 1,
              lines: [
                {
                  text: `error: no previous revision recorded for deployment/${state.deploymentName}.`,
                  tone: 'warning',
                },
                {
                  text: 'Start a rolling update in the Kubernetes Playground first to create a rollback target.',
                  tone: 'muted',
                },
              ],
            }
          }
          dispatch({ type: 'ROLLBACK' })
          return {
            exitCode: 0,
            lines: [
              {
                text: `deployment.apps/${state.deploymentName} rolled back`,
                tone: 'success',
              },
            ],
          }
        }
        case 'pause': {
          if (state.rolloutStatus !== 'rolling') {
            return {
              exitCode: 1,
              lines: [
                {
                  text: `warning: deployment/${state.deploymentName} has no active rolling update to pause (status: ${state.rolloutStatus}).`,
                  tone: 'warning',
                },
              ],
            }
          }
          dispatch({ type: 'PAUSE_ROLLOUT' })
          return {
            exitCode: 0,
            lines: [{ text: `deployment.apps/${state.deploymentName} paused`, tone: 'warning' }],
          }
        }
        case 'resume': {
          if (state.rolloutStatus !== 'paused') {
            return {
              exitCode: 1,
              lines: [
                {
                  text: `warning: deployment/${state.deploymentName} is not paused (status: ${state.rolloutStatus}).`,
                  tone: 'warning',
                },
              ],
            }
          }
          dispatch({ type: 'RESUME_ROLLOUT' })
          return {
            exitCode: 0,
            lines: [{ text: `deployment.apps/${state.deploymentName} resumed`, tone: 'success' }],
          }
        }
        default:
          return {
            exitCode: 1,
            lines: [
              {
                text: `error: unknown rollout subcommand "${action}". Supported: status, history, undo, pause, resume.`,
                tone: 'error',
              },
            ],
          }
      }
    }

    case 'delete': {
      const { resource, name } = splitResourceAliasAndName(rest)
      if (resource !== 'pods') {
        return {
          exitCode: 1,
          lines: [
            {
              text: 'error: only simulated pods can be deleted here (`kubectl delete pod <pod-name>`).',
              tone: 'error',
            },
          ],
        }
      }
      if (!name) {
        return {
          exitCode: 1,
          lines: [
            { text: 'error: specify a pod name (`kubectl delete pod <name>`).', tone: 'error' },
            { text: 'Run `kubectl get pods` to inspect running pod names.', tone: 'muted' },
          ],
        }
      }
      const pod = findPodByNameOrId(state, name)
      if (!pod) {
        return {
          exitCode: 1,
          lines: [
            { text: `Error from server (NotFound): pods "${name}" not found`, tone: 'error' },
          ],
        }
      }
      dispatch({ type: 'DELETE_POD', podIdOrName: pod.name })
      return {
        exitCode: 0,
        lines: [
          { text: `pod "${pod.name}" deleted`, tone: 'success' },
          {
            text: `Controller will reconcile deployment/${state.deploymentName} back to ${state.desiredReplicas} desired replicas.`,
            tone: 'muted',
          },
        ],
      }
    }

    case 'logs': {
      const target = rest[0]
      if (!target) {
        return {
          exitCode: 1,
          lines: [
            { text: 'error: specify a pod name (`kubectl logs <pod> [--tail=N]`).', tone: 'error' },
            { text: 'Run `kubectl get pods` to list current pod names.', tone: 'muted' },
          ],
        }
      }

      // Resolve --tail=N or --tail N cleanly without modifying commandParser.
      let tailCount = 20
      const rawTail = segment.flags.tail
      if (typeof rawTail === 'string') {
        if (!/^\d+$/.test(rawTail)) {
          return {
            exitCode: 1,
            lines: [
              { text: `error: invalid --tail value "${rawTail}". Use an integer between 1 and 200.`, tone: 'error' },
            ],
          }
        }
        tailCount = Number.parseInt(rawTail, 10)
      } else if (rawTail === true) {
        const tailArg = rest[1]
        if (!tailArg || !/^\d+$/.test(tailArg)) {
          return {
            exitCode: 1,
            lines: [
              { text: 'error: --tail requires an integer between 1 and 200 (example: `--tail=10`).', tone: 'error' },
            ],
          }
        }
        tailCount = Number.parseInt(tailArg, 10)
      }
      if (tailCount < 1 || tailCount > 200) {
        return {
          exitCode: 1,
          lines: [
            { text: `error: --tail value ${tailCount} out of range (allowed: 1-200).`, tone: 'error' },
          ],
        }
      }

      const exact = findPodByNameOrId(state, target)
      let pod: PodState | undefined = exact
      if (!pod) {
        const prefixMatches = state.pods.filter(
          (p) => p.name.startsWith(target) || p.id.startsWith(target),
        )
        if (prefixMatches.length > 1) {
          return {
            exitCode: 1,
            lines: [
              {
                text: `error: pod prefix "${target}" is ambiguous (${prefixMatches.length} matches).`,
                tone: 'error',
              },
              {
                text: `Matches: ${prefixMatches.map((p) => p.name).join(', ')}`,
                tone: 'muted',
              },
            ],
          }
        }
        pod = prefixMatches[0]
      }

      if (!pod) {
        return {
          exitCode: 1,
          lines: [
            { text: `Error from server (NotFound): pods "${target}" not found`, tone: 'error' },
            { text: 'Run `kubectl get pods` to list current pod names.', tone: 'muted' },
          ],
        }
      }

      const wantsPrevious = Boolean(segment.flags.previous || segment.flags.p)
      const nodeLabel = findNodeName(state, pod.nodeId)
      if (wantsPrevious && pod.restarts === 0 && !pod.waitingReason) {
        return {
          exitCode: 1,
          lines: [
            {
              text: `error: previous terminated container "${state.deploymentName}" in pod "${pod.name}" not found`,
              tone: 'error',
            },
          ],
        }
      }
      const builtLogs = wantsPrevious
        ? buildPreviousContainerLogs(state, pod, nodeLabel)
        : buildSimulatedPodLogs(state, pod, nodeLabel)
      const sliced = builtLogs.slice(-tailCount)
      return { exitCode: 0, lines: sliced }
    }

    case 'top': {
      const resource = normalizeResourceAlias(rest[0] ?? '')
      if (!resource) {
        return {
          exitCode: 1,
          lines: [
            { text: 'error: usage: kubectl top <pods|nodes>', tone: 'error' },
          ],
        }
      }

      if (resource === 'pods') {
        const note: TerminalLine = {
          text: '# Simulated educational resource metrics (deterministic browser-local estimate)',
          tone: 'muted',
        }
        if (state.pods.length === 0) {
          return {
            exitCode: 0,
            lines: [
              note,
              { text: `No pods running in namespace "${state.namespace}".`, tone: 'muted' },
            ],
          }
        }
        const rows = state.pods.map((pod) => {
          const usage = estimatePodMetrics(pod)
          return [pod.name, `${usage.cpuMillicores}m`, `${usage.memoryMi}Mi`, getPodStatus(pod)]
        })
        return {
          exitCode: 0,
          lines: [
            note,
            ...renderTable(
              ['NAME', 'CPU(cores)', 'MEMORY(bytes)', 'STATUS'],
              rows,
              state.pods.map(getPodTone),
            ),
          ],
        }
      }

      if (resource === 'nodes') {
        const note: TerminalLine = {
          text: '# Simulated educational resource metrics (deterministic browser-local estimate)',
          tone: 'muted',
        }
        const rows = state.nodes.map((node) => {
          const usage = estimateNodeMetrics(node, state.pods)
          return [
            node.name,
            `${usage.cpuMillicores}m`,
            `${usage.cpuPercent}%`,
            `${usage.memoryMi}Mi`,
            `${usage.memoryPercent}%`,
          ]
        })
        const tones: TerminalTone[] = state.nodes.map((node) => {
          if (!node.ready) return 'error'
          const usage = estimateNodeMetrics(node, state.pods)
          return usage.cpuPercent >= 80 || usage.memoryPercent >= 80 ? 'warning' : 'success'
        })
        return {
          exitCode: 0,
          lines: [
            note,
            ...renderTable(
              ['NAME', 'CPU(cores)', 'CPU%', 'MEMORY(bytes)', 'MEMORY%'],
              rows,
              tones,
            ),
          ],
        }
      }

      return {
        exitCode: 1,
        lines: [
          {
            text: `error: unsupported resource "${resource}" for kubectl top. Supported: pods, nodes.`,
            tone: 'error',
          },
        ],
      }
    }

    default:
      return {
        exitCode: 1,
        lines: [
          {
            text: `kubectl: "${sub}" is not supported in this browser-local educational simulation.`,
            tone: 'error',
          },
          {
            text: 'Supported subcommands: get, describe, scale, rollout, delete, logs, top (try `kubectl --help`).',
            tone: 'muted',
          },
        ],
      }
  }
}

function stableMetricOffset(key: string, mod: number): number {
  let hash = 0
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) % 10007
  }
  return hash % mod
}

function estimatePodMetrics(pod: PodState): { cpuMillicores: number; memoryMi: number } {
  if (pod.phase === 'Pending') return { cpuMillicores: 0, memoryMi: 0 }
  if (pod.phase === 'Terminating') return { cpuMillicores: 6, memoryMi: 18 }
  if (pod.phase === 'Starting') return { cpuMillicores: 64, memoryMi: 72 }
  if (pod.phase === 'Unavailable') return { cpuMillicores: 14, memoryMi: 44 }
  if (pod.phase === 'Running' && !pod.ready && pod.readinessFailed) {
    return { cpuMillicores: 42, memoryMi: 96 }
  }
  const versionCpu = pod.version === 'v3' ? 8 : pod.version === 'v2' ? 5 : 0
  const versionMem = pod.version === 'v3' ? 14 : pod.version === 'v2' ? 8 : 0
  const cpuOffset = stableMetricOffset(pod.id || pod.name, 19)
  const memOffset = stableMetricOffset(`${pod.name}:${pod.replicaSetId}`, 29)
  return {
    cpuMillicores: 28 + versionCpu + cpuOffset + Math.min(pod.restarts * 4, 16),
    memoryMi: 108 + versionMem + memOffset,
  }
}

function estimateNodeMetrics(
  node: WorkerNodeState,
  pods: PodState[],
): { cpuMillicores: number; cpuPercent: number; memoryMi: number; memoryPercent: number } {
  if (!node.ready) {
    return { cpuMillicores: 0, cpuPercent: 0, memoryMi: 0, memoryPercent: 0 }
  }
  const placed = pods.filter((p) => p.nodeId === node.id && p.phase !== 'Terminating')
  const podCpu = placed.reduce((sum, p) => sum + estimatePodMetrics(p).cpuMillicores, 0)
  const podMem = placed.reduce((sum, p) => sum + estimatePodMetrics(p).memoryMi, 0)
  const cpuMillicores = 90 + podCpu
  const memoryMi = 320 + podMem
  const capCpu = Math.max(250, node.capacity * 100 + 250)
  const capMem = Math.max(512, node.capacity * 256 + 512)
  return {
    cpuMillicores,
    cpuPercent: Math.min(100, Math.round((cpuMillicores / capCpu) * 100)),
    memoryMi,
    memoryPercent: Math.min(100, Math.round((memoryMi / capMem) * 100)),
  }
}

function buildPreviousContainerLogs(
  state: ClusterState,
  pod: PodState,
  nodeLabel: string,
): TerminalLine[] {
  const crashTick = Math.max(0, state.tick - 1)
  const fmt = (t: number) => `[tick=${String(t).padStart(3, '0')}]`
  if (pod.waitingReason === 'ImagePullBackOff') {
    return [
      {
        text: `${fmt(crashTick)} ERROR kubelet: Failed to pull image "${pod.imageTag ?? `mayur-lab/${state.deploymentName}:${pod.version}`}" on ${nodeLabel} (simulated)`,
        tone: 'error',
      },
      {
        text: `${fmt(crashTick)} WARN  container never started — no previous runtime stdout available`,
        tone: 'warning',
      },
    ]
  }
  return [
    {
      text: `${fmt(Math.max(0, crashTick - 2))} INFO  pod=${pod.name} ns=${state.namespace} container=${state.deploymentName} (previous terminated instance, simulated)`,
      tone: 'muted',
    },
    {
      text: `${fmt(Math.max(0, crashTick - 1))} INFO  kubelet: Started on ${nodeLabel}; restarts=${pod.restarts}`,
      tone: 'plain',
    },
    {
      text: `${fmt(crashTick)} ERROR app: ${
        pod.waitingReason === 'CrashLoopBackOff' || !pod.envVars?.CONFIG_MODE
          ? 'FATAL config validation failed: missing required env var CONFIG_MODE'
          : 'Process exited unexpectedly (exit code 1)'
      }`,
      tone: 'error',
    },
    {
      text: `${fmt(crashTick)} WARN  kubelet: Container terminated with exit code 1; entering BackOff`,
      tone: 'warning',
    },
  ]
}

function buildSimulatedPodLogs(
  state: ClusterState,
  pod: PodState,
  nodeLabel: string,
): TerminalLine[] {
  const startTick = Math.max(0, state.tick - pod.ageTicks)
  const fmt = (t: number) => `[tick=${String(t).padStart(3, '0')}]`
  const lines: TerminalLine[] = [
    {
      text: `${fmt(startTick)} INFO  pod=${pod.name} ns=${state.namespace} image=mayur-lab/${state.deploymentName}:${pod.version} (simulated)`,
      tone: 'muted',
    },
  ]

  if (!pod.nodeId) {
    lines.push({
      text: `${fmt(startTick + 1)} WARN  scheduler: Waiting for node capacity (${pod.phase})`,
      tone: 'warning',
    })
  } else {
    lines.push({
      text: `${fmt(startTick + 1)} INFO  kubelet: Bound pod to ${nodeLabel}; starting container ${state.deploymentName}`,
      tone: 'plain',
    })
  }

  if (pod.restarts > 0) {
    lines.push({
      text: `${fmt(Math.max(startTick + 2, state.tick - 3))} WARN  container restarted ${pod.restarts} time(s); re-running startup probes`,
      tone: 'warning',
    })
  }

  if (pod.phase === 'Pending') {
    lines.push({
      text: `${fmt(state.tick)} WARN  state=Pending ready=0/1 — container not yet started`,
      tone: 'warning',
    })
  } else if (pod.phase === 'Starting') {
    lines.push({
      text: `${fmt(state.tick)} INFO  app: Listening on :80; awaiting /health readiness probe`,
      tone: 'info',
    })
  } else if (pod.phase === 'Terminating') {
    lines.push({
      text: `${fmt(state.tick)} WARN  app: Received SIGTERM; draining active connections before exit`,
      tone: 'warning',
    })
  } else if (pod.phase === 'Unavailable') {
    lines.push({
      text: `${fmt(state.tick)} ERROR app: Container unavailable; excluded from ${state.serviceName} endpoints`,
      tone: 'error',
    })
  } else if (pod.phase === 'Running' && (!pod.ready || pod.readinessFailed)) {
    lines.push({
      text: `${fmt(state.tick)} ERROR readinessProbe: GET /health returned 503 (simulated failure); endpoint removed`,
      tone: 'error',
    })
  } else {
    lines.push({
      text: `${fmt(Math.max(startTick + 2, state.tick - 1))} INFO  app: HTTP server ready on :80 (version=${pod.version})`,
      tone: 'success',
    })
    lines.push({
      text: `${fmt(state.tick)} INFO  readinessProbe: GET /health -> 200 OK (1/1 ready)`,
      tone: 'success',
    })
  }

  const matchedEvents = state.events
    .filter((e) => e.object.includes(pod.name) || e.message.includes(pod.name))
    .slice(-4)
  for (const ev of matchedEvents) {
    lines.push({
      text: `${fmt(ev.tick)} EVENT ${ev.type} ${ev.reason}: ${ev.message}`,
      tone: ev.type === 'Warning' ? 'warning' : 'muted',
    })
  }

  return lines
}

function splitResourceAliasAndName(rest: string[]): { resource: string; name?: string } {
  return splitResourceTarget(rest)
}

export function getKubectlCompletions(
  completedArgs: string[],
  partial: string,
  bridge: ClusterBridge,
): string[] {
  const { state } = bridge
  if (completedArgs.length === 0) {
    return ['get', 'describe', 'scale', 'rollout', 'delete', 'logs', 'top', '--help'].filter((c) =>
      c.startsWith(partial),
    )
  }
  const sub = completedArgs[0].toLowerCase()
  if (completedArgs.length === 1) {
    if (sub === 'get') {
      return ['pods', 'nodes', 'services', 'deployments', 'replicasets', 'events'].filter((r) =>
        r.startsWith(partial),
      )
    }
    if (sub === 'describe') {
      return ['pod', 'deployment'].filter((r) => r.startsWith(partial))
    }
    if (sub === 'scale') {
      return ['deployment'].filter((r) => r.startsWith(partial))
    }
    if (sub === 'delete') {
      return ['pod'].filter((r) => r.startsWith(partial))
    }
    if (sub === 'rollout') {
      return ['status', 'history', 'undo', 'pause', 'resume'].filter((r) =>
        r.startsWith(partial),
      )
    }
    if (sub === 'logs') {
      return state.pods.map((p) => p.name).filter((n) => n.startsWith(partial))
    }
    if (sub === 'top') {
      return ['pods', 'nodes'].filter((r) => r.startsWith(partial))
    }
  }
  if (completedArgs.length === 2) {
    if (sub === 'logs') {
      return ['--tail=5', '--tail=10', '--tail=20', '--previous'].filter((f) => f.startsWith(partial))
    }
    const second = completedArgs[1].toLowerCase()
    if (
      (sub === 'get' || sub === 'describe' || sub === 'delete') &&
      (second === 'pod' || second === 'pods' || second === 'po')
    ) {
      return state.pods.map((p) => p.name).filter((n) => n.startsWith(partial))
    }
    if ((sub === 'describe' || sub === 'scale' || sub === 'get') && second.startsWith('deploy')) {
      return [state.deploymentName].filter((n) => n.startsWith(partial))
    }
    if (sub === 'rollout') {
      return [`deployment/${state.deploymentName}`].filter((n) => n.startsWith(partial))
    }
  }
  if (completedArgs.length === 3 && sub === 'scale') {
    return ['--replicas=0', '--replicas=1', '--replicas=3', '--replicas=6'].filter((r) =>
      r.startsWith(partial),
    )
  }
  if (completedArgs.length === 3 && sub === 'get' && completedArgs[1].startsWith('deploy')) {
    return ['-o', '-o yaml', '-n'].filter((r) => r.startsWith(partial))
  }
  if (completedArgs.length >= 4 && completedArgs[completedArgs.length - 1] === '-o') {
    return ['yaml', 'wide'].filter((r) => r.startsWith(partial))
  }
  return []
}
