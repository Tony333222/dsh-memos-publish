![Memos 直送](images/banner.png)

# Memos 直送 · dsh-memos-publish

把 DeepSeek Harness 对话里生成的 Markdown 文档，一键发布为你自托管 [Memos](https://usememos.com/) 上的一条备忘录。

点一下文档卡片上的「Memos」按钮，正文和标题就成为一条 memo —— 不用下载、不用复制粘贴、不用切窗口。

> 已在 DSH 0.2.2-rc.5（desktop profile）与 Memos 26.x / 0.24 API 实测；实现仿官方示例插件 dsh-siyuan-sender。

---

## 功能

- **文档卡片按钮** —— 每份 `.md` 交付文件右侧多一个「Memos」按钮，点即发布，成功提示 memo 链接
- **预览工具栏按钮** —— 右侧边栏阅读 `.md` 时，标题栏也能发
- **给模型的工具** —— 直接说「把 xxx.md 发到 Memos」，Agent 调用 `memos_send`（可临时指定可见性）
- **新旧 API 通吃** —— 自动探测 Memos 26.x+ 的 `/api` 与 ≤0.24 的 `/api/v1`，成功后缓存可用前缀
- **可见性可控** —— 默认可见性在设置页选择（PRIVATE / PROTECTED / PUBLIC），工具调用可覆盖
- **每次发布都是新建** —— 不修改、不覆盖已有备忘录

## 安装

从 npm 安装（DSH 0.2.x，Web 端或桌面端）：

```bash
# Web 端
dsh plugin --profile web add dsh-memos-publish
# 桌面端
dsh plugin --profile desktop add dsh-memos-publish
```

本地 `.tgz` 安装：

```bash
npm pack
dsh plugin --profile web add ./dsh-memos-publish-0.1.3.tgz
```

> `--profile` 填你实际使用的 profile 名（Web 端常用 `web`，桌面端为 `desktop`）。装好后**刷新页面**，按钮和设置页即出现。

## 在 Discover 里找到它

在 **Plugins → Experimental plugins → Custom plugin indexes** 打开后，Discover 标签页 → **Add index source**，填入索引地址：

```text
https://tony333222.github.io/dsh-memos-publish/index.json
```

之后就能在 DSH 内直接浏览、查看版本并一键安装。索引文件由仓库根目录的 `index.json` 提供（GitHub Pages），图标已内联为 `data:` URL，不依赖额外资源。

## 配置

设置 → **Memos 直送**，需要两样东西：

| 项 | 从哪来 |
|---|---|
| **服务器地址** | 你的 Memos 站点，到端口为止，如 `https://memo.example.com`（不要加 `/api`） |
| **Access Token** | Memos「设置 → 个人资料 → 访问令牌」生成 |

可选：**API 模式**（自动 / 新版 `/api` / 旧版 `/api/v1`，默认自动）、**默认可见性**。填好后点「测试连接」，成功会显示探测到的 API 前缀。

> Token 只存进 DSH 本机凭据库（引用名 `MEMOS_API_TOKEN`），不写入设置文件，也不会发给浏览器。

## 使用

对话里生成 `.md` 并交付后，卡片右侧点「Memos」；或在右侧预览里点「发布到 Memos」。

也可以直接说：

```text
把 report.md 发布到 Memos，可见性 PUBLIC
```

标题取正文第一个 `#` 标题（没有则用文件名）；正文按 Markdown 原样作为 memo 内容。

## 信任信息

| 项 | 说明 |
|---|---|
| 支持的 profile | `web`、`desktop`（客户端半侧为 web 平台；已在 desktop profile 实测） |
| 兼容的 DSH 版本 | 0.2.x，实测于 **0.2.2-rc.5**；未设 `engines.dsh` 门禁 |
| Memos 服务端 | 26.x+（`/api`）与 0.22–0.24（`/api/v1`），自动探测 |
| 许可证 | [MIT](LICENSE) |
| 数据读取 | 只读用户点名 / 点击按钮的那一个会话工作区 `.md` 文件（经 DSH 会话工作区 API，不触碰工作区外文件） |
| 数据发送 | 仅该文件的标题与正文，发往**你自己配置的** Memos 端点；无任何其他出站请求 |
| 凭据 | Token 存 DSH 本机凭据库，设置文件里只有引用名 |
| 注册的资源 | 3 条同源已鉴权路由（`api/memos.config` / `api/memos.test` / `api/memos.send`）、1 个 Agent 工具（`memos_send`）、3 个界面插槽（文件卡片动作 / 文档预览动作 / 设置分区） |
| 关闭插件 | 卸载或禁用后按钮、工具、路由全部消失，本机仅残留设置文件与凭据记录，可随时清除 |

## 规范与结构

标准双面孔 bundle，宿主入口导出 `apply(ctx, config)` 与 `inject`，符合 DSH Plugin 开发规范：

| 文件 | 作用 |
|---|---|
| `index.js` | Host 半侧：`export function apply(ctx, config)` + `export const inject = ['connection','credentials','sessionQuery','workspaceFiles','tools']`；注册路由与 `memos_send` 工具 |
| `client.js` | Client 半侧：`apply(ctx)` 注入三个 slot（`deliverables.file.actions`、`sidebar.right.tab.document.actions`、`settings.section`），无构建步骤，React 由宿主提供 |
| `cordis.patch.yml` | 插件行（`id: dsh-memos-publish`），连接默认值在行 `config`（`endpoint` / `tokenRef` / `apiMode` / `visibility` / `timeoutMs`） |
| `locale/*.json` | 详情页 `meta.title` / `meta.description`（en / zh） |
| `icon.svg` · `images/` · `screenshots.json` | 图标与展示图 |

## 出问题？

| 现象 | 处理 |
|---|---|
| 点按钮没反应 | 安装/更新插件后**刷新页面** |
| 401 / 403 | Token 被拒。Memos 26.10 起会轮换旧 token，去「访问令牌」重新生成 |
| 404 / 410 | 前缀不对时会自动换 `/api` ↔ `/api/v1` 重试；两个都失败说明地址不是 Memos 根或版本过旧 |
| 测试连接失败 | 确认地址到端口为止、不带 `/api`；私有 HTTPS 自签名证书暂不支持，请换受信证书或反向代理 |
| 大文件超时 | 调大 `cordis.patch.yml` 行 `config` 里的 `timeoutMs`（默认 15000） |

## 发版（维护者）

```bash
# 1. 提升版本号并打包
npm version patch --no-git-tag-version
npm pack

# 2. 发布到 npm
npm publish            # publishConfig.access = public

# 3. 生成/更新 Discover 索引（自动读取 npm 上的发布时间）
node scripts/build-index.mjs

# 4. 提交并推送（GitHub Pages 会发布 index.json）
git add -A && git commit -m "release v$(node -p \"require('./package.json').version\")" && git push
```

索引格式由 `@deepseek-ai/dsh-plugin-market-index` 定义；`index.json` 的 `versions` 里 npm 版本可用 `npm view dsh-memos-publish time --json` 核对时间戳。

## 许可

[MIT](LICENSE) © 2026 Tony333222

实现细节见 `index.js` / `client.js` 源码注释。
