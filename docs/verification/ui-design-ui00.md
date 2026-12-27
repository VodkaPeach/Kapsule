# UI-00 沉船打捞界面原型评审

[打开界面设计原型](../prototypes/ui-design.html) · [八轮规格与阶段范围](../specs/ui-design.md)

**2026-12-27 用户确认原型通过，开始 UI-01 正式开发。** 用浏览器直接打开 HTML，无需安装、启动服务或登录。所有修改暂存在本页，刷新恢复沉船示例。原型不读写正式工程。此版本保留为交互评审依据。

## 评审方向

采用操作型工作台（Operate），切换到玩家视角后以体验游戏画面为主（Experience）。

- 给游戏策划在同一份设计里布置 HUD、复用触屏控件、检查告警与弹窗。
- 编辑工具紧凑、清楚、可追溯，随选中对象显示属性来源和实际影响范围。
- 工具区沿用 Kapsule 的点阵画布、蓝色选区和胶囊轮廓。游戏内使用海水、旧船体与潜水仪表的颜色和材质。
- 画面焦点是水下潜水员和沉船。正常时留出视野，氧气不足时突出告警与补氧入口。
- 从氧气胶囊追到随身瓶读数，再切到打捞场景核对哪些属性单独修改过。

## 建议先试的三条路径

1. **同一张地图，在打捞时缩小。** 选「探索」中的小地图，查看属性中的宽高。切「打捞」，地图从 172 × 172 变成 117 × 117，快捷道具栏隐藏，货箱旁出现进度。拖地图的角点，再回「探索」检查尺寸。回到「打捞」后点「恢复继承」，地图重新采用通用界面的当前值。只点宽度旁的回转箭头可单独恢复宽度。
2. **移动同一个控件。** 选「探索」的快捷道具栏，把编辑范围切到「控制方案基础」，调整位置。切到沉浸界面，验证它跟着移动。在「更多」里点「操作映射示例」，核对同一位置与第一格的补氧操作。改用左手操作，查看另一套控件的布局。
3. **丢弃遗物时缺氧。** 进入「状态预览」，点「丢弃时缺氧」。窄屏从「情境」打开。告警在确认框上方，默认焦点仍是「取消」。试按数字键，底层快捷栏应不响应。点「补氧」，随身瓶从 9 变为 49，确认框保留。按三次 `Esc` 或逐次点「返回」，依次回到物品详情、背包第三格的黄铜罗盘、探索画面。

## 继续体验

桌面按 `?` 或在「更多」里打开操作指南。窄屏从底部或横屏左侧打开图层、情境与属性。编辑器的缩放和手势只操作设计画布。玩家视角下点游戏内的按钮，点空白处可唤出玩家工具。

| 操作 | 可核对的结果 |
| --- | --- |
| 点场景栏「＋」，新建「进入沉船」，移动生命条 | 新场景继承通用界面，默认只编辑此场景。场景多于四个时改用下拉选择。新场景可经「更多」改名，撤销和重做保留各自的布局 |
| 选「空白方案」，拖入「氧气」胶囊。触摸时先点胶囊，再点画布 | 可选横条、环形或数字。重复放置后，把其中一个改为「基地储气罐」。拖底部随身氧气滑杆，基地读数仍为 460 / 500 |
| 选择界面图层，复制后按住 Shift 多选，或用多选按钮。对齐、编组再拖动 | 可一起移动、解组、锁定、显隐和调整层次。共享控件与背包功能面板保留原件。撤销恢复设计，重置预览只重置本次走查 |
| 切换手机与无开孔手机、横竖屏，再切换编辑范围 | 同尺寸预设的安全区独立。切换设备不自动改变编辑范围。更具体的设置生效时，可从来源切到对应范围。把元素移出安全区后，检查结果能定位该元素 |
| 在「界面流程」移除背包的「请求丢弃」跳转，运行检查。再点背包的连线点和丢弃确认页 | 能发现缺少入口，重新连线后可试走。移动流程图里的背包节点，游戏内的背包位置保持不变 |
| 「状态预览」里从正常探索点货箱，再交互三次。切到「撤离结算」并触发缺氧 | 打捞从 64% 推进到完成，只增加一次黄铜罗盘。撤离情境重新载入样例，显示 18 秒倒计时、物品总件数和收益，告警让开倒计时 |
| 在预览里依次把正常的随身瓶调到 18、17.5、18、24 点 | 默认低于 15% 告警，到 20% 恢复。第一次 18 点不触发，第二次 18 点仍告警，24 点解除。阈值按未舍入的比例判断 |
| 打开「反馈编排」，移动「视野边缘」，拖动右端调整时长，回到起点再播放 | 可调整横幅、边缘、仪表与提示音四条轨道，预览六秒，支持暂停和单步。声音默认关闭，开启试听才播放本地合成短音。减少动态效果可关闭脉冲与渐变 |
| 点「玩家视角」或按 `P` | 可用 `B` 打开背包、方向键选择、`Enter` 确认、`Esc` 逐层返回。用 `O` 切换缺氧，`1` 至 `5` 选择快捷道具，`E` 交互。系统全屏受浏览器许可限制 |
| 对照三种工作台布局，切换明暗、线框、空白和对比度辅助背景 | 宽屏底栏可切双栏、底栏和专注布局。窄屏优先保留画布。可临时选用本地 PNG、JPEG 或 WebP 底图 |
| 在「更多」中点「比较示例改稿」 | 使用本地候选模拟改稿。可单独采用打捞地图尺寸，示例排除越界的道具栏和补氧改动。没有发起 AI 请求 |

## 本地验证

2026-12-27 在独立工作树 `feature/ui-design` 验证，工作树基准为 `074e998a2c6c49379dc1a4e2dbb3f785163c3113`。原型使用内嵌图片、SVG、样式和脚本，交付文件共 939,743 字节，SHA-256 为 `9de6bf100424f3b937f1f5416c019b4640cd51124e60ddef4ac9467d55e7e2c2`。

使用 macOS、Node.js 24.14.1、Playwright 1.61.1 和独立浏览器配置，直接打开本地文件。通过临时脚本操作界面，另用组合检查核对几何与焦点。下表分开记录两类证据。

| 检查 | 结果与边界 |
| --- | --- |
| 桌面编辑 | Chrome 159.0.8154.113 与 Playwright WebKit 26.5 完成新建及切换场景、胶囊拖入、库存切换、图层编辑、连续修改数值、范围优先级、单项恢复、共享控件、设备切换、安全区、越界定位、底图导入、撤销与重做 |
| 走查与反馈 | 两引擎完成移除与重新连接跳转、缺氧时确认与取消、三级返回、使用最后一瓶补氧瓶时取消对它的丢弃、极端阈值、三次打捞、18 秒撤离倒计时、轨道移动和改变时长、六秒播放与暂停 |
| 本地文件与断网 | Chrome 在强制断网下打开、刷新和导入本地 JPEG。WebKit 强制断网时拒绝读取本地文件，加载、重载和选图改用拦截 HTTP 与 HTTPS 的普通文件模式，进入页面后恢复断网。两引擎均未观察到外部请求。受测路径未调用 Web Storage、IndexedDB 或 Cache Storage 的读写方法。刷新后回到示例初态 |
| 玩家视角与系统全屏 | 两引擎均可进入和退出玩家视角。WebKit 进入并退出系统全屏。Chrome 无头环境拒绝全屏请求并返回 `not granted`，已验证提示及保留玩家视角。未确认实体设备的全屏授权 |
| 宽窄屏 | 每个引擎核对 29 种视口、444 个界面状态。含 320 × 640、390 × 844、667 × 375、728 × 780、768 × 1024、844 × 390、1024 × 768、1440 × 900 和 1920 × 1080。覆盖四个视图、三种工作台布局、明暗主题及侧栏抽屉。检查范围内未发现工具按钮被挡、横向溢出或初始画面被缩放工具覆盖 |
| 示例组合 | 每个引擎计算 4 个场景 × 2 个非空界面方案 × 2 套操作 × 5 个设备 × 2 个方向 × 3 层页面 × 2 种氧气状态，共 960 组。检查当前页可见元素的安全区、外框交叠、告警位置、SVG 数值及确认框的可聚焦项。剔除容器与内容的有意嵌套后未检出异常。这是默认样例的几何和结构检查，未对 960 张画面逐张人工审图 |
| 触控模拟 | 两引擎均用触控模拟检查点选放置、改尺寸、切场景、打开抽屉、缺氧返回、反馈播放、转屏与玩家视角。Chrome 另在平板尺寸注入单指拖动、双指缩放和长按复制 |
| 可见性复核 | `$unslop` 分级为 **Light**。保留沉船画面和原有工具结构，修正窄屏标题、数字间距、横屏工具遮挡、告警遮住倒计时与返回层级措辞。复看同一批场景。遮去产品和工程名，将氧气仪表与小地图改名为「气瓶余量」「舱区图」，仍能通过打捞进度、胶囊、共享控件与「仅打捞」的覆盖关系辨认设计任务 |

### 模拟范围和未验证项

- 实际编辑使用内存中的设计数据。胶囊、随身库存、基地储气罐、操作映射与流程事件都取自示例。操作映射核对窗口读取同一组控件。空白方案从零开始，未预置这些控件。未接入正式操作映射的按键、手势和条件求值。
- 走查使用三张示例页面，背包网格和详情有独立焦点。告警、打捞、撤离和消耗使用演示规则。检查按当前页面和外框估算，无法判断所有遮挡是否合理。没有执行完整游戏推演。
- 玩家文案只是试排内容。正式版本、变量和批准状态仍由文案策划提供。改稿候选使用本地模拟数据，未新建文案审批或调用外部服务。
- 未验收实体手机、平板、手柄、设备振动、外放音质或系统 Safari。未测试旧工程迁移、工程保存、工作区 JSON、正式 AI 往返、现有应用回归或中大型工程帧率。没有修改正式应用、建立外部 Issue 或发布。

### 素材

本次用内置图像生成工具按下方提示词原创生成无界面的沉船底图，转为 JPEG 后内嵌在[单文件原型](../prototypes/ui-design.html)中。HUD、物品、进度、选区和提示为独立绘制的 SVG。工具图标沿用[现有关卡设计图标](../../assets/level-icons.js)的路径并补充所需图形。底图不包含编辑控件或玩家读数。

<details>
<summary>沉船底图的生成提示词</summary>

```text
An original, breathtaking hand-painted environment background for a high-end indie underwater salvage exploration video game. One continuous extra-wide LANDSCAPE 16:9 gameplay frame with absolutely NO game interface, NO graphic overlay, NO text, no borders or logos. Side-on, looking slightly down into deep water. Center-left at about x=40%, y=53%, a single small but very clearly legible full-body ADULT scuba diver in a muted dark graphite wetsuit, yellow-orange twin tank and fins, viewed from the side and slightly behind, swimming horizontally towards the RIGHT, blowing a slim trail of bubbles. The diver's length is 16 percent of the image width. Their torch sends a focused soft warm cone toward a small brass salvage case on the seafloor at x=63%, y=67%. Main subject on the right is the huge, stunning wreck of a rusted 1930s steel ocean liner, seen in three-quarter view, its broken bow rising from the sand, large holes, bent railings, crumbling masts and rigging, coral and kelp, a couple of tiny amber-lit portholes among many black ones. A gorge of submerged rocks, schools of silvery fish catching the light overhead and a few soft silhouettes of fish. Vast sense of depth. Upper center bright luminous shafts of cyan and aquamarine sunlight streaming diagonally through rippled water above, casting caustic light on sandy rocks. Rich turquoise midground behind the silhouetted diver, layered petrol sea blue distance, deep navy-blue foreground shadows, tiny rust orange highlights and restrained dim bioluminescent details. Moody, yet inviting and clearly visible, refined painterly textures with sharp designed silhouettes, high quality cinematic environment concept illustration, strong value composition, rich detail at the focal points, no obvious outlines. Darker, low-detail tonal framing on the outer left, bottom, and upper corners to leave natural breathing room for game elements to be added separately. Not a photograph or a poster. No HUD, no symbols, no typography.
```

</details>
