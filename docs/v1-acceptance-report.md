# WordHarvest V1.0.0 验收报告与冻结记录

日期：2026-12-18（Asia/Shanghai）。插件：WordHarvest，版本 `1.0.0`（V1）。
插件 ID：`wordharvest`。功能范围：Phase 2 已完成的单英文单词查词、结果审核、
Save/Cancel、Block ID 原文定位和 Markdown 生词库；Phase 3 功能未实施。
本报告已于同日补充用户本人对独立安装版 V1.0.0 的手动验收结果。

## 结论

**V1.0.0 已作为带已知限制的版本冻结。核心验收项通过，但原文精确段落定位未通过，
不能表述为全部验收项通过。**

最终验收状态：

- DeepSeek 官方 API 真实查询：**已通过**。
- 五项释义展示：**已通过**。
- 保存词条：**已通过**。
- 去重：**已通过**（用户本人在独立安装的 V1.0.0 中手动验证）。
- Cancel：**已通过**（用户本人在独立安装的 V1.0.0 中手动验证）。
- 原文链接打开：**已通过**。
- API Key 安全检查：**已通过**。
- 独立安装验证：**已通过**（用户本人手动验证）。
- 原文精确段落定位：**未通过**，作为 V1 已知限制保留。

自动测试、生产构建、发布包、本地模拟的 Obsidian 1.15.1 界面流程和用户真实
DeepSeek 查询/落盘均已检查。用户另于独立安装的 WordHarvest V1.0.0 中通过
Obsidian 实际界面手动确认：重复查询并保存已有单词不会再次写入重复词条；点击
Cancel 后，当前查询结果不会保存到词库。两项均为用户手动报告，项目中没有新增
自动化测试日志或截图证据。真实测试中“只到标题、不到原段落”和“编号列表不触发
Block ID 授权”的限制仍保留。安全审计通过，真实测试 Key 已在 Obsidian 设置页清除。

冻结只代表当前 V1 代码、文档和包不再改动；不包含对下列已知问题的修复。

## 一、真实 API 与测试 Vault 实际结果

使用的配置（来自 `test-runtime/real-api-vault/.obsidian/plugins/wordharvest/data.json`）：

- Provider：`deepseek`（DeepSeek 官方 API；Base URL 留空，使用固定官方地址）
- Model：`deepseek-flash`
- Vocabulary Folder：`WordHarvest Real API Check`
- Vocabulary File：`Vocabulary.md`
- Auto Save：关闭
- 用户本人在 Obsidian 设置中输入并保存了自己的 API Key；本报告的检查没有调用
  真实 API，也没有记录或回到任何 Key。

真实 API Vault 实际产生/保留的结果：

- 词库：`test-runtime/real-api-vault/WordHarvest Real API Check/Vocabulary.md`
  （3,391 字节，3 条 `v2` 记录）。
- 记录单词：`Obsidian`、`WordHarvest`、`ubiquitous`。
- 最后一条 `ubiquitous` 在真实查询面板中实际显示：
  - 英文单词：`ubiquitous`
  - 词性：`adjective`
  - 中文含义：`无处不在的；普遍存在的`
  - 英文释义：`present or found everywhere`
  - 例句：`Smartphones have become ubiquitous in modern life.`
  - 中文翻译：`智能手机在现代生活中已经无处不在。`
- 同一面板下方实际显示“已保存到 WordHarvest Real API Check/Vocabulary.md（第 3 条）”，
  并显示“该生词使用非精确降级链接；原文改动后可能无法定位到原段…”警告。
- 词库中三条正文均使用紧凑五项格式，无“【本地模拟】”“local test service”等
  Mock 标记。父级 `data.json` 无 Key。
- 保存的测试笔记 `real-api-check.md` 没有被追加任何 Block ID（blockIdMarkers=0）。
- 三条记录的隐藏锚点都是 `heading-fallback`，`exact=false`，链接目标都是标题
  `# WordHarvest 真实 API 验收（仅测试 Vault）`，`blockId` 为空。

真实测试的构建 `main.js` 哈希与最终 V1 代码一致：
`b9ed820454c94ffbe9c49ac04068bbd97734fc210c3ba877066c4978ce516658`。
测试时包版本元数据是 `0.1.0`，最终冻结把版本改为 `1.0.0`，功能源码与打包后的
`main.js` 哈希未变；验收后未再调用真实 API，也未修复已知问题。

### 用户本人在独立安装的 V1.0.0 中的补充手动验收

- 测试者：**用户本人**。
- 测试对象：**独立安装的 WordHarvest V1.0.0**。
- 测试方式：**Obsidian 实际界面手动操作**。
- 去重结果：重复查询并保存已经存在的单词时，词库不会再次收入重复词条。
- Cancel 结果：点击 Cancel 后，当前查询结果不会被保存到词库。

这两项是用户手动验证结果；项目中不存在本轮新增的自动化测试日志或截图证据，
本报告不将既有自动化/模拟测试或旧测试 Vault 当作这两次手动操作的替代证据。

### 验收项状态

状态只能是：已通过、未通过、尚未测试、无法确认。自动化/模拟验证不能替代真实
API 或界面验证，因此在备注中单独标明其证据范围。

| # | 验收项 | 实际状态 | 依据与边界 |
|---:|---|---|---|
| 1 | DeepSeek 官方 API 真实查询成功 | **已通过** | 用户以 `deepseek` / `deepseek-flash` 配置完成真实查询，真实 Vault 写入三条非模拟结果；主窗口截图实际显示结果与已保存状态。不是本次拒绝执行的新请求。 |
| 2 | 查询面板显示五项内容 | **已通过** | 实际 Obsidian 主窗口截图显示 `ubiquitous` 标题以及词性、中文含义、英文释义、例句和下一行中文翻译；保存文件同样严格为五项。此前模拟测试也通过。 |
| 3 | 成功保存到指定 Vocabulary.md | **已通过** | 指定文件存在且为 3 条 v2 记录，UI 显示保存到第 3 条；原文存在且链接可解析到标题。 |
| 4 | 去重正常执行 | **已通过** | 用户本人在独立安装的 WordHarvest V1.0.0 中，通过 Obsidian 实际界面手动重复查询并保存已存在单词；词库不会再次收入重复词条。这是用户手动验证结果，没有新增自动化测试日志或截图证据。 |
| 5 | Cancel 正常执行 | **已通过** | 用户本人在独立安装的 WordHarvest V1.0.0 中，通过 Obsidian 实际界面手动点击 Cancel；当前查询结果不会保存到词库。这是用户手动验证结果，没有新增自动化测试日志或截图证据。 |
| 6 | 点击词库英文单词能打开原文 | **已通过** | 用户实际观察到可以打开原文；三条链接目标文件 `real-api-check.md` 存在且标题存在。此次未代替用户重新点击。 |
| 7 | 定位到原始段落 | **未通过（本次真实测试）** | 三条链接均为 heading-fallback，只到标题，不能保证到包含单词的编号列表项；源码没有 Block ID。模拟测试中的精确 Block ID 场景通过，但不能替代本场景。 |
| 8 | 首次保存时 Block ID 授权流程 | **未通过预期流程（未触发）** | 真实保存选择来自编号列表，V1 只在普通段落走首次授权，列表不会被自动编辑；`data.json` 无 blockIdPermission，三条均使用非精确降级链接。 |
| 9 | API Key 安全存储 | **已通过** | 配置期间界面只显示遮蔽状态；`data.json`、Markdown、源码、日志均无真正 Key。验收时发现 Key 仍留在 SecretStorage，已在 WordHarvest 设置页点击“清除密钥”，界面随后显示“未配置”，清除按钮禁用；未操作其他应用/Harness 的密钥。 |
| 10 | 独立安装的 V1.0.0 验证 | **已通过** | 用户本人报告在独立安装的 WordHarvest V1.0.0 中完成 Obsidian 实际界面手动操作，并确认去重与 Cancel 结果。该结论来自用户手动验证，不是本报告早先 `0.1.0` 候选的安装记录。 |

### 实际截图证据（保存在项目外的工作区，不包含完整 Key）

- `wordharvest-v1-real-api-panel.webp`：真实 API Vault 的查询面板，五项内容、
  保存成功提示和非精确降级警告可见。
- `wordharvest-v1-key-cleared.webp`：点击清除后的 WordHarvest DeepSeek 设置，
  显示 API Key 未配置。

以上截图对应此前的真实 API 冒烟测试；它们不显示独立的去重或 Cancel 操作。
这两项的新验收依据仅为用户本人的手动操作结果，项目中没有新增对应日志或截图。

## 二、V1 已知限制（不修复，仅记录）

### 1. 词库链接可能只到标题，不到原始段落

V1 只有已有 Block ID 或首次授权成功添加的普通段落才有精确段落链接。标题/文件
降级链接在 Obsidian 原生点击时只能到标题或打开文件，无法精确到原段落。真实
DeepSeek 测试的三条都因源内容是编号列表而成了 heading-fallback；点击可以打开
原文，但只到文章标题。

### 2. 编号列表中的单词不触发 Block ID 首次授权

V1 的规则是只在普通段落询问并追加 `vocab-<8 hex>`；列表、引用、表格、标题和
代码块不会自动修改，也没有列表专用的 Block ID 授权流程。因此编号列表选区使用
非精确降级链接并显示警告，不会出现用户预期的添加 Block ID 对话框。这是当前
V1 设计边界，未在冻结前修改。

### 3. 定位依赖已有 Block ID 或降级链接，原文修改后可能失效

V1 没有额外的段落指纹恢复、自动重定位或链接修复。已有 Block ID 稳定时可精确
定位；如果锚点被删除、段落被编辑/移动或原文章结构变化，降级链接只能按标题
定位或无法保证正确位置，V1 不保证原文修改后仍有效。

### 4. 不支持高亮原文中所有重复出现的同名单词

点击词库中的英文词只按保存的源链接打开原文；不会在文章中高亮所有同名出现，
也不会提示匹配数量。未把这项未实现能力标记为通过。

### 其他范围限制

- 仅支持单个英文单词；短语/完整句子、结果 Edit、独立生词管理界面、搜索/修改/
  删除、阅读模式原生选区、富锚点恢复等未实施，保留在延期 Phase 3 计划。
- 仅保存单词的紧凑五项界面；旧 `v1` 词条保留旧显示布局，不自动迁移、不删除。
- 实际运行验证基线是 Windows Obsidian 1.15.1；manifest 声明 `minAppVersion:
  1.11.4` 未穷尽验证，移动端不支持。
- OpenAI 兼容 provider 仅用本地 loopback HTTP 模拟验证过；真实外部验证只覆盖
  DeepSeek 官方 API / `deepseek-flash`。
- 真实 API 环境中的去重和 Cancel 已由用户在独立安装的 V1.0.0 中通过 Obsidian
  实际界面手动验证通过；没有新增自动化测试日志或截图证据。

## 三、自动化测试与最终构建

最终从 `<project-root>` 运行：

```text
npm.cmd run release
→ npm run verify
```

结果：

- TypeScript `tsc --noEmit`：通过
- Vitest：**14 个测试文件、190 项测试全部通过**
- esbuild production build：成功
- 发布脚本：manifest/package/versions 一致、生产 bundle 无测试标记、ZIP 内容
  与暂存文件哈希一致
- 最终 V1 包：`release/wordharvest-1.0.0.zip`（30,457 字节）
- 最终 V1 ZIP SHA-256：
  `372029d5649e03e60ed32cce03ddc6577ae2119129589c294d600cea4668fd0e`
- ZIP 内文件：`main.js`、`manifest.json`、`styles.css`、`README.md`、`INSTALL.md`

独立文件哈希见 `release/wordharvest-1.0.0/SHA256SUMS.txt`。`main.js` 哈希仍为
`b9ed8204…`，与真实 API 测试时一致。此前 `0.1.0` 候选仅保留作历史，不替代
V1.0.0 包。

发布包未上传 GitHub，未发布到 Obsidian 社区目录。

## 四、API Key 与数据安全检查

检查范围为项目目录、测试 Vault、发布候选/最终包、Git 跟踪文件与可读日志；只输出
命中位置/数量，不输出 Key 内容。

- `test-runtime/real-api-vault/.obsidian/plugins/wordharvest/data.json`：
  properties 为 provider, model, baseUrl, vocabularyFolder, vocabularyFile,
  defaultLanguage, autoSave；没有 `apiKey`/secret/token 等字段。
- 真实测试 Vault 的 `Vocabulary.md`、`real-api-check.md`：未发现 API Key 格式或
  Authorization 凭据串。词库只有生成内容、隐藏 v2 元数据；无 Key。
- 全项目 119 个文本文件的只读扫描中，只有 `tests/ai-protocol.test.ts`、
  `tests/settings-secrets.test.ts`、`tests/release-boundary.test.ts` 三个测试
  文件命中测试假 Key；它们均为明确的非真实测试字面量，且不进入发布 ZIP。
- 生产 `main.js` 不含 Mock provider/测试钩子/Mock Key/测试目录标记；
  最终发布包中五个文件经脚本扫描无私有 Key 块或 `sk-…` 格式串。
- `%APPDATA%\obsidian\obsidian.log` 的可读日志扫描未发现 Key 格式串。
- 检查过程中没有完整显示、复制或报告任何真实 Key；所有安全扫描只输出计数/位置。
- 检查开始时 Obsidian 设置显示 DeepSeek API Key 仍为已配置状态（只存于
  SecretStorage，未出现在 `data.json`/Markdown）。随后在 WordHarvest 设置页
  点击该 provider 的“清除密钥”，界面变为“未配置”，截图已保存；未触碰其他应用
  或 Harness 管理的密钥。Key 可能在备份/同步/终端历史等外部位置存在，本审计不
  检查或保证这些位置，也没有对正式 Vault 做任何操作。

V1 冻结没有发现真实 Key 被写入不应存储的位置；若未来发现异常，先停止使用相关
Key、撤销/轮换并保留证据。

## 五、冻结决定

- 版本：`1.0.0`（V1）
- 代码状态：Phase 2 功能保持原样；没有为已知问题改动功能源码；仅更新版本元数据、
  README/INSTALL、验收报告和 V2 规划。
- V1 可以作为“带已知限制的冻结版本”用于本地实验和受控测试。用户已在独立安装
  的 V1.0.0 中手动验证去重与 Cancel 通过；核心验收项通过，但**原文精确段落
  定位未通过，仍作为已知限制保留，因此不能宣称所有验收项已通过**。
- V2 工作仅记录规划，未开始实现，不自动继承本轮的未验证断言。
- Git 本地 commit 与 tag 记录见提交结果；不执行 push，不上传 GitHub，不发布
  Obsidian Community Plugin，不修改正式 Vault。
