import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  WINETOKEN_PRESET_MODELS,
  buildWinetokenModelChannel,
  fetchLivePricingCatalog,
  formatBillingExprHint,
  normalizeGatewayOrigin
} from '../client/presets.js';
import { activate, BUILTIN_SERVICE_PRESET } from '../client/index.js';
import {
  extractUsage,
  mimeToExtension,
  normalizeV1Base,
  parseDataUrl,
  withTimeoutSignal
} from '../providers/shared.mjs';
import { DEFAULT_IMAGE_TIMEOUT_MS, buildImageRequest, submit as submitImage } from '../providers/winetoken-image.mjs';
import {
  buildVideoSubmitRequest,
  query as queryVideo,
  resolveVideoProtocol,
  submit as submitVideo
} from '../providers/winetoken-video.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('预设目录共 47 模型、无重复 ID，且保持用户确认的 displayName 与 priceHint 规则', () => {
  assert.equal(WINETOKEN_PRESET_MODELS.length, 47);
  const ids = new Set(WINETOKEN_PRESET_MODELS.map((m) => m.model));
  assert.equal(ids.size, 47);

  const byId = new Map(WINETOKEN_PRESET_MODELS.map((m) => [m.model, m]));
  assert.ok(byId.has('gemini-4-helium'));
  assert.ok(!byId.has('gemini-4-hydrogen'));
  // 用户要求保留 glm-5.3-flash 原价提示，且不把价格写进非图像模型 displayName
  assert.equal(byId.get('glm-5.3-flash').priceHint, '¥1/¥2 每百万');
  assert.equal(byId.get('gemini-4-helium').displayName, 'Gemini 4 Helium');
  assert.equal(byId.get('MiniMax-H3').displayName, 'MiniMax H3 (Hailuo)');
  assert.equal(byId.get('MiniMax-Speech').displayName, 'MiniMax Speech (TTS)');

  // 能力声明与 provider 校验对齐
  assert.equal(byId.get('Kling-V3').capabilityConfig.video.references.maxImages, 2);
  assert.deepEqual(byId.get('Kling-V3').capabilityConfig.video.operations, ['text_to_video', 'image_to_video']);
  assert.equal(byId.get('seedance-2.5').capabilityConfig.video.references.maxImages, 30);
  assert.equal(byId.get('seedance-2.5').capabilityConfig.video.references.maxVideos, 10);
  assert.equal(byId.get('seedance-2.5').capabilityConfig.video.references.maxAudios, 10);
  assert.equal(byId.get('happywan').capabilityConfig.video.references.maxImages, 50);
  assert.ok(byId.get('happywan').capabilityConfig.video.operations.includes('reference_to_video'));
});

test('buildWinetokenModelChannel 透传 priceHint 与 family，不编造未知宿主字段', () => {
  const ch = buildWinetokenModelChannel({
    apiKey: 'sk-test-123',
    baseUrl: 'https://www.winetoken.asia/v1',
    selectedModels: ['gemini-4-helium', 'MiniMax-H3']
  });
  assert.equal(ch.baseUrl, 'https://www.winetoken.asia');
  assert.equal(ch.modelProfiles.length, 2);
  assert.equal(ch.modelProfiles[0].priceHint, '¥0.03/次');
  assert.equal(ch.modelProfiles[0].family, 'Gemini 文本');
  assert.equal(ch.modelProfiles[1].priceHint, '¥0.12/秒起');
  assert.equal('pricing' in ch.modelProfiles[0], false);
  // 视频模型必须提供符合 BeefTV NormalizeCatalogVideoPricing 规范的 videoPricing
  assert.deepEqual(ch.modelProfiles[1].videoPricing, {
    currency: 'CNY',
    mode: 'seconds',
    rates: {
      '768p': { output: 0.12, reference_video: 0 },
      '2k': { output: 0.2, reference_video: 0 }
    },
    display_lines: ['768P：¥0.12/秒', '2K：¥0.20/秒']
  });
});

test('全部 6 款视频模型 videoPricing 满足 BeefTV NormalizeCatalogVideoPricing 硬校验', () => {
  const allowedRes = new Set(['480p', '720p', '768p', '1080p', '2k', '4k']);
  const videos = WINETOKEN_PRESET_MODELS.filter((m) => m.capability === 'video');
  assert.equal(videos.length, 6);
  for (const v of videos) {
    assert.ok(v.videoPricing, `${v.model} 缺少 videoPricing`);
    assert.equal(v.videoPricing.currency, 'CNY');
    assert.equal(v.videoPricing.mode, 'seconds');
    const entries = Object.entries(v.videoPricing.rates || {});
    assert.ok(entries.length > 0, `${v.model} videoPricing.rates 为空`);
    for (const [res, rate] of entries) {
      assert.ok(allowedRes.has(res), `${v.model} 非法分辨率 key: ${res}`);
      assert.ok(typeof rate.output === 'number' && rate.output > 0);
      assert.ok(typeof rate.reference_video === 'number' && rate.reference_video >= 0);
    }
    assert.ok(Array.isArray(v.videoPricing.display_lines) && v.videoPricing.display_lines.length > 0);
  }
});

test('formatBillingExprHint 覆盖站内 tiered_expr 全部主要计价类型', () => {
  assert.equal(formatBillingExprHint('tier("base", fixed(0.03))'), '¥0.03/次');
  assert.equal(formatBillingExprHint('tier("base", fixed(0))'), '限免');
  assert.equal(formatBillingExprHint('tier("image", fixed(0.05)) * image_count', { capability: 'image' }), '¥0.05/张');
  assert.equal(formatBillingExprHint('tier("免费", fixed(0)) * image_count', { capability: 'image' }), '限免');
  assert.equal(
    formatBillingExprHint('u("resolution") == "2K" ? tier("base", u("seconds") * 0.2) : tier("base", u("seconds") * 0.12)', { capability: 'video' }),
    '¥0.12/秒起'
  );
  assert.equal(formatBillingExprHint('tier("base", u("seconds") * 0.45)', { capability: 'video' }), '¥0.45/秒');
  assert.equal(formatBillingExprHint('tier("base", p * 2 + c * 6 + cr * 0.04 + cc * 2)'), '¥2/¥6 每百万');
  assert.equal(formatBillingExprHint('tier("base", p * 0 + c * 0 + cr * 0 + cc * 0)'), '限免');
  assert.equal(
    formatBillingExprHint('len <= 500000 ? tier("le500k", p * 0.5 + c * 2.5) : tier("gt500k", p * 1 + c * 3.75)'),
    '¥0.5/¥2.5 每百万起'
  );
  assert.equal(formatBillingExprHint('tier("base", p * 350)', { capability: 'audio' }), '¥3.5/万字符');
  assert.equal(formatBillingExprHint('tier("base", ao * 2.5 / 3600)', { capability: 'audio' }), '¥2.5/小时');
});

test('fetchLivePricingCatalog 保留完整 tiered_expr 与逗号字符串 tags', async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      data: [
        {
          model_name: 'MiniMax-H3',
          tags: 'Video,Image',
          quota_type: 0,
          model_price: 0,
          model_ratio: 37.5,
          completion_ratio: 1,
          billing_mode: 'tiered_expr',
          billing_expr: 'u("resolution") == "2K" ? tier("base", u("seconds") * 0.2) : tier("base", u("seconds") * 0.12)',
          billing_usage_schema: { seconds: { type: 'number' } },
          billing_usage_examples: [{ label: 'H3 768P 5s' }],
          ordinary_pricing: true
        }
      ]
    })
  });
  const rows = await fetchLivePricingCatalog('https://www.winetoken.asia', mockFetch);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].tags, ['Video', 'Image']);
  assert.equal(rows[0].billingMode, 'tiered_expr');
  assert.equal(rows[0].computedPriceHint, '¥0.12/秒起');
  assert.equal(rows[0].billingUsageExamples.length, 1);
  assert.equal(rows[0].ordinaryPricing, true);
  assert.equal(rows[0].modelRatio, 37.5);
});

test('网关协议安全校验与 shared 工具函数容错', async () => {
  assert.equal(normalizeGatewayOrigin('javascript:alert(1)'), 'https://www.winetoken.asia');
  assert.equal(normalizeGatewayOrigin('file:///etc/passwd'), 'https://www.winetoken.asia');
  assert.throws(() => normalizeV1Base('javascript:alert(1)'), /不支持的网关协议/);
  assert.equal(parseDataUrl('data:text/plain,%E0%A4%A'), null);
  assert.equal(mimeToExtension('image/jpeg'), 'jpg');
  assert.equal(mimeToExtension('image/webp'), 'webp');
  assert.deepEqual(extractUsage({ data: { billing: [{ cost: 0.12 }] } }), { cost: 0.12 });

  const { signal, cleanup } = withTimeoutSignal(null, 20);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(signal.aborted, true);
  cleanup();
});

test('winetoken-image: 扩展名按 MIME、b64_json MIME 透传、usage 透传', async () => {
  const built = buildImageRequest(
    {
      model: 'gpt-image-2.6-flare',
      prompt: 'test',
      images: ['data:image/jpeg;base64,/9j/4AAQ']
    },
    { apiKey: 'sk-test', baseUrl: 'https://www.winetoken.asia' }
  );
  assert.equal(built.isMultipart, true);
  const file = built.body.get('image');
  assert.equal(file.name, 'reference-0.jpg');

  const badUrl = buildImageRequest({ model: 'nano-banana-3', prompt: 'hi' }, { apiKey: 'sk-test', baseUrl: 'file:///bad' });
  assert.ok(badUrl.error);

  const res = await submitImage(
    { model: 'nano-banana-3', prompt: 'cat' },
    {
      config: { apiKey: 'sk-test', baseUrl: 'https://www.winetoken.asia' },
      fetchFn: async () => ({
        ok: true,
        json: async () => ({
          data: [{ b64_json: 'AAAA', mime_type: 'image/webp' }],
          usage: { total_tokens: 100 }
        })
      })
    }
  );
  assert.equal(res.status, 'succeeded');
  assert.equal(res.result.images[0].dataUrl, 'data:image/webp;base64,AAAA');
  assert.deepEqual(res.result.usage, { total_tokens: 100 });
});

test('winetoken-video: 全模型统一 /v1/videos 与各模型族参考/互斥/上限校验', () => {
  for (const m of ['MiniMax-H3', 'Kling-V3', 'seedance-2.5', 'happywan', 'grok-imagine-video-1.5', 'omni-1.2-flash']) {
    assert.equal(resolveVideoProtocol('https://www.winetoken.asia', m).submitUrl, 'https://www.winetoken.asia/v1/videos');
  }

  // MiniMax-H3 纯参考视频/音频不丢失
  const h3VideoOnly = buildVideoSubmitRequest(
    { model: 'MiniMax-H3', prompt: 'demo', duration: 5, videos: ['https://a.com/ref.mp4'], audios: ['https://a.com/ref.mp3'] },
    { apiKey: 'sk-test' }
  );
  assert.equal(h3VideoOnly.error, undefined);
  const h3Body = JSON.parse(h3VideoOnly.body);
  assert.equal(h3Body.metadata.content.length, 3);
  assert.equal(h3Body.metadata.content[1].role, 'reference_video');
  assert.equal(h3Body.metadata.content[2].role, 'reference_audio');

  // MiniMax-H3 互斥（仅尾帧 + 参考图；首帧 + 参考视频）
  assert.ok(
    buildVideoSubmitRequest(
      { model: 'MiniMax-H3', prompt: 'x', duration: 5, images: [{ url: 'https://a/last.png', role: 'last_frame' }, { url: 'https://a/ref.png', role: 'reference' }] },
      { apiKey: 'sk-test' }
    ).error
  );
  assert.ok(
    buildVideoSubmitRequest(
      { model: 'MiniMax-H3', prompt: 'x', duration: 5, images: [{ url: 'https://a/first.png', role: 'first_frame' }], videos: ['https://a/v.mp4'] },
      { apiKey: 'sk-test' }
    ).error
  );
  // MiniMax-H3 超限报错（不静默截断）
  assert.ok(
    buildVideoSubmitRequest(
      { model: 'MiniMax-H3', prompt: 'x', duration: 5, images: Array.from({ length: 10 }, (_, i) => ({ url: `https://a/${i}.png`, role: 'reference' })) },
      { apiKey: 'sk-test' }
    ).error
  );

  // 单张未标 role 图片默认归首帧（Kling-V3 / happywan / grok）
  const klingSingle = buildVideoSubmitRequest(
    { model: 'Kling-V3', prompt: 'move', duration: 5, images: ['https://a/start.png'] },
    { apiKey: 'sk-test' }
  );
  assert.equal(klingSingle.error, undefined);
  assert.equal(JSON.parse(klingSingle.body).input_reference, 'https://a/start.png');

  // Kling-V3 显式 reference 图被拦截
  assert.ok(
    buildVideoSubmitRequest(
      { model: 'Kling-V3', prompt: 'move', duration: 5, images: [{ url: 'https://a/ref.png', role: 'reference' }] },
      { apiKey: 'sk-test' }
    ).error
  );

  // seedance-2.5 / happywan 顶层发 reference_images / reference_videos / reference_audios
  const sd = buildVideoSubmitRequest(
    {
      model: 'seedance-2.5',
      prompt: 'sd',
      duration: 5,
      images: [
        { url: 'https://a/1.png', role: 'reference' },
        { url: 'https://a/2.png', role: 'reference' }
      ],
      videos: ['https://a/v1.mp4'],
      audios: ['https://a/a1.mp3']
    },
    { apiKey: 'sk-test' }
  );
  const sdBody = JSON.parse(sd.body);
  assert.deepEqual(sdBody.reference_images, ['https://a/1.png', 'https://a/2.png']);
  assert.deepEqual(sdBody.reference_videos, ['https://a/v1.mp4']);
  assert.deepEqual(sdBody.reference_audios, ['https://a/a1.mp3']);
  assert.equal(sdBody.images, undefined);

  // omni-1.2-flash 超过 3 张报错
  assert.ok(
    buildVideoSubmitRequest(
      { model: 'omni-1.2-flash', prompt: 'x', duration: 5, images: Array.from({ length: 4 }, (_, i) => ({ url: `https://a/${i}.png`, role: 'reference' })) },
      { apiKey: 'sk-test' }
    ).error
  );

  // Kling-V3 双图未标 role 自动配对首尾帧 + 768P 像素尺寸对齐 + 不支持参考视频/音频拦截
  const klingPair = buildVideoSubmitRequest(
    { model: 'Kling-V3', prompt: 'pair', duration: 6, resolution: '768P', images: ['https://a/1.png', 'https://a/2.png'] },
    { apiKey: 'sk-test' }
  );
  assert.equal(klingPair.error, undefined);
  const klingPairBody = JSON.parse(klingPair.body);
  assert.equal(klingPairBody.input_reference, 'https://a/1.png');
  assert.equal(klingPairBody.last_frame, 'https://a/2.png');
  assert.equal(klingPairBody.size, '1344x768');
  assert.ok(buildVideoSubmitRequest({ model: 'Kling-V3', prompt: 'v', duration: 5, videos: ['https://a/v.mp4'] }, { apiKey: 'sk-test' }).error);

  // MiniMax-H3 支持 4-15 任意整数 + enable_audio 透传
  const h3Custom = buildVideoSubmitRequest(
    { model: 'MiniMax-H3', prompt: 'voice', duration: 9, generateAudio: false },
    { apiKey: 'sk-test' }
  );
  assert.equal(h3Custom.error, undefined);
  assert.equal(JSON.parse(h3Custom.body).enable_audio, false);
  assert.equal(JSON.parse(h3Custom.body).duration, 9);

  // seedance-2.5 5-30s / 强制 720P / 不透传 generate_audio
  assert.ok(buildVideoSubmitRequest({ model: 'seedance-2.5', prompt: 'x', duration: 4 }, { apiKey: 'sk-test' }).error);
  const sd20 = buildVideoSubmitRequest(
    { model: 'seedance-2.5', prompt: 'ok', duration: 20, resolution: '1080P', generateAudio: true },
    { apiKey: 'sk-test' }
  );
  assert.equal(sd20.error, undefined);
  const sd20Body = JSON.parse(sd20.body);
  assert.equal(sd20Body.resolution, '720P');
  assert.equal(sd20Body.generate_audio, undefined);

  // happywan 4-45s + 透传 generate_audio
  assert.ok(buildVideoSubmitRequest({ model: 'happywan', prompt: 'x', duration: 3 }, { apiKey: 'sk-test' }).error);
  const hw40 = buildVideoSubmitRequest(
    { model: 'happywan', prompt: 'ok', duration: 40, generateAudio: true },
    { apiKey: 'sk-test' }
  );
  assert.equal(hw40.error, undefined);
  assert.equal(JSON.parse(hw40.body).generate_audio, true);

  // omni-1.2-flash 3-15s 含 11/13/14 + 含首尾帧总数超 3 张拦截
  assert.equal(buildVideoSubmitRequest({ model: 'omni-1.2-flash', prompt: 'ok', duration: 11 }, { apiKey: 'sk-test' }).error, undefined);
  assert.ok(buildVideoSubmitRequest({ model: 'omni-1.2-flash', prompt: 'x', duration: 16 }, { apiKey: 'sk-test' }).error);
  assert.ok(
    buildVideoSubmitRequest(
      {
        model: 'omni-1.2-flash',
        prompt: 'x',
        duration: 5,
        images: [
          { url: 'https://a/f.png', role: 'first_frame' },
          { url: 'https://a/l.png', role: 'last_frame' },
          { url: 'https://a/r1.png', role: 'reference' },
          { url: 'https://a/r2.png', role: 'reference' }
        ]
      },
      { apiKey: 'sk-test' }
    ).error
  );

  // grok-imagine-video-1.5 拦截尾帧 / 音视频参考
  assert.ok(
    buildVideoSubmitRequest(
      { model: 'grok-imagine-video-1.5', prompt: 'x', duration: 5, images: [{ url: 'https://a/f.png', role: 'first_frame' }, { url: 'https://a/l.png', role: 'last_frame' }] },
      { apiKey: 'sk-test' }
    ).error
  );
  assert.ok(buildVideoSubmitRequest({ model: 'grok-imagine-video-1.5', prompt: 'x', duration: 5, audios: ['https://a/a.mp3'] }, { apiKey: 'sk-test' }).error);
});

test('预设能力声明与服务端真实规则对齐（video range/audio + image maxOutputs/maxImages + text vision/thinking）', () => {
  const byId = new Map(WINETOKEN_PRESET_MODELS.map((m) => [m.model, m]));

  // 视频 range 与音频开关
  assert.deepEqual(byId.get('MiniMax-H3').capabilityConfig.video.duration, { selection: 'range', min: 4, max: 15, step: 1, default: 5 });
  assert.deepEqual(byId.get('MiniMax-H3').capabilityConfig.video.generateAudio, { supported: true, default: true });
  assert.deepEqual(byId.get('Kling-V3').capabilityConfig.video.duration, { selection: 'enum', values: [5, 6, 10, 15], default: 5 });
  assert.deepEqual(byId.get('seedance-2.5').capabilityConfig.video.duration, { selection: 'range', min: 5, max: 30, step: 1, default: 5 });
  assert.deepEqual(byId.get('seedance-2.5').capabilityConfig.video.resolutions, ['720P']);
  assert.deepEqual(Object.keys(byId.get('seedance-2.5').videoPricing.rates), ['720p']);
  assert.deepEqual(byId.get('seedance-2.5').capabilityConfig.video.generateAudio, { supported: false, default: false });
  assert.deepEqual(byId.get('happywan').capabilityConfig.video.duration, { selection: 'range', min: 4, max: 45, step: 1, default: 5 });
  assert.deepEqual(byId.get('happywan').capabilityConfig.video.generateAudio, { supported: true, default: false });
  assert.deepEqual(byId.get('omni-1.2-flash').capabilityConfig.video.duration, { selection: 'range', min: 3, max: 15, step: 1, default: 5 });

  // 图像 singleNOnly 与 21:9
  for (const m of WINETOKEN_PRESET_MODELS.filter((x) => x.capability === 'image')) {
    assert.equal(m.capabilityConfig.image.maxOutputs, 1, `${m.model} 应为 maxOutputs: 1`);
  }
  assert.ok(byId.get('sensenova-u1.6-lite').capabilityConfig.image.size.values.includes('21:9'));

  // 图像 maxImages 与 grok 比例白名单校验
  assert.ok(buildImageRequest({ model: 'gpt-image-2.6-flare', prompt: 'x', images: ['https://a/1.png', 'https://a/2.png'] }, { apiKey: 'sk-test' }).error);
  const grokRatio = buildImageRequest({ model: 'grok-imagine-image-2.0', prompt: 'x', aspectRatio: '5:2' }, { apiKey: 'sk-test' });
  assert.notEqual(JSON.parse(grokRatio.body).aspect_ratio, '5:2');

  // 12 款文本模型 vision/thinking 对齐线上 manifest
  for (const id of ['deepseek-v4.1-flash', 'glm-5.3-flash', 'glm-5.4', 'gpt-6.2-sol', 'mimo-v2.6-pro', 'minimax-m4', 'minimax-m4-highspeed', 'muse-ember-1.1', 'qwen4-max', 'sensenova-6.9-flash', 'step-5']) {
    assert.equal(byId.get(id).capabilityConfig.text.references.maxImages, 10, `${id} 应支持视觉`);
  }
  assert.equal(byId.get('deepseek-v3.2').capabilityConfig.text.thinking, false);
  assert.equal(byId.get('sensenova-6.9-flash').capabilityConfig.text.thinking, true);

  // package.json manifest 关键参数与 mediaTransport 校验
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const imgP = pkg.beeftv.contributes.providers.find((p) => p.id === 'winetoken-image');
  const vidP = pkg.beeftv.contributes.providers.find((p) => p.id === 'winetoken-video');
  assert.ok(imgP.parameters.some((p) => p.name === 'imageCount'));
  for (const name of ['videos', 'audios', 'generateAudio']) {
    assert.ok(vidP.parameters.some((p) => p.name === name), `video manifest 缺少 ${name}`);
  }
  assert.deepEqual(vidP.mediaTransport, { image: 'inline', video: 'inline', audio: 'inline' });
});

test('winetoken-video: submit/query 容错、task_status 归一与 usage 透传', async () => {
  // 缺 Key 不抛异常
  const noKeyQ = await queryVideo('t1', { model: 'MiniMax-H3' }, { config: {} });
  assert.equal(noKeyQ.status, 'failed');

  // 直链 submit 透传 usage
  const sRes = await submitVideo(
    { model: 'MiniMax-H3', prompt: 'ok', duration: 5 },
    {
      config: { apiKey: 'sk-test' },
      fetchFn: async () => ({
        ok: true,
        json: async () => ({ video_url: 'https://cdn/out.mp4', usage: { seconds: 5 } })
      })
    }
  );
  assert.equal(sRes.status, 'succeeded');
  assert.deepEqual(sRes.result.usage, { seconds: 5 });

  // query 支持 task_status 并透传 billing[0]
  const qRes = await queryVideo(
    't2',
    { model: 'MiniMax-H3' },
    {
      config: { apiKey: 'sk-test' },
      fetchFn: async (url) => {
        if (url.endsWith('/content')) {
          return {
            ok: true,
            headers: { get: () => 'video/mp4' },
            arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer
          };
        }
        return {
          ok: true,
          json: async () => ({ task_status: 'completed', billing: [{ amount: 0.6 }] })
        };
      }
    }
  );
  assert.equal(qRes.status, 'succeeded');
  assert.ok(qRes.result.videos[0].dataUrl.startsWith('data:video/mp4;base64,'));
  assert.deepEqual(qRes.result.usage, { amount: 0.6 });

  // query 网络异常返回 failed 而非 throw
  const netErr = await queryVideo(
    't3',
    { model: 'MiniMax-H3' },
    {
      config: { apiKey: 'sk-test' },
      fetchFn: async () => {
        throw new Error('ECONNRESET');
      }
    }
  );
  assert.equal(netErr.status, 'failed');
  assert.match(netErr.message, /ECONNRESET/);
});

test('client/index.js 动态计数、无硬编码 46/27，并渲染 priceHint', () => {
  const src = fs.readFileSync(path.join(ROOT, 'client', 'index.js'), 'utf8');
  assert.ok(!src.includes('文本 (27)'));
  assert.ok(!src.includes('46 个'));
  assert.ok(!src.includes('46 模型'));
  assert.equal(BUILTIN_SERVICE_PRESET.presetDescription, '对话、图像、视频与语音全站 47 模型');

  // 最小化 mock React 渲染校验单价文案实际出现在节点树中
  const texts = [];
  const collectText = (node) => {
    if (node == null || typeof node === 'boolean') return;
    if (typeof node === 'string' || typeof node === 'number') {
      texts.push(String(node));
      return;
    }
    if (Array.isArray(node)) node.forEach(collectText);
    else if (node.children) node.children.forEach(collectText);
  };
  const mockReact = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useMemo: (fn) => fn(),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}]
  };
  let registered = null;
  activate({
    React: mockReact,
    channels: { list: () => [] },
    config: { get: (_k, d) => d },
    contribute: (_slot, item) => {
      registered = item;
      return () => {};
    }
  });
  const tree = registered.component({});
  collectText(tree);
  assert.ok(texts.includes('全部 (47)'));
  assert.ok(texts.includes('文本 (28)'));
  assert.ok(texts.includes('¥0.03/次'));
  assert.ok(texts.includes('¥0.12/秒起'));
  assert.ok(texts.includes('¥1/¥2 每百万'));
});

test('winetoken-image: 默认超时 240s，本地超时提示防重复扣费，外部取消不误报超时', async () => {
  assert.equal(DEFAULT_IMAGE_TIMEOUT_MS, 240000);

  const timeoutRes = await submitImage(
    { model: 'gpt-image-2.6-flare', prompt: 'hero' },
    {
      config: { apiKey: 'sk-test', baseUrl: 'https://www.winetoken.asia' },
      timeoutMs: 25,
      fetchFn: (_url, opts) =>
        new Promise((_resolve, reject) => {
          opts.signal.addEventListener('abort', () => reject(opts.signal.reason || new Error('aborted')), { once: true });
        })
    }
  );
  assert.equal(timeoutRes.status, 'failed');
  assert.match(timeoutRes.message, /请求超时/);
  assert.match(timeoutRes.message, /避免重复扣费/);

  const parent = new AbortController();
  parent.abort(new Error('用户手动取消'));
  const cancelRes = await submitImage(
    { model: 'gpt-image-2.6-flare', prompt: 'hero' },
    {
      config: { apiKey: 'sk-test', baseUrl: 'https://www.winetoken.asia' },
      signal: parent.signal,
      fetchFn: async () => {
        throw new Error('不应触发');
      }
    }
  );
  assert.equal(cancelRes.status, 'failed');
  assert.doesNotMatch(cancelRes.message, /避免重复扣费/);
});

test('client/index.js: 校验按钮不再吞掉 401 报错，且跨网关保存空 Key 被拦截', async () => {
  const createStateHarness = () => {
    const states = [];
    let cursor = 0;
    const mockReact = {
      createElement: (type, props, ...children) => ({ type, props, children }),
      useMemo: (fn) => fn(),
      useState: (init) => {
        const idx = cursor++;
        if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
        return [
          states[idx],
          (val) => {
            states[idx] = typeof val === 'function' ? val(states[idx]) : val;
          }
        ];
      }
    };
    const render = (Component, props = {}) => {
      cursor = 0;
      return Component(props);
    };
    return { mockReact, render };
  };

  const findButton = (node, labelPart) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findButton(item, labelPart);
        if (found) return found;
      }
      return null;
    }
    if (node.type === 'button' && node.children.some((c) => typeof c === 'string' && c.includes(labelPart))) {
      return node;
    }
    return node.children ? findButton(node.children, labelPart) : null;
  };
  const collectText = (node, out = []) => {
    if (node == null || typeof node === 'boolean') return out;
    if (typeof node === 'string' || typeof node === 'number') {
      out.push(String(node));
      return out;
    }
    if (Array.isArray(node)) node.forEach((n) => collectText(n, out));
    else if (node.children) collectText(node.children, out);
    return out;
  };

  // 场景 A：已保存主站密钥（宿主脱敏 apiKey:''），切大陆入口未重填 Key 时阻止 upsert
  const hA = createStateHarness();
  let upsertCalls = 0;
  let regA = null;
  activate({
    React: hA.mockReact,
    channels: {
      list: () => [{ id: 'winetoken', baseUrl: 'https://www.winetoken.asia', apiKey: '', hasApiKey: true, models: ['gpt-image-2.6-flare'] }],
      upsert: async () => { upsertCalls += 1; }
    },
    config: { get: (_k, d) => d },
    contribute: (_slot, item) => { regA = item; return () => {}; }
  });
  let treeA = hA.render(regA.component, {});
  findButton(treeA, '大陆加速').props.onClick();
  treeA = hA.render(regA.component, {});
  assert.ok(collectText(treeA).some((t) => t.includes('检测到切换网关')));
  await findButton(treeA, '一键保存并同步').props.onClick();
  treeA = hA.render(regA.component, {});
  assert.equal(upsertCalls, 0);
  assert.ok(collectText(treeA).some((t) => t.includes('切换网关入口') && t.includes('重新填写')));

  // 同网关留空保存仍允许通过并提示已保留密钥
  findButton(treeA, '主站 WWW').props.onClick();
  treeA = hA.render(regA.component, {});
  await findButton(treeA, '一键保存并同步').props.onClick();
  treeA = hA.render(regA.component, {});
  assert.equal(upsertCalls, 1);
  assert.ok(collectText(treeA).some((t) => t.includes('已保留当前网关已保存的 API Key')));

  // 场景 B：校验在线目录与定价时，fetchCatalog 报 401 不再被吞掉
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ data: [{ model_name: 'gpt-image-2.6-flare', billing_expr: 'tier("image", fixed(0.05)) * image_count' }] })
  });
  try {
    const hB = createStateHarness();
    let regB = null;
    activate({
      React: hB.mockReact,
      channels: {
        list: () => [],
        fetchCatalog: async () => { throw new Error('Invalid token (HTTP 401)'); }
      },
      config: { get: (k, d) => (k === 'apiKey' ? 'sk-bad-key' : d) },
      contribute: (_slot, item) => { regB = item; return () => {}; }
    });
    let treeB = hB.render(regB.component, { config: { apiKey: 'sk-bad-key' } });
    await findButton(treeB, '校验在线目录与定价').props.onClick();
    treeB = hB.render(regB.component, { config: { apiKey: 'sk-bad-key' } });
    const textsB = collectText(treeB);
    assert.ok(textsB.some((t) => t.includes('API Key 校验未通过')));
    assert.ok(textsB.some((t) => t.includes('HTTP 401') && t.includes('重新复制')));
  } finally {
    globalThis.fetch = origFetch;
  }
});
