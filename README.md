# beeftv-plugin-winetoken

面向 BeefTV 桌面端与 DSH 工作台的 WineToken 全模态渠道插件包。

## 包含能力

1. **全量预置模型（共 47 个，对应 `https://www.winetoken.asia/api/pricing`）**
   - 文本 / 多模态推理（28）：`deepseek-v4.1-flash-free`、`deepseek-v4-pro`、`claude-opus-5-5`、`gemini-4-helium`、`gemini-4-neon`、`gpt-6-luna`、`gpt-6.3-astra`、`grok-4.7`、`glm-5.4`、`kimi-k3`、`qwen4-max`、`hy4`、`minimax-m4` 等
   - 图像生成与编辑（6）：`sensenova-u1.6-lite`（限免）、`nano-banana-2.1`、`nano-banana-3`、`gpt-image-2.6-flare`、`gpt-image-2.6-sunburst`、`grok-imagine-image-2.0`
   - 异步视频生成（6）：`MiniMax-H3`、`Kling-V3`、`seedance-2.5`、`happywan`、`grok-imagine-video-1.5`、`omni-1.2-flash`
   - 语音合成与转写（7）：`MiniMax-Speech`、`MiniMax-Transcribe`、`qwen3-tts-flash`、`qwen-audio-3.0/3.1-tts-*`
2. **专属协议适配（`providers/winetoken-image.mjs` / `winetoken-video.mjs`）**
   - 图像按模型自动路由 `/v1/images/generations` 与 `/v1/images/edits`；视频统一走 `/v1/videos`（轮询 `/v1/videos/:id`，必要时带鉴权取流 `/v1/videos/:id/content`）并透传 `usage` / `billing`。
3. **一键配置面板与计价展示（`client/index.js`）**
   - 填写 WineToken API Key 后点击保存，通过宿主 `host.channels.upsert` 一键注入全部预置模型；面板动态展示各分类数量、`priceHint` 与 `/api/pricing`（`tiered_expr`）实时单价；支持切换主站 `https://www.winetoken.asia` 与大陆入口 `http://8.136.29.218`（明文 HTTP，仅建议在 HTTPS 不可达时临时使用）。

## 安装与自动配置

### 在 BeefTV 客户端内安装

BeefTV ->「插件」->「安装」-> 选择「npm 包」-> 粘贴下面任一地址 ->「下一步」-> 勾选风险确认 ->「确认安装」：

```
https://github.com/AyzRuoshui/beeftv-plugin-winetoken/releases/download/beeftv-plugin-winetoken-v1.0.5/beeftv-plugin-winetoken-1.0.5.tgz
```

国内网络改用加速地址（同样在 BeefTV 白名单内）：

```
https://gh-proxy.com/https://github.com/AyzRuoshui/beeftv-plugin-winetoken/releases/download/beeftv-plugin-winetoken-v1.0.5/beeftv-plugin-winetoken-1.0.5.tgz
```

> 注意：插件包**不能**从 `https://www.winetoken.asia/...` 或 `http://8.136.29.218/...` 下载。
> BeefTV 后端 `backend/internal/plugins/package_market.go` 的 `allowedMarketPublicHosts` 只放行固定白名单域名且强制 HTTPS，自建域名会被直接拒绝。

### 安装后看不到插件？开一下「开发者与高级配置」

本插件是 **纯接口插件**（只贡献 `contributes.providers`，没有画布节点）。BeefTV 默认会把「仅接口插件」从「插件」页列表里隐藏，所以安装成功后列表里可能找不到它——**这是 BeefTV 的默认行为，不是安装失败**。

处理方法：点左下角**「设置」**齿轮 → 设置弹窗左侧栏**最下方**的**「开发者与高级配置」**开关打开 → 回到「插件」页即可看到本插件。

> 依据：BeefTV 前端 `web/src/pages/plugins/index.tsx` 中
> `isInterfaceOnly = providerCapabilitiesFor(manifest).length > 0 && !contributionKindsFor(manifest).some((kind) => kind !== "provider")`，
> 当 `!developerMode && isInterfaceOnly` 时直接过滤掉。
> `developerMode` 默认 `false`，持久化于 localStorage `beeftv:creator-mode-v1`。

本插件的模型服务入口在**「设置」->「模型服务」**里，标记为「插件提供」的服务商（`WineToken 图像生成与参考编辑` / `WineToken 异步视频生成`），不依赖上面这个开关。

### 自动安装与渠道同步

一键安装脚本（`setup-winetoken-beeftv.ps1` / `.mjs`）位于独立安装脚本目录 `G:\beeftv\scripts\`，可自动读取 DeepSeek Harness 已填好的站内 `WINETOKEN_API_KEY` 完成渠道同步。
