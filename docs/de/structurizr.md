# Structurizr DSL

```structurizr
workspace {
  model {
    user = person "Kunde"
    shop = softwareSystem "Shop" {
      web = container "Web-App" "Storefront" "React"
      db = container "Bestellungen" "" "PostgreSQL" "Database"
    }
    psp = softwareSystem "Zahlungen" "" "External"
    user -> web "Nutzt" "HTTPS"
    web -> db "Liest und schreibt"
    web -> psp "Belastet"
  }
  views {
    container shop {
      include *
      autolayout lr
    }
  }
}
```

Eine Quelle, die mit `workspace` beginnt, ist Structurizr DSL: ein Modell
der Architektur und Sichten darauf. Jede Sicht wird als
[C4-Diagramm](c4.md) gezeichnet; ohne Sichten die Landschaft aus Personen
und Softwaresystemen. Wie in Structurizr steht jede Anweisung in einer
eigenen Zeile, `{` beendet eine Zeile und `}` steht allein.

**Eine Sicht wählen.** Gezeichnet wird die erste; eine andere über ihren
Schlüssel oder Titel. `structurizrViews` listet sie auf, etwa für eine
Umschaltung.

```ts
import { render, structurizrViews } from '@dskripchenko/diagrams'

structurizrViews(source) // [{ key: 'Containers', kind: 'container', title: '…' }, …]
const { svg } = render(source, { view: 'Containers' })
```

## Das Modell

| Syntax | |
|---|---|
| `id = person "Name" "Beschreibung" "Tags"` | eine Person (`id =` ist optional) |
| `id = softwareSystem "Name" "Beschreibung" "Tags" { … }` | ein Softwaresystem mit seinen Containern |
| `id = container "Name" "Beschreibung" "Technologie" "Tags" { … }` | ein Container mit seinen Komponenten |
| `id = component "Name" "Beschreibung" "Technologie" "Tags"` | eine Komponente |
| `tags "…"`, `description "…"`, `technology "…"`, `location External` in einem Element | mehr dazu |
| `a -> b "Beschreibung" "Technologie" "Tags"`, `-> b` oder `this -> b` in einem Element | Beziehungen |
| `id = element "Name" "Metadaten" "Beschreibung" "Tags"` | ein eigenes Element für Custom- und dynamische Sichten |
| `group "Name" { … }` | ein Rahmen mit dem Namen um seine Elemente, innerhalb des Rahmens ihres Systems; Gruppen lassen sich schachteln, `element.group` ist der ganze Pfad (`Außen/Innen`) |
| `!identifiers hierarchical` | Bezeichner werden als `system.container.komponente` geschrieben |
| `!constant NAME "Wert"`, `${NAME}` | Konstanten |
| `archetypes { api = container { technology "REST" } }` | eigene Elementarten: `x = api "X"` |
| `deploymentEnvironment "Live" { … }` | eine Umgebung mit `deploymentNode "Name" "Beschreibung" "Technologie" "Tags" 4 { … }` (die Zahl ist die Anzahl der Instanzen), `infrastructureNode`, `containerInstance id "Gruppe"`, `softwareSystemInstance id` |

## Die Sichten

| Syntax | |
|---|---|
| `systemLandscape`, `systemContext x`, `container x`, `component x` | statische Sichten; danach können `key`, `title` und `description` folgen |
| `custom "Titel"` | eigene Elemente (`element`), ohne Grenzen |
| `dynamic x { a -> b "Schritt" }` | nummerierte Schritte; `{ … }` darin fasst parallele Schritte zusammen; ein Schritt ohne Worte übernimmt die der Beziehung |
| `deployment x "Live" { include * }` | die Knoten einer Umgebung mit ihren Instanzen; die Umgebung ist ihr Name oder ihr Bezeichner (`live = deploymentEnvironment "Live"`) |
| `filtered "key" include "Tag"` (oder `exclude`) | eine nach Tags gefilterte statische Sicht |
| `include` und `exclude` | `*`, Bezeichner, `->x->`, `->x`, `x->`, `"a -> b"`, `element.tag==Tag`, `element.type==Container`, `element.parent==x`, `element.technology==…`, `element.group==…`, `element.properties[name]==…`, `relationship.tag==Tag` |
| `autolayout lr` | ordnet die Sicht entlang ihrer Beziehungen (`tb`, `bt`, `lr`, `rl`) |

**Was eine Sicht zeigt.** Kontext: Personen und Softwaresysteme. Container:
die Container des Systems in seiner Grenze, mit Personen und Systemen
darum. Komponenten: die Komponenten des Containers in seiner Grenze, mit
Containern, Personen und Systemen darum. `include *` nimmt, was auch das
echte Structurizr nimmt. Eine Sicht zeichnet die Beziehungen des Modells zwischen den Elementen, die sie zeigt. Eine
Beziehung zwischen inneren Elementen impliziert eine zwischen den Elementen
darüber (der Aufruf einer Komponente ist auch der ihres Containers), aber
nur, wo die Quelle noch keine zu diesem Ziel hat, wie in Structurizr. Eine
Deployment-Sicht zeichnet die Beziehungen des Modells zwischen den
Instanzen der Elemente innerhalb einer Deployment-Gruppe.

## Stile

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

`background`, `color` und `stroke` eines Elements, `color` einer
Beziehung (nicht einer implizierten: sie hat kein `Relationship`-Tag, wie in Structurizr). `shape` zeichnet `Cylinder` als Zylinder, `Pipe` als Rohr,
`Person` und `Robot` als Person; die anderen Formen sind Rechtecke.
`External` (oder `location External`) zeichnet ein externes Element,
`Database` einen Zylinder, `Queue` ein Rohr.

## Was nicht gelesen wird

`!docs`, `!adrs`, `theme`, `branding`, `url`, `perspectives` und
Bildsichten ändern kein Bild und werden übersprungen. Was Dateien, Code oder
andere Workspaces braucht, ist ein Fehler, damit ein Bild nie heimlich anders
ist als geschrieben: `!include`, `!script`, `!plugin`, `!ref`,
`!extend`, `!elements`, `!relationships` und `extends`. Beziehungen sind
immer gestrichelt; Dicke und Strichart aus `styles` werden nicht übernommen.
