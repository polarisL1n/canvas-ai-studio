# Canvas AI · 图像工作室

独立 Next.js 小项目：从文字生成、上传原图编辑、画笔蒙版、结果与原图对照、下载、把任一版本作为下一轮输入。默认模型为 2.5 Flare 中质量；可切换 2.6 Flare 与 2.6 Sunburst。局部重绘使用 Sunburst，蒙版透明处表示修改意图，不保证区外像素绝对不变。

## 本地试用

需要 Node.js 22 或更新版本。执行 `npm ci && npm run dev`，打开 localhost:3000。默认**演示模式**：文生图是程序画的样张；编辑是色调示意，不调用 OpenAI，不需要密钥。图片历史保存在当前浏览器，最多 30 条，不上传存储、不做设备间同步。上传仅支持 PNG、JPEG、WebP；浏览器会把原图压缩至最长边 1250 像素，并以白底去除透明区域。生成中请保留页面；目前没有后台任务、批量出图或跨设备历史。

## 部署与实跑

1. 将仓库导入 Vercel（Next.js、Node.js 22+）；先用默认演示在保护下做预览。
2. 检查 API 项目的图片模型权限和具体赠送额度适用条款。不要假设 Pro 包含 API，也不要把 API Key、服务点数或 OpenAI 账号给别人。只有服务端调用 OpenAI。
3. 配置独立、最小权限的 OpenAI API 项目密钥，及专用 Upstash Redis。把 `.env.example` 列出的密钥放在 Vercel 的服务端环境变量，不要提交 `.env.local`；为每个试用者设置各自至少 24 字符的随机邀请码（例如在本机执行 `node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"`）。撤销一个邀请码需要从清单删除并重新部署、关闭旧的 live 部署。
4. 确认发给朋友的部署环境正确后，添加 `STUDIO_LIVE=1` 并重新部署。不启用 live 时完全不读取额度做付费调用。Live 启用后，即使缺少密钥或额度服务不可用也**不会**发起模型请求。第一次只用自己的邀请码试一轮文生图、一轮编辑，再检查 API 项目账单是否实际使用了对应点数。
5. 初始试用默认每人每天 8 次（北京时间零点分桶）、整个环境累计 40 次。Redis 原子预扣、重复请求不会继续扣；上游失败/超时时不退次数并不自动重试，因为无法确定是否发生了模型计费。这里统计的是次数，不是美元预算；项目预算提醒也不要当作硬上限。如果需要下一轮，调整总次数上限或显式轮换命名空间，勿意外清空现有计数。

## 隐私与限制

演示与 live 的本地历史分开；live 历史也按邀请码分开。直接访问浏览器本地数据的人仍可读该设备保存的作品。上传图片和提示词在 live 会发送给 OpenAI 以生成图片；服务端不主动持久化作品，不要上传无权处理的素材。邀请码是 bearer 凭证，请私下发放，不要写进 URL 或代码。不要修改过滤设置或上线匿名付费入口。

接口限制请求约 3.65 MB、输出 4.35 MB，适配 Vercel Functions 的请求/响应体限制。每次只请求一张 WebP。模型可能不接受特定素材或型号未开通；未配置真实项目时不声称已验证计费、模型质量或可达性。

参考：[OpenAI Images API](https://developers.openai.com/api/docs/guides/image-generation) · [Vercel Functions 限制](https://vercel.com/docs/functions/limitations) · [OpenAI 服务点数条款](https://openai.com/policies/service-credit-terms/)

## Next.js + shadcn/ui 创作助手
- 界面使用 Tailwind CSS v4 与本地 shadcn/ui 组件（Button、Tabs、Select、Card、Badge 和 Textarea）；工作台布局及画布由应用自己维护。
- 手动生成/编辑不调用文本模型。可单独用 Sol 整理创作简报；只有手动勾选允许联网，Sol 才能按需搜索公开网页。简报和来源可先检查，点击应用才替换提示词，点击生成才请求图片。演示模式只展示本地简报和程序生成样张，不联网、不调用模型。
- 文生图可选 1 / 2 / 4 张，每张一个独立请求，逐张计费和计次数，失败保留已完成候选；编辑仍是一次一张。启用 `STUDIO_AGENT=1` 后，简报也占一次试用请求额度；OpenAI 网页搜索可能另行计费，且应用次数限额不是美元限额。
- 暂未接入独立图片搜索、视觉分析 Terra、Luna Decisions 或自动多智能体。未实测真实模型前，不应宣称真实费用或画质已验证。
