/** The Structurizr workspace as it is read: the model, the views and the styles. */
import type { Statement } from '../../core/scanner'

export type Kind =
  | 'person'
  | 'softwaresystem'
  | 'container'
  | 'component'
  | 'customelement'
  | 'deploymentnode'
  | 'infrastructurenode'
  | 'softwaresysteminstance'
  | 'containerinstance'

export const STATIC_KINDS: readonly Kind[] = ['person', 'softwaresystem', 'container', 'component', 'customelement']

/** The tags every element of a kind has; styles can use them. */
export const KIND_TAG: Record<Kind, string> = {
  person: 'Person',
  softwaresystem: 'Software System',
  container: 'Container',
  component: 'Component',
  customelement: 'Element',
  deploymentnode: 'Deployment Node',
  infrastructurenode: 'Infrastructure Node',
  softwaresysteminstance: 'Software System Instance',
  containerinstance: 'Container Instance',
}

/** The names of the kinds in expressions (`element.type==Container`). */
export const KIND_TYPE: Record<Kind, string> = {
  person: 'Person',
  softwaresystem: 'SoftwareSystem',
  container: 'Container',
  component: 'Component',
  customelement: 'CustomElement',
  deploymentnode: 'DeploymentNode',
  infrastructurenode: 'InfrastructureNode',
  softwaresysteminstance: 'SoftwareSystemInstance',
  containerinstance: 'ContainerInstance',
}

/** Joins the names of nested groups in `El.group`, as Structurizr's default group separator does. */
export const GROUP_SEPARATOR = '/'

export interface El {
  /** What it is called in the diagram's data: the identifier, made safe. */
  id: string
  /** What the source calls it (`parent.child` under `!identifiers hierarchical`); empty when it has no identifier. */
  key: string
  kind: Kind
  name: string
  description?: string
  technology?: string
  /** The tags it was given, without the ones every element of its kind has. */
  tags: string[]
  /** The software system of a container, the container of a component, the node of a deployment node, an instance or an infrastructure node. */
  parent?: El
  group?: string
  properties: Map<string, string>
  /** Deployment elements: the environment's name. */
  env?: string
  /** An instance: what it is an instance of (set once the model is read). */
  instanceOf?: El
  instanceRef?: string
  /** Deployment groups of an instance. */
  groups: string[]
  /** `instances` of a deployment node. */
  instances?: string
  s: Statement
}

export interface Rel {
  from: El
  to: El
  description?: string
  technology?: string
  tags: string[]
  /** Made from a relationship between elements inside these two. */
  implied?: boolean
  s: Statement
}

export interface StyleRule {
  tag: string
  shape?: string
  background?: string
  color?: string
  stroke?: string
  s: Statement
}

export type ViewKind = 'systemlandscape' | 'systemcontext' | 'container' | 'component' | 'deployment' | 'dynamic' | 'filtered' | 'custom'

export interface Step {
  index: string
  from: string
  to: string
  description?: string
  technology?: string
  s: Statement
}

export interface ViewRule {
  op: 'include' | 'exclude'
  expressions: string[]
  s: Statement
}

export interface ViewDef {
  kind: ViewKind
  key: string
  /** Written with `title`. */
  title?: string
  description?: string
  /** An identifier, or `*`. */
  scope?: string
  /** Deployment views: the environment. */
  env?: string
  /** Filtered views: the key of the view they filter. */
  base?: string
  mode?: 'include' | 'exclude'
  tags?: string[]
  rules: ViewRule[]
  steps: Step[]
  direction?: 'tb' | 'bt' | 'lr' | 'rl'
  s: Statement
}

export interface Workspace {
  name?: string
  elements: El[]
  byKey: Map<string, El>
  relationships: Rel[]
  /** The environments' identifiers (`live = deploymentEnvironment "Live"`) and their names. */
  environments: Map<string, string>
  views: ViewDef[]
  elementStyles: StyleRule[]
  relationshipStyles: StyleRule[]
}

export function isDeployment(e: El): boolean {
  return !STATIC_KINDS.includes(e.kind)
}

/** The tags an element has, those of its kind first. */
export function tagsOf(e: El): string[] {
  const out = ['Element', KIND_TAG[e.kind]]
  if (e.instanceOf) {
    if (e.kind === 'containerinstance') out.push('Container')
    else if (e.kind === 'softwaresysteminstance') out.push('Software System')
    out.push(...e.instanceOf.tags)
  }
  out.push(...e.tags)
  // Instances list their own kind tag after the tags of what they instantiate.
  return [...new Set(out)]
}

/** An element and everything above it. */
export function selfAndAncestors(e: El): El[] {
  const out: El[] = []
  for (let x: El | undefined = e; x; x = x.parent) out.push(x)
  return out
}

const impliedCache = new WeakMap<Workspace, Rel[]>()

/**
 * The relationships of the model: the ones written and the ones they imply
 * between the elements above their ends. Like Structurizr's default, a
 * relationship is implied only where its source has none to that
 * destination yet, so what is written first wins.
 */
export function modelRelationships(ws: Workspace): Rel[] {
  const cached = impliedCache.get(ws)
  if (cached) return cached
  const out: Rel[] = []
  const has = (a: El, b: El): boolean => out.some((r) => r.from === a && r.to === b)
  for (const r of ws.relationships) {
    out.push(r)
    if (isDeployment(r.from) || isDeployment(r.to)) continue
    for (const a of selfAndAncestors(r.from)) {
      for (const b of selfAndAncestors(r.to)) {
        if ((a === r.from && b === r.to) || within(a, b) || within(b, a) || has(a, b)) continue
        out.push({ ...r, from: a, to: b, implied: true })
      }
    }
  }
  impliedCache.set(ws, out)
  return out
}

/** Whether `x` is `of` or inside it. */
export function within(x: El, of: El): boolean {
  for (let e: El | undefined = x; e; e = e.parent) if (e === of) return true
  return false
}
