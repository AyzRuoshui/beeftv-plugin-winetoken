// -*- coding: utf-8 -*-
/**
 * WineToken BeefTV 插件公共协议辅助函数
 * 统一处理网关 /v1 拼接、画幅尺寸对齐、错误摘要解析与参考媒体提取。
 */

export const DEFAULT_GATEWAY_ORIGIN = 'https://www.winetoken.asia';
export const CN_GATEWAY_ORIGIN = 'http://8.136.29.218';

const RATIO_PIXEL_MAP = Object.freeze({
  '1:1': '1024x1024',
  '3:4': '1008x1344',
  '4:3': '1344x1008',
  '9:16': '1024x1792',
  '16:9': '1792x1024',
  '2:3': '1024x1536',
  '3:2': '1536x1024',
  '21:9': '1792x768'
});

const XAI_RATIOS = [
  { label: '1:1', value: 1 },
  { label: '9:16', value: 9 / 16 },
  { label: '16:9', value: 16 / 9 },
  { label: '3:4', value: 3 / 4 },
  { label: '4:3', value: 4 / 3 },
  { label: '2:3', value: 2 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '21:9', value: 21 / 9 },
  { label: '5:2', value: 5 / 2 }
];

/** 规范化网关根路径到 `/v1`。 */
export function normalizeV1Base(baseUrl) {
  const clean = String(baseUrl || DEFAULT_GATEWAY_ORIGIN).trim().replace(/\/+$/, '');
  if (!clean) return `${DEFAULT_GATEWAY_ORIGIN}/v1`;
  return clean.endsWith('/v1') ? clean : `${clean}/v1`;
}

/** 将比例字符串（如 16:9）或像素串统一对齐为 32 倍数像素尺寸。 */
export function resolvePixelSize(aspectOrSize = '') {
  const raw = String(aspectOrSize || '').trim();
  if (!raw || raw.toLowerCase() === 'auto' || raw.toLowerCase() === 'adaptive') {
    return '1024x1024';
  }
  if (RATIO_PIXEL_MAP[raw]) return RATIO_PIXEL_MAP[raw];

  const pxMatch = raw.toLowerCase().match(/^(\d{2,5})\s*[x×*]\s*(\d{2,5})$/);
  if (!pxMatch) return '1024x1024';

  let w = Number(pxMatch[1]);
  let h = Number(pxMatch[2]);
  if (w === 1280 && h === 720) return '1280x768';
  if (w === 720 && h === 1280) return '768x1280';

  w = Math.max(512, Math.min(4096, Math.round(w / 32) * 32));
  h = Math.max(512, Math.min(4096, Math.round(h / 32) * 32));
  return `${w}x${h}`;
}

/** 把比例或像素尺寸匹配到最接近的标准比例标签。 */
export function snapAspectRatio(aspectOrSize = '', fallback = '1:1') {
  const raw = String(aspectOrSize || '').trim();
  if (!raw || raw.toLowerCase() === 'auto') return fallback;
  if (raw.toLowerCase() === 'adaptive') return 'adaptive';
  if (/^\d+:\d+$/.test(raw)) return raw;

  const pxMatch = raw.toLowerCase().match(/^(\d{2,5})\s*[x×*]\s*(\d{2,5})$/);
  if (!pxMatch) return fallback;
  const ratio = Number(pxMatch[1]) / Math.max(1, Number(pxMatch[2]));
  let best = fallback;
  let bestDiff = Infinity;
  for (const item of XAI_RATIOS) {
    const diff = Math.abs(Math.log(ratio) - Math.log(item.value));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = item.label;
    }
  }
  return best;
}

/** 从媒体输入对象中提取可供上游消费的值（URL 或 Data URL）。 */
export function mediaValue(item) {
  if (!item) return '';
  if (typeof item === 'string') return item.trim();
  return String(item.value || item.url || item.dataUrl || '').trim();
}

/** 解析 data URL 为字节 Buffer 与 MIME，供 multipart/form-data 上传使用。 */
export function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return null;
  const header = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  const mimeMatch = header.match(/^data:([^;]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/png';
  const isBase64 = /;base64/i.test(header);
  const bytes = isBase64
    ? Buffer.from(body, 'base64')
    : Buffer.from(decodeURIComponent(body), 'utf8');
  return { mimeType, bytes };
}

/** 稳健读取上游 JSON 或纯文本错误摘要。 */
export async function readErrorMessage(res, fallback = '上游请求失败') {
  const text = await res.text().catch(() => '');
  if (!text) return `${fallback} (HTTP ${res.status})`;
  try {
    const json = JSON.parse(text);
    const msg = json?.error?.message || json?.message || json?.msg || json?.detail || json?.fail_reason;
    if (typeof msg === 'string' && msg.trim()) return `${msg.trim()} (HTTP ${res.status})`;
  } catch {
    // 非 JSON 错误体直接截断返回
  }
  return `${text.slice(0, 240).trim()} (HTTP ${res.status})`;
}

/** 把 ArrayBuffer 转成带 MIME 前缀的 Data URL。 */
export function bufferToDataUrl(arrayBuffer, mimeType = 'video/mp4') {
  const buf = Buffer.from(arrayBuffer);
  if (buf.length === 0) return '';
  return `data:${mimeType};base64,${buf.toString('base64')}`;
}
