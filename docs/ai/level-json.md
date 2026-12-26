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
