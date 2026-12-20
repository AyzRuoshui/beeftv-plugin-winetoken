// -*- coding: utf-8 -*-
/**
 * WineToken 异步视频 JS Provider (winetoken-video)
 * 对齐站内 6 款视频模型端点与字段规范：
 *   - MiniMax-H3 / Kling-V3 / omni-1.2-flash -> POST /v1/videos, GET /v1/videos/{id}, GET /v1/videos/{id}/content
 *   - seedance-2.5 / happywan / grok-imagine-video-1.5 -> POST /v1/videos/generations, GET /v1/videos/generations/{id}
 */

import {
  bufferToDataUrl,
  mediaValue,
  normalizeV1Base,
  readErrorMessage,
  snapAspectRatio
} from './shared.mjs';

const VIDEO_MODEL_CATALOG = [
  { id: 'MiniMax-H3', displayName: 'MiniMax H3 (Hailuo)', capability: 'video' },
  { id: 'Kling-V3', displayName: 'Kling V3 (可灵)', capability: 'video' },
  { id: 'seedance-2.5', displayName: 'Seedance 2.5', capability: 'video' },
  { id: 'happywan', displayName: 'HappyWan', capability: 'video' },
  { id: 'grok-imagine-video-1.5', displayName: 'Grok Imagine Video 1.5', capability: 'video' },
  { id: 'omni-1.2-flash', displayName: 'Omni 1.2 Flash', capability: 'video' }
];

/** 按模型族区分 `/v1/videos` 与 `/v1/videos/generations` 协议。 */
export function resolveVideoProtocol(baseUrl, model = '') {
  const v1 = normalizeV1Base(baseUrl);
  const chosen = String(model || '').trim();
  const useVideosRoot = true;
  if (useVideosRoot) {
    return {
      mode: 'minimax-videos',
      submitUrl: `${v1}/videos`,
      pollUrl: (taskId) => `${v1}/videos/${encodeURIComponent(taskId)}`,
      contentUrl: (taskId) => `${v1}/videos/${encodeURIComponent(taskId)}/content`
    };
  }
  return {
    mode: 'standard-generations',
    submitUrl: `${v1}/videos/generations`,
    pollUrl: (taskId) => `${v1}/videos/generations/${encodeURIComponent(taskId)}`,
    contentUrl: (taskId) => `${v1}/videos/generations/${encodeURIComponent(taskId)}`
  };
}

function ratioToPixelSize(ratio = '16:9', resolution = '720P') {
  const is2K = /2k|1440|2160|4k/i.test(String(resolution || ''));
  const is1080 = /1080/i.test(String(resolution || ''));
  const r = String(ratio || '16:9').trim();
  if (is2K) {
    if (r === '9:16') return '1440x2560';
    if (r === '1:1') return '2048x2048';
    return '2560x1440';
  }
  if (is1080) {
    if (r === '9:16') return '1080x1920';
    if (r === '1:1') return '1080x1080';
    return '1920x1080';
  }
  if (r === '9:16') return '720x1280';
  if (r === '1:1') return '1024x1024';
  if (r === '4:3') return '960x720';
  if (r === '3:4') return '720x960';
  return '1280x720';
}

function splitImageRoles(images = []) {
  let firstFrame = '';
  let lastFrame = '';
  const refs = [];
  for (const item of Array.isArray(images) ? images : []) {
    const val = mediaValue(item);
    if (!val) continue;
    const role = typeof item === 'object' && item ? String(item.role || '').trim().toLowerCase() : '';
    if (role === 'last_frame') {
      if (!lastFrame) lastFrame = val;
    } else if (role === 'first_frame' || role === '') {
      if (!firstFrame && role === 'first_frame') firstFrame = val;
      else refs.push(val);
    } else {
      refs.push(val);
    }
  }
  if (!firstFrame && lastFrame && refs.length > 0) {
    firstFrame = refs.shift();
  }
  return { firstFrame, lastFrame, refs };
}

/** 构造视频提交请求。 */
export function buildVideoSubmitRequest(request, config = {}) {
  const apiKey = String(config.apiKey || '').trim();
  const model = String(request?.model || 'MiniMax-H3').trim();
  const prompt = String(request?.prompt || '').trim();
  const rawDuration = Number(request?.duration);
  const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 5;
  const rawResolution = String(request?.resolution || '').trim();
  const ratio = snapAspectRatio(request?.aspectRatio || '16:9', '16:9');
  const endpoints = resolveVideoProtocol(config.baseUrl, model);

  const isKling = /kling/i.test(model);
  const isGrok = /grok-imagine-video/i.test(model);
  const isOmni = /^omni-1\.2-flash$/i.test(model);
  const isH3 = /minimax-h3/i.test(model);

  let resolution = rawResolution || '720P';
  if (isKling) {
    resolution = /2k|4k|1080/i.test(rawResolution) ? '2K' : '768P';
  } else if (isH3) {
    resolution = /2k/i.test(rawResolution) ? '2K' : '768P';
  } else if (isGrok) {
    resolution = /1080/i.test(rawResolution) ? '1080p' : '720p';
  } else if (isOmni) {
    resolution = '720P';
  }

  const pixelSize = ratioToPixelSize(ratio, resolution);
  const payload = {
    model,
    prompt,
    seconds: duration,
    duration,
    resolution
  };

  if (isKling) {
    payload.size = pixelSize;
  } else if (isOmni) {
    payload.size = pixelSize;
  } else if (isGrok) {
    payload.aspect_ratio = ratio === 'adaptive' ? '16:9' : ratio;
  } else if (isH3) {
    payload.metadata = { ratio };
  } else {
    payload.aspect_ratio = ratio;
    if (request?.generateAudio !== undefined) {
      payload.generate_audio = Boolean(request.generateAudio);
    }
  }

  const { firstFrame, lastFrame, refs } = splitImageRoles(request?.images);
  if (isH3 && (duration < 4 || duration > 15)) {
    return { error: 'MiniMax-H3 时长须为 4-15 秒' };
  }
  if (isH3 && firstFrame && refs.length > 0) {
    return { error: 'MiniMax-H3 首尾帧与多图参考互斥，请只保留一种模式' };
  }
  if (isKling && refs.length > 0) {
    return { error: 'Kling-V3 不支持参考图，请改用首帧' };
  }
  if (firstFrame) {
    payload.image = firstFrame;
    payload.image_url = firstFrame;
    payload.first_frame_image = firstFrame;
    if (isKling) payload.input_reference = firstFrame;
    if (endpoints.mode === 'minimax-videos') {
      payload.metadata = { ...(payload.metadata || {}), first_frame_image: firstFrame };
    }
  }
  if (lastFrame) {
    if (isH3 && !firstFrame) {
      return { error: 'MiniMax-H3 尾帧必须搭配首帧使用，请先连接或指定首帧图' };
    }
    if (isH3) {
      payload.metadata = { ...(payload.metadata || {}), last_frame_image: lastFrame };
    } else {
      payload.last_frame = lastFrame;
    }
  }
  if (refs.length > 0) {
    if (isKling) {
      payload.reference_images = refs;
    } else if (isOmni) {
      payload.metadata = { ...(payload.metadata || {}), reference_images: refs.slice(0, 3) };
    } else if (isH3) {
      const contentItems = [];
      if (prompt) contentItems.push({ type: 'text', text: prompt });
      for (const u of refs.slice(0, 9)) {
        contentItems.push({ type: 'image_url', role: 'reference_image', image_url: { url: u } });
      }
      for (const v of (Array.isArray(request?.videos) ? request.videos : []).slice(0, 3)) {
        const val = mediaValue(v);
        if (val) contentItems.push({ type: 'video_url', role: 'reference_video', video_url: { url: val } });
      }
      for (const a of (Array.isArray(request?.audios) ? request.audios : []).slice(0, 3)) {
        const val = mediaValue(a);
        if (val) contentItems.push({ type: 'audio_url', role: 'reference_audio', audio_url: { url: val } });
      }
      payload.metadata = { ...(payload.metadata || {}), content: contentItems };
    } else {
      payload.images = refs;
    }
  }

  return {
    endpoints,
    url: endpoints.submitUrl,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload)
  };
}

function extractDirectVideoUrl(node) {
  if (!node || typeof node !== 'object') return '';
  if (typeof node.video_url === 'string' && node.video_url.trim()) return node.video_url.trim();
  if (typeof node.url === 'string' && node.url.trim()) return node.url.trim();
  if (typeof node.result_url === 'string' && node.result_url.trim()) return node.result_url.trim();
  if (typeof node.download_url === 'string' && node.download_url.trim()) return node.download_url.trim();
  if (node.video && typeof node.video.url === 'string' && node.video.url.trim()) return node.video.url.trim();
  if (node.content) {
    const nested = extractDirectVideoUrl(node.content);
    if (nested) return nested;
  }
  if (Array.isArray(node.data) && node.data[0]) {
    const nested = extractDirectVideoUrl(node.data[0]);
    if (nested) return nested;
  } else if (node.data && typeof node.data === 'object') {
    const nested = extractDirectVideoUrl(node.data);
    if (nested) return nested;
  }
  if (node.output && typeof node.output === 'object') {
    const nested = extractDirectVideoUrl(node.output);
    if (nested) return nested;
  }
  return '';
}

function normalizePollStatus(rawData) {
  const raw = String(
    rawData?.status ||
      rawData?.state ||
      rawData?.data?.status ||
      rawData?.data?.state ||
      ''
  )
    .trim()
    .toLowerCase();
  if (['succeeded', 'success', 'completed', 'complete', 'done', 'finished', 'finish'].includes(raw)) {
    return 'succeeded';
  }
  if (['failed', 'fail', 'failure', 'error', 'expired'].includes(raw)) {
    return 'failed';
  }
  if (['cancelled', 'canceled', 'aborted'].includes(raw)) {
    return 'cancelled';
  }
  return 'processing';
}

/** BeefTV JS Provider: 提交视频生成任务。 */
export async function submit(request, ctx = {}) {
  const apiKey = String(ctx?.config?.apiKey || '').trim();
  if (!apiKey) {
    return { status: 'failed', message: 'WineToken API Key 未填写，请先在插件或渠道设置中保存密钥' };
  }
  const built = buildVideoSubmitRequest(request, ctx.config);
  if (built.error) {
    return { status: 'failed', message: built.error };
  }

  const fetchImpl = ctx.fetchFn || fetch;
  try {
    const res = await fetchImpl(built.url, {
      method: 'POST',
      headers: built.headers,
      body: built.body,
      signal: ctx.signal
    });
    if (!res.ok) {
      return { status: 'failed', message: await readErrorMessage(res, 'WineToken 提交视频任务失败') };
    }
    const data = await res.json();
    const directUrl = extractDirectVideoUrl(data);
    if (directUrl) {
      return {
        status: 'succeeded',
        result: { videos: [{ url: directUrl }] }
      };
    }
    const taskId = String(
      data?.task_id || data?.id || data?.taskId || data?.data?.task_id || data?.data?.id || ''
    ).trim();
    if (!taskId) {
      return { status: 'failed', message: '视频接口未返回任务 ID 或成片链接' };
    }
    return { taskId, status: 'processing' };
  } catch (err) {
    return { status: 'failed', message: err instanceof Error ? err.message : String(err) };
  }
}

/** BeefTV JS Provider: 轮询查询视频任务进度并取回成片。 */
export async function query(taskId, request, ctx = {}) {
  const apiKey = String(ctx?.config?.apiKey || '').trim();
  const model = String(request?.model || 'MiniMax-H3').trim();
  const endpoints = resolveVideoProtocol(ctx?.config?.baseUrl, model);
  const fetchImpl = ctx.fetchFn || fetch;

  const res = await fetchImpl(endpoints.pollUrl(taskId), {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: ctx.signal
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, '查询视频进度失败'));
  }

  const data = await res.json();
  const status = normalizePollStatus(data);
  if (status === 'failed' || status === 'cancelled') {
    const reason = data?.fail_reason || data?.error?.message || data?.message || '视频渲染失败';
    return { taskId, status, message: String(reason) };
  }

  if (status === 'succeeded') {
    const directUrl = extractDirectVideoUrl(data);
    if (directUrl) {
      return { taskId, status: 'succeeded', result: { videos: [{ url: directUrl }] } };
    }
    // 部分节点完成态需访问 /v1/videos/{id}/content 带鉴权取流
    const contentRes = await fetchImpl(endpoints.contentUrl(taskId), {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: ctx.signal
    });
    if (contentRes.ok) {
      const mime = contentRes.headers.get('content-type') || 'video/mp4';
      const dataUrl = bufferToDataUrl(await contentRes.arrayBuffer(), mime.split(';')[0] || 'video/mp4');
      if (dataUrl) {
        return { taskId, status: 'succeeded', result: { videos: [{ dataUrl }] } };
      }
    }
    return { taskId, status: 'failed', message: '视频任务已成功但未取回成片内容' };
  }

  return { taskId, status: 'processing' };
}

/** BeefTV JS Provider: 返回 WineToken 预置视频模型清单。 */
export async function models() {
  return VIDEO_MODEL_CATALOG;
}
