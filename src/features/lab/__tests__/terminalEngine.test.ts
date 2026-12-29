// @types/node is not installed in package.json; Node 24 loads node:* built-ins natively.
// @ts-ignore -- allow tsc --noEmit without @types/node while keeping test body strictly typed
import assert from 'node:assert/strict'
// @ts-ignore -- allow tsc --noEmit without @types/node while keeping test body strictly typed
import { describe, it } from 'node:test'
import {
  getLastTokenForCompletion,
  levenshteinDistance,
  parseCommandLine,
  suggestClosestCommand,
} from '../terminal/commandParser.ts'
import {
  MAX_COMMAND_HISTORY,
  MAX_TERMINAL_ENTRIES,
  appendCommandHistory,
  boundTerminalEntries,
  createCommandRegistry,
  executeCommandLine,
  formatPromptString,
  getAutocompleteSuggestions,
  type TerminalOutputEntry,
} from '../terminal/commandRegistry.ts'
import type {
  ClusterBridge,
  ClusterState,
  SimAction,
} from '../terminal/kubectlAdapter.ts'
import {
  VIRTUAL_HOME,
  VirtualFilesystem,
  resolveVirtualPath,
} from '../terminal/virtualFilesystem.ts'

function createMockClusterState(overrides: Partial<ClusterState> = {}): ClusterState {
  return {
    clusterName: 'mayur-lab',
    namespace: 'demo',
    deploymentName: 'web-app',
    serviceName: 'web-service',
    tick: 12,
    speed: 1,
    paused: false,
    nodes: [
      { id: 'node-1', name: 'node-1', capacity: 4, ready: true, zone: 'ap-south-1a' },
      { id: 'node-2', name: 'node-2', capacity: 4, ready: true, zone: 'ap-south-1b' },
      { id: 'node-3', name: 'node-3', capacity: 4, ready: true, zone: 'ap-south-1c' },
    ],
    desiredReplicas: 3,
    activeVersion: 'v1',
    targetVersion: 'v1',
    previousVersion: null,
    maxSurge: 1,
    maxUnavailable: 1,
    rolloutStatus: 'idle',
    failNextRolloutReadiness: false,
    revision: 1,
    rolloutHistory: [{ revision: 1, version: 'v1', note: 'Initial deployment', atTick: 0 }],
    replicaSets: [
      {
        id: 'rs-1',
        name: 'web-app-v1-rs1',
        version: 'v1',
        desiredReplicas: 3,
        createdAtTick: 0,
        isActive: true,
      },
    ],
    pods: [
      {
        id: 'pod-1',
        name: 'web-app-v1-aaa1',
        version: 'v1',
        replicaSetId: 'rs-1',
        nodeId: 'node-1',
        phase: 'Running',
        ready: true,
        readinessFailed: false,
        ageTicks: 12,
        restarts: 0,
        phaseTicks: 10,
      },
      {
        id: 'pod-2',
        name: 'web-app-v1-bbb2',
        version: 'v1',
        replicaSetId: 'rs-1',
        nodeId: 'node-2',
        phase: 'Running',
        ready: true,
        readinessFailed: false,
        ageTicks: 12,
        restarts: 0,
        phaseTicks: 10,
      },
      {
        id: 'pod-3',
        name: 'web-app-v1-ccc3',
        version: 'v1',
        replicaSetId: 'rs-1',
        nodeId: 'node-3',
        phase: 'Pending',
        ready: false,
        readinessFailed: false,
        ageTicks: 2,
        restarts: 0,
        phaseTicks: 2,
      },
    ],
    events: [
      {
        id: 'ev-1',
        tick: 1,
        timestamp: '00:02',
        type: 'Normal',
        reason: 'Scheduled',
        object: 'pod/web-app-v1-aaa1',
        message: 'Successfully assigned demo/web-app-v1-aaa1 to node-1',
      },
      {
        id: 'ev-2',
        tick: 11,
        timestamp: '00:22',
        type: 'Warning',
        reason: 'PendingSchedule',
        object: 'pod/web-app-v1-ccc3',
        message: 'Waiting for scheduler placement',
      },
    ],
    selectedResource: null,
    lastChangedYamlFields: [],
    podCounter: 3,
    eventCounter: 2,
    rsCounter: 1,
    ...overrides,
  }
}

function createMockBridge(
  stateOverrides: Partial<ClusterState> = {},
  generateYaml?: ClusterBridge['generateYaml'],
): { bridge: ClusterBridge; dispatched: SimAction[] } {
  const dispatched: SimAction[] = []
  const bridge: ClusterBridge = {
    state: createMockClusterState(stateOverrides),
    dispatch: (action) => {
      dispatched.push(action)
    },
    generateYaml,
  }
  return { bridge, dispatched }
}

function run(
  input: string,
  opts: {
    cwd?: string
    vfs?: VirtualFilesystem
    bridge?: ClusterBridge
    history?: string[]
  } = {},
) {
  const registry = createCommandRegistry()
  const vfs = opts.vfs ?? new VirtualFilesystem()
  const bridge = opts.bridge ?? createMockBridge().bridge
  return executeCommandLine(input, registry, {
    cwd: opts.cwd ?? VIRTUAL_HOME,
    vfs,
    bridge,
    history: opts.history ?? [],
  })
}

function outputText(res: ReturnType<typeof run>): string {
  return res.lines.map((l) => l.text).join('\n')
}

describe('commandParser', () => {
  it('parses whitespace, quotes, escapes, flags, and long flags', () => {
    const empty = parseCommandLine('   \t  ')
    assert.equal(empty.ok, true)
    if (empty.ok) assert.equal(empty.empty, true)

    const quoted = parseCommandLine('echo "hello \\"world\\"" \'raw $HOME\' escaped\\ space')
    assert.equal(quoted.ok, true)
    if (quoted.ok) {
      assert.deepEqual(quoted.segments[0].positionals, [
        'hello "world"',
        'raw $HOME',
        'escaped space',
      ])
    }

    const flags = parseCommandLine('kubectl scale deployment web-app --replicas=6 -n demo -o yaml')
    assert.equal(flags.ok, true)
    if (flags.ok) {
      assert.equal(flags.segments[0].flags.replicas, '6')
      assert.equal(flags.segments[0].flags.n, 'demo')
      assert.equal(flags.segments[0].flags.o, 'yaml')
    }

    const combined = parseCommandLine('ls -la projects')
    assert.equal(combined.ok, true)
    if (combined.ok) {
      assert.equal(combined.segments[0].flags.l, true)
      assert.equal(combined.segments[0].flags.a, true)
      assert.deepEqual(combined.segments[0].positionals, ['projects'])
    }

    const neg = parseCommandLine('kubectl scale deployment web-app --replicas -1')
    assert.equal(neg.ok, true)
    if (neg.ok) {
      assert.equal(neg.segments[0].flags.replicas, true)
      assert.deepEqual(neg.segments[0].positionals, ['scale', 'deployment', 'web-app', '-1'])
    }
  })

  it('splits safe pipelines and rejects malformed pipes and unclosed quotes', () => {
    const pipe = parseCommandLine('cat skills.yaml | grep -i aws | wc -l')
    assert.equal(pipe.ok, true)
    if (pipe.ok) {
      assert.equal(pipe.segments.length, 3)
      assert.equal(pipe.segments[1].command, 'grep')
      assert.equal(pipe.segments[2].command, 'wc')
    }

    assert.equal(parseCommandLine('| grep AWS').ok, false)
    assert.equal(parseCommandLine('cat skills.yaml |').ok, false)
    assert.equal(parseCommandLine('echo "unterminated').ok, false)
    assert.equal(parseCommandLine("echo 'unterminated").ok, false)
    assert.equal(parseCommandLine('echo trail\\').ok, false)
    assert.equal(parseCommandLine('a | b | c | d | e').ok, false)
  })

  it('rejects unsafe redirection, chaining, and subshells with educational messages', () => {
    const unsafeSamples = [
      'echo hacked > skills.yaml',
      'cat skills.yaml >> out.txt',
      'cat < /etc/passwd',
      'echo $(whoami)',
      'echo `id`',
      'echo "$(id)"',
      'ls; rm -rf /',
      'cd projects && ls',
      'ls || echo fail',
      'sleep 1 &',
      '{ ls; }',
    ]
    for (const sample of unsafeSamples) {
      const res = parseCommandLine(sample)
      assert.equal(res.ok, false, `Expected rejection for: ${sample}`)
      if (!res.ok) {
        assert.ok(res.error.length > 10)
        assert.ok(Boolean(res.hint))
      }
    }
  })

  it('computes Levenshtein distance and closest command suggestions', () => {
    assert.equal(levenshteinDistance('kubeclt', 'kubectl'), 2)
    assert.equal(suggestClosestCommand('kubeclt', ['kubectl', 'help', 'ls']), 'kubectl')
    assert.equal(suggestClosestCommand('whomi', ['whoami', 'skills']), 'whoami')
    assert.equal(suggestClosestCommand('zzzzzzzzzz', ['ls', 'pwd']), null)
  })

  it('extracts completion tokens accurately across quotes, spaces, and pipes', () => {
    const trailing = getLastTokenForCompletion('kubectl get ')
    assert.equal(trailing.partial, '')
    assert.equal(trailing.tokenIndex, 2)
    assert.deepEqual(trailing.segmentTokens, ['kubectl', 'get'])

    const piped = getLastTokenForCompletion('cat skills.yaml | gr')
    assert.equal(piped.partial, 'gr')
    assert.equal(piped.tokenIndex, 0)
    assert.equal(piped.prefix, 'cat skills.yaml | ')
  })
})

describe('virtualFilesystem', () => {
  it('resolves relative, absolute, tilde, dot, and dot-dot paths safely', () => {
    assert.equal(resolveVirtualPath(VIRTUAL_HOME, '~'), VIRTUAL_HOME)
    assert.equal(resolveVirtualPath(VIRTUAL_HOME, '~/projects'), '/home/mayur/projects')
    assert.equal(resolveVirtualPath('/home/mayur/projects', '..'), VIRTUAL_HOME)
    assert.equal(resolveVirtualPath('/home/mayur/projects', './devsecops-on-eks'), '/home/mayur/projects/devsecops-on-eks')
    assert.equal(resolveVirtualPath('/home/mayur', '../../../../../../etc'), '/etc')
    assert.equal(formatPromptString(VIRTUAL_HOME), 'mayur@portfolio:~$')
    assert.equal(formatPromptString('/home/mayur/projects'), 'mayur@portfolio:~/projects$')
  })

  it('contains exact required directory layout and excludes prohibited claims', () => {
    const vfs = new VirtualFilesystem()
    const requiredFiles = [
      'README.txt',
      'profile.txt',
      'skills.yaml',
      'education.txt',
      'certifications.txt',
      'contact.txt',
      'projects/devsecops-on-eks/README.md',
      'projects/devsecops-on-eks/architecture.txt',
      'projects/devsecops-on-eks/technologies.txt',
      'projects/three-tier-aws/README.md',
      'projects/three-tier-aws/architecture.txt',
      'projects/three-tier-aws/technologies.txt',
      'lab/cluster.yaml',
      'lab/deployment.yaml',
      'lab/commands.txt',
      'exercises/navigation.txt',
      'exercises/files.txt',
      'exercises/kubernetes.txt',
    ]

    for (const rel of requiredFiles) {
      const read = vfs.readFile(VIRTUAL_HOME, rel)
      assert.equal(read.ok, true, `Missing required file: ${rel}`)
      if (read.ok) {
        assert.equal(
          read.value.toLowerCase().includes('itiss companion'),
          false,
          `Prohibited mention found in ${rel}`,
        )
      }
    }

    const projects = vfs.listDir(VIRTUAL_HOME, 'projects')
    assert.equal(projects.ok, true)
    if (projects.ok) {
      assert.deepEqual(
        projects.value.map((e) => e.name),
        ['devsecops-on-eks', 'three-tier-aws'],
      )
    }

    const certs = vfs.readFile(VIRTUAL_HOME, 'certifications.txt')
    assert.equal(certs.ok, true)
    if (certs.ok) {
      assert.match(certs.value, /AWS Cloud Practitioner Essentials[\s\S]*Training/i)
    }

    const profile = vfs.readFile(VIRTUAL_HOME, 'profile.txt')
    assert.equal(profile.ok, true)
    if (profile.ok) {
      const idxExtra = profile.value.indexOf('Extracurricular Activities')
      const idxRightShift = profile.value.indexOf('Right Shift Infotech')
      assert.ok(idxExtra !== -1 && idxRightShift > idxExtra)
    }
  })

  it('protects seeded files, allows sandbox mkdir/touch with spaces, and persists/resets overrides', () => {
    const vfs = new VirtualFilesystem()
    assert.equal(vfs.touch(VIRTUAL_HOME, 'skills.yaml').ok, false)
    assert.equal(vfs.writeFile(VIRTUAL_HOME, 'README.txt', 'overwrite').ok, false)
    assert.equal(vfs.mkdir('/etc', 'hack').ok, false)

    assert.equal(vfs.mkdir(VIRTUAL_HOME, 'my notes/k8s', true).ok, true)
    assert.equal(vfs.touch(VIRTUAL_HOME, 'my notes/k8s/todo.md').ok, true)
    assert.equal(vfs.exists(VIRTUAL_HOME, 'my notes/k8s/todo.md'), true)

    const exported = vfs.exportOverrides()
    const restored = new VirtualFilesystem(exported)
    assert.equal(restored.exists(VIRTUAL_HOME, 'my notes/k8s/todo.md'), true)

    restored.reset()
    assert.equal(restored.exists(VIRTUAL_HOME, 'my notes/k8s/todo.md'), false)
    assert.equal(restored.exists(VIRTUAL_HOME, 'skills.yaml'), true)
  })

  it('hides dotfiles unless requested and completes paths accurately', () => {
    const vfs = new VirtualFilesystem()
    const normal = vfs.listDir(VIRTUAL_HOME, undefined, false)
    const all = vfs.listDir(VIRTUAL_HOME, undefined, true)
    assert.equal(normal.ok && normal.value.some((e) => e.name === '.lab_profile'), false)
    assert.equal(all.ok && all.value.some((e) => e.name === '.lab_profile'), true)

    assert.deepEqual(vfs.getPathCompletions(VIRTUAL_HOME, 'pr', false), ['profile.txt', 'projects/'])
    assert.deepEqual(vfs.getPathCompletions(VIRTUAL_HOME, 'pr', true), ['projects/'])
  })
})

describe('commandRegistry and pipelines', () => {
  it('runs portfolio, navigation, theme, motion, and utility commands', () => {
    assert.match(outputText(run('whoami')), /Mayur Patil/)
    assert.match(outputText(run('help')), /\[Kubernetes\]/)
    assert.match(outputText(run('help kubectl')), /scale deployment/)
    assert.match(outputText(run('projects')), /devsecops-on-eks/)
    assert.match(outputText(run('resume')), /not yet published/i)

    const openEks = run('open eks')
    assert.deepEqual(openEks.effects, [{ type: 'navigate', target: 'eks' }])
    assert.equal(run('open unknown').exitCode, 1)

    const theme = run('theme light')
    assert.deepEqual(theme.effects, [{ type: 'theme', value: 'light' }])
    assert.equal(run('theme purple').exitCode, 1)

    const motion = run('motion reduced')
    assert.deepEqual(motion.effects, [{ type: 'motion', value: 'reduced' }])
    assert.equal(run('motion turbo').exitCode, 1)

    assert.deepEqual(run('clear').effects, [{ type: 'clear' }])
    assert.deepEqual(run('exit').effects, [{ type: 'exit' }])
  })

  it('executes Linux filesystem commands and safe pipelines', () => {
    const vfs = new VirtualFilesystem()
    assert.equal(outputText(run('pwd', { vfs })), VIRTUAL_HOME)

    const cdRes = run('cd projects', { vfs })
    assert.equal(cdRes.nextCwd, '/home/mayur/projects')
    assert.equal(run('cd skills.yaml', { vfs }).exitCode, 1)

    assert.equal(run('mkdir sandbox', { vfs }).vfsChanged, true)
    assert.equal(run('touch "sandbox/my note.txt"', { vfs }).vfsChanged, true)
    assert.match(outputText(run('ls "sandbox"', { vfs })), /my note\.txt/)
    assert.equal(run('cat missing.txt', { vfs }).exitCode, 1)

    const grepPipe = run('cat skills.yaml | grep AWS', { vfs })
    assert.equal(grepPipe.exitCode, 0)
    assert.match(outputText(grepPipe), /AWS CodePipeline/)

    const wcPipe = run('ls projects | wc -l', { vfs })
    assert.equal(outputText(wcPipe).trim(), '2')

    const headPipe = run('cat profile.txt | head -n 3', { vfs })
    assert.equal(headPipe.lines.length, 3)

    const multiPipe = run('cat skills.yaml | grep -i aws | wc -l', { vfs })
    assert.equal(Number.parseInt(outputText(multiPipe).trim(), 10) >= 4, true)

    assert.match(outputText(run('tree projects', { vfs })), /devsecops-on-eks/)
    assert.match(outputText(run('uname -a', { vfs })), /SimLinux/)
    assert.equal(outputText(run('hostname', { vfs })), 'portfolio')

    const resetRes = run('reset', { vfs, cwd: '/home/mayur/sandbox' })
    assert.equal(resetRes.nextCwd, VIRTUAL_HOME)
    assert.equal(vfs.exists(VIRTUAL_HOME, 'sandbox'), false)
  })

  it('returns Levenshtein suggestions for unknown commands', () => {
    const res = run('kubeclt get pods')
    assert.equal(res.exitCode, 127)
    assert.match(outputText(res), /Did you mean 'kubectl'\?/)
  })

  it('supports autocomplete, command history, and bounded output entries', () => {
    const registry = createCommandRegistry()
    const vfs = new VirtualFilesystem()
    const { bridge } = createMockBridge()
    const ctx = { cwd: VIRTUAL_HOME, vfs, bridge, history: [] }

    const cmdSug = getAutocompleteSuggestions('kub', registry, ctx)
    assert.deepEqual(cmdSug.matches, ['kubectl'])

    const podSug = getAutocompleteSuggestions('kubectl describe pod web-app-v1-a', registry, ctx)
    assert.deepEqual(podSug.matches, ['web-app-v1-aaa1'])

    const fileSug = getAutocompleteSuggestions('cat exer', registry, ctx)
    assert.deepEqual(fileSug.matches, ['exercises/'])

    let hist: string[] = []
    for (let i = 0; i < MAX_COMMAND_HISTORY + 15; i += 1) {
      hist = appendCommandHistory(hist, `echo ${i}`)
    }
    hist = appendCommandHistory(hist, `echo ${MAX_COMMAND_HISTORY + 14}`)
    assert.equal(hist.length, MAX_COMMAND_HISTORY)
    assert.equal(hist[hist.length - 1], `echo ${MAX_COMMAND_HISTORY + 14}`)

    const manyEntries: TerminalOutputEntry[] = Array.from(
      { length: MAX_TERMINAL_ENTRIES + 40 },
      (_, idx) => ({
        id: `e-${idx}`,
        kind: 'output',
        lines: [{ text: `line ${idx}` }],
        timestamp: '2026-01-01T00:00:00.000Z',
      }),
    )
    const bounded = boundTerminalEntries(manyEntries)
    assert.equal(bounded.length, MAX_TERMINAL_ENTRIES)
    assert.equal(bounded[0].id, 'e-40')
  })
})

describe('kubectlCommands with mock ClusterBridge', () => {
  it('lists pods, nodes, services, deployments, replicasets, and events', () => {
    const { bridge } = createMockBridge()

    const pods = run('kubectl get pods', { bridge })
    assert.equal(pods.exitCode, 0)
    assert.match(outputText(pods), /web-app-v1-aaa1/)
    assert.match(outputText(pods), /Pending/)

    const podsWide = run('kubectl get pods -o wide', { bridge })
    assert.match(outputText(podsWide), /node-1/)

    const pipedPods = run('kubectl get pods | grep Running', { bridge })
    assert.equal(pipedPods.lines.length, 2)

    assert.match(outputText(run('kubectl get nodes', { bridge })), /ap-south-1a/)
    assert.match(outputText(run('kubectl get services', { bridge })), /web-service/)
    assert.match(outputText(run('kubectl get deployments', { bridge })), /web-app/)
    assert.match(outputText(run('kubectl get replicasets', { bridge })), /web-app-v1-rs1/)
    assert.match(outputText(run('kubectl get events', { bridge })), /PendingSchedule/)
  })

  it('supports describe pod/deployment and YAML output with adapter fallback', () => {
    const { bridge } = createMockBridge()
    const descPod = run('kubectl describe pod web-app-v1-aaa1', { bridge })
    assert.equal(descPod.exitCode, 0)
    assert.match(outputText(descPod), /Node:\s+node-1/)
    assert.match(outputText(descPod), /Scheduled/)

    assert.equal(run('kubectl describe pod missing-pod', { bridge }).exitCode, 1)
    assert.equal(run('kubectl describe pod', { bridge }).exitCode, 1)

    const descDeploy = run('kubectl describe deployment web-app', { bridge })
    assert.equal(descDeploy.exitCode, 0)
    assert.match(outputText(descDeploy), /maxSurge: 1/)

    const yamlFallback = run('kubectl get deployment web-app -o yaml', { bridge })
    assert.equal(yamlFallback.exitCode, 0)
    assert.match(outputText(yamlFallback), /kind: Deployment/)
    assert.match(outputText(yamlFallback), /replicas: 3/)

    const { bridge: yamlBridge } = createMockBridge({}, (ref) => `kind: ${ref?.kind}\ncustom: true`)
    const customYaml = run('kubectl get deployment web-app -o yaml', { bridge: yamlBridge })
    assert.match(outputText(customYaml), /custom: true/)
  })

  it('validates scale replicas, active rollout guard, and capacity warning', () => {
    const { bridge, dispatched } = createMockBridge()
    const scaled = run('kubectl scale deployment web-app --replicas=6', { bridge })
    assert.equal(scaled.exitCode, 0)
    assert.deepEqual(dispatched, [{ type: 'SET_REPLICAS', replicas: 6 }])

    const overCap = run('kubectl scale deployment web-app --replicas=12', {
      bridge: createMockBridge({
        nodes: [{ id: 'node-1', name: 'node-1', capacity: 4, ready: true, zone: 'ap-south-1a' }],
      }).bridge,
    })
    assert.equal(overCap.exitCode, 0)
    assert.match(outputText(overCap), /exceed cluster capacity/i)

    assert.equal(run('kubectl scale deployment web-app --replicas=13', { bridge }).exitCode, 1)
    assert.equal(run('kubectl scale deployment web-app --replicas=-1', { bridge }).exitCode, 1)
    assert.equal(run('kubectl scale deployment web-app --replicas=abc', { bridge }).exitCode, 1)

    const rolling = createMockBridge({ rolloutStatus: 'rolling', targetVersion: 'v2' })
    const blocked = run('kubectl scale deployment web-app --replicas=4', { bridge: rolling.bridge })
    assert.equal(blocked.exitCode, 1)
    assert.equal(rolling.dispatched.length, 0)
    assert.match(outputText(blocked), /rollout is 'rolling'/)
  })

  it('handles rollout status, history, undo, pause, resume, and delete pod', () => {
    const idle = createMockBridge()
    assert.match(outputText(run('kubectl rollout status deployment/web-app', { bridge: idle.bridge })), /successfully rolled out/)
    assert.match(outputText(run('kubectl rollout history deployment/web-app', { bridge: idle.bridge })), /Initial deployment/)
    assert.equal(run('kubectl rollout undo deployment/web-app', { bridge: idle.bridge }).exitCode, 1)
    assert.equal(run('kubectl rollout pause deployment/web-app', { bridge: idle.bridge }).exitCode, 1)
    assert.equal(run('kubectl rollout resume deployment/web-app', { bridge: idle.bridge }).exitCode, 1)

    const rolling = createMockBridge({
      rolloutStatus: 'rolling',
      targetVersion: 'v2',
      previousVersion: 'v1',
    })
    assert.match(outputText(run('kubectl rollout status deployment/web-app', { bridge: rolling.bridge })), /Waiting for deployment/)
    assert.equal(run('kubectl rollout pause deployment/web-app', { bridge: rolling.bridge }).exitCode, 0)
    assert.deepEqual(rolling.dispatched, [{ type: 'PAUSE_ROLLOUT' }])

    const paused = createMockBridge({ rolloutStatus: 'paused', targetVersion: 'v2', previousVersion: 'v1' })
    assert.equal(run('kubectl rollout resume deployment/web-app', { bridge: paused.bridge }).exitCode, 0)
    assert.deepEqual(paused.dispatched, [{ type: 'RESUME_ROLLOUT' }])

    const stalled = createMockBridge({ rolloutStatus: 'stalled', targetVersion: 'v2', previousVersion: 'v1' })
    assert.equal(run('kubectl rollout status deployment/web-app', { bridge: stalled.bridge }).exitCode, 1)
    assert.equal(run('kubectl rollout undo deployment/web-app', { bridge: stalled.bridge }).exitCode, 0)
    assert.deepEqual(stalled.dispatched, [{ type: 'ROLLBACK' }])

    const del = createMockBridge()
    const delRes = run('kubectl delete pod web-app-v1-bbb2', { bridge: del.bridge })
    assert.equal(delRes.exitCode, 0)
    assert.deepEqual(del.dispatched, [{ type: 'DELETE_POD', podIdOrName: 'web-app-v1-bbb2' }])
    assert.equal(run('kubectl delete pod nope', { bridge: del.bridge }).exitCode, 1)
    assert.equal(run('kubectl delete deployment web-app', { bridge: del.bridge }).exitCode, 1)
  })

  it('rejects unknown namespaces, resources, formats, and unsupported subcommands', () => {
    const { bridge } = createMockBridge()
    assert.equal(run('kubectl get pods -n kube-system', { bridge }).exitCode, 1)
    assert.equal(run('kubectl get ingress', { bridge }).exitCode, 1)
    assert.equal(run('kubectl get pods -o json', { bridge }).exitCode, 1)
    assert.equal(run('kubectl exec -it web-app-v1-aaa1 -- sh', { bridge }).exitCode, 1)
    const help = run('kubectl --help', { bridge })
    assert.equal(help.exitCode, 0)
    assert.match(outputText(help), /kubectl logs/)
    assert.match(outputText(help), /kubectl top pods\|nodes/)
  })

  it('supports extended open targets and aliases in Wave 2', () => {
    const cases: Array<[string, string]> = [
      ['pipeline', 'pipeline'],
      ['cicd', 'pipeline'],
      ['monitoring', 'monitoring'],
      ['metrics', 'monitoring'],
      ['architecture', 'architecture'],
      ['cost', 'cost'],
      ['aws-cost', 'cost'],
      ['challenges', 'challenges'],
      ['technology', 'technology'],
      ['tech', 'technology'],
    ]
    for (const [cmdArg, expectedTarget] of cases) {
      const res = run(`open ${cmdArg}`)
      assert.equal(res.exitCode, 0, `open ${cmdArg} failed`)
      assert.deepEqual(res.effects, [{ type: 'navigate', target: expectedTarget }])
    }

    const helpOpen = run('help open')
    assert.equal(helpOpen.exitCode, 0)
    assert.match(outputText(helpOpen), /pipeline\|monitoring\|architecture\|cost\|challenges\|technology/)

    const registry = createCommandRegistry()
    const vfs = new VirtualFilesystem()
    const { bridge } = createMockBridge()
    const ctx = { cwd: VIRTUAL_HOME, vfs, bridge, history: [] }
    assert.deepEqual(getAutocompleteSuggestions('open mon', registry, ctx).matches, ['monitoring'])
    assert.deepEqual(getAutocompleteSuggestions('open aws-', registry, ctx).matches, ['aws-cost'])
  })

  it('supports deterministic kubectl logs with exact/prefix matching and --tail', () => {
    const { bridge } = createMockBridge({
      pods: [
        {
          id: 'pod-1',
          name: 'web-app-v1-aaa1',
          version: 'v1',
          replicaSetId: 'rs-1',
          nodeId: 'node-1',
          phase: 'Running',
          ready: true,
          readinessFailed: false,
          ageTicks: 12,
          restarts: 0,
          phaseTicks: 10,
        },
        {
          id: 'pod-2',
          name: 'web-app-v2-bbb2',
          version: 'v2',
          replicaSetId: 'rs-2',
          nodeId: 'node-2',
          phase: 'Running',
          ready: false,
          readinessFailed: true,
          ageTicks: 6,
          restarts: 2,
          phaseTicks: 4,
        },
        {
          id: 'pod-3',
          name: 'web-app-v1-ccc3',
          version: 'v1',
          replicaSetId: 'rs-1',
          nodeId: null,
          phase: 'Pending',
          ready: false,
          readinessFailed: false,
          ageTicks: 2,
          restarts: 0,
          phaseTicks: 2,
        },
      ],
    })

    const fullLogs = run('kubectl logs web-app-v1-aaa1', { bridge })
    assert.equal(fullLogs.exitCode, 0)
    assert.match(outputText(fullLogs), /GET \/health -> 200 OK/)
    assert.match(outputText(fullLogs), /Scheduled/)

    // Unambiguous prefix match
    const prefixLogs = run('kubectl logs web-app-v2-b', { bridge })
    assert.equal(prefixLogs.exitCode, 0)
    assert.match(outputText(prefixLogs), /503 \(simulated failure\)/)
    assert.match(outputText(prefixLogs), /restarted 2 time/)

    // Ambiguous prefix match
    const ambiguous = run('kubectl logs web-app-v1', { bridge })
    assert.equal(ambiguous.exitCode, 1)
    assert.match(outputText(ambiguous), /ambiguous/i)

    // --tail=2 and --tail 2
    const tailedEq = run('kubectl logs web-app-v1-aaa1 --tail=2', { bridge })
    assert.equal(tailedEq.exitCode, 0)
    assert.equal(tailedEq.lines.length, 2)

    const tailedSpace = run('kubectl logs web-app-v1-aaa1 --tail 2', { bridge })
    assert.equal(tailedSpace.exitCode, 0)
    assert.equal(tailedSpace.lines.length, 2)
    assert.deepEqual(tailedEq.lines, tailedSpace.lines)

    // Pending pod without node assignment
    const pendingLogs = run('kubectl logs web-app-v1-ccc3', { bridge })
    assert.equal(pendingLogs.exitCode, 0)
    assert.match(outputText(pendingLogs), /Waiting for node capacity/)

    // Missing / invalid args
    assert.equal(run('kubectl logs', { bridge }).exitCode, 1)
    assert.equal(run('kubectl logs does-not-exist', { bridge }).exitCode, 1)
    assert.equal(run('kubectl logs web-app-v1-aaa1 --tail=0', { bridge }).exitCode, 1)
    assert.equal(run('kubectl logs web-app-v1-aaa1 --tail=abc', { bridge }).exitCode, 1)

    const registry = createCommandRegistry()
    const vfs = new VirtualFilesystem()
    const ctx = { cwd: VIRTUAL_HOME, vfs, bridge, history: [] }
    assert.deepEqual(getAutocompleteSuggestions('kubectl logs web-app-v2', registry, ctx).matches, [
      'web-app-v2-bbb2',
    ])
    assert.deepEqual(getAutocompleteSuggestions('kubectl logs web-app-v1-aaa1 --t', registry, ctx).matches, [
      '--tail=5',
      '--tail=10',
      '--tail=20',
    ])
  })

  it('supports deterministic kubectl top pods and kubectl top nodes', () => {
    const small = createMockBridge({
      nodes: [
        { id: 'node-1', name: 'node-1', capacity: 4, ready: true, zone: 'ap-south-1a' },
        { id: 'node-2', name: 'node-2', capacity: 4, ready: false, zone: 'ap-south-1b' },
      ],
    })
    const topPodsA = run('kubectl top pods', { bridge: small.bridge })
    const topPodsB = run('kubectl top pods', { bridge: small.bridge })
    assert.equal(topPodsA.exitCode, 0)
    assert.deepEqual(topPodsA.lines, topPodsB.lines)
    assert.match(outputText(topPodsA), /Simulated educational resource metrics/i)
    assert.match(outputText(topPodsA), /web-app-v1-aaa1/)
    assert.match(outputText(topPodsA), /0m\s+0Mi\s+Pending/)

    const topNodesSmall = run('kubectl top nodes', { bridge: small.bridge })
    assert.equal(topNodesSmall.exitCode, 0)
    assert.match(outputText(topNodesSmall), /node-1/)
    assert.match(outputText(topNodesSmall), /node-2\s+0m\s+0%\s+0Mi\s+0%/)

    const scaled = createMockBridge({
      nodes: [
        { id: 'node-1', name: 'node-1', capacity: 4, ready: true, zone: 'ap-south-1a' },
      ],
      pods: [
        ...small.bridge.state.pods,
        {
          id: 'pod-4',
          name: 'web-app-v1-ddd4',
          version: 'v1',
          replicaSetId: 'rs-1',
          nodeId: 'node-1',
          phase: 'Running',
          ready: true,
          readinessFailed: false,
          ageTicks: 8,
          restarts: 0,
          phaseTicks: 6,
        },
      ],
    })
    const topNodesScaled = run('kubectl top nodes', { bridge: scaled.bridge })
    const extractCpu = (txt: string) => {
      const m = txt.match(/node-1\s+(\d+)m/)
      return m ? Number.parseInt(m[1], 10) : -1
    }
    assert.ok(extractCpu(outputText(topNodesScaled)) > extractCpu(outputText(topNodesSmall)))

    const empty = createMockBridge({ pods: [] })
    assert.match(outputText(run('kubectl top pods', { bridge: empty.bridge })), /No pods running/i)
    assert.equal(run('kubectl top', { bridge: small.bridge }).exitCode, 1)
    assert.equal(run('kubectl top services', { bridge: small.bridge }).exitCode, 1)

    const registry = createCommandRegistry()
    const vfs = new VirtualFilesystem()
    const ctx = { cwd: VIRTUAL_HOME, vfs, bridge: small.bridge, history: [] }
    assert.deepEqual(getAutocompleteSuggestions('kubectl top ', registry, ctx).matches, ['pods', 'nodes'])
  })
})
