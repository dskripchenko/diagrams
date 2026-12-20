# Structurizr DSL

```structurizr
workspace {
  model {
    user = person "Покупатель"
    shop = softwareSystem "Магазин" {
      web = container "Сайт" "Витрина" "React"
      db = container "Заказы" "" "PostgreSQL" "Database"
    }
    psp = softwareSystem "Платежи" "" "External"
    user -> web "Пользуется" "HTTPS"
    web -> db "Читает и пишет"
    web -> psp "Списывает оплату"
  }
  views {
    container shop {
      include *
      autolayout lr
    }
  }
}
```

Источник, начинающийся с `workspace`, — это Structurizr DSL: одна модель
архитектуры и её представления. Каждое представление рисуется как
[диаграмма C4](c4.md); без представлений — ландшафт людей и программных
систем. Как и в Structurizr, каждая инструкция занимает свою строку, `{`
завершает строку, а `}` стоит на отдельной.

**Выбор представления.** Рисуется первое; другое — по ключу или заголовку.
`structurizrViews` перечисляет их, например, для переключателя.

```ts
import { render, structurizrViews } from '@dskripchenko/diagrams'

structurizrViews(source) // [{ key: 'Containers', kind: 'container', title: '…' }, …]
const { svg } = render(source, { view: 'Containers' })
```

## Модель

| Синтаксис | |
|---|---|
| `id = person "Имя" "Описание" "Теги"` | человек (`id =` необязателен) |
| `id = softwareSystem "Имя" "Описание" "Теги" { … }` | программная система со своими контейнерами |
| `id = container "Имя" "Описание" "Технология" "Теги" { … }` | контейнер со своими компонентами |
| `id = component "Имя" "Описание" "Технология" "Теги"` | компонент |
| `tags "…"`, `description "…"`, `technology "…"`, `location External` внутри элемента | дополнительные сведения |
| `a -> b "Описание" "Технология" "Теги"`, `-> b` или `this -> b` внутри элемента | связи |
| `id = element "Имя" "Метаданные" "Описание" "Теги"` | собственный элемент для custom- и динамических представлений |
| `group "Имя" { … }` | рамка с именем вокруг его элементов, внутри рамки их системы; группы вкладываются, а `element.group` — весь путь (`Внешняя/Внутренняя`) |
| `!identifiers hierarchical` | идентификаторы пишутся как `система.контейнер.компонент` |
| `!constant NAME "значение"`, `${NAME}` | константы |
| `archetypes { api = container { technology "REST" } }` | собственные виды элементов: `x = api "X"` |
| `deploymentEnvironment "Live" { … }` | окружение с `deploymentNode "Имя" "Описание" "Технология" "Теги" 4 { … }` (число — количество экземпляров), `infrastructureNode`, `containerInstance id "Группа"`, `softwareSystemInstance id` |

## Представления

| Синтаксис | |
|---|---|
| `systemLandscape`, `systemContext x`, `container x`, `component x` | статические представления; далее могут идти `key`, `title` и `description` |
| `custom "заголовок"` | собственные элементы (`element`), без границ |
| `dynamic x { a -> b "Шаг" }` | нумерованные шаги; `{ … }` внутри объединяет параллельные шаги; шаг без слов берёт слова связи |
| `deployment x "Live" { include * }` | узлы окружения с их экземплярами; окружение — его название или идентификатор (`live = deploymentEnvironment "Live"`) |
| `filtered "key" include "Тег"` (или `exclude`) | статическое представление, отфильтрованное по тегам |
| `include` и `exclude` | `*`, идентификаторы, `->x->`, `->x`, `x->`, `"a -> b"`, `element.tag==Тег`, `element.type==Container`, `element.parent==x`, `element.technology==…`, `element.group==…`, `element.properties[имя]==…`, `relationship.tag==Тег` |
| `autolayout lr` | раскладывает представление вдоль связей (`tb`, `bt`, `lr`, `rl`) |

**Что показывает представление.** Контекст — людей и программные системы.
Контейнеры — контейнеры системы внутри её границы и людей и системы вокруг.
Компоненты — компоненты контейнера внутри его границы и контейнеры, людей и
системы вокруг. `include *` берёт то же, что и настоящий Structurizr. Представление
рисует связи модели между показанными элементами. Связь между вложенными
элементами подразумевает связь между элементами выше (вызов компонента — это
и вызов его контейнера), но только если у источника ещё нет связи с этим
получателем, как в Structurizr. Представление развёртывания рисует связи модели
между экземплярами элементов в пределах одной группы развёртывания.

## Стили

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

`background`, `color` и `stroke` элемента, `color` связи (подразумеваемой он не касается: у неё нет тега `Relationship`, как в Structurizr). `shape`
рисует `Cylinder` цилиндром, `Pipe` трубой, `Person` и `Robot` человеком;
остальные формы — прямоугольники. `External` (или `location External`) —
внешний элемент, `Database` — цилиндр, `Queue` — труба.

## Что не читается

`!docs`, `!adrs`, `theme`, `branding`, `url`, `perspectives` и
представления-изображения ничего не меняют в картинке и пропускаются. Всё,
что требует файлов, кода или других рабочих пространств, — ошибка, чтобы
картинка не оказалась тихо другой, чем написано: `!include`, `!script`,
`!plugin`, `!ref`, `!extend`, `!elements`, `!relationships` и
`extends`. Связи всегда пунктирные; толщина и штрих линии из `styles` не
берутся.
