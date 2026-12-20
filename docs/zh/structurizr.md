# Structurizr DSL

```structurizr
workspace {
  model {
    user = person "顾客"
    shop = softwareSystem "商店" {
      web = container "网站" "店面" "React"
      db = container "订单" "" "PostgreSQL" "Database"
    }
    psp = softwareSystem "支付" "" "External"
    user -> web "使用" "HTTPS"
    web -> db "读写"
    web -> psp "扣款"
  }
  views {
    container shop {
      include *
      autolayout lr
    }
  }
}
```

以 `workspace` 开头的源码是 Structurizr DSL：一个架构模型及其视图。每个视图都绘制为 [C4 图](c4.md)；没有视图时绘制人员和软件系统的全景。与 Structurizr 一样，每条语句独占一行，`{` 结束一行，`}` 单独占一行。

**选择视图。** 默认绘制第一个视图；也可按键或标题指定其他视图。`structurizrViews` 列出所有视图，可用于切换器。

```ts
import { render, structurizrViews } from '@dskripchenko/diagrams'

structurizrViews(source) // [{ key: 'Containers', kind: 'container', title: '…' }, …]
const { svg } = render(source, { view: 'Containers' })
```

## 模型

| 语法 | |
|---|---|
| `id = person "名称" "描述" "标签"` | 人员（`id =` 可选） |
| `id = softwareSystem "名称" "描述" "标签" { … }` | 软件系统及其容器 |
| `id = container "名称" "描述" "技术" "标签" { … }` | 容器及其组件 |
| `id = component "名称" "描述" "技术" "标签"` | 组件 |
| 元素内的 `tags "…"`、`description "…"`、`technology "…"`、`location External` | 更多信息 |
| `a -> b "描述" "技术" "标签"`、元素内的 `-> b` 或 `this -> b` | 关系 |
| `id = element "名称" "元数据" "描述" "标签"` | 自定义元素，用于 custom 视图和动态视图 |
| `group "名称" { … }` | 在其元素外画一个带名称的框，位于所属系统的框内；分组可嵌套，`element.group` 为完整路径（`外层/内层`） |
| `!identifiers hierarchical` | 标识符写作 `系统.容器.组件` |
| `!constant NAME "值"`、`${NAME}` | 常量 |
| `archetypes { api = container { technology "REST" } }` | 自定义元素类型：`x = api "X"` |
| `deploymentEnvironment "Live" { … }` | 环境，内含 `deploymentNode "名称" "描述" "技术" "标签" 4 { … }`（数字为实例数）、`infrastructureNode`、`containerInstance id "组"`、`softwareSystemInstance id` |

## 视图

| 语法 | |
|---|---|
| `systemLandscape`、`systemContext x`、`container x`、`component x` | 静态视图；其后可跟 `key`、`title` 和 `description` |
| `custom "标题"` | 自定义元素（`element`），不带边界 |
| `dynamic x { a -> b "步骤" }` | 带编号的步骤；其中的 `{ … }` 将并行步骤分组；没有文字的步骤沿用关系的文字 |
| `deployment x "Live" { include * }` | 环境中的节点及其实例；环境写名称或其标识符（`live = deploymentEnvironment "Live"`） |
| `filtered "key" include "标签"`（或 `exclude`） | 按标签过滤的静态视图 |
| `include` 和 `exclude` | `*`、标识符、`->x->`、`->x`、`x->`、`"a -> b"`、`element.tag==标签`、`element.type==Container`、`element.parent==x`、`element.technology==…`、`element.group==…`、`element.properties[名称]==…`、`relationship.tag==标签` |
| `autolayout lr` | 沿关系布局视图（`tb`、`bt`、`lr`、`rl`） |

**视图显示什么。** 上下文视图：人员和软件系统。容器视图：系统边界内的容器，以及周围的人员和系统。组件视图：容器边界内的组件，以及周围的容器、人员和系统。`include *` 取的内容与真实的 Structurizr 一致。视图绘制所显示元素之间模型中的关系。内部元素之间的关系会隐含其上层元素之间的关系（组件的调用同时也是其容器的调用），但只有在源元素对该目标尚无关系时才会隐含，与 Structurizr 一致。部署视图在同一部署组内，在元素的实例之间绘制模型中的关系。

## 样式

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

元素的 `background`、`color` 和 `stroke`，关系的 `color`（不作用于隐含关系：它没有 `Relationship` 标签，与 Structurizr 一致）。`shape` 将 `Cylinder` 绘制为圆柱，`Pipe` 为管道，`Person` 和 `Robot` 为人形；其他形状为矩形。`External`（或 `location External`）绘制外部元素，`Database` 为圆柱，`Queue` 为管道。

## 不会读取的内容

`!docs`、`!adrs`、`theme`、`branding`、`url`、`perspectives` 和图片视图不改变图形，会被跳过。需要文件、代码或其他工作区的内容会报错，以免图形悄悄偏离所写内容：`!include`、`!script`、`!plugin`、`!ref`、`!extend`、`!elements`、`!relationships` 和 `extends`。关系始终为虚线，`styles` 中的线条粗细和虚线样式不会采用。
