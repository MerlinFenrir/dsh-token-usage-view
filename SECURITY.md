# Security

## 报告漏洞

请通过 GitHub 私下渠道联系维护者，不要在公开 Issue、PR 或聊天中粘贴 Token、Cookie、API key、会话日志、真实截图、生产地址或内部路径。若怀疑凭据已暴露，请先撤销/轮换凭据，再提供经过脱敏的时间、版本和复现步骤。

## 公开数据边界

贡献者和 agent 必须使用合成数据；分享日志、截图、JSON 或结果前，移除会话标识、标题/正文、工作目录、IP/端口、金额、模型信息、凭据和绝对路径。详见 [`docs/PUBLICATION_CHECKLIST.md`](docs/PUBLICATION_CHECKLIST.md)。不确定文件是否安全时，停止发布并请求维护者人工复核。

## 分发

`package.json` 保持 `private: true`。项目只通过审计后的 GitHub Release 或源码分发，绝不执行 npm publish。
