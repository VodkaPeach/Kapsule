# 核心循环与关系画布 v5 验收

[父规格 #33](https://github.com/VodkaPeach/Kapsule/issues/33) · [回归 #45](https://github.com/VodkaPeach/Kapsule/issues/45)

## 本地验证

整合版本的 12 套脚本共输出 59 组 PASS，全部以状态码 0 退出。真实样本用例已运行。截图复查覆盖三层环路的流转说明排布与窄屏工作区。

2026-12-24 在 macOS、Node.js 24.14.1、Playwright 1.61.1、Chrome 159.0.8154.113 上使用隔离浏览器配置。工作台直接打开本地入口，PWA 专项使用本机回环地址。文件句柄测试使用模拟对象。未执行部署、真实设备触控或其他浏览器验证。用户体验验收单独记录。

| 范围 | 证据 |
| --- | --- |
| #34 格式升级 | [v5](../../tests/v5.cjs)、[foundation](../../tests/foundation.cjs)、[instances](../../tests/instances.cjs) 覆盖旧版工程、快照、旧文件目标隔离、保存失败和恢复 |
| #35–38 环路与引用 | [cycle](../../tests/cycle.cjs) 覆盖拖出曲线、共享阶段、行内编辑、引用定位、删除预览、撤销、实际路径后退和按环路检查 |
| #39–43 关系与导出 | 同一脚本核对说明显示、归并方向及重复冲突、实例角色、外形、同源虚线、两种系统整理、SVG 与 Markdown |
| #44 展示 | 七种非空工作区组合在离线浏览器上下文中加载。核对省略内容、引用跳转、返回走查、特殊字符。原有 [delivery](../../tests/delivery.cjs) 验证独立文件、设备、场景与全屏展示 |
| #45 真实数据 | [offline-v5](../../tests/offline-v5.cjs) 只读本地 JSON 和同名归档字节，分别导入。核对 25 枚胶囊、51 个实例、50 条关系、6 个封闭系统、18 种关系种类的全部原有字段。对副本加入三层环路和旧快照，验证走查、引用、撤销、SVG 内容、断网保存后在新上下文重开，最后比对两份原件字节 |
| 既有流程 | mapping、touch、touch-edit、review、guide、integration 覆盖三端映射、素材、快照恢复、检查与指南等原有功能 |

## 复现

按[环境说明](acceptance.md#复现)准备 Playwright 和 NODE_PATH。KAPSULE_SAMPLE 指向本地两份同名文件的绝对路径前缀，省略扩展名。没有对应文件时，最后一项会报告 SKIP。真实样本及其截图留在仓库外。

```sh
export KAPSULE_PWA_TEST=1
for suite in foundation instances mapping touch touch-edit review delivery guide integration cycle v5
do
  node "tests/$suite.cjs" || exit 1
done
KAPSULE_SAMPLE="/absolute/path/to/sample" node tests/offline-v5.cjs
```

## 用户体验验收清单

- [ ] 打开旧版工程，核对关系和系统。新工作区应为空。首次保存选择新文件，保留原件。
- [ ] 在核心循环中画三条路径，复用同一个阶段，为它设置不同的默认去向。聚焦、改选和后退时应始终沿所选环路走查。
- [ ] 点阶段里的引用跳到关系画布，再返回核心循环。检查视口、走查步骤与分支历史。移除系统最后一个成员时，先取消，再确认并撤销。
- [ ] 同一系统中给两个同源实例设置不同角色。切换透视，确认同源虚线没有方向且不能建立跨系统关系。预览一次归并冲突，检查原数据未变。
- [ ] 勾选保留内部布局再按系统整理。比较整理前后的相对位置，撤销后取消勾选并重试。检查两份 SVG 和 Markdown 的可读性。
- [ ] 另存完整归档并断网重开。下载联合展示 HTML，检查切换工作区、分支走查、引用往返和三端设备。
