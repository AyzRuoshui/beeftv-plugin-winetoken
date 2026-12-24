// -*- coding: utf-8 -*-
/**
 * WineToken 图像 JS Provider (winetoken-image)
 * 精确对齐站内 6 款生图模型端点与参数约定：
 *   - sensenova-u1.6-lite（文生图 /images/generations；图生图 /images/edits + images:[{image_url}]）
 *   - nano-banana-2.1 / nano-banana-3（quality 档位 2k->medium / 4k->high + images:[{url}]）
 *   - gpt-image-2.6-flare / gpt-image-2.6-sunburst（图生图走 multipart /images/edits）
 *   - grok-imagine-image-2.0（仅发 aspect_ratio，不发 size）
 */

import {
  extractUsage,
  mediaValue,
  mimeToExtension,
  normalizeV1Base,
  parseDataUrl,
  readErrorMessage,
  resolvePixelSize,
  snapAspectRatio,
  withTimeoutSignal
} from './shared.mjs';

const GROK_ALLOWED_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'];

const IMAGE_MAX_REF_IMAGES = Object.freeze({
  'sensenova-u1.6-lite': 1,
  'nano-banana-2.1': 6,
  'nano-banana-3': 8,
  'gpt-image-2.6-flare': 1,
  'gpt-image-2.6-sunburst': 1,
  'grok-imagine-image-2.0': 0
});

const IMAGE_MODEL_CATALOG = [
  { id: 'sensenova-u1.6-lite', displayName: 'SenseNova U1.6 Lite (限免)', capability: 'image' },
  { id: 'nano-banana-2.1', displayName: 'Nano Banana 2.1', capability: 'image' },
  { id: 'nano-banana-3', displayName: 'Nano Banana 3', capability: 'image' },
  { id: 'gpt-image-2.6-flare', displayName: 'GPT-Image 2.6 Flare', capability: 'image' },
  { id: 'gpt-image-2.6-sunburst', displayName: 'GPT-Image 2.6 Sunburst', capability: 'image' },
  { id: 'grok-imagine-image-2.0', displayName: 'Grok Imagine 2.0', capability: 'image' }
];

function extractImageResults(data) {
  const list = Array.isArray(data?.data) ? data.data : [];
  const results = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.url === 'string' && item.url.trim()) {
      results.push({ url: item.url.trim() });
    } else if (typeof item.b64_json === 'string' && item.b64_json.trim()) {
      const mime = String(item.mime_type || data?.mime_type || 'image/png').split(';')[0].trim() || 'image/png';
      results.push({ dataUrl: `data:${mime};base64,${item.b64_json.trim()}` });
    }
  }
  return results;
}

/** 根据模型名、画布统一请求与配置构造实际 HTTP 请求，便于单测离线核对。 */
export function buildImageRequest(request, config = {}) {
  const apiKey = String(config.apiKey || '').trim();
  let v1Base;
  try {
    v1Base = normalizeV1Base(config.baseUrl);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
  const model = String(request?.model || 'sensenova-u1.6-lite').trim();
  const prompt = String(request?.prompt || '').trim();
  const finalSize = resolvePixelSize(request?.aspectRatio || request?.size || '1:1');
  const count = Math.max(1, Math.min(4, Number(request?.imageCount || 1) || 1));
  const refValues = (Array.isArray(request?.images) ? request.images : [])
    .map(mediaValue)
    .filter(Boolean);

  const headers = {
    Authorization: `Bearer ${apiKey}`
  };

  if (/grok-imagine-image/i.test(model) && refValues.length > 0) {
    return { error: 'grok-imagine-image-2.0 不支持参考图输入' };
  }
  const maxRefs = IMAGE_MAX_REF_IMAGES[model];
  if (typeof maxRefs === 'number' && refValues.length > maxRefs) {
    return { error: `${model} 参考图最多 ${maxRefs} 张（当前 ${refValues.length} 张）` };
  }
  if (/grok-imagine-image/i.test(model)) {
    return {
      url: `${v1Base}/images/generations`,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        n: count,
        aspect_ratio: snapAspectRatio(request?.aspectRatio || finalSize, '1:1', GROK_ALLOWED_RATIOS),
        response_format: 'url'
      }),
      isMultipart: false
    };
  }

  if (/nano-banana-(?:3|2\.1)/i.test(model)) {
    const payload = {
      model,
      prompt,
      n: count,
      size: finalSize,
      response_format: 'url'
    };
    const quality = String(request?.quality || '').trim().toLowerCase();
    if (quality === '2k' || quality === 'medium') payload.quality = 'medium';
    else if (quality === '4k' || quality === 'high') payload.quality = 'high';
    if (refValues.length > 0) {
      payload.images = refValues.map((url) => ({ url }));
    }
    return {
      url: `${v1Base}/images/generations`,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      isMultipart: false
    };
  }

  if (refValues.length > 0 && /sensenova/i.test(model)) {
    return {
      url: `${v1Base}/images/edits`,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        images: refValues.map((imageUrl) => ({ image_url: imageUrl })),
        size: finalSize,
        n: count,
        response_format: 'url',
        watermark: false
      }),
      isMultipart: false
    };
  }

  if (refValues.length > 0 && /gpt-image/i.test(model)) {
    const form = new FormData();
    form.append('model', model);
    form.append('prompt', prompt);
    form.append('n', String(count));
    form.append('size', finalSize);
    form.append('response_format', 'url');
    refValues.forEach((val, i) => {
      const parsed = parseDataUrl(val);
      if (parsed) {
        const ext = mimeToExtension(parsed.mimeType);
        form.append('image', new Blob([parsed.bytes], { type: parsed.mimeType }), `reference-${i}.${ext}`);
      } else {
        form.append('image_url', val);
      }
    });
    return {
      url: `${v1Base}/images/edits`,
      headers,
      body: form,
      isMultipart: true
    };
  }

  if (refValues.length > 0) {
    return {
      error: `当前图像模型 ${model} 不支持参考图输入，已阻止按文生图发送`
    };
  }

  return {
    url: `${v1Base}/images/generations`,
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      n: count,
      size: finalSize,
      response_format: 'url'
    }),
    isMultipart: false
  };
}

/** 默认生图超时（4 分钟）：为 BeefTV 宿主 5 分钟 submit 上限留出余量，避免大图并发回传被过早中断。 */
export const DEFAULT_IMAGE_TIMEOUT_MS = 240000;

/** BeefTV JS Provider: 提交生图请求（遵循稳定性铁律：确定失败返回 status:'failed'，不抛未捕获异常）。 */
export async function submit(request, ctx = {}) {
  const apiKey = String(ctx?.config?.apiKey || '').trim();
  if (!apiKey) {
    return { status: 'failed', message: 'WineToken API Key 未填写，请先在插件或渠道设置中保存密钥' };
  }
  const built = buildImageRequest(request, ctx.config);
  if (built.error) {
    return { status: 'failed', message: built.error };
  }

  const fetchImpl = ctx.fetchFn || fetch;
  const timeoutMs = Number(ctx.timeoutMs) > 0 ? Number(ctx.timeoutMs) : DEFAULT_IMAGE_TIMEOUT_MS;
  const { signal, cleanup } = withTimeoutSignal(ctx.signal, timeoutMs);
  try {
    const res = await fetchImpl(built.url, {
      method: 'POST',
      headers: built.headers,
      body: built.body,
      signal
    });
    if (!res.ok) {
      return { status: 'failed', message: await readErrorMessage(res, 'WineToken 生图失败') };
    }
    const data = await res.json();
    const images = extractImageResults(data);
    if (images.length === 0) {
      return { status: 'failed', message: 'WineToken 生图响应未包含图片链接或数据' };
    }
    const usage = extractUsage(data);
    return {
      status: 'succeeded',
      result: {
        images,
        ...(usage ? { usage } : {})
      }
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isLocalTimeout =
      signal.aborted &&
      !ctx.signal?.aborted &&
      (/请求超时/.test(String(signal.reason?.message || signal.reason || rawMsg)) || err?.name === 'AbortError');
    if (isLocalTimeout) {
      return {
        status: 'failed',
        message: `WineToken 生图请求超时（>${Math.round(timeoutMs / 1000)}s）：服务端可能已完成生成并计费，请先核对站内账单或画布状态再重试，避免重复扣费`
      };
    }
    return { status: 'failed', message: rawMsg };
  } finally {
    cleanup();
  }
}

/** BeefTV JS Provider: 返回 WineToken 预置图像模型清单。 */
export async function models() {
  return IMAGE_MODEL_CATALOG;
}
