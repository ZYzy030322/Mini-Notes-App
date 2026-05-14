# focus-flow

一个基于 Anna App 框架的迷你笔记应用，支持笔记保存、查看列表，以及通过后端 Executa 工具对笔记进行智能总结。

## 项目结构

```
my-focus-flow/
├── manifest.json              # 应用清单（权限、视图、Executa 声明）
├── app.json                   # 应用元信息（名称、分类等）
├── bundle/                    # 前端静态资源（SPA）
│   ├── index.html             # 入口 HTML
│   ├── app.js                 # 前端逻辑（笔记 CRUD + 宿主 API 调用）
│   └── styles/
│       └── app.css            # 样式
├── executas/                  # 后端工具（Python JSON-RPC 进程）
│   └── focus-flow/
│       ├── pyproject.toml     # Python 项目配置
│       ├── focus_flow_plugin.py  # Executa: tool-dev-focus-flow
│       └── summarize_tool.py     # Executa: summarize-tool
└── README.md
```

## 依赖安装

### 前置条件

- **Python 3.12+**（Windows 用户强烈建议 3.12+，3.11 的 asyncio 在 Windows 上有已知 bug）
- **uv**（Python 包管理器）—— [安装指南](https://docs.astral.sh/uv/getting-started/installation/)
- **Node.js 22+**（`anna-app` CLI 依赖）

### 安装步骤

```bash
# 1. 确认 uv 可用
uv --version

# 2. 安装 anna-app CLI（全局）
npm install -g anna-app

# 3. 进入项目目录，初始化 executa 依赖
cd my-focus-flow
cd executas/focus-flow
uv sync
cd ../..

# 4. 验证环境
anna-app doctor
```

## 手动测试 Executa JSON-RPC

每个 Executa 都是一个独立的 JSON-RPC over stdio 进程，可以脱离 Anna 框架直接在终端测试。

### 测试 tool-dev-focus-flow（ping）

```bash
cd executas/focus-flow
echo '{"jsonrpc":"2.0","id":1,"method":"describe"}' | uv run tool-dev-focus-flow
```

预期输出：
```json
{"jsonrpc": "2.0", "id": 1, "result": {"name": "tool-dev-focus-flow", "version": "0.1.0", "tools": [{"name": "ping", "description": "Smoke-test method.", "parameters": {"type": "object", "properties": {}, "additionalProperties": false}}]}}
```

```bash
echo '{"jsonrpc":"2.0","id":2,"method":"invoke","params":{"tool":"ping","arguments":{}}}' | uv run tool-dev-focus-flow
```

预期输出：
```json
{"jsonrpc": "2.0", "id": 2, "result": {"success": true, "data": {"pong": true}}}
```

```bash
echo '{"jsonrpc":"2.0","id":3,"method":"health"}' | uv run tool-dev-focus-flow
```

预期输出：
```json
{"jsonrpc": "2.0", "id": 3, "result": {"status": "ok"}}
```

### 测试 summarize-tool（总结）

获取工具描述：
```bash
cd executas/focus-flow
echo '{"jsonrpc":"2.0","id":1,"method":"describe"}' | uv run summarize-tool
```

调用总结（传入笔记列表）：
```bash
echo '{"jsonrpc":"2.0","id":2,"method":"invoke","params":{"arguments":{"notes":["修复登录页面的bug","准备下周的workshop大纲","和客户讨论需求变更","重构用户模块代码"]}}}' | uv run summarize-tool
```

预期输出（基于关键词规则分类）：
```json
{"jsonrpc": "2.0", "id": 2, "result": {"success": true, "data": {"summary": "当前共有 4 条待处理事项，主要集中在开发、内容准备和协作。"}}}
```

传入空列表：
```bash
echo '{"jsonrpc":"2.0","id":3,"method":"invoke","params":{"arguments":{"notes":[]}}}' | uv run summarize-tool
```

预期输出：
```json
{"jsonrpc": "2.0", "id": 3, "result": {"success": true, "data": {"summary": "暂无笔记。"}}}
```

### JSON-RPC 协议说明

每个 Executa 都遵循 JSON-RPC 2.0 over stdio，支持以下标准方法：

| 方法 | 用途 | 请求示例 |
|------|------|----------|
| `describe` | 获取工具的元信息（名称、版本、方法列表） | `{"jsonrpc":"2.0","id":1,"method":"describe"}` |
| `health` | 健康检查 | `{"jsonrpc":"2.0","id":1,"method":"health"}` |
| `invoke` | 调用具体方法 | `{"jsonrpc":"2.0","id":1,"method":"invoke","params":{"tool":"<方法名>","arguments":{...}}}` |

`invoke` 的返回格式固定为：
```json
{
  "result": {
    "success": true,
    "data": { ... }
  }
}
```
或失败时：
```json
{
  "result": {
    "success": false,
    "error": "<错误描述>"
  }
}
```
## 数据流示例：
用户在 bundle 界面点击"总结" → `app.js` 调用 `anna.tools.invoke({ tool_id: 'summarize-tool', ...})` → Runtime 将请求转为 JSON-RPC 发给 `summarize_tool.py` 的 stdin → Python 处理后将结果写回 stdout → Runtime 将结果返回给前端。

## 启动开发服务器

```bash
anna-app dev
```

浏览器访问 `http://127.0.0.1:5180`，选择 `main` 视图即可看到笔记界面。

> 端口 `5180` 是 `anna-app` CLI 的默认值。如需修改，使用 `--port` 参数：
> ```bash
> anna-app dev --port 3000
> ```

### Windows 用户注意事项

如果你使用 Python 3.11 且遇到 `[WinError 6]` 或 `_empty_waiter` 错误：

```bash
# 方案一：使用已安装的 Python 3.12+
uv python pin 3.12

# 方案二：通过 uv 安装 Python 3.12
uv python install 3.12
uv python pin 3.12
```




## bundle / manifest / executas 三者关系

```
┌─────────────────────────────────────────────────────────┐
│  Anna App Runtime（本地开发时由 anna-app dev 启动）       │
│                                                         │
│  ┌──────────────┐    host_api    ┌──────────────────┐   │
│  │   bundle/    │ ◄────────────► │  manifest.json   │   │
│  │  前端 SPA    │   tools.invoke │  清单 & 权限声明   │   │
│  │  (index.html │   storage.*   │                  │   │
│  │   app.js)    │   window.*     │  required_executas│  │
│  └──────────────┘                └────────┬─────────┘   │
│                                           │              │
│                                    JSON-RPC over stdio   │
│                                           │              │
│                              ┌────────────┴─────────┐    │
│                              │    executas/          │    │
│                              │    Python 子进程       │    │
│                              │    ┌───────────────┐  │    │
│                              │    │focus_flow      │  │    │
│                              │    │_plugin.py      │  │    │
│                              │    ├───────────────┤  │    │
│                              │    │summarize_      │  │    │
│                              │    │tool.py         │  │    │
│                              │    └───────────────┘  │    │
│                              └───────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

**数据流示例**：用户在 bundle 界面点击"总结" → `app.js` 调用 `anna.tools.invoke({ tool_id: 'summarize-tool', ...})` → Runtime 将请求转为 JSON-RPC 发给 `summarize_tool.py` 的 stdin → Python 处理后将结果写回 stdout → Runtime 将结果返回给前端。

### bundle（前端）

- 应用的用户界面，是一个**静态 SPA**（`static-spa` 格式）。
- 通过 Anna App SDK（`/static/anna-apps/_sdk/`）与宿主通信。
- 可以调用 `anna.tools.invoke()` 执行后端 Executa、`anna.storage` 读写持久化数据、`anna.window` 控制窗口。
- 在非宿主环境（普通浏览器直接打开 HTML）下自动回退到 `localStorage`。

### manifest（清单）

- 应用的**配置入口**，定义权限、UI 视图、所需的 Executa。
- `permissions`：声明应用需要的能力（如 `tools.invoke`、`storage.read`）。
- `ui.views`：定义窗口尺寸、标题等。
- `ui.host_api`：声明前端实际调用的宿主 API 白名单。
- `required_executas`：声明依赖的后端工具 ID，Anna 会在启动时将这些工具的 STDIO 连接到 Runtime。
- `dev.fixtures`：本地开发时注入的测试数据。

### executas（后端工具）

- 每个 Executa 是一个**独立子进程**，通过 **JSON-RPC 2.0 over stdio** 与 Runtime 通信。
- stdin 逐行读入 JSON-RPC request，stdout 逐行写出 JSON-RPC response。
- 由 `manifest.json` 的 `required_executas` 声明，Runtime 按需懒启动（首次 `invoke` 调用时才 spawn）。
- 本项目有两个 Executa：
  - **`tool-dev-focus-flow`**：提供 `ping` 健康检查方法。
  - **`summarize-tool`**：对笔记列表做关键词分类并生成中文总结。


