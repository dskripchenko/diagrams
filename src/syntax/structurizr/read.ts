/**
 * Reads Structurizr DSL into a `Workspace`. Statements are lines; a `{` at
 * the end of one opens a block. What cannot change a picture (`!docs`,
 * `!adrs`, `url`, `properties`, `perspectives`, themes, branding) is
 * accepted and dropped; what needs files, scripts or other workspaces
 * (`!include`, `!script`, `!plugin`, `extends`, `!ref`) is an error, so
 * a picture is never quietly different from what was written.
 */
import { DiagramError } from '../../core/errors'
import type { Statement } from '../../core/scanner'
import { parseStyle } from '../../core/style'
import { lines } from '../text'
import { GROUP_SEPARATOR, STATIC_KINDS, type El, type Kind, type StyleRule, type ViewDef, type ViewKind, type Workspace } from './model'

interface Tok {
  v: string
  quoted: boolean
  column: number
}

/** The words and quoted strings of a statement; `{` and `}` are words of their own. */
function tokenize(s: Statement, text = s.text, offset = 0): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < text.length) {
    const ch = text[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    const column = s.column + offset + i
    if (ch === '"') {
      let v = ''
      i++
      for (; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === '\\' && i + 1 < text.length) i++
        v += text[i]
      }
      if (i >= text.length) throw new DiagramError('A string is not closed', s.line, column)
      i++
      out.push({ v, quoted: true, column })
      continue
    }
    if (ch === '{' || ch === '}') {
      out.push({ v: ch, quoted: false, column })
      i++
      continue
    }
    let v = ''
    while (i < text.length && !/[\s"{}]/.test(text[i]!)) v += text[i++]
    out.push({ v, quoted: false, column })
  }
  return out
}

const split = (v: string | undefined): string[] => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : [])

const KINDS: Record<string, Kind> = {
  person: 'person',
  softwaresystem: 'softwaresystem',
  container: 'container',
  component: 'component',
  element: 'customelement',
  deploymentnode: 'deploymentnode',
  infrastructurenode: 'infrastructurenode',
  softwaresysteminstance: 'softwaresysteminstance',
  containerinstance: 'containerinstance',
}

interface Archetype {
  base: Kind
  tags: string[]
  description?: string
  technology?: string
}

interface Pending {
  fromRef: string
  toRef: string
  prefix: string
  description?: string
  technology?: string
  tags: string[]
  s: Statement
  /** What `this` is: the element the statement is inside. */
  self?: El
}

interface Scope {
  parent?: El
  group?: string
  /** Identifiers are `prefix + id` under `!identifiers hierarchical`. */
  prefix: string
  env?: string
  deployment?: boolean
}

const UNSUPPORTED = /^!(include|script|plugin|extend|ref|elements|relationships)\b/i
const IGNORED = /^!(docs|adrs|impliedrelationships|decisions)\b/i
const ASSIGN = /^([A-Za-z_][\w.-]*)\s*=\s*(?!=)(.*)$/

export function readWorkspace(source: string): Workspace {
  // Lines starting with `#` are comments (colours start with it too, so only whole lines); a
  // backslash at the end continues a line.
  const list: Statement[] = []
  for (const s of lines(source).filter((x) => !x.text.startsWith('#'))) {
    const last = list[list.length - 1]
    if (last && last.text.endsWith('\\')) last.text = `${last.text.slice(0, -1).trimEnd()} ${s.text}`
    else list.push({ ...s })
  }

  const ws: Workspace = { elements: [], byKey: new Map(), relationships: [], environments: new Map(), views: [], elementStyles: [], relationshipStyles: [] }
  const constants = new Map<string, string>()
  const archetypes = new Map<string, Archetype>()
  const pending: Pending[] = []
  const usedIds = new Set<string>()
  const counters: Record<string, number> = {}
  let hierarchical = false
  let anonymous = 0
  let at = 0

  const next = (): Statement | undefined => {
    const s = list[at++]
    if (s && constants.size > 0 && s.text.includes('${')) {
      return { ...s, text: s.text.replace(/\$\{(\w+)\}/g, (all, name: string) => constants.get(name) ?? all) }
    }
    return s
  }

  /**
   * The statements up to the matching `}`. The handler gets a statement
   * without its `{` and returns true when it has read the block itself;
   * a block nobody reads is skipped.
   */
  const block = (handle: (s: Statement, t: Tok[], opens: boolean) => boolean | void): void => {
    for (;;) {
      const s = next()
      if (!s) throw new DiagramError('A "{" is never closed', 0, 0, 'Close it with "}".')
      if (s.text === '}') return
      const t = tokenize(s)
      const opens = t.length > 0 && t[t.length - 1]!.v === '{' && !t[t.length - 1]!.quoted
      if (opens) t.pop()
      const stray = t.find((x) => !x.quoted && (x.v === '{' || x.v === '}'))
      if (stray) throw fail('Structurizr takes one statement per line', s, 'Put each statement inside { } on a line of its own.', stray.column)
      if (handle(s, t, opens) !== true && opens) block(() => false)
    }
  }

  const word = (t: Tok | undefined): string => (t && !t.quoted ? t.v.toLowerCase() : '')
  const fail = (message: string, s: Statement, hint?: string, column = s.column): DiagramError => new DiagramError(message, s.line, column, hint)

  const safeId = (key: string): string => {
    const base = key.replace(/[^\w-]/g, '_') || 'el'
    let id = base
    for (let n = 2; usedIds.has(id); n++) id = `${base}_${n}`
    usedIds.add(id)
    return id
  }

  /** The settings every block of the workspace and the model can have. */
  function common(s: Statement, t: Tok[]): boolean {
    if (UNSUPPORTED.test(s.text)) throw fail(`"${s.text.split(/\s/)[0]}" is not supported`, s, 'Write the model out in full.')
    if (IGNORED.test(s.text)) return true
    if (/^!identifiers\b/i.test(s.text)) {
      hierarchical = /hierarchical/i.test(s.text)
      return true
    }
    if (/^!(constant|const|var)\b/i.test(s.text)) {
      if (t[1] && t[2]) constants.set(t[1].v, t[2].v)
      return true
    }
    return false
  }

  /** What the kind takes from its arguments. */
  function declare(kind: Kind, base: Archetype | undefined, id: string | undefined, t: Tok[], scope: Scope, s: Statement): El {
    const isStatic = STATIC_KINDS.includes(kind)
    if (isStatic && scope.deployment) throw fail(`A ${kind} is declared in the model, not in a deployment environment`, s)
    if (!isStatic && !scope.deployment) throw fail(`A ${kind} goes inside a deployment environment`, s, 'deploymentEnvironment "Live" { … }')
    if ((kind === 'person' || kind === 'softwaresystem' || kind === 'customelement') && scope.parent) throw fail(`${kind === 'person' ? 'A person' : kind === 'customelement' ? 'An element' : 'A software system'} cannot be inside ${scope.parent.name}`, s)
    if (kind === 'container' && scope.parent?.kind !== 'softwaresystem') throw fail('A container goes inside a software system', s, 'softwareSystem "Name" { container "Name" }')
    if (kind === 'component' && scope.parent?.kind !== 'container') throw fail('A component goes inside a container', s, 'container "Name" { component "Name" }')

    const key = id === undefined ? '' : hierarchical ? scope.prefix + id : id
    if (key && ws.byKey.has(key)) throw fail(`"${key}" is already used by another element`, s)
    const instance = kind === 'containerinstance' || kind === 'softwaresysteminstance'
    if (instance && (!t[0] || t[0].quoted)) {
      throw fail(`An instance needs the identifier of the ${kind === 'containerinstance' ? 'container' : 'software system'} it is of`, s, `${kind === 'containerinstance' ? 'containerInstance' : 'softwareSystemInstance'} <identifier>`)
    }
    if (!instance && !t[0]) throw fail(`A ${kind} needs a name`, s, `${kind} "Name"`)
    const a = t.map((x) => x.v)
    // A custom element is `element "Name" "Metadata" "Description" "Tags"`.
    const tagsAt = instance || kind === 'person' || kind === 'softwaresystem' ? 2 : 3
    const e: El = {
      id: safeId(key || `${kind}${++anonymous}`),
      key,
      kind,
      name: a[0]!,
      tags: [...(base?.tags ?? []), ...split(a[tagsAt])],
      parent: scope.parent,
      group: scope.group,
      properties: new Map(),
      env: scope.env,
      groups: instance ? split(a[1]) : [],
      s,
    }
    if (instance) e.instanceRef = a[0]
    else {
      e.description = (kind === 'customelement' ? a[2] : a[1]) || base?.description
      if (kind === 'customelement') e.technology = a[1] || base?.technology
      else if (kind !== 'person' && kind !== 'softwaresystem') e.technology = a[2] || base?.technology
      if (kind === 'deploymentnode') e.instances = a[4] || undefined
    }
    ws.elements.push(e)
    if (key) ws.byKey.set(key, e)
    return e
  }

  function relationship(s: Statement, scope: Scope): boolean {
    const m = /^(?:([A-Za-z_][\w.-]*)\s*=\s*)?(?:([\w.*-]+)\s*)?->\s*([\w.*-]+)(.*)$/.exec(s.text)
    if (!m) return false
    const rest = tokenize(s, m[4]!, s.text.length - m[4]!.length).filter((x) => x.v !== '{' && x.v !== '}')
    const fromRef = m[2] ?? (scope.parent ? 'this' : undefined)
    if (!fromRef) throw fail('A relationship without a source', s, 'a -> b "Uses"')
    pending.push({ fromRef, toRef: m[3]!, prefix: scope.prefix, description: rest[0]?.v || undefined, technology: rest[1]?.v || undefined, tags: split(rest[2]?.v), s, self: scope.parent })
    return true
  }

  /**
   * The statements of the model, of an element, of a deployment environment or of a
   * node. `owner` is the element whose block it is, which takes `tags`, `description` …
   */
  function body(scope: Scope, owner?: El): void {
    block((s, t, opens) => {
      if (common(s, t)) return false
      let id: string | undefined
      let toks = t
      const assign = ASSIGN.exec(s.text)
      if (assign) {
        id = assign[1]
        toks = tokenize(s, assign[2]!, s.text.length - assign[2]!.length)
        if (opens) toks.pop()
      }
      const k = word(toks[0])
      const args = toks.slice(1)

      if (owner && !assign) {
        const arg = args[0]
        if (k === 'tags' && arg) {
          for (const x of args) owner.tags.push(...split(x.v))
          return false
        }
        if (arg && (k === 'description' || k === 'technology' || k === 'instances')) {
          owner[k] = arg.v
          return false
        }
        if (k === 'location' && arg) {
          if (/^external$/i.test(arg.v)) owner.tags.push('External')
          return false
        }
        if (k === 'properties' && opens) {
          block((p, pt, popens) => {
            if (pt[0] && pt[1]) owner.properties.set(pt[0].v, pt[1].v)
            return popens ? false : undefined
          })
          return true
        }
        if (/^(url|perspectives|healthcheck|animation)$/.test(k)) return false
      }

      if (k === 'group' || k === 'enterprise') {
        if (!opens) return false
        body({ ...scope, group: args[0] ? (scope.group ? `${scope.group}${GROUP_SEPARATOR}${args[0].v}` : args[0].v) : scope.group }, undefined)
        return true
      }
      if (k === 'deploymentenvironment') {
        if (!args[0]) throw fail('A deployment environment needs a name', s, 'deploymentEnvironment "Live" { … }')
        if (scope.parent || scope.deployment) throw fail('A deployment environment goes in the model', s)
        if (id) ws.environments.set(`${scope.prefix}${id}`, args[0].v)
        if (opens) body({ ...scope, env: args[0].v, deployment: true, prefix: hierarchical && id ? `${scope.prefix}${id}.` : scope.prefix })
        return opens
      }
      if (k === 'archetypes' && opens && !owner) {
        archetypes_()
        return true
      }
      const arch = archetypes.get(k)
      const kind = KINDS[k] ?? arch?.base
      if (kind && !/->/.test(s.text.split('"')[0]!)) {
        const e = declare(kind, arch, id, args, scope, s)
        if (opens) body({ ...scope, parent: e, prefix: hierarchical && e.key ? `${e.key}.` : scope.prefix }, e)
        return opens
      }
      if (relationship(s, scope)) return false
      if (/^(properties|perspectives|configuration|branding|terminology|users)$/i.test(toks[0]?.v ?? '')) return false
      if (/^(deploymentgroup|url|tags|description|technology)$/.test(k)) return false
      throw fail(`"${s.text}" is not a Structurizr statement`, s)
    })
  }

  function archetypes_(): void {
    block((s, t, opens) => {
      const m = /^([A-Za-z_][\w-]*)\s*=\s*(\w+)/.exec(s.text)
      if (!m) throw fail(`"${s.text}" is not an archetype`, s, 'name = container { tags "x" }')
      const parent = archetypes.get(m[2]!.toLowerCase())
      const base = KINDS[m[2]!.toLowerCase()] ?? parent?.base
      if (!base) throw fail(`"${m[2]}" is not an element kind or an archetype`, s)
      const a: Archetype = { base, tags: [...(parent?.tags ?? [])], description: parent?.description, technology: parent?.technology }
      if (opens) {
        block((p, pt, popens) => {
          const k = word(pt[0])
          if (k === 'tags') for (const x of pt.slice(1)) a.tags.push(...split(x.v))
          else if (k === 'description' && pt[1]) a.description = pt[1].v
          else if (k === 'technology' && pt[1]) a.technology = pt[1].v
          return popens ? false : undefined
        })
      }
      archetypes.set(m[1]!.toLowerCase(), a)
      return true
    })
  }

  // -------------------------------------------------------------------------
  // Views and styles
  // -------------------------------------------------------------------------

  const VIEWS: Record<string, ViewKind> = {
    systemlandscape: 'systemlandscape',
    systemcontext: 'systemcontext',
    container: 'container',
    component: 'component',
    deployment: 'deployment',
    dynamic: 'dynamic',
    filtered: 'filtered',
    custom: 'custom',
  }

  function views(): void {
    block((s, t, opens) => {
      const k = word(t[0])
      if (k === 'styles' && opens) {
        styles()
        return true
      }
      // Themes, branding and image views are not drawn.
      if (/^(theme|themes|branding|terminology|configuration|properties|image)$/.test(k)) return false
      const kind = VIEWS[k]
      if (!kind) throw fail(`"${s.text}" is not a view`, s)
      const words = t.slice(1)
      const view: ViewDef = { kind, key: '', rules: [], steps: [], s }
      let rest = words
      if (kind === 'systemcontext' || kind === 'container' || kind === 'component' || kind === 'dynamic') {
        if (!words[0] || words[0].quoted) throw fail(`A ${k} view needs the element it is about${kind === 'dynamic' ? ', or *' : ''}`, s, `${k} <identifier> "key" { include * }`)
        view.scope = words[0].v
        rest = words.slice(1)
      } else if (kind === 'deployment') {
        if (!words[0] || words[0].quoted || !words[1]) throw fail('A deployment view needs the element it is about, or *, and the environment', s, 'deployment <identifier> "Live" "key" { include * }')
        view.scope = words[0].v
        view.env = (words[1].quoted ? undefined : ws.environments.get(words[1].v)) ?? words[1].v
        rest = words.slice(2)
      } else if (kind === 'filtered') {
        if (!words[0] || !words[1] || !/^(include|exclude)$/i.test(words[1].v) || !words[2]) {
          throw fail('A filtered view needs the key of its base view, include or exclude, and tags', s, 'filtered "base" include "Tag" "key"')
        }
        view.base = words[0].v
        view.mode = words[1].v.toLowerCase() as 'include' | 'exclude'
        view.tags = split(words[2].v)
        rest = words.slice(3)
      }
      const strs = rest.map((x) => x.v)
      view.key = strs[0] ?? ''
      if (kind === 'custom') {
        view.title = strs[1] || undefined
        view.description = strs[2] || undefined
      } else view.description = strs[1] || undefined
      const label = kind === 'systemlandscape' ? 'SystemLandscape' : kind === 'systemcontext' ? 'SystemContext' : kind[0]!.toUpperCase() + kind.slice(1)
      counters[label] = (counters[label] ?? 0) + 1
      if (!view.key) view.key = `${label}-${String(counters[label]).padStart(3, '0')}`
      if (ws.views.some((v) => v.key === view.key)) throw fail(`The view key "${view.key}" is used twice`, s)
      ws.views.push(view)
      if (opens) viewBody(view)
      else if (kind !== 'filtered') throw fail(`A ${k} view needs a block`, s, `${k} … {\n  include *\n}, one statement per line`)
      return opens
    })
  }

  function viewBody(view: ViewDef): void {
    // Dynamic views number their steps; the branches of a parallel sequence start at the same number.
    const n = { next: 1, max: 1, groupStart: 0, inGroup: false }
    const step = (s: Statement): boolean => {
      const m = /^(?:([\w.]+)\s*:\s*)?([\w.-]+)\s*->\s*([\w.-]+)(.*)$/.exec(s.text)
      if (!m) return false
      const rest = tokenize(s, m[4]!, s.text.length - m[4]!.length).filter((x) => x.v !== '{' && x.v !== '}')
      view.steps.push({ index: m[1] ?? String(n.next), from: m[2]!, to: m[3]!, description: rest[0]?.v || undefined, technology: rest[1]?.v || undefined, s })
      if (m[1] === undefined) n.next++
      else if (/^[0-9]+$/.test(m[1])) n.next = Number(m[1]) + 1
      n.max = Math.max(n.max, n.next)
      return true
    }
    block((s, t, opens) => {
      const k = word(t[0])
      if (view.kind === 'dynamic') {
        if (opens && t.length === 0) {
          if (!n.inGroup) n.groupStart = n.next
          n.inGroup = true
          n.next = n.groupStart
          block((p, _pt, popens) => {
            if (popens) throw fail('Parallel sequences do not nest', p)
            if (!step(p)) throw fail(`"${p.text}" is not a step of a dynamic view`, p, 'a -> b "Does"')
          })
          return true
        }
        if (n.inGroup) {
          n.inGroup = false
          n.next = n.max
        }
        if (step(s)) return false
      }
      if (k === 'include' || k === 'exclude') {
        // `a -> b` written with spaces is one expression.
        const expressions: string[] = []
        for (let i = 1; i < t.length; i++) {
          const e = t[i]!
          if (!e.quoted && e.v === '->' && expressions.length > 0 && t[i + 1]) expressions.push(`${expressions.pop()}->${t[++i]!.v}`)
          else expressions.push(e.v)
        }
        view.rules.push({ op: k, expressions, s })
        return false
      }
      if (k === 'autolayout') {
        const dir = (t[1]?.v ?? 'tb').toLowerCase()
        view.direction = (['tb', 'bt', 'lr', 'rl'].includes(dir) ? dir : 'tb') as ViewDef['direction']
        return false
      }
      if (k === 'title' && t[1]) view.title = t[1].v
      else if (k === 'description' && t[1]) view.description = t[1].v
      else if (/^(animation|properties|default|healthcheck)$/.test(k)) return false
      else throw fail(`"${s.text}" is not a view statement`, s)
      return false
    })
  }

  function styles(): void {
    block((s, t, opens) => {
      const k = word(t[0])
      if ((k === 'element' || k === 'relationship') && opens && t[1]) {
        const rule: StyleRule = { tag: t[1].v, s }
        block((p, pt, popens) => {
          const name = word(pt[0])
          const value = pt[1]?.v
          if (value !== undefined) {
            if (name === 'background' || name === 'color' || name === 'colour' || name === 'stroke') {
              try {
                parseStyle(`fill:${value}`)
              } catch {
                throw fail(`"${value}" is not a colour`, p, 'Write #rgb, #rrggbb or a colour name.', pt[1]!.column)
              }
              rule[name === 'colour' ? 'color' : name] = value
            } else if (name === 'shape') rule.shape = value.toLowerCase()
          }
          return popens ? false : undefined
        })
        ;(k === 'element' ? ws.elementStyles : ws.relationshipStyles).push(rule)
        return true
      }
      return false
    })
  }

  // -------------------------------------------------------------------------
  // The workspace
  // -------------------------------------------------------------------------

  const first = next()
  if (!first) throw new DiagramError('The workspace is empty', 0, 0)
  const head = tokenize(first)
  if (word(head[0]) !== 'workspace') throw fail('A Structurizr source starts with "workspace"', first)
  if (head[1] && /^extends$/i.test(head[1].v)) throw fail('"workspace extends" is not supported', first, 'Write the model out in full.')
  if (head[head.length - 1]?.v !== '{') throw fail('"workspace" is followed by "{"', first)
  if (head[1] && head[1].v !== '{') ws.name = head[1].v

  block((s, t, opens) => {
    const k = word(t[0])
    if (common(s, t)) return false
    if (k === 'model' && opens) {
      body({ prefix: '' })
      return true
    }
    if (k === 'views' && opens) {
      views()
      return true
    }
    if (k === 'archetypes' && opens) {
      archetypes_()
      return true
    }
    if (/^(name|description|properties|configuration)$/.test(k)) return false
    throw fail(`"${s.text}" is not a Structurizr statement`, s)
  })

  // Relationships and instances name elements by identifier, wherever they are declared.
  const find = (ref: string, prefix: string, s: Statement): El => {
    for (let p = prefix; ; p = p.replace(/[^.]*\.$/, '')) {
      const e = ws.byKey.get(p + ref)
      if (e) return e
      if (!p) break
    }
    throw fail(`"${ref}" is not an element`, s)
  }
  for (const e of ws.elements) {
    if (!e.instanceRef) continue
    const target = find(e.instanceRef, '', e.s)
    const wanted = e.kind === 'containerinstance' ? 'container' : 'softwaresystem'
    if (target.kind !== wanted) throw fail(`"${e.instanceRef}" is not a ${wanted === 'container' ? 'container' : 'software system'}`, e.s)
    e.instanceOf = target
    e.name = target.name
    e.description = target.description
    e.technology = target.technology
  }
  for (const p of pending) {
    const end = (ref: string): El => {
      if (ref !== 'this') return find(ref, p.prefix, p.s)
      if (!p.self) throw fail('"this" is only for statements inside an element', p.s)
      return p.self
    }
    ws.relationships.push({ from: end(p.fromRef), to: end(p.toRef), description: p.description, technology: p.technology, tags: p.tags, s: p.s })
  }
  return ws
}
