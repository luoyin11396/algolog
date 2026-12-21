# AlgoLog 刷题记录本

AlgoLog 是一个纯前端的个人刷题记录工具，用来记录每道题的思路、标签和掌握状态，支持搜索、筛选、统计、JSON 备份和 Markdown 导出。数据只保存在浏览器本地，不需要登录或后端服务。

> 本项目为《开源实践导论》课程的个人开源项目实践，经任课老师允许由本人独立完成。

仓库地址：<https://github.com/luoyin11396/algolog>

![AlgoLog 界面截图（示例数据）](docs/assets/algolog.jpg)

## 功能

- **记录管理**：新增、编辑、删除；记录题名、链接、难度、状态、标签、日期、思路 / 复盘
- **浏览与查找**：搜索题名、标签或思路；按难度、状态筛选；按日期或题名排序
- **统计**：总题数、已掌握数量、掌握率、难度分布
- **数据**：localStorage 持久化；JSON 导出与导入（覆盖前确认）；Markdown 导出
- **界面**：响应式布局、深色模式、空状态、表单校验和操作提示
- **无障碍**：语义化标签、表单标签、键盘操作和可见的焦点样式

## 快速开始

直接双击打开 `index.html` 即可使用。

如果浏览器限制 `file://` 下的 localStorage，请在项目根目录启动一个本地静态服务器：

```bash
python -m http.server 8000
```

然后访问 `http://localhost:8000/`。

> 数据保存在当前浏览器的 localStorage 中，按浏览器和访问地址隔离。换浏览器、换地址（例如从 `file://` 换成 `http://localhost:8000`）或清理浏览器数据后，旧数据不会自动出现，请先导出 JSON 备份。

## 使用说明

1. 在“添加记录”表单中填写题名（必填）、题目链接、难度、状态、日期（默认今天）、标签和思路 / 复盘。
2. 添加后记录会出现在“记录列表”中；点击“编辑”修改，点击“删除”并确认后删除。
3. 记录列表上方可以搜索、按难度和状态筛选，也可以排序。
4. “数据工具”可以导出 JSON（完整备份）、导入 JSON（覆盖当前记录）和导出 Markdown（导出当前筛选结果）。
5. 右上角可以在深色 / 浅色模式之间切换，偏好会保存在浏览器中。

## 数据格式

每条记录保存为：

```json
{
  "id": "唯一标识",
  "title": "两数之和",
  "url": "https://leetcode.cn/problems/two-sum/",
  "difficulty": "简单",
  "status": "已掌握",
  "tags": ["数组", "哈希表"],
  "date": "2026-12-21",
  "notes": "用哈希表记录已经遍历过的数。"
}
```

- `difficulty`：`简单` / `中等` / `困难`
- `status`：`待刷` / `在刷` / `已掌握`
- `tags`：字符串数组
- `date`：`YYYY-MM-DD`

## 项目结构

```text
algolog/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── storage.js
│   └── app.js
├── docs/
│   ├── assets/
│   │   └── algolog.jpg
│   └── design.md
├── README.md
├── LICENSE
└── .gitignore
```

## 技术栈

- 原生 HTML5 / CSS3 / JavaScript（无框架、无构建工具、无第三方依赖）
- 浏览器 localStorage
- Blob + 下载链接实现 JSON / Markdown 导出

## 设计文档

见 [docs/design.md](docs/design.md)。

## 许可证

[MIT](LICENSE)
