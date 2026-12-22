# 贡献指南

第一次参与时，先在独立的 Git 检出目录运行 `npm run check`。它不会重建客户端，也不需要启动 DSH。线上服务可能直接加载插件目录，请用测试环境进行开发和界面验收。

## 准备环境

使用支持 SHA-256 仓库的 Git（已验证 2.47.3）和 Node.js 24 自带的 npm。当前项目没有需要安装的 npm 依赖。已有仓库请先确认工作区状态，避免覆盖未提交的修改。

```sh
git clone https://github.com/MerlinFenrir/dsh-token-usage-view.git
cd dsh-token-usage-view
npm run check
git switch -c fix/calendar-empty-day
```

## 从需求到合并

1. **明确范围**。缺陷附最小复现、预期和实际结果。跨模块改动先在 Issue 或草稿 PR 写出影响范围、验收条件和分工。多人同时工作时，约定谁负责共享接口、构建顺序和生成产物。
2. **从最新的 `main` 开分支**。用 `feat/`、`fix/`、`docs/`、`test/` 或 `chore/` 加简短英文主题。一个 PR 解决一个问题，避免夹带无关格式化。不要强推共享分支。
3. **小步提交**。使用 `类型(范围): 简述`，范围可省略。常用类型有 `feat`、`fix`、`refactor`、`docs`、`test`、`ci` 和 `chore`。例如 `fix(billing): 保留回执中的零金额`。提交信息说明可观察的变化。
4. **提交 PR 到 `main`**。按模板列出验证结果、未验证项与风险。审阅者根据下表复核行为、回归测试、隐私和兼容性。维护者处理完审阅意见、确认检查通过后合并。多人修改客户端时，先解决源码冲突，再统一生成产物。

## 代码与兼容性

- 使用 UTF-8、LF、两空格缩进，文件末尾换行，行尾无多余空白。遵循 [.editorconfig](.editorconfig)。JavaScript 使用 ESM，保持相邻代码的引号和分号风格。标识符使用英文，中文界面统一使用「统计」。
- 宿主入口在 `lib/index.js`。统计逻辑放在 `lib/projections/`，定价和单位解析放在 `lib/pricing/`。保持可选服务缺失时的降级路径，卸载时释放计时器、订阅和在途任务。
- 客户端片段按 [构建脚本](scripts/build.mjs) 中的 `MODULES` 顺序拼接。新增片段须显式登记，避免在顶层读取尚未初始化的绑定。运行 `npm run build`，把生成的 `lib/client.js` 与源码一起提交。不要单独编辑产物。
- 界面文案同步维护 `src/55-locales.js` 的中英文键。插件元数据的翻译在 `locale/`。影响配置、统计口径或使用方式的改动同步更新 [配置](docs/CONFIG.md)、[架构](docs/ARCHITECTURE.md) 或 [详情](docs/DETAIL.md) 中的相关段落。

## 如何选择验证范围

| 改动 | 验证要求 |
| --- | --- |
| 所有 PR | `npm run check`。检查 Git 和 npm 文件范围、文本格式、构建一致性、双语键、加载行为并执行独立测试。修复缺陷时补充能复现原问题的回归用例。 |
| 宿主、计费、统计或账本合并 | `npm run check:full`。记录 DSH 版本。检查重试与结算修正、继承与自有消耗、未知值与零值。不同币种和积分分别累计。变更统计状态时评估 `stateVersion`、旧数据回放和缓存失效。 |
| 面板或聊天页 | 重建客户端，在宽窄屏、浅深色主题下确认布局与交互。验证无数据、无 Buddy Switch 和可用账本的场景，附脱敏截图或验证记录。 |
| 桥接 | 用隔离的测试安装验证探测、重复执行及回退。记录宿主版本和验证结果，避免在开发检查中改写实际宿主安装。 |

`npm test` 单独运行不依赖宿主的测试。真实宿主测试命名为 `tests/host-*.test.mjs`，可用 `npm run test:host` 单独运行。兼容基线为 DSH `0.2.2-rc.5` 和 `0.3.0-rc.1`，两者均可使用 Node.js `24.22.3`。默认从 Node 安装前缀的 `lib/node_modules/@deepseek-ai/dsh` 加载，其他布局可设置 `DSH_BILLING_TEST_ROOT` 指向 DSH 包根目录。缺少宿主时在 PR 标记待验证范围，由具备环境的审阅者补验。

[GitHub Actions](.github/workflows/ci.yml) 在面向 `main` 的 PR 和推送到 `main` 时运行 `npm run check`，并在独立目录安装两个版本的 DSH，分别运行 `npm run test:host`。测试使用合成日志，不需要启动 Web 服务。可在本地复现，替换版本号即可切换宿主。

```sh
version=0.3.0-rc.1
prefix="$PWD/verification/dsh-$version"
npm install --prefix "$prefix" --ignore-scripts --no-audit --no-fund --no-save "@deepseek-ai/dsh@$version"
DSH_BILLING_TEST_ROOT="$prefix/node_modules/@deepseek-ai/dsh" TMPDIR="$prefix" npm run check:full
```

## 文件与隐私检查

本仓库默认忽略新文件。每个新增文件先在 [.gitignore](.gitignore) 中按 `!/相对路径` 逐项放行，新目录也要逐层放行。只将需要随插件交付的文件列入 [package.json](package.json) 的 `files`。移除文件时同步清理清单。检查使用 Git 索引识别文件范围，读取工作区内容运行测试。新增文件请先暂存，推送前确保要提交的内容与验证内容一致。

```sh
git status --short
git diff --cached --check
git diff --cached
npm run check
```

测试使用合成数据。提交前移除凭据、真实会话和绝对路径。`backups/`、`verification/`、旧 `releases/`、`node_modules/` 和缓存仅留本地。禁止 `git add -f .` 或整体上传；不确定时停止并请求复核。详见 [公开发布安全清单](docs/PUBLICATION_CHECKLIST.md) 和 [安全政策](SECURITY.md)。

## 发布与许可

由维护者按语义化版本发布。核对版本号、[变更记录](CHANGELOG.md) 和升级说明，从干净检出运行完整检查及 `npm pack --dry-run --ignore-scripts`，复核清单后从同一提交重新打包，标记 `vX.Y.Z`。涉及不兼容改动时注明影响版本、迁移和回退步骤。不要上传历史安装包。

贡献沿用项目的 [MIT 许可](LICENSE)。引入第三方代码前确认许可兼容，保留版权及许可原文并更新 [第三方许可声明](THIRD_PARTY_NOTICES.md)。
