# SB-07 协作、交付与综合验收

[任务 #90](https://github.com/VodkaPeach/Kapsule/issues/90) · [父规格 #79](https://github.com/VodkaPeach/Kapsule/issues/79) · [八轮确认稿](../specs/state-behavior.md) · [文件、示例与复验步骤](../ai/behavior-json.md)

## 从一条鱼的修改开始

1. 在空白工程依次导入[引擎室关卡](../ai/examples/engine-room.level.json)和[行为](../ai/examples/engine-room.behavior.json)。从关卡中的巡游鱼 02 进入「状态与行为」。在「AI 任务」里只开放此实例的调查时长，保存本机记录，重开工程。
2. 从本机记录接收[示例回传](../ai/behavior-json.md#只改-02-号的调查时长)，使用任务实际标识。把 02 号的 5 秒改成 8 秒，同时尝试修改搜索步骤。预览排除共享步骤。应用后 01 号和方案仍为 5 秒，重复接收不再修改工程。
3. 再试一份任务。把本地时长改为 7 秒后接收 2 秒的建议，同时夹带启停、听觉、图上位置和全局时长修改。四项越界内容自动排除，冲突未解决前不能提交。取消选择时长会移除该冲突。重新选中并接受外部值，撤销后恢复到 7 秒。模型测试另验证了改成 2 秒后，第 1 秒听见异响，第 3 秒进入返回。
4. 直接导入共享默认值的修改时，先保留本地。选择「仅覆盖实例 · 巡游鱼 02」后，核对预览中的 7 → 8 秒。也可在适用时选择末级派生方案、创建独立副本，或明确更新全部使用方。副本只重接内部引用。更新共享定义会列出受影响的调用方、派生方案和实例。
5. 用[验证示例](../ai/examples/verification.behavior.json)打开「反例 · 过早返回」，在第一处差异截取第 4 至 5 秒。预期是返回，实际仍在追踪。核对证据再复制。仅分析的记录不能收取改动。另发修复任务后，可在导入预览中重跑相关用例，不改原工程。

## 沉船与离线交付

- 从「更多操作 → 沉船打捞验收」新建工程，选普通型巡游鱼，在「独立推演 → 验证」运行「取得遗物后，舱门封锁、两鱼分头返回」。在[货舱场景](../ai/behavior-json.md#沉船打捞验收)中，6 个对象运行 8 份方案，种子 274，时长 12 秒，20 条预期均满足。重复执行的事件日志一致。
- 看第 4 秒同伴报告与第 4.3 秒亲眼看到目标的区别。第 5 秒，宝箱的警报封锁舱门并触发闪烁，开箱被中断，游泳继续。两条鱼分别在第 8 和第 11 秒恢复巡逻。移除水密门的公共事件标识，仅保留同名事件，用例应失败。示例另有故意保留的检查反例，不参与货舱推演。
- 「交付」选择普通型巡游鱼，只附货舱及对应的用例。下载交互推演版 HTML 并单独打开。核对可注入事件、临时参数、单步、暂停和重启，运行用例时保留正在查看的现场。设计浏览版可平移缩放、切图、查详情和记录，没有执行入口。两版均在浏览器里检查了请求和存储写入，未发现外部请求或网页存储写入。
- 用验证示例分别下载八种格式。实际解析通用 JSON 的主体、复用与来源、参数和待接入操作，核对 Markdown 目录与转换表、CSV 内容、XLSX 工作表、SVG 四类图的结构和 PNG 单页及多图压缩包。检查 PDF 页数，并抽看 44 页样稿的目录、图和说明页。PDF 以图片分页，需复制或搜索文字时用 Markdown。
- 保存方案快照、推演记录和实验结果，在「历史占用与清理」按方案选择。下载精简副本，解包后重新读取，核对原件及工程快照未变。另测仅在下载副本中去除工程快照。确认在本工程清理后，一次撤销恢复所选内容。

## 逐组核对 Q1 至 Q112

下表列出代表性操作和证据。阶段记录保留当时的环境及限制，最终提交、脚本统计、性能读数和线上核验结果见[交付记录](https://github.com/VodkaPeach/Kapsule/issues/90)。

| 范围 | 核对内容 | 复验依据 |
| --- | --- | --- |
| Q1–Q8 | 沿用主体胶囊，一份主体有多套方案。实例覆盖独立，临时推演不写入设计 | [SB-01](state-behavior-sb01.md)、[关卡实例](../../tests/behavior-levels.cjs) |
| Q9–Q17 | 从单张状态图到树、规则表、时序图。组合调用、层级状态与并行方案 | [SB-02](state-behavior-sb02.md)、[复用](../../tests/behavior-reuse.cjs) |
| Q18–Q25 | 事件、变量与表达式、执行步骤、同刻排序、退出后计时和状态转换 | [高级定义](../../tests/behavior-advanced.cjs)、[独立执行](../../tests/behavior-simulation.cjs) |
| Q26–Q31 | 树更新、规则匹配、通道抢占、中断恢复、人工判断与暂停 | [SB-04](state-behavior-sb04.md)、[实验室](../../tests/behavior-lab.cjs) |
| Q32–Q37 | 视听阈值、目标记忆、锁定、同伴报告和直接感知的先后 | [SB-03](state-behavior-sb03.md)、[货舱](../../tests/behavior-salvage.cjs) |
| Q38–Q42 | 子图输入和返回、树的执行次序、规则输出及固定种子复现 | [组合](../../tests/behavior-charts.cjs)、[执行](../../tests/behavior-simulation.cjs) |
| Q43–Q46 | 派生与覆盖、个人库、共享影响、递归调用与不推进时间的循环 | [复用](../../tests/behavior-reuse.cjs)、[共享](../../tests/behavior-sharing.cjs)、[推演](../../tests/behavior-run.cjs) |
| Q47–Q52 | 工作区入口、资源与层级、节点、转换连线和路由 | [工作台](../../tests/behavior-workbench.cjs)、[几何](../../tests/behavior-geometry.cjs) |
| Q53–Q55 | 调整树序、规则单元格、时序与消息 | [图表编辑](../../tests/behavior-chart-edit.cjs) |
| Q56–Q60 | 属性来源、分屏、搜索定位、视图整理 | [编辑](../../tests/behavior-editor.cjs)、[视图](../../tests/behavior-views.cjs) |
| Q61–Q63 | 批量编辑、复制粘贴、键盘、拖动与多点触控 | [触控](../../tests/behavior-touch.cjs)、[图表触控](../../tests/behavior-chart-touch.cjs) |
| Q64–Q68 | 独立测试场景、注入事件、临时值、播放和单步 | [SB-04](state-behavior-sb04.md)、[场景](../../tests/behavior-lab.cjs) |
| Q69–Q75 | 断点、决策实际值、回退、分支、当时设计及重试 | [SB-05](state-behavior-sb05.md)、[历史](../../tests/behavior-history.cjs)、[调试](../../tests/behavior-test-lab.cjs) |
| Q76–Q78 | 固定巡逻和行为接管、寻路受阻、双向事件、关门与回退 | [SB-06](state-behavior-sb06.md)、[关卡离线稿](../../tests/behavior-joint-reader.cjs) |
| Q79–Q83 | 预期、四种判定、批量实验、取消与覆盖 | [验证](../../tests/behavior-verification.cjs)、[验证触控](../../tests/behavior-test-touch.cjs) |
| Q84–Q86 | 结构与时间问题、互相等待、不可执行分支、严重程度、人工确认与设计变化后重新核对 | [相邻合法案例](../../tests/behavior-diagnostics.cjs)、[工作台](../../tests/behavior-workbench.cjs) |
| Q87–Q88 | 方案快照、差异、历史依赖和恢复前备份 | [SB-03](state-behavior-sb03.md)、[版本](../../tests/behavior-advanced.cjs) |
| Q89–Q93 | 文件与粘贴、选区、依赖、断开再接回父方案、独立副本、次序冲突、重复导入和撤销 | [依赖](../../tests/behavior-dependencies.cjs)、[交换](../../tests/behavior-exchange.cjs)、[界面](../../tests/behavior-io.cjs) |
| Q94 | 跨调用方、共享变量与继承的间接修改，预览指定生效范围 | [影响与权限](../../tests/behavior-scope.cjs)、[应用位置](../../tests/behavior-return.cjs) |
| Q95–Q99 | 选择上下文、分析时间段、合法子集、检查与预跑、任务约束及示例 | [任务](../../tests/behavior-task.cjs)、[协作](../../tests/behavior-collaboration.cjs)、[规范](../ai/behavior-json.md) |
| Q100–Q102 | 通用数据、八种格式、两种单文件 HTML、筛选与只读边界 | [数据](../../tests/behavior-delivery.cjs)、[文件](../../tests/behavior-export.cjs)、[离线阅读](../../tests/behavior-reader.cjs) |
| Q103 | 保存、精简、历史与旧版副本迁移 | [历史占用](../../tests/behavior-storage.cjs)、[工程](../../tests/behavior-model.cjs)、[兼容](../../tests/v5.cjs) |
| Q104–Q107 | 已评审的独立原型、首阶段快速推演、七阶段分别验证共用能力 | [原型](state-behavior-sb00.md)、[首次交付](state-behavior-sb01.md)、[离线重开](../../tests/support/behavior-pwa.cjs) |
| Q108–Q109 | 本机任务重开仍受原授权约束，保留其他工作区和快照 | [回传](../../tests/behavior-return.cjs)、[权限](../../tests/behavior-scope.cjs)、[工程 v8](../adr/0018-project-format-v8.md) |
| Q110 | 普通型、胆小型、诱饵、水密门、潜水员和宝箱协作，另有独立反例 | [示例](../ai/examples/salvage.behavior.json)、[执行断言](../../tests/behavior-salvage.cjs) |
| Q111–Q112 | 三档性能、各阶段回归记录、按依赖交付与分支核验 | [状态图](../../tests/behavior-performance.cjs)、[其他图表](../../tests/behavior-chart-performance.cjs)、[回退](../../tests/behavior-history-performance.cjs)、[任务树](https://github.com/VodkaPeach/Kapsule/issues/79) |

## 额外对照

按 9 份完整行为示例的每个方案、每张图和每个可选对象分别交付，保留继承和合并生效内容各测一次。822 份交付数据均可生成文档，原工程逐项不变。另按全工作区和单方案导出，共对照 40 次随附用例，判定、每条预期结果与完整事件日志都和原工程一致。

第一次综合回归中，旧版工程测试在载入时误引入了依赖工作区交换的回传预览模块。迁移本身不依赖这个模块。移除测试入口的多余引用后，分别重跑 v4 快照、v5 草稿、v6 占位、v2 至 v7 迁移、工程保护和交换校验。正式编辑器与交换测试仍按原顺序装载回传预览。

## 设备、兼容和未测范围

- 本轮整合资源经济 EC-06 `308b304`，保留成长与解锁、数值推演和关卡设计的加载顺序、示例与离线缓存。工程仍为 v8、归档容器 1、工作区 JSON v1。公共格式见 ADR 0018，行为决策为 ADR 0037–0043。
- 使用 Draft 2020-12 检查仓库的 69 份工作区示例和 63 份实际导出，另查 131 份省略父方案、合并生效值、省略历史、用例或调用的导出与一份文档回传。另测局部方案误用工作区或单图范围、缺少范围、改为增量、使用错误标记，Schema 均拒绝。验证示例按单项选择和依赖组合执行 232 次导出、导入、规范化和重复导入。Schema 核对结构，标识、引用、授权、影响和冲突由程序另行核对。
- macOS 26.7.3，Apple Silicon，Node.js 24.14.1，Playwright 1.61.1。使用本机 Chrome 和 Playwright WebKit 实际渲染。Chrome 安装本地 PWA，断网重开后试实例回传和生成交互稿。独立 HTML 在 Chrome 模拟断网，WebKit 拦截网络请求。文件下载后读取真实字节。触控、屏幕尺寸和文件句柄由测试模拟。
- `$unslop` 评级为 Light。先把选择范围、共享修改的当前值和建议值、进度与不可用原因写清楚，再调整窄屏菜单和工具栏、放大勾选区、保留生成期间的取消按钮。复看任务、冲突、应用位置、清理、导出和离线操作。隐藏品牌并换成「打捞演练 · 甲组」，在浅色桌面、深色平板和手机重新操作。测量 320 至 1920 像素的 24 档宽度，两行工具栏均无横向溢出。另测横屏触控和深浅主题，未用实体手机。
- 性能样本为 50 / 300 / 1,500 个节点、100 / 600 / 3,000 条连接、30 / 200 / 1,000 行规则、5 / 30 / 100 个同时推演对象。编辑、图表和回退脚本分别运行，桌面读数只适用于这些样本。批量实验的取消和进度另作功能验证。
- 回传使用本地构造的数据，没有向外部模型发送工程。静态检查对固定超时、可判定的遮挡、直接互等给出依据，不能证明任意外部操作都会终止。二维场景未接入真实游戏引擎。未使用私人旧工程样本运行 `tests/offline-v5.cjs`，没有验证系统原生保存对话框或执行手动部署。

在已配置 Playwright 的仓库根目录，可用以下命令复现主要路径。

```bash
node tests/behavior-collaboration.cjs
node tests/behavior-dependencies.cjs
node tests/behavior-scope.cjs
node tests/behavior-salvage.cjs
node tests/behavior-diagnostics.cjs
for file in tests/behavior-{return,storage,export,reader}.cjs
do
  node "$file"
  LD_WEBKIT=1 node "$file"
done
KAPSULE_PWA_TEST=1 node tests/foundation.cjs
for file in tests/behavior-*-performance.cjs tests/behavior-performance.cjs
do
  KAPSULE_BEHAVIOR_PERF=1 node "$file"
done
```
