# 关卡设计 JSON

工作区文件沿用[交换格式 v1](workspace-json.md)和 [JSON Schema](workspace.schema.json)。`workspace` 取 `level`。文件名以 `.level.json` 结尾。完整备份请用工程包，便于一并带走工程历史及图片。

## 用已有敌人起步

从关卡工具栏的「JSON」导出目标范围，保留 `source`、`baseline` 和对象标识。把文件和下面的任务交给外部 Agent，由你自行选择和发送材料。

> 只将货舱内指定的一只巡游鱼移到 (31, 22)，把它的移动速度改为 0.6 m/s。返回工作区增量 JSON。保留来源、对象标识、原有其他局部属性及同步基准。不要改胶囊定义、其他敌人、其他空间层或图层。

[最小示例](examples/minimal.level.json)可独立导入。另可在新工程中导入[完整沉船](examples/full.level.json)，再粘贴[增量](examples/delta.level.json)。在预览中检查巡游鱼 01 的位置和属性变动。确认后，另外两只巡游鱼沿用各自的速度。重复同一增量不会再生成一只鱼。

## 平面和实例

| 集合 | 关键字段 |
| --- | --- |
| `levels` | `id`、`name`，可选 `capsuleId`、说明 `notes`、`folder`、`category`、`status`、`tags`。`view` 取 `top` 俯视或 `side` 侧视。`unit` 是单位名，`meters` 是一个单位折合的米数，`grid` 是每格的单位数，`major` 是主网格间隔。`boundary` 用至少三个世界坐标点对，省略表示无限画布。 |
| `floors` | 空间层有 `id`、`levelId`、`name` 及高度 `height`。每关至少一个空间层。 |
| `layers` | 图层有 `id`、`floorId`、`name`，可设 `order`、`group`、`locked`、`hidden` 及 0 至 1 的 `opacity`。每空间层至少一个图层。 |
| `objects` | `id`、`kind`、`floorId`、`layerId`，可选 `name`、`bundle`、`areaId`。归属的区域须是同层的 `area`，嵌套不可成环。编组、图层、区域互相独立。 |
| `items` | 共享胶囊沿用 `title`、`groupId`、`tags`、`attrs` 等原字段。`appearance` 给出默认关卡表现，缺少时使用通用外观。关卡实例用 `kind: "instance"` 和 `capsuleId` 引用已有或随附的胶囊。绘图元素也可选配 `capsuleId`。 |
| `levelMedia` | `id`、`name`、`data`。PNG、JPEG 或 WebP 用 base64 数据地址嵌入。精简交换可只传名称和标识，重新导入带图片的文件可补齐。对象和胶囊表现用 `imageId` 引用。 |

完整内容省略空间层或图层时自动补齐。仅有一个空间层可省略对象的 `floorId`，省略 `layerId` 时用该层首个图层。新增量对象请明确给出归属。不同集合都应使用稳定标识。

- `x`、`y` 为中心坐标，向右、向下为正。`w`、`h` 为实际宽高，`angle` 为顺时针角度。省略整个坐标对表示待布置。导入会保留精确数值。缩放不会改动几何。
- `room`、`wall`、`area`、`rect`、`ellipse`、`polygon`、`line`、`polyline`、`curve`、`pen`、`arrow`、`text`、`note`、`dimension`、`pin`、`image`、`background` 代表不同绘图元素。`points` 用相对中心、除以宽高后的点对，通常在 −0.5 到 0.5 之间。图形可设 `stroke`、`fill`、`fillOpacity`、`thickness`、`dashed`。颜色用 #RRGGBB。`crop` 按左、上、右、下记录裁掉的比例。
- 实例的 `display` 可用 `icon`、`shape`、`image`、`capsule`。`shape` 可用 `rect`、`ellipse`、`capsule`、`diamond`。`footprint` 控制占地显隐。`label` 可用 `always`、`selected`、`auto`、`never`。`use` 表示用途。`blockPlayer`、`blockEnemy`、`blockSight`、`blockShot` 分别控制玩家、敌人、视线和投射物阻挡，`speed` 是地形移动倍率。
- 胶囊的 `attrs` 是带 `key`、`value` 的列表。默认是文本，`type` 可用 `text`、`integer`、`decimal`、`boolean`、`enum`、`capsule`、`quantity`、`range`、`formula`。值保持字符串，布尔值用 `"true"`、`"false"`，区间写成 `"1~3"`，枚举附 `options`，量值附 `unit`。实例的 `attrs` 是属性名到文本值的映射，覆盖只作用于这次放置。

## 合并与保护

`mode` 可选 `full` 或 `delta`。`scope` 可选 `all`、`levels`、`floors`、`layers`、`areas`、`selection`。只有完整工作区和指定完整关卡可选择替换。默认合并，省略字段保留本地值。只选区域会带上子区域与内部对象。默认附所需胶囊与素材。

要恢复一项属性继承，请提交删去该键后的完整 `attrs`。要移除直接覆盖可写 `"unset": ["w","angle"]`，同一字段不能同时赋值。删除对象用 `"delete": {"objects": ["fish-a"]}`，应用前要确认删除。关卡文件不能彻底删除胶囊或分组。保留其他使用方时优先只写实例。涉及共享胶囊的变更须核对影响数，再决定保留本地、仅为本次实例覆盖、在完整导入中创建独立胶囊，或更新所有使用方。名称和分组只属于胶囊本身。

工作台先校验并生成预览。选择冲突处理方式后才能应用。合并前自动保留工程快照，单次导入可以整体撤销。

## 区域与批量布置

[只有拓扑的码头](examples/minimal.structure.level.json)可在空工程中预览。导入后切到区域拓扑，选择舱口或货舱即可到平面布置。另在[完整沉船](examples/full.level.json)中应用[通路与两只敌人增量](examples/delta.structure.level.json)，核对进舱门的成本和两只巡游鱼的局部速度。第三只沿用原值。节点布局、通路与胶囊覆盖可同批撤销。

| 集合 | 写入与引用约定 |
| --- | --- |
| `levels`、`objects` | 关卡及 `kind: "area"` 的区域可写拓扑中心 `node: [x,y]`，独立于平面。缺少平面坐标的区域等待放置。用 `unset` 移除 `node` 可恢复自动位置。 |
| `passages` | `id`、`name`、`levelId`、`from`、`to`。起点与终点为同一关卡的不同区域，允许跨空间层。通路需要显式给出。`oneWay` 指定单向，`initial` 可为 `open`、`closed`、`locked`，`cost` 是非负成本，`doorId` 可关联门实例，`capsuleId` 可关联胶囊，`condition` 记录条件。 |
| `portals` | `id`、`name`、`levelId`、`floorId`、`x`、`y`。`objectId` 可锚定本层对象，`areaId` 表示区域，`targetId` 指向其他关卡的入口。可写 `enabled`、`returnable`、`condition` 和 `mode`。目标缺失时保留 `unresolved` 与目标名，连接停用。 |
| `kits`、`palettes` | 工程模板有 `id`、`name`、`category`、`members` 和 `links`。成员位置相对中心，区域和通路引用模板内部标识。每套快捷栏有名称及最多九个 `slots`，空位写 `null`，其余写 `{"type":"cap","ref":"fish"}` 或 `{"type":"kit","ref":"store"}`。工程模板和栏位随整个工作区交换。个人模板文件另用 `.level-kit.json`。 |
| `filters`、`bookmarks`、`schemes` | 均需所属 `levelId`。常用条件可以组合 `capsuleId`、`groupId`、`tag`、`areaId`、`floorId`、`layerId`、`attribute`、`value`、`component` 和 `override`。书签用 `floorId`、`x`、`y`、`z` 保存视口。图层方案用 `floorId` 和 `states` 保存每层的 `id`、`hidden`、`opacity`。 |
| `versions` | 仅明确选择携带快照时导出。`saved` 保留单关内容和历史定义，`aliases` 记录与当前工程的引用对应。不要改写历史或嵌套快照。历史图片从工程素材按标识读取。 |

批量布置用一个 `objects` 数组，每个实例给独立稳定标识、胶囊、所属层和精确位置。保留未改动的实例属性。以模板布置时，为成员生成新标识，重接组内区域及显式通路。交给外部 Agent 的任务可以写成下面这样。

> 在货舱内摆放两排各三个货箱，使用已有货箱胶囊。第一排从 (21, 15) 向右每 4 米一个，第二排向下偏移 3 米。增量只写六个新实例，保留所属区域和图层。若遇到墙或门，先列出冲突，不要挪动已有对象。

## 感知、巡逻与生成

先用[栈桥哨兵](examples/minimal.dynamics.level.json)核对每个引用。将[交替巡逻样本](examples/full.level.json)放入空工程，再导入[局部改动](examples/delta.dynamics.level.json)。只把第一只巡游鱼的警戒距离改成 9 米，第二只快进 7 秒，补给改成每波两组。预览里检查局部范围、巡逻安排和种子。保留共享定义和初始坐标。

### 范围

在 `items[].appearance.ranges` 定义默认范围。在 `objects[].ranges` 按范围的 `id` 覆盖，其他范围继续继承。用 `{"id":"sight","disabled":true}` 暂停这一项，删除局部项恢复默认。`unset: ["ranges"]` 恢复全部继承。增量中的数组是这次要保留的完整局部列表。跨关卡更新默认值前先核对影响。

- 每个范围提供 `id`、`name` 和 `shape`。`purpose` 可填视觉、听觉等用途。`block` 取 `sight`、`shot`、`direct` 或 `none`，分别检查视线、投射物、玩家直线通行或忽略障碍。
- `circle` 需要 `radius`，`ring` 再加小于半径的 `inner`，`sector` 再加 `arc`（0 到 360 度，不含 0）。`rect` 和 `capsule` 需要正数 `w`、`h`，`polygon` 需要至少三个相对中心的 `points` 坐标对。
- `dx`、`dy` 是本地偏移，`angle` 为顺时针角度，向右为零度。`follow` 默认开启，关闭后偏移和朝向都按世界坐标。`color` 用六位十六进制色值，`opacity` 为 0 至 1。

### 路线

- `routes` 写 `id`、`name`、`levelId`、`floorId` 和 `points`。`style` 取 `line`（仅两点）、`polyline` 或 `smooth`。`mode` 取 `once`、`loop` 或 `pingpong`。`direction` 取 `forward` 或 `reverse`，`start` 是从 0 计数的路线点索引。`offset` 是快进秒数。可带本层 `layerId`。
- 每个点有独立且稳定的 `id`、`x` 和 `y`。可写停留秒数 `wait`、到达朝向 `angle`、下一段速度 `speed`、到达行为 `behavior`、动作胶囊 `actionId`、事件名 `event` 和备注 `notes`。编辑点位要保留其他点及其标识。
- `patrols` 用 `id`、`levelId`、`objectId`、`routeId` 把同层实例与路线关联。一个实例最多一条安排。可写 `enabled`、`follow`、出发延迟 `delay`，并覆盖路线的起点、方向和快进。速度取路线点、安排指定值、`speedAttr` 引用的实例或胶囊数值、路线速度中的首个可用值。单位为关卡单位每秒，米每秒的属性自动换算。独立预览按轨迹回放并提示穿墙，无自动绕行。
- 局部导出可选 `scope: "routes"`。只要路线时带上坐标系、必要图层和动作胶囊。需要一同调整实例时选中实例导出，携带巡逻安排和路线。

### 生成器

`generators` 写 `id`、`name`、`levelId`、`floorId`、位置 `x`、`y` 和非空 `pool`。局部导出可用 `scope: "generators"`。

| 设置 | 约定 |
| --- | --- |
| 位置 `source` | `point` 使用自身坐标，`candidates` 另写坐标对列表 `points`，`area` 引用本层 `areaId`，`route` 引用本层 `routeId`。`layerId` 指定生成图层，留空时按内容选择。 |
| 内容与抽取 | 每项 `{"type":"cap","ref":"oxygen","weight":2}`，工程模板用 `kit`。`draw` 为 `fixed`、`random`、`weighted` 或 `bag`。权重大于零，无放回每波重置。`seed` 可用文字或数字。 |
| 数量 | 非负整数 `min`、`max`，上限 50,000，二者相同即固定数量。一次模板抽取计一组。`limit` 按现存组数限制，0 表示不限。 |
| 时机 | `trigger` 取 `start`、`timer`、`enter` 或 `event`。后两项另填 `regionId` 或 `event`。`delay` 为延迟，`loop` 决定重复，`interval` 为正数秒，`cooldown` 为最短冷却，`waves` 为波次数，0 不限。区域和事件重复时需要再次满足触发。 |
| 空间 | 默认 `avoid: true`，避开阻挡敌人的物体，`skipAreas` 是本层避让区域标识列表，`gap` 是同一生成器各组中心的最小间距。未满足时显示缺额，保留阻挡物。 |

生成器的临时结果不放进 `objects`。确实要固定位置时，在预览内点「转为固定」，核对组数和成员总数再确认。保留生成器配置，必要时另行停用。
