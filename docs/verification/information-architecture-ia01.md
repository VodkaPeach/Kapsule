# IA-01 工作区导航和工程入口

[总规格 #100](https://github.com/VodkaPeach/Kapsule/issues/100) · [任务 #101](https://github.com/VodkaPeach/Kapsule/issues/101) · [七轮约定](../specs/information-architecture.md) · [原型归档](information-architecture-ia00.md)

## 本轮交付

以 `f1ea0ed` 为基线，保留 v9 工程、归档格式 1 和工作区 JSON v1。关系画布、核心循环、状态与行为、成长与解锁、数值推演归入系统设计。关卡设计、操作映射与界面设计归入空间与交互。文案策划接入后再开放内容与叙事。个人收藏、最近五个工作区和快捷键只留在本机。

- 点当前名称选择工作区，两次点击可达任意已接入工作区。收藏按工程排序，支持拖动或箭头移动。可将当前收藏设为新工程的默认值。在顶部点双箭头或按反引号可在两个工作区之间往返。工作台设置可更换或关闭这个快捷键。
- 在输入框外按 `/` 可搜索工作区与文件操作。上下键切换匹配项，回车打开原流程。Esc 先清除搜索再退出。Guide 保留按工作区跟随、跨分类查找和侧栏切换，补充导航和工程操作。
- 工程名称旁的箭头打开管理面板，工程库仍负责新建和切换工程。保留现有左侧胶囊库、各区专用列表和原有编辑操作。从核心循环选中阶段或流转后可直接引用胶囊。现阶段素材和模板提供已有图片、设备布局和关卡模板入口，历史、交换和 AI 规范调用现有流程。
- 未提交数值表单仍可在放弃前取消切换。跨区保留草稿、重开现场和定位历史由 IA-02 接入。全工程对象搜索、共享素材和模板管理、统一时间线与 AI 任务以及并排工作区按 IA-03 至 IA-06 交付。

## 验收

2026-12-27 在本机 Node 24.14.1、Playwright、Chrome 159.0.8154.113 和 WebKit 26.5 使用一次性浏览器资料运行。使用旧格式合成工程、新建工程和沉船示例。未接入外部 AI、用户私有文件或生产环境。

| 场景 | 检查结果 |
| --- | --- |
| [导航](../../tests/navigation.cjs) | 分组直达、往返、收藏排序、按工程隔离和默认继承通过。搜索、Esc、可配置快捷键、输入框保护和模拟中文组词事件通过。 |
| 关卡与核心循环 | 用同一工程的氧气瓶加入「下潜准备」，未离开原阶段。撤销和重做后，工程入口仍打开核心循环的 JSON 导出范围。 |
| [保存与离线](../../tests/foundation.cjs) | 旧工程升级、快照和文件保护、冲突与存储异常通过。独立 Chrome 配置实际安装 PWA，断网重新打开，从导航器进入界面设计调整 HUD，并复查数值、行为、成长和关卡工作区。 |
| 现有操作 | 复查关系实例、循环、操作映射、触屏、Guide、工作区交换、冲突与导入记录，以及各编辑器的共享引用、撤销、局部选择和回传测试。旧测试在已打开工作区时直接使用该区，点当前名称打开导航器的行为由新测试独立验证。 |
| [导航性能](../../tests/navigation-performance.cjs) | 桌面离线测试混合了五枚胶囊、数值定义和关卡实例。预热四次后各采样 20 次，从点击到下一次浏览器帧回调的 P95 在 1 万对象时为 16.8 ms，在 5 万对象时为 17.2 ms。此项只测打开导航器。 |

### 界面复核

`$unslop` 分级为 **Light**。按当前任务名称统一工作区、工程管理面板和工程库的文案，操作注明作用范围。实际复看 1440、1130、820、640、390 和 320 像素宽度，覆盖浅色、深色、横屏、空列表、收藏、项目切换及胶囊引用。修正桌面末尾半个快捷入口、当前名称换行和关闭按钮位置。将同样场景换名为「深海调查」及「氧气瓶 <B> & 空气」后复测，特殊字符原样显示。浏览器模拟触屏与输入法事件，未使用实体手机、平板或系统输入法候选窗。

### 复跑

```sh
node tests/navigation.cjs
LD_WEBKIT=1 node tests/navigation.cjs
KAPSULE_NAV_PERF=1 node tests/navigation-performance.cjs
KAPSULE_PWA_TEST=1 node tests/foundation.cjs
for suite in guide instances cycle mapping touch touch-edit delivery exchange-ui exchange-store exchange integration level-editor level-touch level-layout level-transfer level-versions progression-editor progression-touch progression-layout progression-merge economy-editor economy-layout economy-exchange-browser behavior-editor behavior-touch behavior-exchange behavior-return ui-authoring ui-editor ui-touch ui-compat ui-exchange; do
  node "tests/$suite.cjs" || exit 1
done
for suite in level-touch ui-touch behavior-touch economy-layout progression-touch; do
  LD_WEBKIT=1 node "tests/$suite.cjs" || exit 1
done
```
