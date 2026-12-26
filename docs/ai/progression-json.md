# 成长与解锁 JSON

进入「成长与解锁」，选「导入」查看预览。第一次尝试可用[最小科技树](examples/minimal.progression.json)。要试增量，先导入[沉船打捞](examples/full.progression.json)，再导入[把制造成本由 10 改为 12](examples/delta.progression.json)。预览中核对成长项、已有胶囊、待解析引用与位置，确认后整次导入可撤销。

## 给 AI 的任务

在「AI 规范」中复制生成要求。要引用当前胶囊时，勾选工程上下文，检查即将复制的标识和名称。文件由你转交，工作台不调用外部模型。以下任务可直接配合规范使用。

> 用现有的切割器、废金属胶囊画一张科技树。先研究基础工程学，再解锁图纸。制造切割器消耗 10 块废金属并取得装备。以获得装备为前置，开放深层货舱的探索资格。沿用我提供的来源和标识，保留手工布局。只输出工作区 JSON，缺少货舱时留下待解析的区域引用。

## 文件和身份

沿用[工作区 JSON v1](workspace-json.md)，`type` 为 `kapsule-workspace`，`version` 为数字 1，`workspace` 为 `progression`。新设计选稳定的 `source`。完整内容用 `mode: "full"`，按 `scope` 交换全部 `all`、指定成长图 `growthGraphs`、成长项 `growthItems` 或选区 `selection`。对象在各自集合内按 `id` 唯一识别。跨图引用指向原成长项。两项即使用同一枚切割器胶囊也各有自己的 `id`。

| 集合 | 身份与内容 |
| --- | --- |
| `growthGraphs` | `id`、`name`。可附 `description`、`tags`、`folder`、`favorite` 和设计状态 `status`，取 `draft`、`review` 或 `ready` |
| `growthItems` | `id`、`name`、`graphId`，只有一张图时可省略所属图。`capsuleId` 可选。`x`、`y` 一同省略时自动放置。`locked` 锁定布局 |
| `growthPaths` | `id`、`itemId`、`name`。`mode` 可选 `manual` 主动取得、`auto` 自动取得、`external` 外部授予。完整文件中某项没有途径时，生成一条与该项同标识的主动途径 |
| `growthConditions` | `id`、`pathId`。`kind: "item"` 用 `targetId` 指向前置成长项。`holding` 用 `capsuleId` 和正数 `amount` 指定持有要求。普通前置默认全部满足 |
| `growthCosts` | `id`、`pathId`、`capsuleId`、正数 `amount`。只在对应途径取得时支付，与持有要求分开 |
| `growthEffects` | `id`、`itemId`、`kind`。`grant`、`ability`、`resource`、`access` 用 `capsuleId` 取得装备、能力、资源或区域胶囊的探索资格。`level`、`area` 用 `targetId` 指向关卡、区域。数量默认 1 |
| `growthRefs` | 外部对象给出 `kind`、`id`、`name`，已知原来源时加 `source`。例如 `objects` 中的货舱是区域，`levels` 中的沉船是关卡 |

## 复用与保护

- 在相同来源下，引用已有胶囊只写 `capsuleId`。创建新胶囊时才随文件带上 `items`、`groups` 和所需依赖。胶囊原有属性保留在 `items[].attrs`，成长项的名称、说明和规则独立。成长文件不能删除共享胶囊或分组。
- 已建立的来源对应优先。找不到外部目标时保留 `pending` 的 `source`、`key`、`name`，到对应规则选择实际目标。仅有同名区域时仍需确认。授予资格不会改变关卡里的障碍或通路。
- 局部修改用 `mode: "delta"`，保留导出的 `source`、`id` 和 `baseline`。只写改变的字段，删项显式列在 `delete`。若本地也改了同一字段，在预览里处理冲突。新建成长项时在增量中显式附上取得途径。
- 完整工程、历史快照、素材与所有工作区一同备份请用 `.kapsule`。工作区 JSON 的结构见 [Schema](workspace.schema.json)。
