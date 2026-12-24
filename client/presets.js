// -*- coding: utf-8 -*-
/**
 * WineToken 全站预置模型目录与渠道构建器
 * 模型清单对齐 https://www.winetoken.asia/api/pricing 实时在售全量目录（共 47 个模型）：
 *   - 28 文本 / 多模态推理模型 (chat-completion)
 *   - 6  图像生成与编辑模型 (winetoken-image)
 *   - 6  异步视频生成模型 (winetoken-video)
 *   - 7  语音合成 / 转写模型 (openai-audio)
 */

export const DEFAULT_BASE_URL = 'https://www.winetoken.asia';
export const CN_BASE_URL = 'http://8.136.29.218';
export const WINETOKEN_CHANNEL_ID = 'winetoken';
export const WINETOKEN_CHANNEL_NAME = 'WineToken';
export const WINETOKEN_CHANNEL_ICON = 'WineToken';
export const WINETOKEN_PROVIDER_INTRO =
  'WineToken 一站式大模型与多模态算力网关，统一提供文本推理、SenseNova 限免生图、Nano Banana / GPT-Image / Grok 图像及 MiniMax-H3 / Kling-V3 / Seedance 2.5 / HappyWan / Omni 视频模型。';

const IMAGE_STANDARD_SIZES = [
  '1:1',
  '16:9',
  '9:16',
  '4:3',
  '3:4',
  '3:2',
  '2:3',
  '21:9',
  '1024x1024',
  '1792x1024',
  '1024x1792',
  '1344x1008',
  '1008x1344'
];

const VIDEO_REFERENCES_BASE = {
  promptMaxChars: 2000,
  minImages: 0,
  maxImages: 9,
  maxImageBytes: 20 * 1024 * 1024,
  minImageWidth: 0,
  maxImageWidth: 0,
  minImageHeight: 0,
  maxImageHeight: 0,
  minImageAspect: 0,
  maxImageAspect: 0,
  minImagePixels: 0,
  maxImagePixels: 0,
  maxVideos: 0,
  maxVideoBytes: 0,
  minVideoDurationSeconds: 0,
  maxVideoDurationSeconds: 0,
  maxVideoTotalDurationSeconds: 0,
  minVideoWidth: 0,
  maxVideoWidth: 0,
  minVideoHeight: 0,
  maxVideoHeight: 0,
  minVideoAspect: 0,
  maxVideoAspect: 0,
  minVideoPixels: 0,
  maxVideoPixels: 0,
  maxAudios: 0,
  maxAudioBytes: 0,
  minAudioDurationSeconds: 0,
  maxAudioDurationSeconds: 0,
  maxAudioTotalDurationSeconds: 0
};

function createTextCapability({ thinking = false, maxImages = 0, maxVideos = 0 } = {}) {
  return {
    version: 1,
    text: {
      references: {
        promptMaxChars: 64000,
        maxImages,
        maxImageBytes: maxImages > 0 ? 10 * 1024 * 1024 : 0,
        maxVideos,
        maxVideoBytes: maxVideos > 0 ? 20 * 1024 * 1024 : 0
      },
      streaming: true,
      thinking
    }
  };
}

function createAudioCapability() {
  return {
    version: 1,
    audio: {
      references: {
        promptMaxChars: 4000
      },
      formats: ['mp3', 'wav', 'flac', 'opus'],
      defaultFormat: 'mp3'
    }
  };
}

export const WINETOKEN_PRESET_MODELS = [
  // ── 文本 / 多模态推理模型 (28) ──
  {
    model: 'deepseek-v4.1-flash-free',
    displayName: 'DeepSeek V4.1 Flash (Free)',
    family: 'DeepSeek 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '限免',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 4 })
  },
  {
    model: 'deepseek-v4.1-flash',
    displayName: 'DeepSeek V4.1 Flash',
    family: 'DeepSeek 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.5/¥1 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'deepseek-v4-pro',
    displayName: 'DeepSeek V4 Pro',
    family: 'DeepSeek 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥2/¥6 每百万',
    capabilityConfig: createTextCapability({ thinking: true })
  },
  {
    model: 'deepseek-v3.2',
    displayName: 'DeepSeek V3.2',
    family: 'DeepSeek 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.001/次',
    capabilityConfig: createTextCapability({ thinking: false })
  },
  {
    model: 'claude-opus-5-5',
    displayName: 'Claude Opus 5.5',
    family: 'Claude 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥6/¥30 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'gemini-4-helium',
    displayName: 'Gemini 4 Helium',
    family: 'Gemini 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.03/次',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    family: 'Gemini 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.09/次',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'gpt-6-luna',
    displayName: 'GPT-6 Luna',
    family: 'OpenAI 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥1/¥2 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'gpt-6.3-astra',
    displayName: 'GPT-6.3 Astra',
    family: 'OpenAI 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥2/¥10 每百万起',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'gpt-6.2-sol',
    displayName: 'GPT-6.2 Sol',
    family: 'OpenAI 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.5/¥2.5 每百万起',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'gpt-5.6-luna',
    displayName: 'GPT-5.6 Luna',
    family: 'OpenAI 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.5/¥1 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'grok-4.7',
    displayName: 'Grok 4.7',
    family: 'xAI 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥1.1/¥3.3 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'glm-5.4',
    displayName: 'GLM-5.4',
    family: '智谱 GLM',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥3/¥10 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'glm-5.3-flash',
    displayName: 'GLM-5.3 Flash',
    family: '智谱 GLM',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥1/¥2 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'kimi-k3',
    displayName: 'Kimi K3',
    family: 'Kimi 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '限免',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'kimi-k3.1-pro',
    displayName: 'Kimi K3.1 Pro',
    family: 'Kimi 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥4/¥20 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'kimi-k3.2-flash',
    displayName: 'Kimi K3.2 Flash',
    family: 'Kimi 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥1/¥2 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'qwen4-max',
    displayName: 'Qwen 4 Max',
    family: 'Qwen 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥3/¥10 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'hy4',
    displayName: '混元 4.0',
    family: '混元 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥2/¥6 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'hy4.1-flash',
    displayName: '混元 4.1 Flash',
    family: '混元 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '长期免费',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'minimax-m4',
    displayName: 'MiniMax M4',
    family: 'MiniMax 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥2/¥6 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'minimax-m4-highspeed',
    displayName: 'MiniMax M4 HighSpeed',
    family: 'MiniMax 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥4/¥12 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'minimax-m3.1-flash',
    displayName: 'MiniMax M3.1 Flash',
    family: 'MiniMax 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥0.5/¥2 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'mimo-v2.6-pro',
    displayName: 'MiMo V2.6 Pro',
    family: 'MiMo 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥1.5/¥3 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'muse-ember-1.1',
    displayName: 'Muse Ember 1.1',
    family: 'Muse 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '限免',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'openpangu-2.1-pro',
    displayName: 'OpenPangu 2.1 Pro',
    family: '盘古 文本',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥2/¥6 每百万',
    capabilityConfig: createTextCapability({ thinking: true })
  },
  {
    model: 'sensenova-6.9-flash',
    displayName: 'SenseNova 6.9 Flash',
    family: '商汤日日新',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '限免',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },
  {
    model: 'step-5',
    displayName: 'Step 5',
    family: '阶跃星辰',
    capability: 'text',
    protocol: 'chat-completion',
    priceHint: '¥2/¥4 每百万',
    capabilityConfig: createTextCapability({ thinking: true, maxImages: 10 })
  },

  // ── 图像生成与参考编辑模型 (6) ──
  {
    model: 'sensenova-u1.6-lite',
    displayName: 'SenseNova U1.6 Lite (限免)',
    family: 'SenseNova 图像',
    capability: 'image',
    protocol: 'winetoken-image',
    priceHint: '¥0.00/张 限免',
    capabilityConfig: {
      version: 1,
      image: {
        references: {
          promptMaxChars: 4000,
          maxImages: 1,
          maxImageBytes: 10 * 1024 * 1024,
          maskSupported: false
        },
        size: {
          parameter: 'size',
          values: IMAGE_STANDARD_SIZES,
          default: '1:1',
          allowCustom: true
        },
        quality: { supported: false, values: [], default: 'auto' },
        transparentBackground: { supported: false, default: false },
        sequentialGeneration: { supported: false, default: false },
        responseFormat: { supported: true, value: 'url' },
        outputFormat: { supported: false },
        maxOutputs: 1
      }
    }
  },
  {
    model: 'nano-banana-2.1',
    displayName: 'Nano Banana 2.1 (¥0.03/张)',
    family: 'Nano Banana',
    capability: 'image',
    protocol: 'winetoken-image',
    priceHint: '¥0.03/张',
    capabilityConfig: {
      version: 1,
      image: {
        references: {
          promptMaxChars: 4000,
          maxImages: 6,
          maxImageBytes: 10 * 1024 * 1024,
          maskSupported: false
        },
        size: {
          parameter: 'size',
          values: IMAGE_STANDARD_SIZES,
          default: '1:1',
          allowCustom: true
        },
        quality: {
          supported: true,
          values: ['1k', '2k', '4k'],
          default: '1k'
        },
        transparentBackground: { supported: false, default: false },
        sequentialGeneration: { supported: false, default: false },
        responseFormat: { supported: true, value: 'url' },
        outputFormat: { supported: false },
        maxOutputs: 1
      }
    }
  },
  {
    model: 'nano-banana-3',
    displayName: 'Nano Banana 3 (¥0.03/张)',
    family: 'Nano Banana',
    capability: 'image',
    protocol: 'winetoken-image',
    priceHint: '¥0.03/张',
    capabilityConfig: {
      version: 1,
      image: {
        references: {
          promptMaxChars: 4000,
          maxImages: 8,
          maxImageBytes: 10 * 1024 * 1024,
          maskSupported: false
        },
        size: {
          parameter: 'size',
          values: IMAGE_STANDARD_SIZES,
          default: '1:1',
          allowCustom: true
        },
        quality: {
          supported: true,
          values: ['1k', '2k', '4k'],
          default: '1k'
        },
        transparentBackground: { supported: false, default: false },
        sequentialGeneration: { supported: false, default: false },
        responseFormat: { supported: true, value: 'url' },
        outputFormat: { supported: false },
        maxOutputs: 1
      }
    }
  },
  {
    model: 'gpt-image-2.6-flare',
    displayName: 'GPT-Image 2.6 Flare (¥0.05/张)',
    family: 'GPT-Image',
    capability: 'image',
    protocol: 'winetoken-image',
    priceHint: '¥0.05/张',
    capabilityConfig: {
      version: 1,
      image: {
        references: {
          promptMaxChars: 4000,
          maxImages: 1,
          maxImageBytes: 10 * 1024 * 1024,
          maskSupported: false
        },
        size: {
          parameter: 'size',
          values: IMAGE_STANDARD_SIZES,
          default: '1:1',
          allowCustom: true
        },
        quality: { supported: false, values: [], default: 'auto' },
        transparentBackground: { supported: false, default: false },
        sequentialGeneration: { supported: false, default: false },
        responseFormat: { supported: true, value: 'url' },
        outputFormat: { supported: false },
        maxOutputs: 1
      }
    }
  },
  {
    model: 'gpt-image-2.6-sunburst',
    displayName: 'GPT-Image 2.6 Sunburst (¥0.10/张)',
    family: 'GPT-Image',
    capability: 'image',
    protocol: 'winetoken-image',
    priceHint: '¥0.10/张',
    capabilityConfig: {
      version: 1,
      image: {
        references: {
          promptMaxChars: 4000,
          maxImages: 1,
          maxImageBytes: 10 * 1024 * 1024,
          maskSupported: false
        },
        size: {
          parameter: 'size',
          values: IMAGE_STANDARD_SIZES,
          default: '1:1',
          allowCustom: true
        },
        quality: { supported: false, values: [], default: 'auto' },
        transparentBackground: { supported: false, default: false },
        sequentialGeneration: { supported: false, default: false },
        responseFormat: { supported: true, value: 'url' },
        outputFormat: { supported: false },
        maxOutputs: 1
      }
    }
  },
  {
    model: 'grok-imagine-image-2.0',
    displayName: 'Grok Imagine 2.0 (¥0.50/张)',
    family: 'Grok 图像',
    capability: 'image',
    protocol: 'winetoken-image',
    priceHint: '¥0.50/张',
    capabilityConfig: {
      version: 1,
      image: {
        references: {
          promptMaxChars: 4000,
          maxImages: 0,
          maxImageBytes: 0,
          maskSupported: false
        },
        size: {
          parameter: 'aspect_ratio',
          values: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'],
          default: '1:1',
          allowCustom: false
        },
        quality: { supported: false, values: [], default: 'auto' },
        transparentBackground: { supported: false, default: false },
        sequentialGeneration: { supported: false, default: false },
        responseFormat: { supported: true, value: 'url' },
        outputFormat: { supported: false },
        maxOutputs: 1
      }
    }
  },

  // ── 异步视频生成模型 (6) ──
  // 说明：BeefTV 宿主 PublicPrices() 仅对 video 模型放行第三方渠道的 videoPricing（currency=CNY、rates key 全小写）。
  {
    model: 'MiniMax-H3',
    displayName: 'MiniMax H3 (Hailuo)',
    family: 'MiniMax 视频',
    capability: 'video',
    protocol: 'winetoken-video',
    priceHint: '¥0.12/秒起',
    videoPricing: {
      currency: 'CNY',
      mode: 'seconds',
      rates: {
        '768p': { output: 0.12, reference_video: 0 },
        '2k': { output: 0.2, reference_video: 0 }
      },
      display_lines: ['768P：¥0.12/秒', '2K：¥0.20/秒']
    },
    capabilityConfig: {
      version: 1,
      video: {
        references: { ...VIDEO_REFERENCES_BASE, maxImages: 9, maxVideos: 3, maxVideoDurationSeconds: 15, maxVideoTotalDurationSeconds: 15, maxAudios: 3, maxAudioDurationSeconds: 15, maxAudioTotalDurationSeconds: 15 },
        duration: { selection: 'range', min: 4, max: 15, step: 1, default: 5 },
        ratios: ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16'],
        defaultRatio: '16:9',
        resolutions: ['768P', '2K'],
        defaultResolution: '768P',
        generateAudio: { supported: true, default: true },
        watermark: { supported: false, default: false },
        returnLastFrame: { supported: false, default: false },
        operations: ['text_to_video', 'image_to_video', 'reference_to_video'],
        defaultOperation: 'text_to_video'
      }
    }
  },
  {
    model: 'Kling-V3',
    displayName: 'Kling V3 (可灵)',
    family: '可灵视频',
    capability: 'video',
    protocol: 'winetoken-video',
    priceHint: '¥0.12/秒起',
    videoPricing: {
      currency: 'CNY',
      mode: 'seconds',
      rates: {
        '768p': { output: 0.12, reference_video: 0 },
        '2k': { output: 0.2, reference_video: 0 }
      },
      display_lines: ['768P：¥0.12/秒', '2K：¥0.20/秒']
    },
    capabilityConfig: {
      version: 1,
      video: {
        references: { ...VIDEO_REFERENCES_BASE, maxImages: 2 },
        duration: { selection: 'enum', values: [5, 6, 10, 15], default: 5 },
        ratios: ['16:9', '9:16', '1:1'],
        defaultRatio: '16:9',
        resolutions: ['768P', '2K'],
        defaultResolution: '768P',
        generateAudio: { supported: false, default: false },
        watermark: { supported: false, default: false },
        returnLastFrame: { supported: false, default: false },
        operations: ['text_to_video', 'image_to_video'],
        defaultOperation: 'text_to_video'
      }
    }
  },
  {
    model: 'seedance-2.5',
    displayName: 'Seedance 2.5',
    family: 'Seedance 视频',
    capability: 'video',
    protocol: 'winetoken-video',
    priceHint: '¥0.45/秒',
    videoPricing: {
      currency: 'CNY',
      mode: 'seconds',
      rates: {
        '720p': { output: 0.45, reference_video: 0 }
      },
      display_lines: ['720P：¥0.45/秒']
    },
    capabilityConfig: {
      version: 1,
      video: {
        references: { ...VIDEO_REFERENCES_BASE, maxImages: 30, maxVideos: 10, maxAudios: 10 },
        duration: { selection: 'range', min: 5, max: 30, step: 1, default: 5 },
        ratios: ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9', 'adaptive'],
        defaultRatio: '16:9',
        resolutions: ['720P'],
        defaultResolution: '720P',
        generateAudio: { supported: false, default: false },
        watermark: { supported: false, default: false },
        returnLastFrame: { supported: false, default: false },
        operations: ['text_to_video', 'image_to_video', 'reference_to_video'],
        defaultOperation: 'text_to_video'
      }
    }
  },
  {
    model: 'happywan',
    displayName: 'HappyWan',
    family: 'Wan 视频',
    capability: 'video',
    protocol: 'winetoken-video',
    priceHint: '¥0.25/秒起',
    videoPricing: {
      currency: 'CNY',
      mode: 'seconds',
      rates: {
        '480p': { output: 0.25, reference_video: 0 },
        '720p': { output: 0.4, reference_video: 0 },
        '1080p': { output: 0.7, reference_video: 0 }
      },
      display_lines: ['480P：¥0.25/秒', '720P：¥0.40/秒', '1080P：¥0.70/秒']
    },
    capabilityConfig: {
      version: 1,
      video: {
        references: { ...VIDEO_REFERENCES_BASE, maxImages: 50, maxVideos: 10, maxAudios: 10 },
        duration: { selection: 'range', min: 4, max: 45, step: 1, default: 5 },
        ratios: ['16:9', '9:16', '1:1', 'adaptive'],
        defaultRatio: '16:9',
        resolutions: ['480P', '720P', '1080P'],
        defaultResolution: '720P',
        generateAudio: { supported: true, default: false },
        watermark: { supported: false, default: false },
        returnLastFrame: { supported: false, default: false },
        operations: ['text_to_video', 'image_to_video', 'reference_to_video'],
        defaultOperation: 'text_to_video'
      }
    }
  },
  {
    model: 'grok-imagine-video-1.5',
    displayName: 'Grok Imagine Video 1.5',
    family: 'Grok 视频',
    capability: 'video',
    protocol: 'winetoken-video',
    priceHint: '¥0.20/秒',
    videoPricing: {
      currency: 'CNY',
      mode: 'seconds',
      rates: {
        '720p': { output: 0.2, reference_video: 0 },
        '1080p': { output: 0.2, reference_video: 0 }
      },
      display_lines: ['720P / 1080P：¥0.20/秒']
    },
    capabilityConfig: {
      version: 1,
      video: {
        references: { ...VIDEO_REFERENCES_BASE, maxImages: 1 },
        duration: { selection: 'enum', values: [5, 10], default: 5 },
        ratios: ['16:9', '9:16', '1:1'],
        defaultRatio: '16:9',
        resolutions: ['720P', '1080P'],
        defaultResolution: '720P',
        generateAudio: { supported: false, default: false },
        watermark: { supported: false, default: false },
        returnLastFrame: { supported: false, default: false },
        operations: ['text_to_video', 'image_to_video'],
        defaultOperation: 'text_to_video'
      }
    }
  },
  {
    model: 'omni-1.2-flash',
    displayName: 'Omni 1.2 Flash',
    family: 'Omni 视频',
    capability: 'video',
    protocol: 'winetoken-video',
    priceHint: '¥0.08/秒',
    videoPricing: {
      currency: 'CNY',
      mode: 'seconds',
      rates: {
        '720p': { output: 0.08, reference_video: 0 }
      },
      display_lines: ['720P：¥0.08/秒']
    },
    capabilityConfig: {
      version: 1,
      video: {
        references: { ...VIDEO_REFERENCES_BASE, maxImages: 3 },
        duration: { selection: 'range', min: 3, max: 15, step: 1, default: 5 },
        ratios: ['16:9', '9:16'],
        defaultRatio: '16:9',
        resolutions: ['720P'],
        defaultResolution: '720P',
        generateAudio: { supported: false, default: false },
        watermark: { supported: false, default: false },
        returnLastFrame: { supported: false, default: false },
        operations: ['text_to_video', 'image_to_video', 'reference_to_video'],
        defaultOperation: 'text_to_video'
      }
    }
  },

  // ── 语音合成与转写模型 (7) ──
  {
    model: 'MiniMax-Speech',
    displayName: 'MiniMax Speech (TTS)',
    family: '语音合成',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥3.5/万字符',
    capabilityConfig: createAudioCapability()
  },
  {
    model: 'qwen3-tts-flash',
    displayName: 'Qwen3 TTS Flash',
    family: '语音合成',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥0.8/万字符',
    capabilityConfig: createAudioCapability()
  },
  {
    model: 'qwen-audio-3.0-tts-flash',
    displayName: 'Qwen Audio 3.0 TTS Flash',
    family: '语音合成',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥1.0/万字符',
    capabilityConfig: createAudioCapability()
  },
  {
    model: 'qwen-audio-3.0-tts-plus',
    displayName: 'Qwen Audio 3.0 TTS Plus',
    family: '语音合成',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥1.4/万字符',
    capabilityConfig: createAudioCapability()
  },
  {
    model: 'qwen-audio-3.1-tts-flash',
    displayName: 'Qwen Audio 3.1 TTS Flash',
    family: '语音合成',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥1.5/¥12 每百万',
    capabilityConfig: createAudioCapability()
  },
  {
    model: 'qwen-audio-3.1-tts-plus',
    displayName: 'Qwen Audio 3.1 TTS Plus',
    family: '语音合成',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥1.4/万字符',
    capabilityConfig: createAudioCapability()
  },
  // 说明：BeefTV v3.0.3 尚未拆分独立的 ASR capabilityConfig schema，暂保持合法 openai-audio 结构避免被宿主校验拒绝。
  {
    model: 'MiniMax-Transcribe',
    displayName: 'MiniMax Transcribe (ASR)',
    family: '语音识别',
    capability: 'audio',
    protocol: 'openai-audio',
    priceHint: '¥2.5/小时',
    capabilityConfig: createAudioCapability()
  }
];

export const DEFAULT_CHANNEL_MODELS = Object.freeze({
  assistant: 'winetoken::claude-opus-5-5',
  text: 'winetoken::deepseek-v4.1-flash-free',
  image: 'winetoken::sensenova-u1.6-lite',
  video: 'winetoken::MiniMax-H3',
  audio: 'winetoken::MiniMax-Speech'
});

/** 规范化站点根地址，去掉尾斜杠与重复 /v1，并限制为 http/https 协议。 */
export function normalizeGatewayOrigin(baseUrl) {
  let clean = String(baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  if (!clean) return DEFAULT_BASE_URL;
  if (clean.endsWith('/v1')) clean = clean.slice(0, -3).replace(/\/+$/, '');
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_BASE_URL;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return DEFAULT_BASE_URL;
  }
}

/** 规范化定价数字显示（去掉多余尾随零）。 */
function fmtPriceNum(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  return String(Number(n.toFixed(4)));
}

/** 把 /api/pricing 返回的 tiered_expr 安全解析为人类可读单价文案（严禁使用 eval）。 */
export function formatBillingExprHint(billingExpr, { tags = [], capability = '' } = {}) {
  const expr = String(billingExpr || '').trim();
  if (!expr) return '';
  const tagText = Array.isArray(tags) ? tags.join(',').toLowerCase() : String(tags || '').toLowerCase();
  const isImage = capability === 'image' || tagText.includes('image') && !tagText.includes('video');
  const isVideo = capability === 'video' || tagText.includes('video');

  // 1) tier(..., fixed(x)) * image_count -> 按张计费
  const imgFixed = expr.match(/fixed\(\s*([0-9.]+)\s*\)\s*\)*\s*\*\s*image_count/i);
  if (imgFixed) {
    const n = Number(imgFixed[1]);
    return n === 0 ? '限免' : `¥${fmtPriceNum(n)}/张`;
  }

  // 2) 纯 fixed(x) -> 按次计费或限免
  const plainFixed = expr.match(/^\s*tier\([^,]+,\s*fixed\(\s*([0-9.]+)\s*\)\s*\)\s*$/i);
  if (plainFixed) {
    const n = Number(plainFixed[1]);
    return n === 0 ? '限免' : `¥${fmtPriceNum(n)}/次`;
  }

  // 3) 视频按秒计费（支持多分辨率分档）
  if (expr.includes('u("seconds")') || expr.includes("u('seconds')") || isVideo) {
    const secRates = [...expr.matchAll(/u\(\s*["']seconds["']\s*\)\s*\*\s*([0-9.]+)/gi)]
      .map((m) => Number(m[1]))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (secRates.length > 0) {
      const minRate = Math.min(...secRates);
      const maxRate = Math.max(...secRates);
      if (maxRate === 0) return '限免';
      return minRate === maxRate
        ? `¥${fmtPriceNum(minRate)}/秒`
        : `¥${fmtPriceNum(minRate)}/秒起`;
    }
  }

  // 4) 语音识别按小时：ao * x / 3600
  const asrMatch = expr.match(/\bao\s*\*\s*([0-9.]+)\s*\/\s*3600\b/i);
  if (asrMatch) {
    const n = Number(asrMatch[1]);
    return n === 0 ? '限免' : `¥${fmtPriceNum(n)}/小时`;
  }

  // 5) 文本/音频 Token 双价：p * x + c * y（含 len 分档时取最低档加"起"）
  const pcMatches = [...expr.matchAll(/\bp\s*\*\s*([0-9.]+)\s*\+\s*c\s*\*\s*([0-9.]+)/gi)];
  if (pcMatches.length > 0) {
    const firstP = Number(pcMatches[0][1]);
    const firstC = Number(pcMatches[0][2]);
    if (firstP === 0 && firstC === 0 && pcMatches.every((m) => Number(m[1]) === 0 && Number(m[2]) === 0)) {
      return '限免';
    }
    const suffix = pcMatches.length > 1 ? ' 每百万起' : ' 每百万';
    return `¥${fmtPriceNum(firstP)}/¥${fmtPriceNum(firstC)}${suffix}`;
  }

  // 6) 语音合成按字符（如 p * 350 -> ¥3.5/万字符）
  const ttsMatch = expr.match(/\bp\s*\*\s*([0-9.]+)\b/i);
  if (ttsMatch && !isImage) {
    const rawRate = Number(ttsMatch[1]);
    if (rawRate === 0) return '限免';
    const per10k = rawRate / 100;
    return `¥${fmtPriceNum(per10k)}/万字符`;
  }

  return '';
}

/** 将 /api/pricing 的 tags 字段（支持逗号字符串或数组）归一化为字符串数组。 */
function normalizeTags(rawTags) {
  if (Array.isArray(rawTags)) {
    return rawTags.map((t) => String(t || '').trim()).filter(Boolean);
  }
  if (typeof rawTags === 'string') {
    return rawTags.split(',').map((t) => t.trim()).filter(Boolean);
  }
  return [];
}

/** 构造可供 BeefTV `host.channels.upsert` / `workspace.channel.upsert` 直接写入的完整渠道对象。 */
export function buildWinetokenModelChannel({
  apiKey,
  baseUrl,
  selectedModels,
  existingChannel
} = {}) {
  const cleanUrl = normalizeGatewayOrigin(baseUrl);
  const cleanKey = String(apiKey || '').trim();
  const presetMap = new Map(WINETOKEN_PRESET_MODELS.map((item) => [item.model, item]));
  const chosenSet = new Set(
    Array.isArray(selectedModels) && selectedModels.length
      ? selectedModels
      : WINETOKEN_PRESET_MODELS.map((item) => item.model)
  );

  const activePresets = WINETOKEN_PRESET_MODELS.filter((item) => chosenSet.has(item.model));
  const customModels = Array.isArray(existingChannel?.models)
    ? existingChannel.models.filter((id) => !presetMap.has(id) && chosenSet.has(id))
    : [];
  const customProfiles = Array.isArray(existingChannel?.modelProfiles)
    ? existingChannel.modelProfiles.filter((p) => p && !presetMap.has(p.model) && chosenSet.has(p.model))
    : [];

  const models = [...activePresets.map((item) => item.model), ...customModels];
  const modelProfiles = [
    ...activePresets.map((item) => ({
      model: item.model,
      displayName: item.displayName,
      family: item.family || '',
      capability: item.capability,
      protocol: item.protocol,
      authType: 'bearer',
      ...(item.priceHint ? { priceHint: item.priceHint } : {}),
      ...(item.capability === 'video' && item.videoPricing
        ? { videoPricing: structuredClone(item.videoPricing) }
        : {}),
      capabilityConfig: structuredClone(item.capabilityConfig)
    })),
    ...customProfiles
  ];

  return {
    id: WINETOKEN_CHANNEL_ID,
    name: existingChannel?.name || WINETOKEN_CHANNEL_NAME,
    scope: 'user',
    baseUrl: cleanUrl,
    apiKey: cleanKey,
    hasApiKey: Boolean(cleanKey || existingChannel?.hasApiKey),
    apiFormat: 'openai',
    models,
    modelProfiles
  };
}

/** 实时拉取 WineToken /api/pricing 在售模型列表与完整 tiered_expr 计价字段。 */
export async function fetchLivePricingCatalog(baseUrl = DEFAULT_BASE_URL, fetchFn = fetch, options = {}) {
  const origin = normalizeGatewayOrigin(baseUrl);
  const timeoutMs = Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : 15000;
  const controller = new AbortController();
  const parentSignal = options?.signal;
  const onAbort = () => controller.abort(parentSignal?.reason);
  if (parentSignal) {
    if (parentSignal.aborted) onAbort();
    else parentSignal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(new Error(`拉取定价目录超时（>${Math.round(timeoutMs / 1000)}s）`)), timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();

  let res;
  try {
    res = await fetchFn(`${origin}/api/pricing`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`拉取 WineToken 定价目录失败 (HTTP ${res.status})`);
    }
    const payload = await res.json();
    const rows = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.items)
        ? payload.items
        : Array.isArray(payload)
          ? payload
          : [];
    const presetMap = new Map(WINETOKEN_PRESET_MODELS.map((item) => [item.model, item]));
    return rows
      .filter((row) => row && typeof row.model_name === 'string' && row.model_name.trim())
      .map((row) => {
        const model = row.model_name.trim();
        const tags = normalizeTags(row.tags);
        const billingMode = typeof row.billing_mode === 'string' ? row.billing_mode.trim() : '';
        const billingExpr = typeof row.billing_expr === 'string' ? row.billing_expr.trim() : '';
        const preset = presetMap.get(model);
        const computedPriceHint = formatBillingExprHint(billingExpr, {
          tags,
          capability: preset?.capability || ''
        });
        return {
          model,
          tags,
          quotaType: Number(row.quota_type || 0),
          modelPrice: Number(row.model_price || 0),
          modelRatio: Number(row.model_ratio || 0),
          completionRatio: Number(row.completion_ratio || 0),
          billingMode,
          billingExpr,
          billingUsageSchema: row.billing_usage_schema ?? null,
          billingUsageExamples: Array.isArray(row.billing_usage_examples) ? row.billing_usage_examples : [],
          ordinaryPricing: Boolean(row.ordinary_pricing),
          computedPriceHint
        };
      });
  } finally {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener('abort', onAbort);
  }
}
