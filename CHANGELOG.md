# @dskripchenko/diagrams

## 1.5.1

### Patch Changes

- 02b02c9: Structurizr: a `group` is drawn as a frame with its name around its elements (nested groups nest), and a deployment view takes its environment by the identifier it was given as well as by its name.

## 1.5.0

### Minor Changes

- 5b848a4: Structurizr DSL is read as a whole workspace, not as its first view. `render(source, { view })` and `parse(source, { view })` draw the view with that key or title; `structurizrViews(source)` lists the views (`key`, `kind`, `title`). New: `!identifiers hierarchical`, `!constant`, archetypes, dynamic views (numbered steps, parallel branches), deployment views (environments, nodes, instances, deployment groups), filtered and custom views, the expressions of `include` and `exclude` (`->x->`, `element.tag==…`, `element.type`, `element.parent`, `a -> b`, `relationship.tag`), the colours and shapes of `styles`, and `autolayout` directions for every view. Custom elements (`element`) for custom views. `include *` and the relationships of a view follow Structurizr's rules, including the relationships a written one implies between the elements above its ends; this was checked against Structurizr's own export. `!docs`, `!adrs`, themes and branding are skipped; `!include`, `!script`, `!plugin`, `!ref`, `!elements` and `extends` are errors instead of a quietly different picture. As in Structurizr, each statement is on a line of its own: a one-line `{ … }` block is now an error.

## 1.4.1

### Patch Changes

- de69493: Types for `require()` under `moduleResolution: node16` and `nodenext`: the build also writes `dist/index.d.cts` and `exports["."].require.types` points at it. Before, a CommonJS host read `index.d.ts` as ESM ("Masquerading as ESM"). CI now also runs on Node 26 and checks the package with publint and arethetypeswrong.

## 1.4.0

### Minor Changes

- 3d10c04: `renderCommitGraph(commits, options)` and `layoutCommitGraph(commits)`: the lane graph of a real git history (commits newest first, with their parents) as an SVG column whose rows line up with a list of commits — a lane per line of development, branches beside their base until they bend back in, merge commits as rings, the checked-out commit marked.

## 1.3.4

### Patch Changes

- 2492f50: Edge labels and lines no longer cover a frame's title. A labelled edge entering a titled frame (subgraph, package, boundary) gets one more rank, so its label sits beside the frame instead of on its title; a label that still lands on a title is slid along its edge to a free spot. Frame titles get a wider halo where a diagram has them, so a line passing under a title no longer shows between its letters.

## 1.3.3

### Patch Changes

- 43f4276: Edges no longer cut the corner of a node they pass: beside a node, an edge goes through the node's rank straight and bends only in the gap between ranks. Frame titles (subgraphs, packages, namespaces) are drawn above the edges with a halo of the frame's fill, so an edge entering a frame passes under its title instead of striking it out.

## 1.3.2

### Patch Changes

- 4800861: Edges between clusters no longer loop around a frame. The points an edge passes through now belong to the cluster they are in — the source's while the edge is still within its ranks, the target's from the rank where its frame begins — instead of all to the common parent, which kept them outside both frames and often on their far side: an edge from one cluster into the next went round the source's frame, out over the top or under the bottom, and back. Labels of such edges stay next to them.

## 1.3.1

### Patch Changes

- 9746e6d: Left-to-right layouts (Mermaid `flowchart LR`, DOT `rankdir=LR`, PlantUML `left to right direction`…): clusters linked one to the next now follow each other along the direction instead of stacking into a column — an edge from one cluster into another gets a rank for the frames between them. Top-to-bottom layouts are unchanged. Clusters whose nodes genuinely share ranks still stand side by side, as in Graphviz.
- 9e3947f: Structurizr: `autolayout` now lays a view out along its relationships — with `autolayout lr` each target sits to the right of its source, with a bare `autolayout` or `autolayout tb` below it — instead of only turning the grid. Wardley maps: a component label that would run past the right edge is drawn to the left of its dot (evolving ghosts too), and notes stay inside the map.

## 1.3.0

### Minor Changes

- f3895e8: More text syntaxes, recognised from how a source starts or named with
  `render(source, { syntax })`: Graphviz DOT and D2 (drawn as flowcharts),
  DBML (as ER diagrams), Structurizr DSL (the first view, as C4) and Wardley
  maps (a new renderer). `detectSyntax()` reports them; `parseDot`, `parseD2`,
  `parseDbml`, `parseStructurizr` are exported. Flowcharts get a visible title
  when the source has one (PlantUML, DOT), so PlantUML activity and element
  diagrams now show theirs.

## 1.2.0

### Minor Changes

- 285236a: Eight more Mermaid diagram types: `journey` (user journeys), `quadrantChart`,
  `kanban`, `requirementDiagram` (drawn with the class renderer),
  `architecture-beta` (drawn with the flowchart layout), `sankey-beta`,
  `gitGraph` (LR, TB, BT; merges, cherry-picks, tags) and `block-beta`
  (grids with spans, spaces and nested blocks). Docs for each in four
  languages.
- 01f718a: PlantUML syntax: a source starting with `@startuml` is read as PlantUML —
  sequence, use case, component, deployment and activity diagrams (`render`,
  `parse`, `detect`; `detectSyntax`, the `syntax` option, `parsePlantUml`).
  Sequence diagrams gain icon participants (boundary, control, entity,
  database, collections, queue — also in Mermaid as `participant A@{ "type":
"database" }`), dividers, delays, extra space, labelled groups and `hide
footbox`; flowcharts gain UML and infrastructure shapes, framed containers
  and UML line ends. Mermaid diagrams render byte for byte as before.
- 3f14a10: PlantUML C4 (C4-PlantUML: the `!include` of the C4 library sets the level,
  presentation macros are skipped), mind maps and WBS, Gantt charts, timing
  diagrams (robust, concise, binary, clock; messages, highlights) and Salt
  wireframes (grids with borders, buttons, fields, check boxes, radio
  buttons, drop-downs, tabs, menus, trees, group boxes, scroll panes,
  separators). Timing and Salt are new diagram types with renderers of their
  own; `detect()` reports `c4`, `mindmap`, `gantt`, `timing` and `salt`.
- b321759: PlantUML class, object, state and ER (Information Engineering) diagrams,
  and swimlanes in activity diagrams. Class and state diagrams go through the
  Mermaid parsers of those diagrams, with errors pointing at the PlantUML
  line; `detect()` reports `class`, `state` and `er` for them.

## 1.1.0

### Minor Changes

- 8fdec9a: C4 diagrams: `C4Context`, `C4Container`, `C4Component`, `C4Dynamic` and `C4Deployment` in Mermaid's C4-PlantUML syntax — persons, systems, containers and components with their `Db`, `Queue` and `_Ext` variants, nested boundaries and deployment nodes, every `Rel` variant with `Rel_U/D/L/R` honoured as layout hints, `RelIndex` and automatic numbering in dynamic diagrams, `UpdateElementStyle`, `UpdateRelStyle` and `UpdateLayoutConfig`. Laid out like Mermaid — a grid per boundary honouring `c4ShapeInRow`/`c4BoundaryInRow` — with related elements placed side by side, orthogonal relations routed around shapes and frame titles, and labels kept clear of each other. Drawn in the classic C4 look, themeable through new `--dg-c4-*` variables with documented dark-theme values.
- 9836e73: Two new diagram types. `erDiagram`: entities drawn as tables (type, name, PK/FK/UK keys and comments in aligned columns), aliases, relationships with every crow's foot cardinality in symbols or words, identifying and non-identifying lines, labels, self relationships, direction and styles. `classDiagram`: classes with attributes and methods (visibility, static and abstract members, parameters, return types, generics), annotations, every UML relationship with heads on either end, cardinalities and labels, namespaces, notes, direction, styles and links. Two new theme variables, `--dg-row-fill` and `--dg-row-alt-fill`, colour table rows and class compartments.
- 5910a0a: Three new diagram types: `timeline` (periods, several events per period, sections coloured like Mermaid's), `xychart-beta` / `xychart` (bar and line series over a categorical or numeric x axis, vertical or horizontal, automatic "nice" value ranges and tick labels, a legend for titled series) and `mindmap` (an indented outline with every Mermaid node shape, markdown labels, drawn as a balanced left/right tree with a colour per branch).

## 1.0.2

### Patch Changes

- 3f970da: Sequence diagrams: a block's tab and guard texts are drawn over activation bars, which used to cut through a label such as "loop" sitting on an active lifeline.

## 1.0.1

### Patch Changes

- dd90fda: Under jsdom (test runners) the glyph-table measurer is used straight away instead of probing a canvas, which jsdom reports as "Not implemented".

## 1.0.0

### Major Changes

- 9eb0323: First release: flowchart (with subgraphs and per-subgraph direction), sequence, state, pie and gantt diagrams in Mermaid syntax, rendered to SVG with no runtime dependencies.
