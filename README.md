# GuyZeus 导航

个人浏览器起始页：5 组共 24 个常用站点、三引擎搜索、深浅主题、实时时钟与键盘快捷键。
纯静态实现，全部逻辑在单文件 `index.html` 中，无框架、无构建步骤、无后端、无第三方 CDN 依赖。

## 本地预览

- 直接双击打开 `index.html` 即可（图标为相对路径，`file://` 下正常工作）。
- 如需模拟真实部署环境，可在仓库根目录起一个静态服务器后访问，例如：
  `python -m http.server 8080` → <http://localhost:8080/>

## 新增 / 删除一个导航项

导航数据硬编码在 `index.html` 的 5 个 `<section class="group">` 区块中（约 445–497 行），
每张卡片形如：

```html
<a class="tile" href="https://example.com" target="_blank" rel="noopener noreferrer"><img src="icon/example.svg" alt=""><span>示例</span></a>
```

1. 将站点图标（SVG）放入 `icon/` 目录；
2. 在对应分组内复制一行卡片，修改 `href`、`img src` 与 `span` 文字；
3. 图标仅作装饰，`alt` 保持空字符串（名称已由可见文字提供）；
4. 外链必须保留 `rel="noopener noreferrer"`。

增删分组时，还需同步两处：顶部快捷跳转 chips（约 437–443 行）与键盘 `1–5`
跳组映射 `SEC_IDS`（约 582 行）。

## 主题

- 默认跟随系统偏好；`?theme=dark` / `?theme=light` 可强制指定（写入地址栏参数即可）；
- 手动切换后写入 `localStorage`，下次打开沿用。

## localStorage 键

| 键 | 取值 | 用途 |
| --- | --- | --- |
| `nav-theme` | `dark` / `light` | 主题选择 |
| `nav-engine` | `bing` / `baidu` / `google` | 搜索引擎选择 |

读写均已包裹 `try/catch`：隐私模式等存储不可用场景下自动退回默认值，不阻断页面。

## 发布与开发产物目录约定

**发布内容（仅此 4 项）**：`index.html`、`icon/`、`robots.txt`、`sitemap.xml`。

**开发产物（不得发布）**：

- `_backup/`：v1/v2 旧版页面备份；
- `_shots/`：截图与 QA 报告（报告 JSON 含本地绝对路径，属环境信息）；
- `README.md`、`scripts/`：仓库文档与工具，无需上线。

发布目录通过脚本生成，避免遗漏或误传：

```bash
node scripts/build-publish.mjs   # 生成 dist/，仅包含上述 4 项发布内容
```

线上托管为 EdgeOne Makers。需在控制台将发布目录/输出目录指向 `dist/`
（一次性设置），或等效地配置排除 `_backup/`、`_shots/` 后重新部署。

注意：`_backup/`、`_shots/` 已被 git 跟踪，`.gitignore` 不会让它们脱离版本库。
如确认不再需要入库，须由仓库所有者执行 `git rm -r --cached _backup _shots`
并提交后才会生效。

## 许可证

未指定，待仓库所有者决定。
