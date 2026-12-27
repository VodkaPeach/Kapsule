# 界面设计 JSON 与 AI 生成规范

在「界面设计」点 **JSON**。可以选择整个工作区、某个界面方案或页面等范围。整个工作区包含界面方案、游戏场景、设备、布局调整和搭配所用的控制方案，附上引用的胶囊和图片。新设计可从[最小示例](examples/minimal.ui.json)起步。要试分场景修改，请先导入[探索和打捞](examples/full.ui.json)，再预览[打捞地图增量](examples/delta.ui.json)。

## 给协作者的任务示例

> 保留探索的地图和快捷道具栏。仅在打捞将小地图改为 80 × 80。沿用给出的来源和对象标识，返回界面设计工作区的增量 JSON。只改地图的场景覆盖，保留其他属性、手势、槽位、停用记录和胶囊。

示例的增量只需要下面一行调整。`values` 是完整的新属性集合，若这一行原来另有边框色，也要原样带回。需要恢复继承时，移除对应属性即可。

```json
{
  "type": "kapsule-workspace",
  "version": 1,
  "workspace": "ui",
  "mode": "delta",
  "source": "ui-dive",
  "uiLayouts": [
    { "id": "map-width", "values": { "w": 80, "h": 80 } }
  ]
}
```

真实工程请从本次导出取得 `source`、`id` 和 `baseline`。上例只与配套的完整示例共用来源。AI 生成规范默认只给规则和示例。勾选附带工程信息后会提供本次工程的标识、名称、界面节点、位置与覆盖等引用信息。复制前可在文本框核对。图片内容、备注和历史快照不进入提示词。

## 集合和归属

沿用[通用规则](workspace-json.md)与 [JSON Schema](workspace.schema.json)。`scope` 默认 `all`，`mode` 默认 `full`。局部交换见下文。完整文件至少包含下表之一。为今后可能引用或修改的每个对象提供稳定的字符串 `id`。不要通过名称推断两个对象相同。

| 集合 | 要写的内容 |
| --- | --- |
| `gameScenes` | `name` 和 `links`。每个关联写 `planId` 与该控制方案内部的 `sceneId`。允许空数组，同一套控制方案最多关联一次。 |
| `uiPlans` | `name`，可设推荐控制方案 `recommendedId`。配套界面以 `sourceId` 指向控制方案，使用其中标为 `hud: true` 的节点和原有场景底图。独立界面用自己的 `nodes` 数组，只放 HUD。 |
| `uiDevices` | `name`、`w`、`h`、`left`、`right`、`top`、`bottom`、`round`、`cut`。开孔选「无」「开孔」「刘海」「灵动岛」。相同尺寸的两台设备使用不同标识。独立设备标识避开内置比例和 `@` 前缀。 |
| `uiLayouts` | `kind`、`nodeId`、`scope`、`values` 和下表的范围标识。只有局部新增图层使用 `created: true`。同一图层只能有一个新增范围。 |

控制方案、触屏控件和输入绑定沿用 `plans`。同一控件只存一处。`quick/1` 是控制方案内 `quick` 道具栏的第 1 格。`changes.work: null` 表示在操作场景 `work` 停用该绑定。以 `hidden: true` 隐藏道具栏不会改写输入绑定。`items` 中任意胶囊都可用作 HUD 的 `capsuleId`，操作绑定目标仍须满足动作或道具资格。

节点用 `x`、`y` 表示中心坐标，`w`、`h` 为正尺寸。常用 `type` 包括血条、氧气条、地图、数字、横条、环形仪表、分段指示器、进度条和道具栏。`sample` 可填 `"85/120"`。`parentId` 指向同一界面中的容器。`anchor` 取 0 至 8，按从左到右、从上到下的九宫格顺序排列。`ref` 为参考屏幕，`relative` 取 `safe`、`screen` 或 `parent`。颜色用 `#RRGGBB`，`alpha` 为 0 至 100。

## 覆盖如何生效

基础值直接写在原节点上。`kind: "hud"` 的归属标识为 `uiId`，`kind: "control"` 的归属标识为 `planId`。`nodeId` 在所属方案内查找。按下表顺序逐项应用相同属性，后面的值优先。未调整的属性继续继承。

| `scope` | 除归属标识之外需要的标识 |
| --- | --- |
| `scene` | `gameId` |
| `pair` | 补齐 `uiId` 和 `planId` |
| `device` | `deviceId` |
| `combo` | `gameId`、`uiId`、`planId`、`deviceId` |

设备可以引用命名预设或内置比例，例如 `16:9`。命名和内置设备转向时带 `rotated: true`。方案屏幕的尺寸键如 `@975x450`，原节点 `overrides["975x450"]` 沿用旧工程语义。设备和完整组合的尺寸与位置使用目标屏幕坐标。场景及搭配的尺寸与位置使用参考坐标。

配套方案底图沿用控制方案内 `backgrounds` 的操作场景标识。尚未关联操作场景时，配套界面在 `extra` 中按游戏场景标识保存底图。独立界面使用 `backgrounds` 和游戏场景标识。通用底图的键为空字符串。`media` 使用工程内的素材标识，「精简素材」只保留名称和引用，可在后续导入中补图。

## 预览和冲突

- 选择完整内容，或从快照、已有导入来源生成增量。省略的记录和字段保留原值，数组字段传入完整新数组。清除可选字段用 `unset`。请保留工作台生成的基线，用于识别双方同时改动。
- 玩家画面的坐标、尺寸、图层和显隐参与合并。预览可核对画面、变更对象与共享影响。修改已有方案的操作场景或绑定会提示操作映射受影响。先处理冲突，再应用。
- `delete` 只接受上述四个界面集合，列出对应标识并在预览中确认。请同步处理残留引用。界面文件不能直接删除共享胶囊、控制方案和图片。需要恢复时可整体撤销或使用导入前快照。
- 原有 `workspace: "mapping"` 文件仍可打开，导入会补齐配套界面与场景。要保留多套界面的搭配、所有场景调整和设备预设，请交换 `ui` 文件。换机或备份完整工程时用 `.kapsule`。

## 复用与素材

[共享仪表与样式](examples/library.ui.json)把仪表设为组件实例，依次读取组件、样式、主题和实例自己的属性。即使更换皮肤，仪表的局部圆角仍为 12。要改同一类仪表，请更新定义或共享样式。只调整指定页面时，保留实例标识和原有局部属性。

| 集合 | 规则 |
| --- | --- |
| `uiComponents` | `parts` 的每一项含局部 `id` 和完整 `node`，可用 `parent` 指向同一组件内的容器。`variants` 用 `partId` 调整 `values`、`dx`、`dy` 和 `omit`。 |
| `uiStyles`、`uiThemes` | 样式用 `values`，主题用 `rules` 对应 `styleId` 和 `values`。图层和界面方案分别用 `styleId` 和 `themeId` 引用。 |
| `uiAssets`、`uiFiles` | 图片经 `mediaId` 指向 `media`，字体或声音经 `fileId` 指向含 `mime` 的文件。来源、作者、授权、标签和备注归素材。用 `distribute` 明示可随交付分发，禁止按文件名推断授权。 |
| `uiWaivers` | `name` 记录有意重叠的原因，`stamp` 来自实测画面。不要代替设计者创建或确认说明。 |

图层的 `componentId` 和 `partId` 选择组件成员。同一组实例沿用 `placementId`，复制整组时使用新的组标识。`ownProps` 只列出明确改过的属性。`variant` 可按场景和设备切换。容器的 `arrange.mode` 支持 `free`、`row`、`column`、`grid`、`wrap`、`ring`，`columns` 等于 0 时按 `cell` 和可用宽度自动分列。自动布局内移动容器或调整间距，不单独写死子项位置。

`assetId`、`fontId` 分别引用图片和字体。`imageMode` 调整缩放、裁剪、遮罩、叠色和序列帧。旧的 `icon` 和底图 `id` 仍指向实际图片。替换一处时新建素材引用，不能只凭内容相同更新其他用途。精简文件省略图片、声音和字体的字节，留存原始标识。含文件的完整工程归档可离线重开。

## 数据、状态和空间

[临时预览氧气警报](examples/preview.ui.json)从图层示例读取当前值，把最大值定为 120。在「状态预览」里选「余量 5%」会看到 6/120 和危险色。希望展示真实随身瓶时，先从目标工程确定库存标识，再修改仪表的 `sources`。

- `uiDisplays` 用 `sources` 分别声明 `current`、`max`、`time`、`threshold`、`input`、`text`。`format.channel` 选择要呈现的那一项。`displayId` 挂在图层或组件成员上。直接输入用 `literal`，沿用图层示例用 `sample`。`stock` 和 `capacity` 以 `modelId`、`stockId`、资源 `capsuleId` 指定库存。只有一个资源标识且存在多个候选库存时，必须让策划选择。
- `definition`、`binding`、`attribute` 分别读取数值定义、已绑定的数值属性和胶囊属性。`subject` 可选 `player` 或 `equipment`，取值对象随预览条件变化。`input` 读取操作映射的生效输入位。外部模型与关卡对象沿用来源工程中的标识，跨工程时需重新核对，界面文件不会生成相应库存或关卡。
- `states` 每项有局部 `id`、`name`、`when`，可加 `match`、`until`、`hold`、`repeat`、`priority` 和 `values`。`percent` 按原始比例乘 100 判定。`when` 默认全部满足，`until` 任一满足即可解除。`hold`、`repeat` 按秒计。属性冲突时优先使用优先级更高的规则。显示精度、进度延迟和增减量均不参与原值计算。
- `uiPreviews` 可保存 `overrides`、`flags`、`event`、`elapsed`、取值对象和走查位置。推演取样同时核对 `modelId`、`step` 和 `eventId`。最近试算在当前编辑会话中有效，另行打开后需要复核。预览没有权限改写来源设计。
- `uiWorlds` 的 `mode` 取 `screen`、`follow`、`world`、`edge`、`map` 或 `art`。`worldId` 对应一组地图或空间设置。已知信息受关卡玩家配置约束，展开画面不扩大可见权限。自定义轮廓点以图片宽高百分比表示。

## 游戏页面与流程

[丢弃确认与缺氧告警](examples/flow.ui.json)包含两个面板、一个不接收焦点的告警和可重放的走查用例。进入「界面流程」后打开「验证用例」，重放「缺氧时仍可取消」。

- `uiPages` 保存页面定义。`nodes` 是页面独有的图层，导入时补齐 `hud` 和 `pageId`。`uiLayouts.kind` 为 `page` 时用 `pageId` 与局部 `nodeId` 定位。触屏控件仍引用控制方案，`input` 按 `pass`、`block`、`allow`、`deny` 决定底层操作，用 `allow[].capsuleId` 分别指定允许或阻断的目标。
- `under` 设置底层画面，`time` 决定游戏时间。`priority` 高者在上，`passive` 页不夺取焦点。`group` 与 `policy` 用于互斥、替换、排队或打断。`interaction.directions` 中的目标为同页图层局部标识。`navigation` 可把内置确认、返回、方向与标签页操作关联到已存在的动作胶囊。没有关联时仍可直接走查。
- `uiFlows.nodes` 仅保存流程图坐标。`startPageId` 为空表示游戏画面。`uiRoutes` 的 `flowId` 指定流程，`fromPageId` 指定来源页，`originPageId` 可限定从哪个入口打开，`anyPage` 可用于全局告警。`trigger` 与 `effect` 分别表示触发方式和响应，`when` 沿用状态条件。请求使用 `request` 标识，`result` 分为 `waiting`、`success` 和 `failure`。响应仅用于走查，不能直接扣除库存。
- `uiCases` 保存上下文、初始预览、步骤和预期结果。`type` 为 `nav` 的步骤使用 `nav` 字段，`input` 使用 `platform` 与 `keys`，`event` 使用 `event`，`tick` 使用 `seconds`。执行时会重建每层页面的焦点、标签页、筛选和滚动状态。跨工程改写胶囊、页面与方案的标识时，图层局部标识和操作槽位保持不变。

## 动效、反馈与分步教学

[压舱阀告警和检查教学](examples/feedback.ui.json)将一次进水事件关联到三个反馈渠道与一个教学步骤。音频暂缺，切换到「仅看字幕」仍可核对声音方向与字幕。

- `uiMotions.frames` 使用 0 至 1 的相对时刻 `at`，按时间递增，`values` 只设置本帧参与插值的属性。水平和垂直移动是偏移量。`alpha` 使用 0 到 100，`fill` 与 `mask` 使用 0 到 1。每一段按起始帧的缓动、轨道缓动或预设缓动计算。
- `uiFeedback.tracks` 各自设置 `channel`、`delay`、`duration`、`strength` 和 `clock`。时间使用秒，`ui` 表示界面时间，`game` 随游戏减速和暂停。`targets` 使用界面方案、控制方案或页面引用和局部图层标识。音频用 `assetId` 关联真实本地素材。没有文件时保留时长、字幕和设计说明。
- 轨道按渠道与 `group` 处理同组冲突。`policy` 可取 `parallel`、`merge`、`queue`、`drop`、`preempt`、`replace` 或 `cancel`。`ttl` 限制排队时间，`cooldown` 控制再次播放，`until` 指定中断事件。`uiPreviews.access` 可保存缩放、色觉、静音、字幕和减弱刺激的预览选择。
- `uiLessons.steps` 的 `complete` 决定完成条件。`independent` 需要收起提示再成功。`interrupt` 可设置紧急告警后的恢复方式。`uiCases` 可以包含教学操作与外部响应。不得把示例、字幕、波形或模拟手柄响应标记为玩家已经操作或设备实测。

## 文案试排与批量检查

[进水告警窄屏检查](examples/language.ui.json)用示例值替换倒计时变量，并在旋转后的长屏上模拟文字增长。示例未包含译文或审批结果。打开「资源 → 检查多种布局」，重跑「舱室告警试排」。

- `uiLanguages` 用 `locale` 选择语言，`direction` 可设 `ltr` 或 `rtl`。`mirror` 控制布局镜像，`fonts` 按优先级列出 `fontId`。`uiPreviews.types` 可保存 `languageId`、`edition`、`growth`、`stress` 等试排条件。`edition` 分为 `formal`、`candidate` 和 `latest`。模拟增长和极端文本不改原文。
- `uiCopyLinks` 使用文案策划的 `entryId`、`usageId`、`variant`，可指定候选 `revisionId` 和短版 `shortVariant`。图层、教学步骤、反馈轨道与操作提示通过 `copyId` 引用它。`variables` 用 `key` 关联正文中的 `{变量名}`。可选择示例、显示数据、当前值、最大值、胶囊名称、素材图标或按键。`**文字**` 会强调显示。`sample`、`feedback`、`limit` 用于试排和提出修改建议。
- `fit.order` 依次尝试 `wrap`、`grow`、`shrink`、`short` 等方式。用 `maxW`、`maxH`、`lines`、`min` 约束宽高、行数与字号。`short` 只使用已批准且位置可用的短版。`scroll`、`ellipsis` 或 `strict` 只能放在最后，保留全文。素材内固定文字在 `uiAssets.copyRefs` 逐项登记使用时的版本、语言和位置。引用过期时需检查图片、字幕或录音本身。
- `uiChecks.situations` 保存画面组合，按 `sheetRef`、`planRef`、`gameRef`、`pageId`、`previewId`、`languageId`、`deviceRef` 或内置 `device`、`rotated` 和 `input` 还原情境。`which` 允许 `all`、`visual`、`input`、`text`。不导入检查执行历史。人工说明只适用于完全匹配的重叠问题。
- 交换文件只携带文案引用与界面设置。收到 AI 改写时，交给文案策划创建候选并审核。目标工程缺少对应文案库、版本或审批时，明确标为未验证。

## 只交付选中的页面或方案

先导入[背包面板](examples/page.ui.json)，再预览[只改背包遮挡与优先级](examples/page-delta.ui.json)。完整文件与增量都保留相同的 `source`、`scope` 和 `uiScope.ids`。在来源工程内用新快照或上次导入记录生成增量，避免手写比较基准。

| 选项 | 用法 |
| --- | --- |
| `scope` | `all` 表示完整工作区。也可用 `uiPlans`、`uiPages`、`uiComponents`、`uiFlows`、`uiFeedback`、`uiMotions`、`uiLessons`、`uiCases`、`uiChecks`、`uiPreviews` 或 `uiDeliveries`。 |
| `uiScope.ids` | 局部交换时写本次选中的对象标识。局部增量即便只修改依赖，也须写明这些对象。 |
| `uiScope.include` | `linked` 附带依赖。`related` 另带有关流程、反馈和用例。`only` 只保留所选对象、它们的局部覆盖与引用标识，须回到原工程或已经匹配过依赖的目标工程。 |
| 素材 | 精简导出省去文件数据，保留引用。工程模板、个人模板、方案快照和本机任务均不进入工作区 JSON。 |

局部文件里的场景关联只覆盖随文件携带的控制方案。一个页面引用的公共样式还用于其他页面时，可以保留本地值、明确更新所有使用处，或在完整导入中选择新建副本。删除仅限范围内的对象及其自有记录。不要把未选的对象写入 `delete`。

## 保存与交换交付设置

[横竖屏交付示例](examples/delivery.ui.json)只带出一套仪表。要同时走查背包与弹窗，先导入[界面流程](examples/flow.ui.json)，再应用[随身瓶与交付设置增量](examples/delivery-delta.ui.json)。进入「交付」选择「背包打开时缺氧」，核对两个画面。游戏接入使用另一种文件，见[通用引擎数据 v1](ui-runtime.md)。

`uiDeliveries` 每项有 `id`、`name` 和至少一个画面。`situations` 的数组顺序就是离线交互稿和设计文档中的画面顺序。

| 字段 | 取值与用途 |
| --- | --- |
| `sheetRef`、`planRef`、`gameRef` | 画面的界面方案、控制方案和游戏场景。独立界面可以不带控制方案。 |
| `pageId`、`flowId`、`themeId`、`previewId` | 起始页面、流程、主题与预览条件。需要复现临时读数或弹窗焦点时，先在交付设置中保存该画面。 |
| `device`、`deviceRef`、`rotated` | 预设比例或独立设备标识，二选一。`rotated` 为布尔值。 |
| `input`、`model` | 输入用 `touch`、`keyboard` 或 `gamepad`。手柄型号可用 `Xbox`、`PlayStation` 和 `Switch Pro`。 |
| `languageId`、`edition`、`growth`、`stress` | 试排语言，正式稿 `formal`、指定候选 `candidate` 或最新稿 `latest`。扩长百分比选 0、30、50、100。极限内容可选 `normal`、`username`、`item`、`digits` 或 `subtitle`。 |

下列字段属于整套交付设置。

- `format` 可选 `html`、`engine`、`png`、`svg`、`pdf`、`md`、`csv`、`xlsx`、`bundle` 或 `workspace`。整套 ZIP 不包含可编辑的工作区 JSON。`notes` 是随交付发出的说明。
- `layout` 取 `rules` 保留继承和覆盖，取 `resolved` 展开生效布局。`images` 取 `scene`、`flow` 或 `both`。`background` 取 `game`、`flat` 或 `transparent`。`width` 选 800、1200、1600、1920、2400、2560、3200、3840 或 4096。`safe` 和 `hits` 控制安全区和触控范围。
- `mode` 取 `draft` 或 `formal`。正式交付仍要当场复核待处理项。`all` 为真时包括整个界面工作区，默认限于所选画面和依赖。`embed` 只允许附带可分发的文件，其他素材保留引用。`legacyImages` 在文件中填 `false` 或省略。要附带尚未登记许可的操作映射图片，交付人须在当次导出中明确确认。
- AI 任务可调整获准的画面条件。新增交付设置限定草稿，`embed`、`legacyImages` 和 `all` 均设为 `false`。任务不能扩大现有交付范围、代确认文件许可或把草稿改为正式交付。文件中也不接受批准记录、发布指令或自行填写的检查结论。

## AI 任务与逐项审阅

在「资源 → AI 任务」选从零生成、局部修改、比较候选或修复检查问题。写明目标，核对要提供的内容、允许修改的图层和类别、可新增的集合与删除权限。任务和权限记录留在本机当前工程。复制或下载后自行发送。返回文件只沿用任务里给出的文件头与 `uiTaskId`，不得在回传中扩大权限。新建任务使用 `full`，其他任务用 `delta`。可在同一任务中并排比较两份回传，并在候选上试走查。

例如只允许改打捞地图和补氧按钮，就使用对应的 `uiLayouts` 覆盖。需要限制在指定界面和控制方案搭配时，用带设备和场景的 `combo`。不要改动通用触屏按钮、操作绑定或其他方案的 HUD。锁定图层、范围外的改动与未经授权的共享修改会被排除。引入未提供的依赖不会获得写入权限。

导入时分别核对玩家画面、界面逻辑和编辑器排布。默认保留本地流程图排布。可逐项选择、叠加画面、切换情境并启动临时走查。新增页面需要的新样式不能单独跳过。两端同时修改同一属性时需要处理冲突。确认应用前，试走查不会修改工程。应用后可一次撤销。
