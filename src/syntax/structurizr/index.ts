/**
 * Structurizr DSL: a C4 model and its views, drawn as C4 diagrams.
 *
 *     workspace {
 *       model {
 *         user = person "Customer"
 *         shop = softwareSystem "Shop" {
 *           web = container "Web app" "Storefront" "React"
 *           db = container "Orders" "" "PostgreSQL" "Database"
 *         }
 *         user -> web "Uses" "HTTPS"
 *         web -> db "Reads and writes"
 *       }
 *       views {
 *         container shop "containers" { include * autolayout lr }
 *         styles { element "Database" { shape Cylinder background #1168bd } }
 *       }
 *     }
 *
 * One view is drawn at a time: the one named in `options.view` (its key or
 * title), else the first. `structurizrViews` lists them.
 *
 * Read: `person`, `softwareSystem`, `container`, `component`, archetypes,
 * `group`, tags, `!identifiers flat|hierarchical`, `!constant`; deployment
 * environments with nodes, infrastructure nodes and instances; the views
 * `systemLandscape`, `systemContext`, `container`, `component`, `dynamic`
 * (with parallel sequences), `deployment`, `filtered` and `custom` with
 * `include` / `exclude` and their expressions; `autolayout`; element and
 * relationship styles (background, color, stroke, shape, relationship colour).
 *
 * Not read: `!include`, `!script`, `!plugin`, `!ref`, `!elements`, `extends`
 * (they need files or other workspaces) and image views. Themes, icons,
 * animation, `!docs` and `!adrs` do not change the diagram and are skipped.
 * Shapes other than `Cylinder`, `Pipe`, `Person` and `Robot` are drawn as boxes.
 */
import type { C4Diagram } from '../../diagrams/c4/parser'
import { lines } from '../text'
import { readWorkspace } from './read'
import { drawView, viewInfos, type ViewInfo } from './views'

export type { ViewInfo }

/** True when the source starts with `workspace`. */
export function isStructurizr(source: string): boolean {
  return /^workspace\b/i.test(lines(source)[0]?.text ?? '')
}

export interface StructurizrOptions {
  /** The key or the title of the view to draw; the first one when omitted. */
  view?: string
}

export function parseStructurizr(source: string, options: StructurizrOptions = {}): C4Diagram {
  return drawView(readWorkspace(source), options.view)
}

/** The views of a workspace, in the order they are written. */
export function structurizrViews(source: string): ViewInfo[] {
  return viewInfos(readWorkspace(source))
}
