import { describe, expect, it } from 'vitest'
import { approximateMeasurer, DiagramError, parse, render, structurizrViews } from '../src'
import type { C4Diagram } from '../src/diagrams/c4/parser'
import bank from './fixtures/structurizr-big-bank.dsl?raw'

const opts = { measureText: approximateMeasurer }
const view = (source: string, key?: string): C4Diagram => parse(source, { view: key }) as C4Diagram
const error = (source: string): DiagramError => {
  try {
    parse(source)
  } catch (e) {
    return e as DiagramError
  }
  throw new Error('parsed')
}
const ids = (m: Map<string, unknown>): string[] => [...m.keys()].sort()
const edges = (d: C4Diagram): string[] => d.relations.map((r) => `${r.from}>${r.to}`).sort()

describe('Structurizr: views of a workspace', () => {
  it('lists every view with its key, kind and title', () => {
    expect(structurizrViews(bank).map((v) => [v.key, v.kind])).toEqual([
      ['SystemLandscape', 'systemlandscape'],
      ['SystemContext', 'systemcontext'],
      ['Containers', 'container'],
      ['Components', 'component'],
      ['SignIn', 'dynamic'],
      ['LiveDeployment', 'deployment'],
      ['FilteredDb', 'filtered'],
    ])
    expect(structurizrViews(bank)[2]!.title).toBe('Containers: Internet Banking System')
  })
  it('draws the first view without a choice, and the one asked for by key or by title', () => {
    expect(view(bank).kind).toBe('C4Context')
    expect(view(bank, 'Containers').kind).toBe('C4Container')
    expect(view(bank, 'Containers: Internet Banking System').kind).toBe('C4Container')
    expect(() => view(bank, 'Nope')).toThrow(/no view/i)
  })
  it('renders every view of the sample', () => {
    for (const v of structurizrViews(bank)) {
      const { svg } = render(bank, { ...opts, view: v.key })
      expect(svg).toContain('<svg')
    }
  })
  it('numbers the picture from the workspace even with no views', () => {
    const d = view('workspace {\n  model {\n    u = person "U"\n    s = softwareSystem "S"\n    u -> s "Uses"\n  }\n}')
    expect(ids(d.elements)).toEqual(['s', 'u'])
    expect(edges(d)).toEqual(['u>s'])
  })
})

describe('Structurizr: hierarchical identifiers', () => {
  it('reads dotted references and gives the elements safe ids', () => {
    const d = view(bank, 'Containers')
    expect(ids(d.elements)).toEqual(['customer', 'email', 'ibs_apiApplication', 'ibs_database', 'ibs_singlePage', 'ibs_webApplication', 'mainframe'])
    expect(edges(d)).toContain('customer>ibs_webApplication')
    expect(edges(d)).toContain('ibs_apiApplication>ibs_database')
  })
  it('refuses a short name for an element that is inside another', () => {
    const src = 'workspace {\n  !identifiers hierarchical\n  model {\n    s = softwareSystem "S" {\n      web = container "Web"\n    }\n    u = person "U"\n    u -> web\n  }\n}'
    expect(error(src).message).toMatch(/"web" is not an element/)
  })
})

describe('Structurizr: what a view shows', () => {
  it('shows only the people and systems that touch the system in its context view', () => {
    const d = view(bank, 'SystemContext')
    expect(ids(d.elements)).toEqual(['customer', 'email', 'ibs', 'mainframe'])
    expect(d.direction).toBe('LR')
  })
  it('shows the elements around the component, not the system the component is in', () => {
    const d = view(bank, 'Components')
    expect(ids(d.elements)).toEqual(['customer', 'email', 'ibs_apiApplication_emailComponent', 'ibs_apiApplication_securityComponent', 'ibs_apiApplication_signinController', 'ibs_database', 'ibs_singlePage'])
    expect(d.boundaries.get('ibs_apiApplication')).toMatchObject({ kind: 'container', parent: 'ibs' })
    expect(d.elements.get('ibs')).toBeUndefined()
  })
  it('keeps the boundary of a system when only some of its containers are shown', () => {
    const d = view(bank, 'FilteredDb')
    expect(ids(d.elements)).toEqual(['ibs_database'])
    expect(d.boundaries.get('ibs')).toMatchObject({ kind: 'system' })
  })
  it('lifts a relationship to the element that is shown', () => {
    const d = view(bank, 'SystemLandscape')
    expect(edges(d)).toEqual(['customer>ibs', 'customer>ibs', 'ibs>customer', 'ibs>email', 'ibs>mainframe'])
  })
})

describe('Structurizr: include and exclude', () => {
  const model = 'workspace {\n  model {\n    u = person "U"\n    a = softwareSystem "A" {\n      tags "Core"\n    }\n    b = softwareSystem "B"\n    c = softwareSystem "C" {\n      tags "Core"\n    }\n    u -> a "x"\n    a -> b "y"\n    b -> c "z"\n    u -> c "w" "" "Slow"\n  }\n  views {\n    VIEW\n  }\n}'
  const with_ = (body: string): C4Diagram => view(model.replace('VIEW', body))
  it('takes expressions by tag, by arrows and by name', () => {
    expect(ids(with_('systemLandscape {\n      include element.tag==Core\n    }').elements)).toEqual(['a', 'c'])
    expect(ids(with_('systemLandscape {\n      include ->b->\n    }').elements)).toEqual(['a', 'b', 'c'])
    expect(ids(with_('systemLandscape {\n      include ->b\n    }').elements)).toEqual(['a', 'b'])
    expect(ids(with_('systemLandscape {\n      include a b\n    }').elements)).toEqual(['a', 'b'])
    expect(ids(with_('systemLandscape {\n      include *\n      exclude b\n    }').elements)).toEqual(['a', 'c', 'u'])
    expect(ids(with_('systemLandscape {\n      include element.type==Person\n    }').elements)).toEqual(['u'])
  })
  it('hides a relationship by endpoints or by tag', () => {
    expect(edges(with_('systemLandscape {\n      include *\n      exclude u -> c\n    }'))).toEqual(['a>b', 'b>c', 'u>a'])
    expect(edges(with_('systemLandscape {\n      include *\n      exclude relationship.tag==Slow\n    }'))).toEqual(['a>b', 'b>c', 'u>a'])
  })
  it('refuses what a view cannot hold', () => {
    expect(error(model.replace('VIEW', 'systemLandscape {\n      include nope\n    }')).message).toMatch(/"nope" is not an element/)
    const src = 'workspace {\n  model {\n    s = softwareSystem "S" {\n      w = container "W"\n    }\n  }\n  views {\n    systemContext s {\n      include w\n    }\n  }\n}'
    expect(error(src).message).toMatch(/cannot be added/)
  })
  it('draws a custom view with any elements, without boundaries', () => {
    const src = 'workspace {\n  model {\n    s = softwareSystem "S" {\n      w = container "W"\n    }\n    u = person "U"\n    u -> w "Uses"\n  }\n  views {\n    custom "mix" {\n      include u w\n    }\n  }\n}'
    const d = view(src)
    expect(ids(d.elements)).toEqual(['u', 'w'])
    expect(d.boundaries.size).toBe(0)
    expect(edges(d)).toEqual(['u>w'])
  })
})

describe('Structurizr: filtered views', () => {
  it('keeps the elements with a tag, and the relationships between them', () => {
    const src = bank.replace('filtered "Containers" include "Database" "FilteredDb"', 'filtered "Containers" exclude "Existing System" "NoLegacy"')
    const d = view(src, 'NoLegacy')
    expect(ids(d.elements)).toEqual(['customer', 'ibs_apiApplication', 'ibs_database', 'ibs_singlePage', 'ibs_webApplication'])
  })
  it('refuses a base that is not there', () => {
    const src = bank.replace('filtered "Containers"', 'filtered "Missing"')
    expect(() => view(src, 'FilteredDb')).toThrow(/no view "Missing"/)
  })
})

describe('Structurizr: dynamic views', () => {
  it('numbers the steps and draws the boundaries of what they touch', () => {
    const d = view(bank, 'SignIn')
    expect(d.kind).toBe('C4Dynamic')
    expect(d.relations.map((r) => [r.index, r.label])).toEqual([
      ['1', 'Submits credentials to'],
      ['2', 'Validates'],
      ['3', 'select * from users'],
    ])
    expect(d.boundaries.get('ibs_apiApplication')).toMatchObject({ parent: 'ibs' })
  })
  it('takes the words of a step from the relationship when it has none', () => {
    const src = 'workspace {\n  model {\n    u = person "U"\n    s = softwareSystem "S"\n    u -> s "Uses" "HTTPS"\n  }\n  views {\n    dynamic * {\n      u -> s\n    }\n  }\n}'
    expect(view(src).relations[0]).toMatchObject({ label: 'Uses', techn: 'HTTPS', index: '1' })
  })
  it('numbers parallel branches from the same number', () => {
    const src = 'workspace {\n  model {\n    a = softwareSystem "A"\n    b = softwareSystem "B"\n    c = softwareSystem "C"\n    a -> b\n    a -> c\n    b -> c\n  }\n  views {\n    dynamic * {\n      a -> b "1"\n      {\n        a -> c "2a"\n      }\n      {\n        b -> c "2b"\n      }\n    }\n  }\n}'
    expect(view(src).relations.map((r) => r.index)).toEqual(['1', '2', '2'])
  })
})

describe('Structurizr: deployment views', () => {
  it('nests the nodes around the instances and says how many there are', () => {
    const d = view(bank, 'LiveDeployment')
    expect(d.kind).toBe('C4Deployment')
    const labels = [...d.boundaries.values()].map((b) => b.label)
    expect(labels).toEqual(expect.arrayContaining(['Web Browser', 'Apache Tomcat', 'Oracle', 'bigbank-api*** x8']))
    expect([...d.elements.values()].map((e) => e.label).sort()).toEqual(['API Application', 'Database', 'Single-Page Application'])
  })
  it('draws the relationships of the model between the instances, a component-level one included', () => {
    const d = view(bank, 'LiveDeployment')
    expect(d.relations.map((r) => r.label).sort()).toEqual(['Makes API calls to', 'Reads from', 'Signs in'])
  })
  it('keeps the instances of a deployment group apart from the others', () => {
    const src = 'workspace {\n  model {\n    s = softwareSystem "S" {\n      a = container "A"\n      b = container "B"\n      a -> b "Calls"\n    }\n    deploymentEnvironment "Live" {\n      deploymentNode "N1" {\n        containerInstance a "G1"\n        containerInstance b "G1"\n      }\n      deploymentNode "N2" {\n        containerInstance b "G2"\n      }\n    }\n  }\n  views {\n    deployment s "Live" {\n      include *\n    }\n  }\n}'
    expect(view(src).relations).toHaveLength(1)
  })
  it('names the environments that exist when the one asked for does not', () => {
    const e = (() => { try { view(bank.replace('deployment ibs "Live"', 'deployment ibs "Test"'), 'LiveDeployment') } catch (x) { return x as DiagramError } throw new Error('parsed') })()
    expect(e.message).toMatch(/no deployment environment "Test"/)
    expect(e.hint).toMatch(/Live/)
  })
})

describe('Structurizr: styles', () => {
  it('colours elements and relationships by tag', () => {
    const d = view(bank, 'Containers')
    expect(d.elements.get('customer')!.style).toMatchObject({ fill: '#08427b' })
    expect(d.elements.get('mainframe')!.style).toMatchObject({ fill: '#999999' })
    expect(d.elements.get('ibs_database')!.shape).toBe('db')
    expect(d.relations[0]!.style).toMatchObject({ line: '#ff0000' })
  })
  it('refuses a colour it cannot read', () => {
    const src = 'workspace {\n  model {\n    u = person "U"\n  }\n  views {\n    styles {\n      element "Person" {\n        background notacolour#\n      }\n    }\n  }\n}'
    expect(error(src).message).toMatch(/not a colour/)
  })
})

describe('Structurizr: the model', () => {
  it('expands constants and archetypes', () => {
    const src = 'workspace {\n  !constant NAME "Billing"\n  model {\n    archetypes {\n      api = container {\n        technology "REST"\n        tags "Api"\n      }\n    }\n    s = softwareSystem "${NAME}" {\n      x = api "X"\n    }\n  }\n  views {\n    container s {\n      include *\n    }\n  }\n}'
    const d = view(src)
    expect(d.boundaries.get('s')!.label).toBe('Billing')
    expect(d.elements.get('x')).toMatchObject({ label: 'X', techn: 'REST' })
  })
  it('puts the elements of a group together and keeps \'this\' for relationships', () => {
    const src = 'workspace {\n  model {\n    s = softwareSystem "S" {\n      a = container "A" {\n        -> b "Calls"\n      }\n      b = container "B"\n    }\n  }\n  views {\n    container s {\n      include *\n    }\n  }\n}'
    expect(edges(view(src))).toEqual(['a>b'])
  })
  it('lets \\ continue a line and # start a comment', () => {
    const src = 'workspace {\n  model {\n    # nobody\n    u = person "U" \\\n      "Someone"\n  }\n}'
    expect(view(src).elements.get('u')!.description).toBe('Someone')
  })
})

describe('Structurizr: what it refuses', () => {
  it('names the statements that need files or code', () => {
    for (const line of ['!include other.dsl', '!script a.groovy', '!plugin x', '!ref y', '!elements "x"']) {
      expect(error(`workspace {\n  model {\n    ${line}\n  }\n}`).message).toMatch(/not supported/)
    }
    expect(error('workspace extends base.dsl {\n}').message).toMatch(/not supported/)
  })
  it('accepts documentation, decisions and themes without drawing them', () => {
    const src = 'workspace {\n  !docs docs\n  !adrs adrs\n  model {\n    u = person "U"\n  }\n  views {\n    theme default\n    branding {\n      logo x.png\n    }\n  }\n}'
    expect(ids(view(src).elements)).toEqual(['u'])
  })
  it('wants one statement per line, as Structurizr does', () => {
    expect(error('workspace {\n  model {\n    u = person "U"\n  }\n  views {\n    styles { element "Person" { shape person } }\n  }\n}').message).toMatch(/one statement per line/)
  })
  it('points at a view that has no block', () => {
    expect(error('workspace {\n  model {\n    u = person "U"\n  }\n  views {\n    systemLandscape "key"\n  }\n}').message).toMatch(/needs a block/)
  })
  it('refuses an unclosed block and a repeated view key', () => {
    expect(error('workspace {\n  model {\n').message).toMatch(/never closed/)
    const twice = 'workspace {\n  model {\n    u = person "U"\n  }\n  views {\n    systemLandscape "k" {\n      include *\n    }\n    systemLandscape "k" {\n      include *\n    }\n  }\n}'
    expect(error(twice).message).toMatch(/used twice/)
  })
})
