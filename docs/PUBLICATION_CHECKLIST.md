# 公开发布安全清单

清单未完成前不得推送、上传附件或创建 Release。

## 发布源

- 从全新的临时 Git checkout 发布，不从 DSH Web 运行目录直接发布。
- 只选择源码、测试、文档、CI、许可证和第三方声明。
- 禁止 `git add -f .`、整个工作区压缩、目录拖拽上传或上传未审查的 `releases/`。

## 默认拒绝

以下路径和内容一律不公开：`verification/`、`backups/`、`node_modules/`、缓存、临时目录、旧 `.tgz`、`.git` 备份、真实截图/JSON/日志、部署基线，以及真实 IP/URL/端口、绝对路径、会话 ID/标题/正文、金额、用量、凭据、私钥、API key、个人信息或凭据路径。

- 检查工作树、历史、分支、tag 和 blob；发现真实凭据立即停止并轮换。
- 不读取、打印、复制 `/root/.dsh/` 凭据、真实 profile、会话或 live bridge 数据。

## 构建与发布

- 运行 `npm run check` 和 `npm pack --dry-run --ignore-scripts`。
- 从同一已审计提交生成唯一版本包和 SHA-256，禁止上传历史安装包。
- 仅在明确授权后推送、打 tag 或创建 GitHub Release。
- 保持 `private: true`，不执行 npm publish；不改变 profile、不安装生产环境、不重启服务。

任何疑问都按禁止上传处理，并请求人工确认。
