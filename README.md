<img src="assets/icon.svg" width="64" height="64" alt="">

# capsule-board（胶囊关系脑图工作台）

零依赖、纯本地运行的浏览器胶囊关系脑图工具。双击或拖入浏览器打开 [index.html](index.html) 即可使用，数据自动保存在浏览器 `localStorage`。

## 主要功能

- **待处理池与胶囊**：新建或批量粘贴导入胶囊；每个胶囊支持名称、单个自定义分组、核心说明、备注及任意自定义键值属性（点击属性行眼睛图标可固定显示在画布胶囊表面）。
- **自定义分组与关系种类**：分组与关系连线种类均不限数量，支持增删、改名、改色；关系种类还支持实线 / 虚线 / 点线及默认箭头方向（单向 / 双向 / 无箭头）。
- **封闭系统（System）**：在画布上左键框选一批胶囊即可定义为系统（保存为该批胶囊及其内部关系的总和）。系统遵循封闭性约束：不允许存在系统外胶囊与系统内胶囊的跨边界连线；定义违规时会自动高亮违规连线与外部胶囊，并支持一键纳入关联外部胶囊。
- **导入与导出**：支持保存 / 打开工程 JSON、批量粘贴新建胶囊、导出结构 Markdown 与画布 SVG 矢量图。

## 常用操作与快捷键

| 操作 | 作用 |
| --- | --- |
| 按住右键拖动 / `Space` + 左键拖动 | 平移画布 |
| 滚轮 | 以光标为中心缩放画布 |
| 左键拖动空白画布 | 框选胶囊（按住 `Shift` 追加） |
| 悬停胶囊从四周圆点拖出 / `C` 键 | 建立关系连线（连线模式下 `Esc` 或右键退出） |
| `V` 键 | 切回选择模式 |
| `Cmd/Ctrl + D` / `Option/Alt` + 拖动 | 复制选中胶囊（保留内部连线） |
| `Cmd/Ctrl + C` / `Cmd/Ctrl + V` | 复制 / 粘贴选中画布胶囊 |
| `Delete` / `Backspace` | 删除选中连线、解散选中系统或将选中胶囊退回待处理池 |
| `Cmd/Ctrl + Z` / `Cmd/Ctrl + Shift + Z` | 撤销 / 重做 |
| `Cmd/Ctrl + S` / `Cmd/Ctrl + Shift + S` | 保存 / 另存为工程 JSON（HTTPS/localhost 支持直接原地保存） |
| `F` 键 | 适应画布视图 |

## PWA 静态部署（推荐）

项目已内置完整的 PWA 配置（[manifest.webmanifest](manifest.webmanifest)、[sw.js](sw.js)、多尺寸图标）与静态托管配置，全部采用相对路径，根域名或子路径均可直接部署。

### 方式一：GitHub Pages（已配置自动部署）

1. 将本仓库推送到 GitHub（默认分支 `main`）。
2. 在仓库 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**。
3. 推送后 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) 会自动完成发布。

### 方式二：Cloudflare Pages / Netlify / Vercel

直接连接仓库并将根目录作为发布目录即可（无需构建命令，构建输出目录填 `.`）。已提供 [_headers](_headers) 避免 CDN 缓存过期的 `sw.js` 与 `manifest.webmanifest`。

### 安装为独立离线桌面应用

部署完成后，在 Chrome / Edge 打开线上地址，点击顶栏「安装应用」按钮或地址栏右侧安装图标，即可安装为无地址栏、支持断网离线使用、可驻留 Dock / `Cmd+Tab` 的独立桌面工作台。

## 本地预览与直接打开

```bash
# 本地以 PWA 模式预览（Service Worker 需要 localhost 或 HTTPS）
python3 -m http.server 8080
# 然后访问 http://localhost:8080

# 或直接双击打开（无 Service Worker）
open index.html
```
