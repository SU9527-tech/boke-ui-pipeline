/**
 * ai-recognizer.js - AI组件识别模块
 * 根据图层信息识别UI组件类型
 * 支持真实API调用和Mock模式（演示用）
 */
class AIRecognizer {
    constructor() {
        this.apiEndpoint = '';   // 留空则用Mock模式
        this.apiKey = '';
        this.model = '';
        this.useMock = true;     // 默认Mock模式，演示用
    }

    /**
     * 配置API（用户可在界面上填写）
     */
    configure({ endpoint, apiKey, model } = {}) {
        if (endpoint) this.apiEndpoint = endpoint;
        if (apiKey) this.apiKey = apiKey;
        if (model) this.model = model;
        this.useMock = !(this.apiEndpoint && this.apiKey);
    }

    /**
     * 识别图层组件类型
     * @param {Array} layers - PSD解析出的图层数组
     * @returns {Promise<Array>} 识别结果，每项含 componentType
     */
    async recognize(layers) {
        if (this.useMock) {
            return this._mockRecognize(layers);
        }
        return this._apiRecognize(layers);
    }

    /**
     * Mock识别（基于规则，演示用）
     * 实际比赛中可替换为真实AI API调用
     */
    _mockRecognize(layers) {
        const rules = [
            { pattern: /btn|button|按钮|点击|click/i,   type: 'button' },
            { pattern: /img|image|图片|bg|背景|icon/i,  type: 'image' },
            { pattern: /txt|text|文字|标题|label/i,     type: 'text' },
            { pattern: /input|输入|编辑|edit|field/i,    type: 'input' },
            { pattern: /list|列表|scroll|滚动|view/i,    type: 'list' },
            { pattern: /slider|滑动|进度|progress|bar/i, type: 'slider' },
            { pattern: /toggle|开关|check|复选|switch/i, type: 'toggle' },
            { pattern: /panel|面板|container|group|组/i,  type: 'panel' },
        ];

        return layers.map(layer => {
            let componentType = 'unknown';
            let confidence = 0.5;
            let reason = '';

            // 根据图层类型初步判断
            if (layer.type === 'text') {
                componentType = 'text';
                confidence = 0.9;
                reason = '文本图层';
            } else if (layer.type === 'group') {
                componentType = 'panel';
                confidence = 0.8;
                reason = '图层组';
            } else {
                // 根据名称匹配规则
                for (const rule of rules) {
                    if (rule.pattern.test(layer.name)) {
                        componentType = rule.type;
                        confidence = 0.85;
                        reason = `名称匹配规则: ${rule.pattern.source}`;
                        break;
                    }
                }
                if (componentType === 'unknown') {
                    componentType = 'image';
                    reason = '未匹配规则，默认为图片';
                }
            }

            return {
                ...layer,
                componentType,
                confidence,
                reason,
                editable: true  // 允许手动修正
            };
        });
    }

    /**
     * 真实AI API调用（OpenAI兼容接口）
     * 比赛中可接入真实大模型
     */
    async _apiRecognize(layers) {
        // 构造Prompt
        const prompt = this._buildPrompt(layers);

        const response = await fetch(this.apiEndpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`
            },
            body: JSON.stringify({
                model: this.model,
                messages: [
                    { role: 'system', content: '你是一个游戏UI解析专家，负责将PSD图层识别为UI组件类型。' },
                    { role: 'user', content: prompt }
                ],
                temperature: 0.3
            })
        });

        if (!response.ok) {
            throw new Error(`API调用失败: ${response.status}`);
        }

        const data = await response.json();
        const resultText = data.choices[0].message.content;

        // 解析AI返回的JSON
        try {
            const result = JSON.parse(resultText);
            return this._mergeResults(layers, result);
        } catch (e) {
            console.error('AI返回解析失败:', e);
            // 降级到Mock
            return this._mockRecognize(layers);
        }
    }

    /**
     * 构造发送给AI的Prompt
     */
    _buildPrompt(layers) {
        const layerData = layers.map(l => ({
            name: l.name,
            type: l.type,
            width: l.width,
            height: l.height,
            text: l.text || ''
        }));

        return `你是一个游戏UI解析专家。以下是PSD导出的一组图层信息，请将每个图层识别为以下UI组件类型之一：
- button: 按钮
- image: 图片/背景/图标
- text: 文字标签
- input: 输入框
- list: 列表/滚动视图
- slider: 滑动条/进度条
- toggle: 开关/复选框
- panel: 面板/容器

请以JSON数组格式返回，每个元素包含：layerName, componentType, confidence(0-1), reason。

图层数据：
${JSON.stringify(layerData, null, 2)}

只返回JSON数组，不要有其他内容。`;
    }

    /**
     * 将AI识别结果与原始图层合并
     */
    _mergeResults(originalLayers, aiResults) {
        return originalLayers.map((layer, idx) => {
            const ai = aiResults.find(r => r.layerName === layer.name) || aiResults[idx];
            return {
                ...layer,
                componentType: ai ? ai.componentType : 'unknown',
                confidence: ai ? ai.confidence : 0.5,
                reason: ai ? ai.reason : '',
                editable: true
            };
        });
    }
}

window.AIRecognizer = AIRecognizer;
