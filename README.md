# GuyZeus 导航

个人浏览器起始页：5 组共 23 个常用站点、三引擎搜索、深浅主题、实时时钟与键盘快捷键。
纯静态实现，全部逻辑在单文件 `index.html` 中，无框架、无构建步骤、无后端、无第三方 CDN 依赖；
`scripts/build-publish.mjs` 只是可选的本地发布清单核对工具，不参与页面运行。

## 本地预览

- 直接双击打开 `index.html` 即可（图标为相对路径，`file://` 下正常工作）；
- 或在本仓库根目录起一个静态服务器，例如：
  `python -m http.server 8080` → <http://localhost:8080/>

## 新增 / 删除一个导航项

导航数据集中在 `index.html` 页尾内联脚本的 `GROUPS` 数组（451–500 行），
页面加载时由 `renderGroups()` 同步渲染进 `<main>`；每个站点是一个对象：

```js
{ name: '示例', href: 'https://example.com', icon: 'icon/example.svg' }
```

1. 将站点图标（SVG）放入 `icon/` 目录；
2. 在 `GROUPS` 对应分组的 `items` 中增删一条 `{ name, href, icon }`（卡片文字、跳转地址、图标相对路径）；
3. 图标的 `alt=""`、`target="_blank"` 与 `rel="noopener noreferrer"` 由 `renderGroups()` 统一生成，无需手写；
4. 移动端按 2 列排布的 4 卡 / 7 卡分组需在分组对象上加 `two: true`（当前为 `tech` 与 `social`）。

增删分组时，还需同步顶部快捷跳转 chips（433–439 行）；键盘 `1–5` 跳组映射 `SEC_IDS`
已由 `GROUPS` 自动派生（620 行），无需再改。

## 主题

- 默认跟随系统偏好；`?theme=dark` / `?theme=light` 可在地址栏强制指定；
- 手动切换后写入 `localStorage`，下次打开沿用。

## localStorage 键

| 键 | 取值 | 用途 |
| --- | --- | --- |
| `nav-theme` | `dark` / `light` | 主题选择 |
| `nav-engine` | `bing` / `baidu` / `google` | 搜索引擎选择 |

读写均已包裹 `try/catch`：隐私模式等存储不可用场景下自动退回默认值，不阻断页面。

## 发布与开发产物

线上托管为 EdgeOne Makers，**推送到 `main` 即自动部署**，通常数秒内生效；无需手动发布，
也无需在控制台修改输出目录（2026-12-10 实测：推送后根页随即更新，线上内容哈希与新提交一致）。

部署范围是**仓库中已提交的内容**：

- 会上线：`index.html`、`icon/`、`robots.txt`、`sitemap.xml`、`LICENSE`；
  `README.md` 与 `scripts/` 等已提交文件同样可被直接访问（实测 200），其中不含敏感信息。
- 不会上线：`.gitignore` 中未跟踪的目录（`_backup/`、`_shots/`、`dist/`）。
  `_backup/` 与 `_shots/` 已于 2026-12-10 取消跟踪，线上对应 URL 现返回 404（实测）。

因此新增截图、QA 报告等开发产物时，直接放进 `_shots/`（或其它被忽略的目录）即可，
不要提交——「不进 git 即不上线」。

### 可选的发布集合核对

`node scripts/build-publish.mjs` 会在本地生成 `dist/`，仅包含
`index.html`、`icon/`、`robots.txt`、`sitemap.xml`、`LICENSE`，用于核对发布清单，
或未来需要「白名单发布」时配合托管平台使用。它不是部署必需步骤；`dist/` 已在 `.gitignore` 中。

## 许可证

本项目以 [MIT License](LICENSE) 授权，版权声明：`Copyright (c) 2026 GuyZeus`。
