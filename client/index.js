// -*- coding: utf-8 -*-
/**
 * WineToken BeefTV 客户端入口 (beeftv.client)
 * 提供：
 *   1. 「设置 -> 插件设置」WineToken 专属一键配置面板（动态预置模型 + 网关切换 + 实时代价核对 + 填 Key 一键写入宿主渠道）
 *   2. 首次启动检测宿主未配置 WineToken API Key 时自动提示引导前往填写
 *   3. 导出 BUILTIN_SERVICE_PRESET 对齐合作渠道预设规范
 */

import {
  CN_BASE_URL,
  DEFAULT_BASE_URL,
  WINETOKEN_CHANNEL_ICON,
  WINETOKEN_CHANNEL_ID,
  WINETOKEN_CHANNEL_NAME,
  WINETOKEN_PRESET_MODELS,
  WINETOKEN_PROVIDER_INTRO,
  buildWinetokenModelChannel,
  fetchLivePricingCatalog,
  normalizeGatewayOrigin
} from './presets.js';

export {
  CN_BASE_URL,
  DEFAULT_BASE_URL,
  WINETOKEN_CHANNEL_ICON,
  WINETOKEN_CHANNEL_ID,
  WINETOKEN_CHANNEL_NAME,
  WINETOKEN_PRESET_MODELS,
  WINETOKEN_PROVIDER_INTRO,
  buildWinetokenModelChannel
};

const CAPABILITY_LABELS = {
  text: { label: '文本', color: '#2563eb', bg: 'rgba(37, 99, 235, 0.12)' },
  image: { label: '图片', color: '#059669', bg: 'rgba(5, 150, 105, 0.12)' },
  video: { label: '视频', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.12)' },
  audio: { label: '音频', color: '#d97706', bg: 'rgba(217, 119, 6, 0.12)' }
};

const PRESET_TOTAL_COUNT = WINETOKEN_PRESET_MODELS.length;
const PRESET_CAPABILITY_COUNTS = WINETOKEN_PRESET_MODELS.reduce((acc, item) => {
  const key = item.capability || 'text';
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

function getReact(host) {
  if (host?.React) return host.React;
  if (host?.ui?.React) return host.ui.React;
  if (typeof window !== 'undefined') {
    return window.__BEEFTV_REACT__ || window.React || null;
  }
  return null;
}

function renderWinetokenBadge(h) {
  return h(
    'span',
    {
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '22px',
        height: '22px',
        borderRadius: '6px',
        background: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
        color: '#f8fafc',
        fontWeight: 700,
        fontSize: '11px',
        letterSpacing: '0.5px',
        flexShrink: 0
      }
    },
    'WT'
  );
}

function formatCatalogAuthError(err) {
  const raw = err instanceof Error ? err.message : String(err || '未知错误');
  if (/401|invalid\s+token|record\s+not\s+found|无效的令牌|未提供令牌/i.test(raw)) {
    return 'API Key 无效或已在站内删除（HTTP 401），请到 www.winetoken.asia 控制台重新复制启用中的密钥';
  }
  return `API Key 校验失败：${raw}`;
}

function createWinetokenSettingsPanel(host) {
  const React = getReact(host);
  if (!React) return () => null;
  const h = React.createElement;

  return function WinetokenSettingsPanel(props) {
    const existingChannel = React.useMemo(() => {
      try {
        const list = host?.channels?.list?.() || [];
        return list.find(
          (item) =>
            item.id === WINETOKEN_CHANNEL_ID ||
            String(item.baseUrl || '').includes('winetoken.asia') ||
            String(item.baseUrl || '').includes('8.136.29.218')
        );
      } catch {
        return undefined;
      }
    }, []);

    const initialKey =
      props?.config?.apiKey ||
      host?.config?.get?.('apiKey', '') ||
      existingChannel?.apiKey ||
      '';
    const initialUrl = normalizeGatewayOrigin(
      props?.config?.baseUrl ||
        host?.config?.get?.('baseUrl', DEFAULT_BASE_URL) ||
        existingChannel?.baseUrl ||
        DEFAULT_BASE_URL
    );

    const [apiKey, setApiKey] = React.useState(String(initialKey));
    const [baseUrl, setBaseUrl] = React.useState(String(initialUrl));
    const [showKey, setShowKey] = React.useState(false);
    const [activeTab, setActiveTab] = React.useState('all');
    const [selectedModels, setSelectedModels] = React.useState(() =>
      existingChannel?.models?.length
        ? existingChannel.models
        : WINETOKEN_PRESET_MODELS.map((item) => item.model)
    );
    const [liveCatalog, setLiveCatalog] = React.useState([]);
    const [checking, setChecking] = React.useState(false);
    const [saving, setSaving] = React.useState(false);
    const [statusMsg, setStatusMsg] = React.useState(
      existingChannel?.hasApiKey || existingChannel?.apiKey
        ? `已接入「WineToken」渠道（当前启用 ${existingChannel.models?.length || 0} 个模型）`
        : `预置全站 ${PRESET_TOTAL_COUNT} 个对话/图像/视频/音频模型，填写 WineToken API Key 后点击下方按钮立即生效。`
    );
    const [errorMsg, setErrorMsg] = React.useState('');

    const hasSavedKey = Boolean(existingChannel?.hasApiKey || existingChannel?.apiKey);
    const savedOrigin = existingChannel?.baseUrl ? normalizeGatewayOrigin(existingChannel.baseUrl) : '';
    const currentOrigin = normalizeGatewayOrigin(baseUrl);
    const isSwitchingOrigin = Boolean(savedOrigin && savedOrigin !== currentOrigin);

    const toggleModel = (modelId) => {
      setSelectedModels((prev) =>
        prev.includes(modelId) ? prev.filter((id) => id !== modelId) : [...prev, modelId]
      );
    };

    const handleCheckLive = async () => {
      const origin = normalizeGatewayOrigin(baseUrl);
      const trimmedKey = apiKey.trim();
      setChecking(true);
      setErrorMsg('');
      try {
        const pricing = await fetchLivePricingCatalog(origin);
        setLiveCatalog(pricing);
        if (trimmedKey && typeof host?.channels?.fetchCatalog === 'function') {
          try {
            const cat = await host.channels.fetchCatalog({
              baseUrl: origin,
              apiKey: trimmedKey,
              apiFormat: 'openai'
            });
            const upstreamCount = Array.isArray(cat?.models) ? cat.models.length : 0;
            setStatusMsg(
              `已校验网关与 Key：/api/pricing 共 ${pricing.length} 个模型，/v1/models 返回 ${upstreamCount} 个可用模型`
            );
          } catch (authErr) {
            setStatusMsg(`已同步公开 /api/pricing 清单（共 ${pricing.length} 个在售模型），但 API Key 校验未通过`);
            setErrorMsg(formatCatalogAuthError(authErr));
          }
          return;
        }
        setStatusMsg(
          `已同步公开 /api/pricing 最新清单：共 ${pricing.length} 个在售模型（未填写新 API Key，未验证密钥有效性）`
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '站内目录校验失败');
      } finally {
        setChecking(false);
      }
    };

    const handleSaveAndSync = async () => {
      const trimmedKey = apiKey.trim();
      const origin = normalizeGatewayOrigin(baseUrl);
      const switching = Boolean(savedOrigin && savedOrigin !== origin);
      if (!trimmedKey && switching) {
        setErrorMsg(
          `切换网关入口（${savedOrigin} → ${origin}）时需重新填写 WineToken API Key，否则宿主会清空原有密钥`
        );
        return;
      }
      if (!trimmedKey && !hasSavedKey) {
        setErrorMsg('请先填入有效的 WineToken API Key（sk-...）');
        return;
      }
      if (!selectedModels.length) {
        setErrorMsg('请至少勾选 1 个模型');
        return;
      }
      setSaving(true);
      setErrorMsg('');
      try {
        const patch = trimmedKey ? { apiKey: trimmedKey, baseUrl: origin } : { baseUrl: origin };
        if (typeof props?.updateConfig === 'function') {
          await props.updateConfig(patch);
        } else if (host?.config?.set) {
          await host.config.set(patch);
        }
        if (typeof host?.channels?.upsert !== 'function') {
          throw new Error('当前 BeefTV 宿主不支持 host.channels.upsert 接口，请升级桌面版');
        }
        const channel = buildWinetokenModelChannel({
          apiKey: trimmedKey,
          baseUrl: origin,
          selectedModels,
          existingChannel
        });
        await host.channels.upsert(channel);
        const keyNote = trimmedKey ? '' : '（已保留当前网关已保存的 API Key）';
        setStatusMsg(
          `同步成功：已将 WineToken 渠道与 ${channel.models.length} 个模型写入「设置 -> 模型服务」${keyNote}`
        );
        host?.ui?.notify?.('WineToken 渠道与预置模型已同步完成', 'success');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '同步 WineToken 渠道失败');
      } finally {
        setSaving(false);
      }
    };

    const visiblePresets = WINETOKEN_PRESET_MODELS.filter(
      (item) => activeTab === 'all' || item.capability === activeTab
    );
    const liveMap = new Map(liveCatalog.map((it) => [it.model, it]));

    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: '14px', padding: '4px 0' } },
      // 头部信息卡
      h(
        'div',
        {
          style: {
            borderRadius: '10px',
            border: '1px solid rgba(100, 116, 139, 0.25)',
            padding: '12px 14px',
            background: 'rgba(15, 23, 42, 0.04)'
          }
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '14px' } },
          renderWinetokenBadge(h),
          `WineToken 全模态算力渠道（已预置 ${PRESET_TOTAL_COUNT} 个模型）`
        ),
        h(
          'div',
          { style: { marginTop: '6px', fontSize: '12px', opacity: 0.78, lineHeight: 1.5 } },
          WINETOKEN_PROVIDER_INTRO
        )
      ),
      // 网关入口快速切换 + API Key 表单
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        h(
          'div',
          { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          h('span', { style: { fontSize: '12px', fontWeight: 500, minWidth: '68px' } }, '网关入口'),
          h('input', {
            type: 'text',
            value: baseUrl,
            onChange: (e) => setBaseUrl(e.target.value),
            placeholder: DEFAULT_BASE_URL,
            style: { flex: 1, minWidth: '220px', padding: '6px 10px', borderRadius: '6px', border: '1px solid rgba(148,163,184,0.4)' }
          }),
          h(
            'button',
            {
              type: 'button',
              onClick: () => setBaseUrl(DEFAULT_BASE_URL),
              style: { padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }
            },
            '主站 WWW'
          ),
          h(
            'button',
            {
              type: 'button',
              title: '大陆加速入口当前为明文 HTTP，建议仅在 HTTPS 主站不可达时临时使用',
              onClick: () => setBaseUrl(CN_BASE_URL),
              style: { padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }
            },
            '大陆加速 (HTTP)'
          )
        ),
        h(
          'div',
          { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
          h('span', { style: { fontSize: '12px', fontWeight: 500, minWidth: '68px' } }, 'API Key'),
          h('input', {
            type: showKey ? 'text' : 'password',
            value: apiKey,
            onChange: (e) => setApiKey(e.target.value),
            placeholder: 'sk-...（在 www.winetoken.asia 控制台生成，或由 DSH 脚本自动写入）',
            style: { flex: 1, minWidth: '220px', padding: '6px 10px', borderRadius: '6px', border: '1px solid rgba(148,163,184,0.4)' }
          }),
          h(
            'button',
            {
              type: 'button',
              onClick: () => setShowKey((v) => !v),
              style: { padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }
            },
            showKey ? '隐藏' : '显示'
          )
        ),
        hasSavedKey &&
          !apiKey.trim() &&
          h(
            'div',
            {
              style: {
                fontSize: '11px',
                paddingLeft: '76px',
                color: isSwitchingOrigin ? '#d97706' : '#64748b'
              }
            },
            isSwitchingOrigin
              ? `检测到切换网关（${savedOrigin} → ${currentOrigin}），请重新填写 API Key（宿主不会跨网关保留旧密钥）`
              : '当前网关已保存 API Key（宿主安全策略不回显明文）；仅更新模型可留空，切换网关需重填'
          )
      ),
      // 操作按钮栏
      h(
        'div',
        { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
        h(
          'button',
          {
            type: 'button',
            disabled: saving,
            onClick: handleSaveAndSync,
            style: {
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              background: '#0f172a',
              color: '#fff',
              fontWeight: 600,
              cursor: saving ? 'not-allowed' : 'pointer'
            }
          },
          saving ? '同步中...' : `一键保存并同步 ${selectedModels.length} 个模型`
        ),
        h(
          'button',
          {
            type: 'button',
            disabled: checking,
            onClick: handleCheckLive,
            style: { padding: '8px 12px', borderRadius: '8px', cursor: checking ? 'not-allowed' : 'pointer' }
          },
          checking ? '探测中...' : '校验在线目录与定价'
        ),
        h(
          'button',
          {
            type: 'button',
            onClick: () => setSelectedModels(WINETOKEN_PRESET_MODELS.map((m) => m.model)),
            style: { padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }
          },
          '全选'
        ),
        h(
          'button',
          {
            type: 'button',
            onClick: () => setSelectedModels([]),
            style: { padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }
          },
          '清空'
        )
      ),
      statusMsg && h('div', { style: { fontSize: '12px', color: '#059669' } }, statusMsg),
      errorMsg && h('div', { style: { fontSize: '12px', color: '#dc2626' } }, errorMsg),
      // 分类过滤 Tabs
      h(
        'div',
        { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
        [
          ['all', `全部 (${PRESET_TOTAL_COUNT})`],
          ['text', `文本 (${PRESET_CAPABILITY_COUNTS.text || 0})`],
          ['image', `图像 (${PRESET_CAPABILITY_COUNTS.image || 0})`],
          ['video', `视频 (${PRESET_CAPABILITY_COUNTS.video || 0})`],
          ['audio', `音频 (${PRESET_CAPABILITY_COUNTS.audio || 0})`]
        ].map(([key, label]) =>
          h(
            'button',
            {
              key,
              type: 'button',
              onClick: () => setActiveTab(key),
              style: {
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '12px',
                cursor: 'pointer',
                fontWeight: activeTab === key ? 600 : 400
              }
            },
            label
          )
        )
      ),
      // 模型列表
      h(
        'div',
        {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
            gap: '8px',
            maxHeight: '320px',
            overflowY: 'auto'
          }
        },
        visiblePresets.map((item) => {
          const checked = selectedModels.includes(item.model);
          const badge = CAPABILITY_LABELS[item.capability] || CAPABILITY_LABELS.text;
          const liveEntry = liveMap.get(item.model);
          const onlineTag = liveEntry ? '在架' : '';
          const priceLabel = liveEntry?.computedPriceHint || item.priceHint || '';
          return h(
            'label',
            {
              key: item.model,
              title: priceLabel ? `${item.displayName} · ${priceLabel}` : item.displayName,
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                cursor: 'pointer',
                fontSize: '12px'
              }
            },
            h('input', {
              type: 'checkbox',
              checked,
              onChange: () => toggleModel(item.model)
            }),
            h(
              'span',
              {
                style: {
                  fontSize: '11px',
                  padding: '1px 6px',
                  borderRadius: '4px',
                  color: badge.color,
                  background: badge.bg,
                  flexShrink: 0
                }
              },
              badge.label
            ),
            h(
              'span',
              { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              item.displayName
            ),
            priceLabel &&
              h(
                'span',
                {
                  style: {
                    fontSize: '11px',
                    color: priceLabel === '限免' || priceLabel.includes('0.00') ? '#059669' : '#64748b',
                    flexShrink: 0
                  }
                },
                priceLabel
              ),
            onlineTag && h('span', { style: { fontSize: '11px', color: '#059669', flexShrink: 0 } }, onlineTag)
          );
        })
      )
    );
  };
}

export const BUILTIN_SERVICE_PRESET = {
  id: WINETOKEN_CHANNEL_ID,
  name: WINETOKEN_CHANNEL_NAME,
  subtitle: '对话推理 · SenseNova 限免生图 · Nano Banana · MiniMax-H3 / 可灵 / Seedance',
  icon: WINETOKEN_CHANNEL_ICON,
  baseUrl: DEFAULT_BASE_URL,
  partner: true,
  keysUrl: 'https://www.winetoken.asia/',
  websiteUrl: 'https://www.winetoken.asia/',
  protocolPrefixes: ['winetoken-'],
  hosts: ['www.winetoken.asia', 'winetoken.asia', '8.136.29.218'],
  hostSuffixes: ['.winetoken.asia'],
  candidates: { text: 'chat-completion', audio: 'openai-audio' },
  models: WINETOKEN_PRESET_MODELS,
  presetDescription: `对话、图像、视频与语音全站 ${PRESET_TOTAL_COUNT} 模型`,
  providerIntro: WINETOKEN_PROVIDER_INTRO,
  declaresReferenceMediaTransport: false,
  buildChannel(args) {
    return buildWinetokenModelChannel({
      apiKey: args?.apiKey,
      baseUrl: args?.baseUrl,
      selectedModels: args?.selectedModels,
      existingChannel: args?.existingChannel
    });
  }
};

export function activate(host) {
  const SettingsPanel = createWinetokenSettingsPanel(host);
  const dispose = host.contribute('app.settings', {
    id: 'winetoken-settings',
    label: 'WineToken 算力与多模态渠道',
    component: SettingsPanel
  });

  // 首次激活且宿主尚未配置 WineToken Key 时，友好提示去设置面板填写（不阻断主界面加载）。
  try {
    const channels = host?.channels?.list?.() || [];
    const existing = channels.find((item) => item.id === WINETOKEN_CHANNEL_ID);
    const savedKey = host?.config?.get?.('apiKey', '');
    if (!savedKey && !existing?.hasApiKey && !existing?.apiKey) {
      host?.ui?.notify?.(
        'WineToken 插件已就绪：请在「设置 -> WineToken 算力与多模态渠道」填入 API Key（或运行 DSH 一键脚本同步）',
        'info'
      );
    }
  } catch {
    // 宿主能力尚未就绪时静默忽略提示，不影响设置挂点注册
  }

  return () => {
    if (typeof dispose === 'function') dispose();
  };
}

export default { activate, BUILTIN_SERVICE_PRESET };
