/**
 * A view of the workspace, drawn as a C4 diagram: which elements it shows
 * (`include` and `exclude` with their expressions), the relationships between
 * them, the boundaries around containers and components, dynamic steps,
 * deployment nodes with their instances, and the styles of the tags.
 */
import { DiagramError } from '../../core/errors'
import type { Statement } from '../../core/scanner'
import { parseStyle } from '../../core/style'
import type { C4Boundary, C4Diagram, C4Element, C4Kind, C4Relation, ElementLevel, ElementShape, ElementStyle } from '../../diagrams/c4/parser'
import {
  GROUP_SEPARATOR,
  isDeployment,
  KIND_TYPE,
  modelRelationships,
  selfAndAncestors,
  STATIC_KINDS,
  tagsOf,
  within,
  type El,
  type Kind,
  type Rel,
  type ViewDef,
  type Workspace,
} from './model'

export interface ViewInfo {
  key: string
  kind: ViewDef['kind']
  /** What the view is called: its `title`, or what it is about. */
  title: string
  description?: string
}

const err = (message: string, s: Statement, hint?: string): DiagramError => new DiagramError(message, s.line, s.column, hint)

function scopeOf(ws: Workspace, view: ViewDef): El | undefined {
  if (!view.scope || view.scope === '*') return undefined
  const e = ws.byKey.get(view.scope)
  if (!e) throw err(`"${view.scope}" is not an element`, view.s)
  return e
}

function generatedTitle(ws: Workspace, view: ViewDef): string {
  const scope = view.scope && view.scope !== '*' ? ws.byKey.get(view.scope)?.name : undefined
  switch (view.kind) {
    case 'systemlandscape':
      return 'System landscape'
    case 'systemcontext':
      return `System context: ${scope ?? ''}`.trim()
    case 'container':
      return `Containers: ${scope ?? 'all'}`
    case 'component':
      return `Components: ${scope ?? 'all'}`
    case 'dynamic':
      return `Dynamic: ${scope ?? 'all'}`
    case 'deployment':
      return `Deployment: ${scope ?? 'all'} (${view.env})`
    case 'filtered': {
      const base = ws.views.find((v) => v.key === view.base)
      return `${base ? (base.title ?? generatedTitle(ws, base)) : view.base}, filtered`
    }
    default:
      return view.key
  }
}

export function viewInfos(ws: Workspace): ViewInfo[] {
  return ws.views.map((v) => ({ key: v.key, kind: v.kind, title: v.title ?? generatedTitle(ws, v), description: v.description }))
}

/** The view asked for by its key or its title; the first one without a name. */
function choose(ws: Workspace, name: string | undefined): ViewDef | undefined {
  if (name === undefined || name === '') return ws.views[0]
  const lower = name.toLowerCase()
  const found =
    ws.views.find((v) => v.key === name) ??
    ws.views.find((v) => (v.title ?? generatedTitle(ws, v)) === name) ??
    ws.views.find((v) => v.key.toLowerCase() === lower || (v.title ?? generatedTitle(ws, v)).toLowerCase() === lower)
  if (!found) {
    throw new DiagramError(`There is no view "${name}"`, 0, 0, ws.views.length > 0 ? `The views: ${ws.views.map((v) => v.key).join(', ')}.` : 'The workspace has no views.')
  }
  return found
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function colour(value: string | undefined): string | undefined {
  return value === undefined ? undefined : parseStyle(`fill:${value}`).shape.fill
}

const SHAPES: Record<string, ElementShape> = { cylinder: 'db', pipe: 'queue', person: 'person', robot: 'person' }

function elementLook(ws: Workspace, e: El): { style?: ElementStyle; shape?: ElementShape } {
  let fill: string | undefined
  let stroke: string | undefined
  let text: string | undefined
  let shape: string | undefined
  for (const tag of tagsOf(e)) {
    for (const r of ws.elementStyles) {
      if (r.tag !== tag) continue
      fill = r.background ?? fill
      stroke = r.stroke ?? stroke
      text = r.color ?? text
      shape = r.shape ?? shape
    }
  }
  const style: ElementStyle = { fill: colour(fill), stroke: colour(stroke), text: colour(text) }
  const out: ReturnType<typeof elementLook> = {}
  if (style.fill || style.stroke || style.text) out.style = Object.fromEntries(Object.entries(style).filter(([, v]) => v)) as ElementStyle
  if (shape) out.shape = SHAPES[shape] ?? 'box'
  return out
}

function relationLook(ws: Workspace, tags: string[]): C4Relation['style'] {
  let line: string | undefined
  for (const tag of tags) for (const r of ws.relationshipStyles) if (r.tag === tag) line = r.color ?? line
  const c = colour(line)
  return c ? { line: c, text: c } : undefined
}

// ---------------------------------------------------------------------------
// Expressions of `include` and `exclude`
// ---------------------------------------------------------------------------

interface RelPattern {
  from?: El
  to?: El
  tag?: string
}

interface Hit {
  els: El[]
  /** Named by its identifier: it has to be allowed in the view. */
  explicit: boolean
  rel?: RelPattern
}

const effectiveTags = (r: Rel): string[] => (r.implied ? [] : ['Relationship', ...r.tags])

const isStaticRel = (r: Rel): boolean => !isDeployment(r.from) && !isDeployment(r.to)

function connected(ws: Workspace, a: El, b: El, direction?: 'out' | 'in'): boolean {
  return modelRelationships(ws).some((r) => {
    if (!isStaticRel(r)) return false
    const out = r.from === a && r.to === b
    const back = r.from === b && r.to === a
    return direction === 'out' ? out : direction === 'in' ? back : out || back
  })
}

function matchElement(e: El, field: string, key: string | undefined, op: string, value: string): boolean {
  let eq: boolean
  switch (field) {
    case 'tag': {
      const has = split(value).every((t) => tagsOf(e).includes(t))
      return op === '==' ? has : !has
    }
    case 'type':
      eq = KIND_TYPE[e.kind].toLowerCase() === value.toLowerCase()
      break
    case 'parent':
      eq = !!e.parent && (e.parent.key === value || e.parent.id === value)
      break
    case 'technology':
      eq = e.technology === value
      break
    case 'group':
      eq = e.group === value
      break
    case 'properties':
      eq = key !== undefined && e.properties.get(key) === value
      break
    default:
      throw new DiagramError(`"element.${field}" is not an expression`, 0, 0, 'element.tag, element.type, element.parent, element.technology, element.group or element.properties[name].')
  }
  return op === '==' ? eq : !eq
}

const split = (v: string): string[] => v.split(',').map((x) => x.trim()).filter(Boolean)

function evaluate(ws: Workspace, expr: string, pool: El[], star: () => El[], s: Statement): Hit {
  const find = (id: string): El => {
    const e = ws.byKey.get(id)
    if (!e) throw err(`"${id}" is not an element`, s)
    return e
  }
  if (expr === '*') return { els: star(), explicit: false }
  let m = /^element\.(\w+)(?:\[(.+)\])?\s*(==|!=)\s*(.*)$/.exec(expr)
  if (m) return { els: pool.filter((e) => matchElement(e, m![1]!, m![2], m![3]!, m![4]!.trim())), explicit: false }
  m = /^relationship\.tag\s*==\s*(.*)$/.exec(expr)
  if (m) return { els: [], explicit: false, rel: { tag: m[1]!.trim() } }
  m = /^(.+?)\s*->\s*(.+)$/.exec(expr)
  if (m) {
    const side = (x: string): El | undefined => (x === '*' ? undefined : find(x))
    const rel: RelPattern = { from: side(m[1]!), to: side(m[2]!) }
    return { els: [rel.from, rel.to].filter((x): x is El => !!x), explicit: true, rel }
  }
  m = /^(->)?([\w.-]+)(->)?$/.exec(expr)
  if (m && (m[1] || m[3])) {
    const x = find(m[2]!)
    const els = pool.filter((e) => e === x || (m![1] && connected(ws, e, x, 'out')) || (m![3] && connected(ws, e, x, 'in')))
    return { els, explicit: false }
  }
  if (/^[\w.-]+$/.test(expr)) return { els: [find(expr)], explicit: true }
  throw err(`"${expr}" is not an expression of a view`, s, 'An identifier, *, element.tag==Tag, ->id->, a -> b.')
}

// ---------------------------------------------------------------------------
// What a static view shows
// ---------------------------------------------------------------------------

interface LRel {
  from: El
  to: El
  description?: string
  technology?: string
  /** The tags it has: a written relationship also has "Relationship"; an implied one has none. */
  tags: string[]
  index?: string
  s: Statement
}

interface Resolved {
  kind: C4Kind
  els: El[]
  rels: LRel[]
  /** Without boundaries around containers and components. */
  flat?: boolean
}

const ALLOWED: Record<string, Kind[]> = {
  systemlandscape: ['person', 'softwaresystem'],
  systemcontext: ['person', 'softwaresystem'],
  container: ['person', 'softwaresystem', 'container'],
  component: ['person', 'softwaresystem', 'container', 'component'],
  custom: ['customelement'],
  dynamic: [...STATIC_KINDS],
}

const KINDS_OF: Record<string, C4Kind> = {
  systemlandscape: 'C4Context',
  systemcontext: 'C4Context',
  container: 'C4Container',
  component: 'C4Component',
  custom: 'C4Container',
  dynamic: 'C4Dynamic',
  deployment: 'C4Deployment',
}

function defaults(ws: Workspace, view: ViewDef, scope: El | undefined, pool: El[]): El[] {
  const peopleAndSystems = pool.filter((e) => e.kind === 'person' || e.kind === 'softwaresystem')
  const connectedTo = (candidates: El[], targets: El[]): El[] => candidates.filter((c) => targets.some((t) => connected(ws, c, t)))
  switch (view.kind) {
    case 'systemlandscape':
      return peopleAndSystems
    case 'systemcontext':
      return scope ? [scope, ...connectedTo(peopleAndSystems.filter((e) => e !== scope), [scope])] : peopleAndSystems
    case 'container': {
      const inside = scope ? pool.filter((e) => e.kind === 'container' && e.parent === scope) : pool.filter((e) => e.kind === 'container')
      const around = connectedTo(peopleAndSystems.filter((e) => e !== scope), inside)
      // Without a scope every person is shown, and so is a system that has no containers of its own.
      return scope ? [...inside, ...around] : [...peopleAndSystems.filter((e) => e.kind === 'person' || !ws.elements.some((c) => c.kind === 'container' && c.parent === e)), ...inside]
    }
    case 'component': {
      const inside = scope ? pool.filter((e) => e.kind === 'component' && e.parent === scope) : pool.filter((e) => e.kind === 'component')
      const outside = pool.filter((e) => (e.kind === 'person' || e.kind === 'softwaresystem' || e.kind === 'container') && !(scope && selfAndAncestors(scope).includes(e)))
      return [...inside, ...connectedTo(outside, inside)]
    }
    default:
      return pool
  }
}

/** The elements and the relationships a rule set leaves. */
function applyRules(ws: Workspace, view: ViewDef, pool: El[], star: () => El[], check: (e: El, s: Statement) => void, expand?: (e: El) => El[]): { set: Set<El>; excluded: RelPattern[] } {
  const set = new Set<El>()
  const excluded: RelPattern[] = []
  const rules = view.rules.length > 0 ? view.rules : [{ op: 'include' as const, expressions: ['*'], s: view.s }]
  for (const rule of rules) {
    for (const expr of rule.expressions) {
      const hit = evaluate(ws, expr, pool, star, rule.s)
      if (rule.op === 'include') {
        for (const e of hit.els) {
          if (hit.explicit) check(e, rule.s)
          for (const x of hit.explicit && expand ? expand(e) : [e]) if (pool.includes(x)) set.add(x)
        }
      } else {
        if (hit.rel) excluded.push(hit.rel)
        else for (const e of hit.els) for (const x of hit.explicit && expand ? expand(e) : [e]) set.delete(x)
      }
    }
  }
  return { set, excluded }
}

function excludedRel(excluded: RelPattern[], from: El, to: El, tags: string[]): boolean {
  return excluded.some((p) => (p.tag !== undefined ? tags.includes(p.tag) : (!p.from || p.from === from) && (!p.to || p.to === to)))
}

/** The relationships of the model between what is shown. */
function between(ws: Workspace, shown: Set<El>, excluded: RelPattern[]): LRel[] {
  const out: LRel[] = []
  const seen = new Set<string>()
  for (const r of modelRelationships(ws)) {
    if (!isStaticRel(r) || !shown.has(r.from) || !shown.has(r.to)) continue
    const tags = effectiveTags(r)
    if (excludedRel(excluded, r.from, r.to, tags)) continue
    const key = `${r.from.id}→${r.to.id}→${r.description ?? ''}→${r.technology ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ from: r.from, to: r.to, description: r.description, technology: r.technology, tags, s: r.s })
  }
  return out
}

function resolveStatic(ws: Workspace, view: ViewDef): Resolved {
  const scope = scopeOf(ws, view)
  const allowed = ALLOWED[view.kind]!
  const pool = ws.elements.filter((e) => allowed.includes(e.kind))
  const check = (e: El, s: Statement): void => {
    if (!allowed.includes(e.kind)) throw err(`${e.name} (a ${e.kind}) cannot be added to a ${view.kind} view`, s)
    if (e === scope) throw err(`${e.name} is what the view is about; it is not added to the view`, s)
  }
  const { set, excluded } = applyRules(ws, view, pool, () => defaults(ws, view, scope, pool), check)
  const els = ws.elements.filter((e) => set.has(e))
  return { kind: KINDS_OF[view.kind]!, els, rels: between(ws, set, excluded), flat: view.kind === 'custom' }
}

function resolveDynamic(ws: Workspace, view: ViewDef): Resolved {
  const scope = scopeOf(ws, view)
  const set = new Set<El>()
  const rels: LRel[] = []
  const find = (id: string, s: Statement): El => {
    const e = ws.byKey.get(id)
    if (!e || isDeployment(e)) throw err(`"${id}" is not an element`, s)
    if (scope && e === scope) throw err(`${e.name} is what the view is about; it takes no part in a step`, s)
    return e
  }
  for (const step of view.steps) {
    const from = find(step.from, step.s)
    const to = find(step.to, step.s)
    set.add(from)
    set.add(to)
    // A step without words says what the relationship it follows says.
    const model = modelRelationships(ws).find((r) => r.from === from && r.to === to)
    rels.push({ from, to, description: step.description ?? model?.description, technology: step.technology ?? model?.technology, tags: model ? effectiveTags(model) : [], index: step.index, s: step.s })
  }
  return { kind: 'C4Dynamic', els: ws.elements.filter((e) => set.has(e)), rels }
}

function resolveFiltered(ws: Workspace, view: ViewDef, depth: number): Resolved {
  const base = ws.views.find((v) => v.key === view.base)
  if (!base) throw err(`There is no view "${view.base}" to filter`, view.s, `The views: ${ws.views.map((v) => v.key).join(', ')}.`)
  if (depth > 5 || base.kind === 'deployment' || base.kind === 'dynamic') throw err(`A filtered view takes a static view as its base, not "${base.key}"`, view.s)
  const inner = base.kind === 'filtered' ? resolveFiltered(ws, base, depth + 1) : resolveStatic(ws, base)
  const wanted = view.tags ?? []
  const keep = (tags: string[]): boolean => (view.mode === 'include' ? wanted.some((t) => tags.includes(t)) : !wanted.some((t) => tags.includes(t)))
  const els = inner.els.filter((e) => keep(tagsOf(e)))
  const shown = new Set(els)
  const rels = inner.rels.filter((r) => shown.has(r.from) && shown.has(r.to) && keep(r.tags))
  return { ...inner, els, rels }
}

// ---------------------------------------------------------------------------
// Deployment
// ---------------------------------------------------------------------------

interface DeploymentResolved {
  nodes: El[]
  leaves: El[]
  rels: LRel[]
}

function resolveDeployment(ws: Workspace, view: ViewDef): DeploymentResolved {
  const scope = scopeOf(ws, view)
  const env = ws.elements.filter((e) => isDeployment(e) && e.env === view.env)
  if (env.length === 0) {
    const names = [...new Set(ws.elements.filter((e) => e.env).map((e) => e.env!))]
    throw err(`There is no deployment environment "${view.env}"`, view.s, names.length > 0 ? `The environments: ${names.join(', ')}.` : 'The model has none.')
  }
  const isLeaf = (e: El): boolean => e.kind !== 'deploymentnode'
  const star = (): El[] => {
    const containersOf = (e: El): boolean => !scope || (e.instanceOf?.parent === scope)
    const leaves = env.filter((e) => {
      if (e.kind === 'infrastructurenode') return true
      if (e.kind === 'containerinstance') return containersOf(e)
      if (!scope) return true
      return e.instanceOf === scope || ws.elements.some((c) => c.kind === 'container' && c.parent === scope && connected(ws, e.instanceOf!, c))
    })
    return leaves
  }
  const check = (e: El, s: Statement): void => {
    if (isDeployment(e) && e.env !== view.env) throw err(`${e.name} is not in the deployment environment "${view.env}"`, s)
  }
  // A container or a software system stands for its instances.
  const expand = (e: El): El[] => (isDeployment(e) ? [e] : env.filter((x) => x.instanceOf && within(x.instanceOf, e)))
  const { set, excluded } = applyRules(ws, view, env, star, check, expand)
  // A node brings what is inside it.
  for (const e of [...set]) if (e.kind === 'deploymentnode') for (const x of env) if (isLeaf(x) && within(x, e)) set.add(x)
  const leaves = env.filter((e) => isLeaf(e) && set.has(e))
  const nodeSet = new Set<El>()
  for (const l of leaves) for (let p = l.parent; p; p = p.parent) nodeSet.add(p)
  for (const e of set) if (e.kind === 'deploymentnode') for (let p: El | undefined = e; p; p = p.parent) nodeSet.add(p)
  const nodes = env.filter((e) => nodeSet.has(e))

  const rels: LRel[] = []
  const seen = new Set<string>()
  const add = (from: El, to: El, r: Rel): void => {
    const tags = effectiveTags(r)
    if (excludedRel(excluded, from, to, tags)) return
    const key = `${from.id}→${to.id}→${r.description ?? ''}→${r.technology ?? ''}`
    if (seen.has(key)) return
    seen.add(key)
    rels.push({ from, to, description: r.description, technology: r.technology, tags, s: r.s })
  }
  const groupsOf = (e: El): string[] => (e.groups.length > 0 ? e.groups : ['Default'])
  for (const r of modelRelationships(ws)) {
    if (isStaticRel(r)) {
      // A relationship of the model is between the instances of its ends, within a deployment group.
      for (const a of leaves) {
        if (a.instanceOf !== r.from) continue
        for (const b of leaves) {
          if (b.instanceOf !== r.to || !groupsOf(a).some((g) => groupsOf(b).includes(g))) continue
          add(a, b, r)
        }
      }
    } else if (leaves.includes(r.from) && leaves.includes(r.to)) add(r.from, r.to, r)
  }
  return { nodes, leaves, rels }
}

// ---------------------------------------------------------------------------
// The diagram
// ---------------------------------------------------------------------------

const LEVEL: Record<Kind, ElementLevel> = {
  person: 'person',
  softwaresystem: 'system',
  container: 'container',
  component: 'component',
  customelement: 'container',
  deploymentnode: 'container',
  infrastructurenode: 'container',
  softwaresysteminstance: 'system',
  containerinstance: 'container',
}

function emptyDiagram(kind: C4Kind, view: ViewDef | undefined): C4Diagram {
  const direction = view?.direction === 'lr' || view?.direction === 'rl' ? 'LR' : 'TB'
  return {
    type: 'c4',
    kind,
    ...(view?.title ? { title: view.title } : {}),
    direction,
    elements: new Map(),
    boundaries: new Map(),
    children: new Map([['', []]]),
    relations: [],
    shapeInRow: 4,
    boundaryInRow: 2,
    accessibility: {},
  }
}

const LAYOUT = { lr: 'right', rl: 'left', tb: 'down', bt: 'up' } as const

function relation(ws: Workspace, r: LRel, view: ViewDef | undefined): C4Relation {
  const style = relationLook(ws, r.tags)
  return {
    from: r.from.id,
    to: r.to.id,
    label: r.description ?? '',
    techn: r.technology,
    arrows: 'end',
    hidden: false,
    ...(r.index ? { index: r.index } : {}),
    ...(style ? { style } : {}),
    line: r.s.line,
    column: r.s.column,
    // `autolayout` lays the view out along its relationships: each target after its source.
    ...(view?.direction ? { direction: LAYOUT[view.direction] } : {}),
  }
}

function element(ws: Workspace, e: El, parent: string): C4Element {
  const look = elementLook(ws, e)
  const tags = tagsOf(e).map((t) => t.toLowerCase())
  const external = tags.includes('external') || e.kind === 'infrastructurenode'
  const shape: ElementShape =
    look.shape ?? (e.kind === 'person' ? 'person' : tags.includes('database') ? 'db' : tags.includes('queue') ? 'queue' : 'box')
  return {
    id: e.id,
    level: LEVEL[e.kind],
    shape,
    external,
    label: e.name,
    techn: e.technology,
    description: e.description,
    parent: parent || undefined,
    ...(look.style ? { style: look.style } : {}),
  }
}

function buildStatic(ws: Workspace, resolved: Resolved, view: ViewDef | undefined): C4Diagram {
  const d = emptyDiagram(resolved.kind, view)
  const shown = new Set(resolved.els)
  const child = (scopeId: string, id: string): void => {
    if (!d.children.has(scopeId)) d.children.set(scopeId, [])
    d.children.get(scopeId)!.push(id)
  }
  // A container the view shows without its system is inside the system's boundary; a component, inside its container's.
  const systemBoundary = (sys: El): string => {
    if (!d.boundaries.has(sys.id)) {
      d.boundaries.set(sys.id, { id: sys.id, kind: 'system', label: sys.name, description: sys.description })
      child('', sys.id)
    }
    return sys.id
  }
  const containerBoundary = (c: El): string => {
    if (!d.boundaries.has(c.id)) {
      const outer = c.parent ? systemBoundary(c.parent) : ''
      const b: C4Boundary = { id: c.id, kind: 'container', label: c.name, description: c.description, parent: outer || undefined, type: c.technology ? `Container: ${c.technology}` : undefined }
      d.boundaries.set(c.id, b)
      child(outer, c.id)
    }
    return c.id
  }
  // A group is a frame of its own around its elements, inside the frame of the scope they are in; a nested group, inside its outer one.
  const groups = new Map<string, string>()
  const groupBoundary = (scopeId: string, path: string[]): string => {
    let outer = scopeId
    for (let i = 1; i <= path.length; i++) {
      const key = `${scopeId}\0${path.slice(0, i).join(GROUP_SEPARATOR)}`
      let id = groups.get(key)
      if (!id) {
        id = `group_${groups.size + 1}`
        groups.set(key, id)
        d.boundaries.set(id, { id, kind: 'boundary', label: path[i - 1]!, parent: outer || undefined })
        child(outer, id)
      }
      outer = id
    }
    return outer
  }
  for (const e of resolved.els) {
    let parent = ''
    if (!resolved.flat) {
      if (e.kind === 'container' && e.parent && !shown.has(e.parent)) parent = systemBoundary(e.parent)
      else if (e.kind === 'component' && e.parent && !shown.has(e.parent)) parent = containerBoundary(e.parent)
    }
    if (e.group) parent = groupBoundary(parent, e.group.split(GROUP_SEPARATOR))
    d.elements.set(e.id, element(ws, e, parent))
    child(parent, e.id)
  }
  for (const r of resolved.rels) d.relations.push(relation(ws, r, view))
  return d
}

function buildDeployment(ws: Workspace, r: DeploymentResolved, view: ViewDef): C4Diagram {
  const d = emptyDiagram('C4Deployment', view)
  const shownNodes = new Set(r.nodes)
  const child = (scopeId: string, id: string): void => {
    if (!d.children.has(scopeId)) d.children.set(scopeId, [])
    d.children.get(scopeId)!.push(id)
  }
  for (const n of r.nodes) {
    const parent = n.parent && shownNodes.has(n.parent) ? n.parent.id : ''
    const count = n.instances && n.instances !== '1' ? ` x${n.instances}` : ''
    d.boundaries.set(n.id, { id: n.id, kind: 'node', label: n.name + count, type: n.technology, description: n.description, parent: parent || undefined })
    child(parent, n.id)
  }
  for (const l of r.leaves) {
    const parent = l.parent && shownNodes.has(l.parent) ? l.parent.id : ''
    d.elements.set(l.id, element(ws, l, parent))
    child(parent, l.id)
  }
  for (const x of r.rels) d.relations.push(relation(ws, x, view))
  return d
}

/** Draws a view of the workspace: the one named, else the first; without views, the landscape of people and systems. */
export function drawView(ws: Workspace, name?: string): C4Diagram {
  if (ws.elements.length === 0) throw new DiagramError('The model has no elements', 0, 0, 'person "User"')
  const view = choose(ws, name)
  if (!view) {
    const landscape: ViewDef = { kind: 'systemlandscape', key: 'SystemLandscape-001', rules: [], steps: [], s: { text: '', line: 0, column: 0 } }
    return buildStatic(ws, resolveStatic(ws, landscape), undefined)
  }
  if (view.kind === 'deployment') return buildDeployment(ws, resolveDeployment(ws, view), view)
  const resolved = view.kind === 'dynamic' ? resolveDynamic(ws, view) : view.kind === 'filtered' ? resolveFiltered(ws, view, 0) : resolveStatic(ws, view)
  return buildStatic(ws, resolved, view)
}
