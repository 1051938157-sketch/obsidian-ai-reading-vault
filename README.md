# Obsidian AI Reading Vault

> 开箱即用的 **AI 驱动个人知识库与沉浸式长书阅读框架**：内置自研 `Chapter Auto Read` v1.2.1 自动打卡插件、原生 Obsidian Bases 动态阅读看板、苹果风暖色护眼 CSS、目录置顶规则、`AGENTS.md` AI 协作规范，以及多端自建同步最佳实践。

---

## v1.3.0 重大更新（2026-12-29 · 万篇级实战治理升级）

> 完整版本变更记录见 [CHANGELOG.md](./CHANGELOG.md)。

- **`AGENTS.md` 高密度精简重构**：从 73 行冗长段落压缩到 ~55 行短句，去重正反条款，更适合 AI 助手低开销加载与严格遵循。
- **活工作区与只读 `raw/` 彻底分离**：明确建议将频繁改稿的创作资料、运维手册等放在根目录，`raw/` 保持纯只读资料库。
- **概念建页门槛与标签减噪**：新拆书章节只在 `书名:` 属性写书名，不再重复打书名 tag；严禁 1:1 批量建概念页，`wiki/概念/` 仅在跨 **≥2 个独立来源**复用时新建。
- **Git 双分支按需接力（防自动备份覆盖）**：24 小时同步服务端自动备份仅推送独立分支（如 `backup/fns-auto`），AI / 主力端通过「按需接力」推送 `main`（开工前 `git pull --ff-only origin main`），彻底消除自动备份覆盖人工/AI 提交的风险。
- **读书脚注 → `想法/` 沉淀闭环**：每读完一卷或约 10 章，将真实阅读脚注提炼成 1 篇 `想法/` 笔记，并回链读书卡片与 `首页.md`。
- **大批量搬移三表核查经验**：补充 Fast Note Sync（`offlineDeleteSyncEnabled: false`）在脚本/Git 批量搬移后排查服务端 `note` / `file` / `folder` 三表旧路径残留与安全备份清理方案。

---

## 这个框架能做到什么（6 大核心能力）

1. **AI 驱动的三层知识库架构（`raw/ → 读书/ → wiki/`）**
   - `raw/` 只读原文库：长书、专著、文集按卷拆分为单章 Markdown，带统一 Frontmatter 与首尾导航。
   - `读书/` 个人阅读层：每本书一张读书笔记卡片，承接个人批注、进度追踪与 Bases 书架汇总。
   - `wiki/` AI 维护知识库：AI 助手读取 `raw/` 后自动提炼到 `来源摘要/`、`概念/`、`人物/`、`专题/`，并持续维护 `wiki/index.md` 与 `wiki/log.md`。

2. **自研 `Chapter Auto Read`（v1.2.1）自动打卡与日记联动 + 三重多端防冲突**
   - **无感打卡**：在任意章节点击顶部或底部的 `下一章`，插件自动将当前章标记为 `已读: true`，写入 `已读日期` 与 `已读日记`（`[[日记/YYYY-MM-DD]]`），并幂等追加到当天日记的 `## 今日阅读`。
   - **自动完本**：读到最后一章点击 `标记完本并返回读书笔记`（或在 Bases 表格中全部勾选），读书卡片的 `状态` 自动切换为 `已读`，自动填入 `完读日期` 并在日记中记录完读里程碑。
   - **三重多端防冲突机制**（专为多端实时同步打磨）：
     1. 启动时仅在内存中建立章节快照，**不再全库重写**卡片与导航页；
     2. 同步刚落盘的新文件仅记录初始状态，**不会误触发**打卡或重写；
     3. 若某台设备本地章节数少于读书卡片原总章数（如尚未同步完整），**禁止降级覆盖**进度与状态；同时提供命令面板「重新计算所有书籍阅读进度」随时手动校准。

3. **原生 Obsidian Bases 动态阅读看板（零 Dataview 依赖）**
   - `读书/读书清单.base`：内置「读书表格 / 在读书单 / 已完成书单 / 阅读进度看板（Kanban）」4 个视图。
   - `读书/已读章节时间线.base`：跨书汇总已读章节，按日期倒序或按书名分组，直接关联当天日记。
   - 单书 `raw/<书名>/阅读进度.base`：内置「继续阅读（未读）/ 最近已读 / 全部章节」3 个视图，支持在表格中直接勾选/取消勾选 `已读` 并实时联动进度。

4. **Fast Note Sync 多端自建同步最佳实践**
   - 提供脱敏配置模板 `.obsidian/plugins/fast-note-sync/data.example.json`，内置原生 JSON 数组格式的 `syncExcludeExtensions`（排除 `mp4`/`wav`/`m4a`/`zip` 大文件）与并发/节流参数。
   - 搭配 `.gitignore` 严格忽略 `fast-note-sync/data.json`、哈希缓存与临时分片，避免敏感 Token 误入 Git。

5. **苹果风暖色护眼样式 + 目录置顶**
   - 内置 `.obsidian/snippets/apple-warm-eyecare.css`：兼顾浅色模式（暖米纸 `#faf6ee`）与深色模式（暖炭黑 `#1e1d1b`），精修中英文字体栈、760px 长文行宽、圆角表格、Properties 卡片与 Callout，兼容默认主题、Cupertino 与 Minimal。
   - 根目录内置 `sortspec.md` + `custom-sort/data.json` 配置，安装社区插件 **Custom File Explorer Sorting** 后即可将 `raw/` 与 `wiki/` 固定置顶。

6. **`AGENTS.md` 让 AI 助手严守边界**
   - 明确约定 AI 助手的三层读写边界（只读 `raw/`、不碰 `.obsidian/`、不篡改用户正文与 `wiki/log.md` 历史）。
   - 内置长书转码拆篇 5 步流水线、批量拆解质检标准与 Apple HIG 风格 `.canvas` 白板规范，直接用 Claude Code / Codex / Cursor / Antigravity 等 AI 工具打开本仓库即可按规范干活。

---

## 完整目录结构

```text
obsidian-ai-reading-vault/
├── .obsidian/
│   ├── app.json / appearance.json / bookmarks.json / ...   # 开箱即用的核心配置与图谱分组配色
│   ├── snippets/
│   │   └── apple-warm-eyecare.css                          # 苹果风暖色护眼 CSS（浅色+深色）
│   └── plugins/
│       ├── chapter-auto-read/                              # 内置自研插件 v1.2.1 完整源码
│       │   ├── main.js
│       │   └── manifest.json
│       ├── custom-sort/
│       │   └── data.json                                   # 仅保留配置（插件本体请从社区市场安装）
│       └── fast-note-sync/
│           └── data.example.json                           # 脱敏同步配置模板（不含真实 Token）
├── raw/
│   └── 示例书名/                                           # 开箱可交互演示书籍（2 章）
│       ├── 00-阅读导航与进度.md
│       ├── 阅读进度.base
│       └── 正文/
│           ├── 001-第一章 示例开始.md
│           └── 002-第二章 示例完结.md
├── 读书/
│   ├── 读书清单.base                                       # 全局书架（4 视图）
│   ├── 已读章节时间线.base                                 # 跨书已读时间线（2 视图）
│   └── 示例书名（读书笔记）.md                             # 示例书读书卡片
├── wiki/
│   ├── index.md                                            # AI 知识库总目录
│   ├── log.md                                              # AI 工作日志（只追加）
│   ├── 来源摘要/ · 概念/ · 人物/ · 专题/                   # 结构化知识沉淀目录
├── 模板/                                                   # 读书笔记 / 日记 / 想法模板
├── 日记/ · 周报/ · 想法/ · 收件箱/ · 附件/                 # 日常记录与附件区
├── docs/
│   ├── 工作流提炼书籍规范.md                               # 多阶段 AI 拆书工作流 SOP 与 6 条防坑铁律
│   └── 长书转码拆章与旧文件清理SOP.md                      # 转格式、按卷拆章、接打卡与安全删旧文件完整流程
├── 首页.md                                                 # 总工作台（嵌入书架与时间线）
├── AGENTS.md                                               # AI 助手协作规范与红线（v1.3 精简版）
├── CHANGELOG.md                                            # 版本更新日志
├── sortspec.md                                             # 左侧目录置顶规则
├── .gitignore                                              # 忽略密钥、缓存与大音视频
└── .gitattributes                                          # 统一跨平台 LF 换行符
```

---

## 5 分钟快速上手指南

### 第 1 步：克隆仓库并用 Obsidian 打开

```bash
git clone <你的仓库地址> obsidian-ai-reading-vault
```

打开 Obsidian（建议版本 ≥ 1.9，支持原生 Bases），选择 **「打开本地仓库（Open folder as vault）」**，选中 `obsidian-ai-reading-vault` 目录。

### 第 2 步：启用内置插件与护眼样式

1. 进入 **设置 → 第三方插件**：关闭「安全模式」，确认已启用 **`Chapter Auto Read`**（已内置源码，无需联网下载）。
2. 进入 **设置 → 外观 → CSS 代码片段**：确认已开启 **`apple-warm-eyecare`**。
3. （推荐）在社区插件市场搜索并安装 **Custom File Explorer Sorting**（`custom-sort`）：启用后会自动读取本仓库已预置的 `data.json` 与根目录 `sortspec.md`，将 `raw/` 和 `wiki/` 置顶。

> 说明：本仓库不打包第三方社区插件（`custom-sort`、`fast-note-sync`）的 `main.js` 二进制文件，请在 Obsidian 社区插件市场自行安装以获取官方最新版本。

### 第 3 步：体验《示例书名》自动打卡闭环

1. 打开根目录的 **`首页.md`**，在「正在阅读」中点击 **`第一章 示例开始`**。
2. 读到文末点击 **`下一章`** → 观察右上角已读通知，第一章自动标为已读并写入今天日记。
3. 在第二章文末点击 **`标记完本并返回读书笔记`** → 回到 `读书/示例书名（读书笔记）.md`，查看进度变为 `2/2`、状态自动切为 `已读`、写入 `完读日期`，且 `首页.md` 的书架与时间线同步更新。
4. 如需复测，只需在 `阅读进度.base` 的「全部章节」中取消勾选 `已读` 即可回退。

### 第 4 步：（可选）接入自建 Fast Note Sync 多端同步

1. 在 Obsidian 社区插件市场安装 **Fast Note Sync**（`fast-note-sync`）。
2. 将 `.obsidian/plugins/fast-note-sync/data.example.json` 复制为同目录下的 `data.json`。
3. 修改 `data.json` 中的三项核心配置（**切勿提交到 Git**，已被 `.gitignore` 保护）：
   - `api`：替换为你的自建同步服务端地址（如 `https://your-sync-server.example.com`）
   - `apiToken`：替换为你的服务端 API Token
   - `vault`：替换为你的远端仓库名（默认 `obsidian`）

---

## AI 工作流提炼书籍流水线（6 步闭环）

一份原始文档（`.epub` / `.txt` / `.docx` / `.pdf` / `.md`）进入工作流后，按以下 6 步自动沉淀为结构化知识资产（完整规范见 [docs/工作流提炼书籍规范.md](docs/工作流提炼书籍规范.md)，转格式、拆章与安全清理旧文件细则见 [docs/长书转码拆章与旧文件清理SOP.md](docs/长书转码拆章与旧文件清理SOP.md)）：

```mermaid
flowchart LR
    A["0. 格式转换与核对\nEPUB/TXT/DOCX/PDF → UTF-8 MD\n核对零乱码+字数无损后删原件"] --> B["1. 拆章入库\n按卷/篇拆单篇 raw/书名/\n核对后删整书临时MD"]
    B --> C["2. 拆解规划\n定模板与路径 + 切分批次"]
    C --> D["3. 并行提炼\n多代理各自写批次文件"]
    D --> E{"4. 独立脚本质检\n硬验覆盖/引文/公式"}
    E -- "不通过：精准打回" --> D
    E -- "通过" --> F["5. 闭环入库与同步\nwiki五件套 + 合并推多端"]
```

---

## 多端同步避坑清单

1. **`syncExcludeExtensions` 必须使用原生 JSON 数组格式**
   - Fast Note Sync 底层按 JSON 数组字符串解析排除规则，正确示例：
     ```json
     "[{\"pattern\":\"mp4\",\"caseSensitive\":false},{\"pattern\":\"wav\",\"caseSensitive\":false},{\"pattern\":\"m4a\",\"caseSensitive\":false},{\"pattern\":\"zip\",\"caseSensitive\":false}]"
     ```
   - 切勿手写成 `"mp4,wav,m4a,zip"` 等逗号分隔字符串，否则插件可能无法正确过滤大文件。
   - 建议将大体积音视频、压缩包单独存放到本机独立归档目录，由 `.gitignore` 与 `syncExcludeExtensions` 双重拦截。

2. **移动端「云端预览（Cloud Preview）」与完整同步边界**
   - 若在移动端开启「云端预览」按需拉取，未完全同步到本地的书籍可能会出现本地章节数少于总章数的情况。
   - 本仓库内置的 `Chapter Auto Read` v1.2.1 已加入防降级覆盖保护（`localTotal < prevTotal` 时直接跳过写入），避免移动端半量同步把桌面端进度改坏；日常仍建议保持 `cloudPreviewEnabled: false` 以获得完整离线阅读与搜索体验。

3. **大批量搬移 / 重命名防漏传与残留排查**
   - 为防误删，推荐保持 `offlineDeleteSyncEnabled: false`。
   - 需要批量移动或重命名几十上百篇笔记时，**优先在 Obsidian 界面内操作**，让同步插件捕获每一条变更事件。
   - 若通过外部脚本或 `git mv` 批量迁移，同步完成后务必复核服务端数据库 `note` / `file` / `folder` 三表的活跃总数与旧路径残留；若发现旧记录仍为活跃且新路径已完整落库，先对数据库做一致快照备份，再按 `action='delete'`（tombstone）安全标记清理，避免手机端出现双份。

4. **Git 双分支隔离（自动备份 vs 主干提交）**
   - 推荐让 24 小时在线同步端自动备份仅推独立分支（如 `backup/fns-auto`），**不要直推 `main`**。
   - 需要 AI 批量重构或语义化提交到 `main` 时，同一时刻只留一个工作端：开工前先 `git pull --ff-only origin main`，完成后及时 `git push origin main`。

5. **跨平台换行符统一（LF）**
   - 根目录已配置 `.gitattributes`（`* text=auto eol=lf`），避免 Windows（CRLF）与 macOS / Linux / iOS（LF）之间因换行符差异反复产生无意义的哈希变化与全量重传。

---

## License

本项目基于 [MIT License](./LICENSE) 开源。欢迎 Fork 并按自己的阅读与研究习惯自由定制。
