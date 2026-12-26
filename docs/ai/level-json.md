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

`mode` 可选 `full` 或 `delta`。`scope` 可选 `all`、`levels`、`floors`、`layers`、`areas`、`selection`、`routes`、`generators`、`triggers`、`players`、`journeys`。只有完整工作区和指定完整关卡可选择替换。默认合并，省略字段保留本地值。只选区域会带上子区域与内部对象。默认附所需胶囊与素材。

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

## 事件与走查

在空工程导入[取零件](examples/minimal.events.level.json)，点走查并播放。另一种练习是先导入[完整沉船](examples/full.level.json)，再导入[封舱时间调整](examples/delta.events.level.json)。在预览核对警报延迟 4 秒，方案等待 4.5 秒，轻装侦察员的交互距离为 3。走查物品、临时存档点和时钟都留在本次尝试中。

### 触发器

`triggers` 每项需要 `id`、`name`、`levelId`、`event`、有序的 `responses`。可加 `condition`、`once`、`enabled`、`cooldown` 秒数、`required` 必需机关、`notes`。`node` 是事件图上独立的坐标对。导入时已有拓扑与事件节点默认保留本地排布，选择采用文件排布才更新。平面几何仍按设计值比较。

| `event.type` | 匹配字段 |
| --- | --- |
| `start`、`timer` | 关卡开始、开始后 `seconds` 秒。定时重复可加正数 `interval`。 |
| `enter`、`leave`、`stay` | `objectId` 指向区域。停留加 `seconds`，可重复。 |
| `interact` | `objectId` 指向具体对象，或用 `capsuleId` 匹配本关同源实例。可选操作名 `label`、耗时 `duration` 与动作胶囊 `actionId`。 |
| `gain`、`lose` | `itemId` 为物品胶囊。 |
| `spawn`、`remove` | 可用 `objectId` 或 `capsuleId` 限定来源。 |
| `arrival` | `routeId` 指定路线，可选 `pointId`。 |
| `state`、`custom` | `key` 指定状态名或事件名。 |

- `condition.op` 可用 `all`、`any` 和 `not` 递归组合 `args`，取反只接受一项。`text` 写入 `text`，等待策划判断。`area` 给 `objectId`。其他条件用 `cmp` 比较 `value`，保留数值、布尔、字符串类型。比较符为 `eq`、`ne`、`gt`、`gte`、`lt`、`lte`。
- `state`、`resource`、`attribute` 条件读 `key`。`item` 读 `itemId` 的件数。`time` 读经过的秒数。`door` 读 `objectId` 的 `open`、`closed` 或 `locked`。
- 响应 `type` 为 `enable`、`disable`、`show`、`hide`、`open`、`close`、`lock`、`spawn` 或 `remove` 时给 `target`。例如 `{"type":"close","target":{"kind":"object","ref":"door-a"}}`。开关会同步相关通路。`target.kind` 也可用 `capsule` 指同一胶囊全部实例，`area` 指区域内实例并可附 `capsuleId`，`tag` 用 `tag` 字段，`participant` 用事件参与者。`passage` 支持开关和启停，`trigger` 和 `generator` 支持启停，`spawn` 必须指定生成器。
- `give`、`take` 写 `itemId` 和正整数 `count`。`state`、`resource` 写 `key`，`mode` 为 `set` 或 `add`，给 `value` 或 `formula`。状态可直接 `toggle`。公式仅计算加减乘除、括号和数字变量，例如 `[氧气] - 3 * [负重]`。读取次序为时间、资源、状态、属性。未找到数值或除零会暂停。
- `emit` 与 `goal` 分别用 `key` 发送事件和达成目标。`delay` 把后续响应推迟 `seconds` 秒。`escape` 结束撤离。`custom` 仅展示 `text`，`manual` 暂停并交给人处理或跳过。可附 `actionId`。删除来源和目标后，相关规则会保留说明并停用，修复引用后再启用。

### 玩家与方案

`players` 每项给出 `id`、`name`、`levelId`、`floorId`、起点 `x`、`y` 和非空的 `modes`。每种移动方式有独立 `id`、`name`、正速度 `speed`，可引用 `actionId`。单位为本关的长度单位每秒。

- `objectId` 跟随起点对象，`areaId` 指定起始区域，`capsuleId` 复用玩家定义。`shape` 支持 `circle`、`rect`、`capsule`，宽高 `w`、`h`。`sight`、`arc`、`reach`、`hearing` 为视距、视角、交互距离和听觉距离。
- `inventory` 为 `itemId` 与 `count` 的列表。`states`、`attributes` 用名称到标量的对象。`resources` 列表给 `key`、初始量 `amount` 及非负的每秒消耗 `rate`。
- `known` 放已知对象标识。`showGoals`、`showEnemies`、`showItems`、`remember`、`hear` 控制已知目标、未发现敌人、隐藏道具、探索记忆、听觉提示。`screen` 为真时附 `screenW`、`screenH` 限制视野窗口。

`journeys` 每项有 `id`、`name`、`levelId` 及有序 `steps`，可指定默认 `playerId`。每一步给独立 `id` 和 `type`。`move` 填目标坐标与可选 `floorId`。`route` 给 `routeId`，可选 `reverse`。`passage`、`portal`、`interact` 分别给 `passageId`、`portalId` 和 `objectId`。`wait` 填 `seconds`。`activate` 给移动方式 `mode`。`choice` 的 `options` 逐项填写 `label` 与下一步标识 `next`。`custom` 给人工步骤 `text`。穿墙、取物距离不足等情况会停下并显示原因。

可单独导出 `scope` 为 `triggers`、`players` 或 `journeys` 的内容。保留不变的稳定标识，修改 `steps` 或 `responses` 时给出完整目标数组。局部修改时不要改变玩家引用的共享胶囊定义。

## 验证与节奏

先把[码头取件用例](examples/minimal.analysis.level.json)导入独立工程，点「用例 → 执行全部」。回到沉船样本，预览[降低初始氧气并加测一个种子](examples/delta.analysis.level.json)，核对用例和曲线后再应用。重跑才会产生新结果。

### 编写验证用例

`cases` 的每项给 `id`、`name`、`levelId`、`playerId`、`journeyId`、`seeds` 和非空的 `expects`。`journeyId` 引用当前玩家路线方案。`seeds` 填 1 至 128 个不同的数值或字符串，空字符串沿用各生成器的种子。可选 `limit` 为时长上限，默认 300 秒，最多 3600 秒。可选 `setup` 的每行给独立 `id`、`type` 和 `value`，在关卡开始前覆盖初始值。

| 配置类型 | 目标和取值 |
| --- | --- |
| `item` | `ref` 指向物品胶囊，非负整数 |
| `state`、`resource` | `key` 为名称。状态可填数、文字、布尔值，初始资源量为非负数 |
| `passage`、`door` | `ref` 指向通路或门实例，状态为 `open`、`closed` 或 `locked`。关联的门和通路同步变更 |

每个预期有独立 `id` 和 `type`。数值比较填 `cmp`（`eq`、`ne`、`gt`、`gte`、`lt`、`lte`）及 `value`。

| 预期 | 填写方式 |
| --- | --- |
| `exit`、`complete` | 成功撤离、完成方案步骤 |
| `goal`、`state` | 用 `key` 填目标或状态名。状态另给 `value` |
| `resource` | 用 `key` 填资源名，比较剩余量 |
| `time`、`exposure`、`multi`、`safe`、`distance`、`danger` | 比较总时长、累计暴露、最长多重暴露、最长连续安全、距离或危险区域进入次数。时间按秒，距离按米 |
| `item`、`spawn` | `ref` 指向胶囊，比较背包数量或生成数量 |
| `area`、`event`、`passage` | `ref` 指向区域、触发器或通路，比较进入、触发或通行次数 |
| `manual` | `key` 填人工判断标准，结果保留为待确认 |

单独导出 `scope: "cases"` 时，默认带上用例所属关卡的地形、对象、规则、巡逻和生成器，防止接收方缺少碰撞、取物或撤离条件。只带选中的用例和引用到的模型、方案。连到其他关卡的出入口需要同时处理外部目标。

自由走查转成用例时可以由编辑器给出 `commands`，此时允许省略 `journeyId`。若录制了自动推进，仍需引用方案。编辑器按当前设计执行，遇到分支和文字判断会暂停。不要生成代替用户的确认指令。关闭用 `enabled: false`。引用删除后，相关用例停用并保留 `missing`，修复后再启用。

### 节奏表和保存的结果

`journeys[].beats` 中每行给 `id`、`name`，可选 `play`、`purpose`、预计秒数 `seconds`、主观强度 `intensity`（0 到 10）。`stepId` 关联本方案的结束步骤，也可关联 `areaId`、`objectId`、`triggerId`、`routeId` 与其 `pointId`。`curve` 是按秒数递增的 `[秒数, 强度]` 列表。主观预期留给策划填写。替换步骤或路线点时保留既有标识，若删除锚点，请同步更正节奏段落。增量可用 `unset` 清除 `beats`、`curve`、`setup` 等可选字段。

`runs` 只用于交换已保存的历史记录，含当时的模型、方案、操作、空间层对应与 `result`。原始标识留在记录内，换工程时只转换归属、`floors[].live` 与 `links[].live`。后者保存历史模型、路线和录制操作的对象对应。缺少模型或路线时，转为用例需要重新选择。默认全量或单关导出省略记录和快照，需要时勾选历史或单独指定 `scope: "runs"`。`reviews` 保存问题标识、依据和确认或忽略的决定。任务上下文不含历史记录与处理决定。请勿用 AI 伪造两者。

「检查 → AI 分析与修复」和「用例 → AI 生成用例」仅在本地生成文本。核对本关范围、当前筛选的检查项、模型、种子、已有结果和允许变更的集合。分析返回文字。修复与用例任务返回工作区增量，粘贴后先看预览、同一字段的冲突与删除影响。已通过只涵盖实际执行的条件，不能推断所有随机结果。

## 只交出一个区域

选中「货舱」，点「AI 任务」，任务选「布置区域」。核对随附清单。样本的货舱包括区域本身和里面的 6 个对象，共用巡游鱼、货箱、岩石、氧气瓶 4 枚胶囊。清单列出相邻区域和水密门，方便检查通路。无需把驾驶室的内部布置交出去。

普通 JSON 和任务都可以调整依赖。默认附必要定义。选择「仅选中内容」会保留定位用的关卡、空间层与图层，并把缺少的定义列为外部引用。也可以手动扩展范围，或取消附带完整路线。局部内容用合并导入。替换只适用于完整关卡或整个工作区的完整文件。

| 字段 | 接收方如何处理 |
| --- | --- |
| `scopeInfo.focus` | 按集合名列出原选择中的标识。随附依赖不自动取得修改权限。 |
| `scopeInfo.external` | 记录 `kind`、`id`、`name`，有具体类型、关卡与空间层时也列出。名称供人辨认，不能据此把同名对象合并。 |
| `scopeInfo.connections` | 跨边界通路的名称、两端标识及门、通行条件等资料。保留方向。外部房间的完整内容由发送方决定是否扩展。 |
| `baseline` | 接收时保留。回传时以同一来源和标识比较各字段。删除用 `delete.objects` 等显式列表，省略一行不会删除它。 |

导入时可直接指定对应目标。缺必要引用的行及依赖这些行的内容暂存于工程的 `exchange.levelPending`，不进入正在编辑的关卡。从「JSON → 导入记录」继续关联，或补传同一来源的完整文件再核对。待解析时不能直接替换整关。带图文件也可稍后补齐精简交换的图片。

普通 JSON 可能提出修改共享定义。先看涉及的关卡、实例总数与实际变化数。只需调速度可选实例覆盖。名称、分组、引擎资源等属于定义，可保留本地，复制胶囊并改接本次实例，或确认更新共享定义。导入前会保留快照，整次确认可一次撤销。

## 任务文本与回传

「AI 任务」支持新建关卡、布置区域、调整敌人、规划巡逻路线、设计机关、分析、修复、生成用例和自定任务。选择目标与范围，按需补充要求。任务在本地生成，请自己核对后复制或下载。图片本体、工程快照、走查记录、处理决定、交付配置及共享资源标识不随任务发送。对象名、属性、规则和外部引用名称仍是工程资料。

任务末尾「本次任务数据」中，`data` 是按选择整理的工作区文件。`allowed` 限定可以写入的集合，`editable` 限定其中已有的标识。`protected` 和仅作依赖的定义保持只读。`allowDelete` 默认空，明确勾选后才允许提出移除对象。`modelId`、`journeyId`、`seed`、`issues` 与 `results` 给出本次检查依据。以当次数据中的标识为准，不要复制格式示例的标识。

- 分析任务返回文字。新建任务返回 `mode: "full"`、`scope: "levels"`，只新增一关，引用已选胶囊。其余写入任务只返回 `mode: "delta"` 的工作区文件，沿用 `source`、`scope` 和同步基准。不要回传外层任务描述。
- 在任务窗口点「粘贴返回内容」，或在同一会话用「导入上次任务结果」。这两处用本地留存的任务核对来源、可改集合、标识、引用和已有字段冲突。按区域布置的新增实例写入 `areaId`，放置中心和生成器的候选点要在任务发出时的范围以及合并后的范围内。复制或下载下一份写入任务会切换上次任务。重新打开工作台后，普通 JSON 导入仍有通用预览和共享保护，无法替你还原上次任务的额外限制。
- 「空间叠加」用绿色表示新增、红虚线表示移除、蓝箭头表示移动、黄色表示属性、紫色表示冲突。「左右并排」比较本地和拟导入的布局。「变更清单」可按区域、类型、变更筛选，点一行回图定位。取消新建的依赖时，必须依附它的新增项会随之跳过。删除仍需单独确认。

## 从约束生成候选位置

[最小布置示例](examples/minimal.handoff.level.json)可独立导入。在新工程试[完整沉船](examples/full.level.json)后，用普通 JSON 导入[货舱布置增量](examples/delta.handoff.level.json)，观察移动、转向、增加两个氧气瓶、移除一只货箱和更新图纸视图。此文件包含交付配置修改，超出单一布置任务的权限。

已知几何直接写 `objects`，坐标按关卡单位填写。要试排，在顶层 `placements` 数组中每条给出唯一的 `id`、`capsuleId`、`floorId`、`layerId`、`mode` 和正整数 `count`。一次合计最多 50,000 个。支持下列方式。

| `mode` | 位置依据 |
| --- | --- |
| `scatter`、`center` | 指定 `areaId`，在区域内散布，或从中心向外试排。 |
| `near`、`entrance` | 以 `targetId` 表示对象，入口也可用 `portalId`。用 `radius` 限定中心点距离。 |
| `wall`、`path` | 用 `targetId` 指定墙体或 `routeId` 指定路线。`offset` 为侧向偏移，`face: true` 时按切线方向叠加 `angle`。 |

`gap` 是同一条规则中新实例的最小中心距。`avoid` 默认开启，避开墙、实例及阻挡对象，并考虑本批已布置内容。`seed` 接受数字或文本，默认 1。相同输入、规则顺序与种子生成相同候选。空间不足时显示原因和数量，剩余实例待布置。缺坐标也没有规则的对象同样待布置。预览前可取消长计算。

规则展开为 `placement/规则标识/序号`，序号从 1 开始。不要另用相同标识写精确对象。确认后保存实际对象，后续可用其标识局部调整。未列出的旧实例不会因减少 `count` 而自动删除。运行中按波次投放请用 `generators`。

## 交付配置与资源

`deliveries` 每条包含 `id`、`levelId`、`name`、非空的 `views` 及 `include`。视图可选 `plane`、`topology`、`events`、`world`。显示选项为布尔值，可使用 `grid`、`coords`、`scale`、`names`、`routes`、`ranges`、`notes`、`beats`、`checks`、`reports`、`legend`、`background`。可选 `floorIds` 和 `layerIds` 只允许同关标识。`engine` 指定目标引擎，`unit` 是每米对应的引擎单位数，必须大于零。

`items[].engineRefs` 形如 `[{"engine":"Godot","key":"res://salvage/patrol_fish.tscn"}]`。每种引擎只保存一个标识，忽略大小写与首尾空白。资源标识随共享定义交换。导入引擎请用[交付说明](../level-delivery.md)里的 `.engine.json`，它与可重新导入工作台的 `.level.json` 用途不同。
