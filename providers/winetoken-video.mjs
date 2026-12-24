// -*- coding: utf-8 -*-
/**
 * WineToken 异步视频 JS Provider (winetoken-video)
 * 对齐站内 6 款视频模型端点与字段规范（统一走 /v1/videos 协议）：
 *   - 全部 6 款视频模型 -> POST /v1/videos, GET /v1/videos/{id}, GET /v1/videos/{id}/content
 *   - MiniMax-H3：参考图/视频/音频组装为 metadata.content，与首尾帧严格互斥
 *   - seedance-2.5 / happywan：参考素材顶层直传 reference_images / reference_videos / reference_audios
 *   - Kling-V3：支持首尾帧，不支持参考图
 */

import {
  bufferToDataUrl,
  extractUsage,
  mediaValue,
  normalizeV1Base,
  readErrorMessage,
  snapAspectRatio,
  withTimeoutSignal
} from './shared.mjs';

const VIDEO_MODEL_CATALOG = [
  { id: 'MiniMax-H3', displayName: 'MiniMax H3 (Hailuo)', capability: 'video' },
  { id: 'Kling-V3', displayName: 'Kling V3 (可灵)', capability: 'video' },
  { id: 'seedance-2.5', displayName: 'Seedance 2.5', capability: 'video' },
  { id: 'happywan', displayName: 'HappyWan', capability: 'video' },
  { id: 'grok-imagine-video-1.5', displayName: 'Grok Imagine Video 1.5', capability: 'video' },
  { id: 'omni-1.2-flash', displayName: 'Omni 1.2 Flash', capability: 'video' }
];

/** 统一解析视频接口端点（v1.0.2 起全部视频模型统一走 `/v1/videos`）。 */
export function resolveVideoProtocol(baseUrl, _model = '') {
  const v1 = normalizeV1Base(baseUrl);
  return {
    mode: 'minimax-videos',
    submitUrl: `${v1}/videos`,
    pollUrl: (taskId) => `${v1}/videos/${encodeURIComponent(taskId)}`,
    contentUrl: (taskId) => `${v1}/videos/${encodeURIComponent(taskId)}/content`
  };
}

function ratioToPixelSize(ratio = '16:9', resolution = '720P') {
  const resText = String(resolution || '');
  const is2K = /2k|1440|2160|4k/i.test(resText);
  const is1080 = /1080/i.test(resText);
  const is768 = /768/i.test(resText);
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
  if (is768) {
    if (r === '9:16') return '768x1344';
    if (r === '1:1') return '1024x1024';
    if (r === '4:3') return '1024x768';
    if (r === '3:4') return '768x1024';
    return '1344x768';
  }
  if (r === '9:16') return '720x1280';
  if (r === '1:1') return '1024x1024';
  if (r === '4:3') return '960x720';
  if (r === '3:4') return '720x960';
  return '1280x720';
}

function splitImageRoles(images = [], { autoPairFrames = false } = {}) {
  let firstFrame = '';
  let lastFrame = '';
  const refs = [];
  const untyped = [];
  for (const item of Array.isArray(images) ? images : []) {
    const val = mediaValue(item);
    if (!val) continue;
    const role = typeof item === 'object' && item ? String(item.role || '').trim().toLowerCase() : '';
    if (role === 'last_frame') {
      if (!lastFrame) lastFrame = val;
    } else if (role === 'first_frame') {
      if (!firstFrame) firstFrame = val;
      else refs.push(val);
    } else if (role === 'reference' || role === 'reference_image') {
      refs.push(val);
    } else {
      untyped.push(val);
    }
  }
  // 显式传了尾帧但未标首帧时，仅从未标注角色的图中取第一张作为首帧，不篡改显式 reference 图。
  if (!firstFrame && lastFrame && untyped.length > 0) {
    firstFrame = untyped.shift();
  }
  // 不支持参考图的模型（如 Kling-V3）传入 2 张未标角色的图时，按顺序视作首尾帧。
  if (autoPairFrames && !firstFrame && !lastFrame && refs.length === 0 && untyped.length === 2) {
    firstFrame = untyped.shift();
    lastFrame = untyped.shift();
  }
  // 仅传入 1 张未标注角色的图且无首尾帧时，默认视作首帧，兼容图生视频常见调用。
  if (!firstFrame && !lastFrame && refs.length === 0 && untyped.length === 1) {
    firstFrame = untyped.shift();
  }
  refs.push(...untyped);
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
  let endpoints;
  try {
    endpoints = resolveVideoProtocol(config.baseUrl, model);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }

  const isKling = /kling/i.test(model);
  const isGrok = /grok-imagine-video/i.test(model);
  const isOmni = /^omni-1\.2-flash$/i.test(model);
  const isH3 = /minimax-h3/i.test(model);
  const isSeedance = /^seedance-2\.5$/i.test(model);
  const isHappywan = /^happywan$/i.test(model);

  let resolution = rawResolution || '720P';
  if (isKling) {
    resolution = /2k|4k|1080/i.test(rawResolution) ? '2K' : '768P';
  } else if (isH3) {
    resolution = /2k/i.test(rawResolution) ? '2K' : '768P';
  } else if (isGrok) {
    resolution = /1080/i.test(rawResolution) ? '1080p' : '720p';
  } else if (isOmni || isSeedance) {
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
    if (request?.generateAudio !== undefined) {
      payload.enable_audio = Boolean(request.generateAudio);
    }
  } else {
    payload.aspect_ratio = ratio;
    // seedance-2.5 服务端不支持 generate_audio，仅 happywan 透传该开关。
    if (isHappywan && request?.generateAudio !== undefined) {
      payload.generate_audio = Boolean(request.generateAudio);
    }
  }

  const { firstFrame, lastFrame, refs } = splitImageRoles(request?.images, { autoPairFrames: isKling });
  const refVideos = (Array.isArray(request?.videos) ? request.videos : []).map(mediaValue).filter(Boolean);
  const refAudios = (Array.isArray(request?.audios) ? request.audios : []).map(mediaValue).filter(Boolean);
  const totalImages = (firstFrame ? 1 : 0) + (lastFrame ? 1 : 0) + refs.length;

  if (isH3 && (duration < 4 || duration > 15)) {
    return { error: 'MiniMax-H3 时长须为 4-15 秒' };
  }
  if (isSeedance && (duration < 5 || duration > 30)) {
    return { error: 'seedance-2.5 时长须为 5-30 秒' };
  }
  if (isHappywan && (duration < 4 || duration > 45)) {
    return { error: 'happywan 时长须为 4-45 秒' };
  }
  if (isOmni && (duration < 3 || duration > 15)) {
    return { error: 'omni-1.2-flash 时长须为 3-15 秒' };
  }
  if ((isKling || isGrok || isOmni) && (refVideos.length > 0 || refAudios.length > 0)) {
    return { error: `${model} 不支持参考视频或参考音频输入` };
  }
  if (isGrok && totalImages > 1) {
    return { error: 'grok-imagine-video-1.5 仅支持单张首帧图，不支持尾帧或多图输入' };
  }
  const hasH3Refs = refs.length > 0 || refVideos.length > 0 || refAudios.length > 0;
  if (isH3 && (firstFrame || lastFrame) && hasH3Refs) {
    return { error: 'MiniMax-H3 首尾帧与参考模式互斥，请只保留一种模式' };
  }
  if (isKling && refs.length > 0) {
    return { error: 'Kling-V3 不支持参考图，请改用首帧' };
  }
  if (isSeedance || isHappywan) {
    const lim = isSeedance ? { img: 30, vid: 10, aud: 10 } : { img: 50, vid: 10, aud: 10 };
    if (totalImages > lim.img) return { error: `${model} 图片总数（含首尾帧）最多 ${lim.img} 张` };
    if (refVideos.length > lim.vid) return { error: `${model} 参考视频最多 ${lim.vid} 个` };
    if (refAudios.length > lim.aud) return { error: `${model} 参考音频最多 ${lim.aud} 个` };
  }
  if (isOmni && totalImages > 3) {
    return { error: 'omni-1.2-flash 图片总数（含首尾帧）最多 3 张' };
  }

  if (firstFrame) {
    payload.image = firstFrame;
    payload.image_url = firstFrame;
    payload.first_frame_image = firstFrame;
    if (isKling) payload.input_reference = firstFrame;
    payload.metadata = { ...(payload.metadata || {}), first_frame_image: firstFrame };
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

  if (isH3 && hasH3Refs) {
    if (refs.length > 9) return { error: 'MiniMax-H3 参考图最多 9 张' };
    if (refVideos.length > 3) return { error: 'MiniMax-H3 参考视频最多 3 个' };
    if (refAudios.length > 3) return { error: 'MiniMax-H3 参考音频最多 3 个' };
    const contentItems = [];
    if (prompt) contentItems.push({ type: 'text', text: prompt });
    for (const u of refs) {
      contentItems.push({ type: 'image_url', role: 'reference_image', image_url: { url: u } });
    }
    for (const v of refVideos) {
      contentItems.push({ type: 'video_url', role: 'reference_video', video_url: { url: v } });
    }
    for (const a of refAudios) {
      contentItems.push({ type: 'audio_url', role: 'reference_audio', audio_url: { url: a } });
    }
    payload.metadata = { ...(payload.metadata || {}), content: contentItems };
  } else if (isSeedance || isHappywan) {
    if (refs.length > 0) payload.reference_images = refs;
    if (refVideos.length > 0) payload.reference_videos = refVideos;
    if (refAudios.length > 0) payload.reference_audios = refAudios;
  } else if (refs.length > 0) {
    if (isOmni) {
      payload.metadata = { ...(payload.metadata || {}), reference_images: refs };
    } else if (isGrok) {
      return { error: 'grok-imagine-video-1.5 仅支持单张首帧图，不支持多图参考' };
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
      rawData?.task_status ||
      rawData?.data?.status ||
      rawData?.data?.state ||
      rawData?.data?.task_status ||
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
  if (['cancelled', 'canceled', 'cancel', 'aborted'].includes(raw)) {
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
  const timeoutMs = Number(ctx.timeoutMs) > 0 ? Number(ctx.timeoutMs) : 60000;
  const { signal, cleanup } = withTimeoutSignal(ctx.signal, timeoutMs);
  try {
    const res = await fetchImpl(built.url, {
      method: 'POST',
      headers: built.headers,
      body: built.body,
      signal
    });
    if (!res.ok) {
      return { status: 'failed', message: await readErrorMessage(res, 'WineToken 提交视频任务失败') };
    }
    const data = await res.json();
    const directUrl = extractDirectVideoUrl(data);
    if (directUrl) {
      const usage = extractUsage(data);
      return {
        status: 'succeeded',
        result: {
          videos: [{ url: directUrl }],
          ...(usage ? { usage } : {})
        }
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
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isLocalTimeout =
      signal.aborted &&
      !ctx.signal?.aborted &&
      (/请求超时/.test(String(signal.reason?.message || signal.reason || rawMsg)) || err?.name === 'AbortError');
    if (isLocalTimeout) {
      return {
        status: 'failed',
        message: `WineToken 提交视频请求超时（>${Math.round(timeoutMs / 1000)}s）：服务端可能已创建任务并计费，请先核对站内账单或任务状态再重试，避免重复扣费`
      };
    }
    return { status: 'failed', message: rawMsg };
  } finally {
    cleanup();
  }
}

/** BeefTV JS Provider: 轮询查询视频任务进度并取回成片。 */
export async function query(taskId, request, ctx = {}) {
  const apiKey = String(ctx?.config?.apiKey || '').trim();
  if (!apiKey) {
    return { taskId, status: 'failed', message: 'WineToken API Key 未填写，无法查询视频任务进度' };
  }
  const model = String(request?.model || 'MiniMax-H3').trim();
  let endpoints;
  try {
    endpoints = resolveVideoProtocol(ctx?.config?.baseUrl, model);
  } catch (err) {
    return { taskId, status: 'failed', message: err instanceof Error ? err.message : String(err) };
  }
  const fetchImpl = ctx.fetchFn || fetch;
  const timeoutMs = Number(ctx.timeoutMs) > 0 ? Number(ctx.timeoutMs) : 60000;
  const { signal, cleanup } = withTimeoutSignal(ctx.signal, timeoutMs);

  try {
    const res = await fetchImpl(endpoints.pollUrl(taskId), {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal
    });
    if (!res.ok) {
      return { taskId, status: 'failed', message: await readErrorMessage(res, '查询视频进度失败') };
    }

    const data = await res.json();
    const status = normalizePollStatus(data);
    if (status === 'failed' || status === 'cancelled') {
      const reason =
        data?.fail_reason ||
        data?.error?.message ||
        data?.message ||
        data?.data?.fail_reason ||
        data?.data?.error?.message ||
        '视频渲染失败';
      return { taskId, status, message: String(reason) };
    }

    if (status === 'succeeded') {
      const usage = extractUsage(data);
      const directUrl = extractDirectVideoUrl(data);
      if (directUrl) {
        return {
          taskId,
          status: 'succeeded',
          result: {
            videos: [{ url: directUrl }],
            ...(usage ? { usage } : {})
          }
        };
      }
      // 部分节点完成态需访问 /v1/videos/{id}/content 带鉴权取流
      const contentRes = await fetchImpl(endpoints.contentUrl(taskId), {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal
      });
      if (contentRes.ok) {
        const mime = contentRes.headers.get('content-type') || 'video/mp4';
        const dataUrl = bufferToDataUrl(await contentRes.arrayBuffer(), mime.split(';')[0] || 'video/mp4');
        if (dataUrl) {
          return {
            taskId,
            status: 'succeeded',
            result: {
              videos: [{ dataUrl }],
              ...(usage ? { usage } : {})
            }
          };
        }
        return { taskId, status: 'failed', message: '视频成片内容为空' };
      }
      return { taskId, status: 'failed', message: await readErrorMessage(contentRes, '视频任务已成功但取回成片失败') };
    }

    return { taskId, status: 'processing' };
  } catch (err) {
    return { taskId, status: 'failed', message: err instanceof Error ? err.message : String(err) };
  } finally {
    cleanup();
  }
}

/** BeefTV JS Provider: 返回 WineToken 预置视频模型清单。 */
export async function models() {
  return VIDEO_MODEL_CATALOG;
}
