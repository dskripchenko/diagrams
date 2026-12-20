# Structurizr DSL

```structurizr
workspace {
  model {
    user = person "Customer"
    shop = softwareSystem "Shop" {
      web = container "Web app" "Storefront" "React"
      db = container "Orders" "" "PostgreSQL" "Database"
    }
    psp = softwareSystem "Payments" "" "External"
    user -> web "Uses" "HTTPS"
    web -> db "Reads and writes"
    web -> psp "Charges"
  }
  views {
    container shop {
      include *
      autolayout lr
    }
  }
}
```

A source starting with `workspace` is Structurizr DSL: one model of the
architecture and views of it. Each view is drawn as a [C4 diagram](c4.md);
without views, the landscape of people and software systems. As in
Structurizr, every statement is on a line of its own, `{` ends a line, and
`}` has one to itself.

**Choosing a view.** The first view is drawn; another one by its key or
its title. `structurizrViews` lists them, for a switcher.

```ts
import { render, structurizrViews } from '@dskripchenko/diagrams'

structurizrViews(source) // [{ key: 'Containers', kind: 'container', title: '…' }, …]
const { svg } = render(source, { view: 'Containers' })
```

## The model

| Syntax | |
|---|---|
| `id = person "Name" "Description" "Tags"` | a person (`id =` is optional) |
| `id = softwareSystem "Name" "Description" "Tags" { … }` | a software system, with its containers |
| `id = container "Name" "Description" "Technology" "Tags" { … }` | a container, with its components |
| `id = component "Name" "Description" "Technology" "Tags"` | a component |
| `tags "…"`, `description "…"`, `technology "…"`, `location External` inside an element | more about it |
| `a -> b "Description" "Technology" "Tags"`, `-> b` or `this -> b` inside an element | relationships |
| `id = element "Name" "Metadata" "Description" "Tags"` | a custom element, for custom and dynamic views |
| `group "Name" { … }` | a frame with the name around its elements, inside the frame of their system; groups nest, and `element.group` is the whole path (`Outer/Inner`) |
| `!identifiers hierarchical` | identifiers are written as `system.container.component` |
| `!constant NAME "value"`, `${NAME}` | constants |
| `archetypes { api = container { technology "REST" } }` | your own element kinds: `x = api "X"` |
| `deploymentEnvironment "Live" { … }` | an environment with `deploymentNode "Name" "Description" "Technology" "Tags" 4 { … }` (the number is the instance count), `infrastructureNode`, `containerInstance id "Group"`, `softwareSystemInstance id` |

## The views

| Syntax | |
|---|---|
| `systemLandscape`, `systemContext x`, `container x`, `component x` | static views: `key`, `title` and `description` may follow |
| `custom "title"` | custom elements (`element`), without boundaries |
| `dynamic x { a -> b "Step" }` | numbered steps; `{ … }` inside one groups parallel steps; a step without words takes those of the relationship |
| `deployment x "Live" { include * }` | the nodes of an environment with their instances; the environment is its name or the identifier it was given (`live = deploymentEnvironment "Live"`) |
| `filtered "key" include "Tag"` (or `exclude`) | a static view cut by tags |
| `include` and `exclude` | `*`, identifiers, `->x->`, `->x`, `x->`, `"a -> b"`, `element.tag==Tag`, `element.type==Container`, `element.parent==x`, `element.technology==…`, `element.group==…`, `element.properties[name]==…`, `relationship.tag==Tag` |
| `autolayout lr` | lays the view out along its relationships (`tb`, `bt`, `lr`, `rl`) |

**What a view shows.** A context view: people and software systems. A
container view: the system's containers inside a boundary, with the people
and systems around it. A component view: the container's components
inside its boundary, with the containers, people and systems around it.
`include *` takes what the real Structurizr takes. A view draws the
relationships of the model between the elements it shows. A relationship
written between inner elements implies one between the elements above
them (a component's call is its container's call too), but only where the
source has none to that destination yet, as in Structurizr.
A deployment view draws the relationships of the model between the
instances of the elements, within a deployment group.

## Styles

```structurizr
styles {
  element "Database" {
    shape Cylinder
    background #1f6fbf
    color #ffffff
  }
  relationship "Relationship" {
    color #cc0000
  }
}
```

`background`, `color` and `stroke` of an element, `color` of a
relationship (not of an implied one: it has no `Relationship` tag, as in Structurizr). `shape` draws `Cylinder` as a cylinder, `Pipe` as a pipe,
`Person` and `Robot` as a person; the other shapes are boxes.
`External` (or `location External`) draws an external element,
`Database` a cylinder, `Queue` a pipe.

## What is not read

`!docs`, `!adrs`, `theme`, `branding`, `url`, `perspectives` and image
views change no picture and are skipped. What needs files, code or other
workspaces is an error, so a picture is never quietly different from what
was written: `!include`, `!script`, `!plugin`, `!ref`, `!extend`,
`!elements`, `!relationships` and `extends`. Relationships are always
dashed, and the line's thickness and dashes from `styles` are not taken.
