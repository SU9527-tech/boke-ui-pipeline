/**
 * app.js - 主控制逻辑
 * 整合PSD解析、AI识别、代码生成三大模块
 */
(function () {
    'use strict';

    const state = {
        psdData: null,
        recognized: null,
        generated: null,
        currentEngine: 'unity'
    };

    document.addEventListener('DOMContentLoaded', () => {
        console.log('[app.js] DOM就绪，开始初始化...');
        // 初始化：绑定事件
        try {
            initUpload();
            initEngineSelect();
            initButtons();
            console.log('[app.js] 初始化完成，3秒后自动进入演示模式...');
            // 默认进入演示模式（延迟3秒，让用户看到加载过程）
            setTimeout(() => {
                console.log('[app.js] 触发演示模式');
                useMockData();
            }, 3000);
        } catch (e) {
            console.error('[app.js] 初始化失败:', e);
            alert('初始化失败: ' + e.message);
        }
    });

    // ==================== 文件上传 ====================
    function initUpload() {
        const dropZone = document.getElementById('drop-zone');
        const fileInput = document.getElementById('file-input');

        dropZone.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => {
            if (e.target.files[0]) handleFile(e.target.files[0]);
        });

        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('border-blue-500');
        });
        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('border-blue-500');
        });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('border-blue-500');
            const file = e.dataTransfer.files[0];
            if (file && file.name.toLowerCase().endsWith('.psd')) {
                handleFile(file);
            } else {
                alert('请上传PSD文件');
            }
        });
    }

    async function handleFile(file) {
        showLoading('正在解析PSD文件...');
        try {
            if (typeof PSDParser === 'undefined') {
                throw new Error('PSDParser模块未加载');
            }
            const result = await PSDParser.parseFile(file);
            if (!result.success) throw new Error(result.error);
            state.psdData = {
                fileName: file.name,
                width: result.psdInfo.width,
                height: result.psdInfo.height,
                layers: result.layers
            };
            updateFileInfo(file.name, state.psdData.layers.length, false);
            renderLayerList(state.psdData.layers);
            hideLoading();
        } catch (err) {
            hideLoading();
            console.warn('PSD解析失败，切换到演示模式:', err.message);
            showToast('PSD解析失败，已自动切换为演示模式');
            useMockData();
        }
    }

    function useMockData() {
        state.psdData = {
            fileName: 'demo_ui.psd',
            width: 1920,
            height: 1080,
            layers: [
                { name: 'bg_background', type: 'image', x: 0, y: 0, width: 1920, height: 1080, visible: true, text: '', depth: 0 },
                { name: 'panel_main', type: 'group', x: 200, y: 100, width: 1520, height: 880, visible: true, text: '', depth: 0 },
                { name: 'txt_title', type: 'text', x: 860, y: 900, width: 200, height: 60, visible: true, text: '游戏标题', depth: 1, fontName: 'SimHei', fontSize: 48, fontColor: '#FFFFFF' },
                { name: 'btn_start', type: 'image', x: 860, y: 600, width: 200, height: 80, visible: true, text: '', depth: 1 },
                { name: 'btn_setting', type: 'image', x: 860, y: 450, width: 200, height: 80, visible: true, text: '', depth: 1 },
                { name: 'img_avatar', type: 'image', x: 100, y: 800, width: 120, height: 120, visible: true, text: '', depth: 0 },
                { name: 'input_name', type: 'group', x: 400, y: 700, width: 300, height: 50, visible: true, text: '', depth: 0 },
                { name: 'slider_volume', type: 'image', x: 400, y: 600, width: 300, height: 30, visible: true, text: '', depth: 0 },
                { name: 'toggle_music', type: 'image', x: 400, y: 500, width: 60, height: 60, visible: true, text: '', depth: 0 },
            ]
        };
        updateFileInfo('（演示模式）demo_ui.psd', state.psdData.layers.length, true);
        renderLayerList(state.psdData.layers);
        showToast('已进入演示模式 — 可点击"开始识别"体验完整流程');
    }

    function updateFileInfo(fileName, layerCount, isDemo) {
        document.getElementById('file-name').textContent = fileName;
        document.getElementById('parse-status').textContent = '✓ ' + layerCount + '个图层' + (isDemo ? '（模拟）' : '');
        document.getElementById('file-info').classList.remove('hidden');
        document.getElementById('btn-recognize').disabled = false;
    }

    // ==================== 图层展示 ====================
    function renderLayerList(layers) {
        const container = document.getElementById('layer-tree');
        container.innerHTML = '';
        layers.forEach(layer => {
            const div = document.createElement('div');
            div.className = 'layer-item px-2 py-1';
            div.innerHTML = `
                <span class="text-xs ${layer.visible ? 'text-gray-200' : 'text-gray-500 line-through'}">${layer.name}</span>
                <span class="text-xs text-gray-500 ml-1">[${layer.type}]</span>
            `;
            container.appendChild(div);
        });
    }

    // ==================== 按钮初始化 ====================
    function initButtons() {
        document.getElementById('btn-recognize').addEventListener('click', startRecognition);
        document.getElementById('btn-generate').addEventListener('click', startGenerate);
        document.getElementById('btn-download').addEventListener('click', downloadCode);
        document.getElementById('btn-reset').addEventListener('click', resetAll);
        // 演示模式按钮
        const demoBtn = document.getElementById('btn-demo');
        if (demoBtn) demoBtn.addEventListener('click', () => useMockData());
    }

    // ==================== AI识别 ====================
    async function startRecognition() {
        if (!state.psdData) return;
        showLoading('AI正在识别UI组件...');
        try {
            const recognizer = new AIRecognizer();
            state.recognized = await recognizer.recognize(state.psdData.layers);
            renderRecognitionResults(state.recognized);
            document.getElementById('btn-generate').disabled = false;
            hideLoading();
        } catch (err) {
            hideLoading();
            alert('识别失败: ' + err.message);
        }
    }

    function renderRecognitionResults(results) {
        const container = document.getElementById('recognition-result');
        container.innerHTML = '';

        const tagClassMap = {
            'button': 'tag_button', 'image': 'tag_image', 'text': 'tag_text',
            'input': 'tag_input', 'list': 'tag_list', 'slider': 'tag_slider',
            'toggle': 'tag_toggle', 'panel': 'tag_panel', 'unknown': 'tag_unknown'
        };

        results.forEach((comp, idx) => {
            const div = document.createElement('div');
            div.className = 'mb-2 p-2 bg-gray-800 rounded border border-gray-700';
            const cls = tagClassMap[comp.componentType] || 'tag_unknown';
            div.innerHTML = `
                <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-200 font-mono truncate">${comp.name}</span>
                    <select class="text-xs bg-gray-700 rounded px-1 py-0.5 ${cls} ml-2"
                            data-idx="${idx}" onchange="window.__updateType(${idx}, this.value)">
                        <option value="button" ${comp.componentType==='button'?'selected':''}>Button</option>
                        <option value="image" ${comp.componentType==='image'?'selected':''}>Image</option>
                        <option value="text" ${comp.componentType==='text'?'selected':''}>Text</option>
                        <option value="input" ${comp.componentType==='input'?'selected':''}>Input</option>
                        <option value="list" ${comp.componentType==='list'?'selected':''}>List</option>
                        <option value="slider" ${comp.componentType==='slider'?'selected':''}>Slider</option>
                        <option value="toggle" ${comp.componentType==='toggle'?'selected':''}>Toggle</option>
                        <option value="panel" ${comp.componentType==='panel'?'selected':''}>Panel</option>
                    </select>
                </div>
                <div class="text-xs text-gray-400 mt-1">${comp.reason||''}</div>
                <div class="text-xs text-gray-500">置信度: ${(comp.confidence*100).toFixed(0)}%</div>
            `;
            container.appendChild(div);
        });

        window.__updateType = (idx, newType) => {
            state.recognized[idx].componentType = newType;
        };
    }

    // ==================== 代码生成 ====================
    function initEngineSelect() {
        const select = document.getElementById('engine-select');
        select.addEventListener('change', (e) => {
            state.currentEngine = e.target.value;
            if (state.generated) {
                updateCodePreview();
            }
        });
    }

    function startGenerate() {
        if (!state.recognized) return;
        showLoading('正在生成代码...');
        try {
            const generator = new CodeGenerator();
            generator.configure({
                namingStyle: 'PascalCase',
                coordinateSystem: state.currentEngine,
                commentLanguage: 'zh'
            });
            state.generated = generator.generate(
                state.recognized,
                state.currentEngine,
                { width: state.psdData.width, height: state.psdData.height }
            );
            updateCodePreview();
            document.getElementById('btn-download').disabled = false;
            hideLoading();
        } catch (err) {
            hideLoading();
            alert('代码生成失败: ' + err.message);
        }
    }

    function updateCodePreview() {
        if (!state.generated) return;
        const preview = document.getElementById('code-preview');
        preview.textContent = state.generated.files[0].content;
        state._previewIdx = 0;

        if (state.generated.files.length > 1) {
            renderFileTabs(state.generated.files, preview);
        }
    }

    function renderFileTabs(files, previewEl) {
        const container = previewEl.parentElement;
        const oldTabs = document.getElementById('file-tabs');
        if (oldTabs) oldTabs.remove();

        const tabBar = document.createElement('div');
        tabBar.id = 'file-tabs';
        tabBar.className = 'flex gap-1 mb-2 flex-wrap';

        files.forEach((file, idx) => {
            const btn = document.createElement('button');
            btn.className = `px-2 py-1 text-xs rounded ${idx===0?'bg-blue-600':'bg-gray-700'} hover:bg-blue-500 text-gray-100`;
            btn.textContent = file.name;
            btn.onclick = () => {
                previewEl.textContent = file.content;
                state._previewIdx = idx;
                tabBar.querySelectorAll('button').forEach(b => b.className = 'px-2 py-1 text-xs rounded bg-gray-700 hover:bg-blue-500 text-gray-100');
                btn.className = 'px-2 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 text-gray-100';
            };
            tabBar.appendChild(btn);
        });
        container.insertBefore(tabBar, previewEl);
    }

    // ==================== 下载 ====================
    function downloadCode() {
        if (!state.generated) return;
        state.generated.files.forEach(file => {
            const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = file.name;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
        showToast('代码文件已下载！');
    }

    // ==================== 工具方法 ====================
    function safeGet(id) {
        const el = document.getElementById(id);
        if (!el) console.warn('元素未找到: ' + id);
        return el;
    }
    function showLoading(text) {
        const el = safeGet('loading-text');
        const mask = safeGet('loading-mask');
        if (el) el.textContent = text || '处理中...';
        if (mask) mask.classList.remove('hidden');
    }
    function hideLoading() {
        const mask = safeGet('loading-mask');
        if (mask) mask.classList.add('hidden');
    }
    function showToast(msg) {
        const t = document.createElement('div');
        t.className = 'fixed bottom-4 right-4 bg-gray-800 text-gray-200 px-4 py-2 rounded shadow-lg z-50 text-sm border border-gray-600';
        t.textContent = msg;
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 3000);
    }
    function resetAll() {
        state.psdData = null;
        state.recognized = null;
        state.generated = null;
        document.getElementById('file-info').classList.add('hidden');
        document.getElementById('layer-tree').innerHTML = '<p class="text-gray-500 text-sm">请先上传PSD文件或进入演示模式</p>';
        document.getElementById('recognition-result').innerHTML = '<p class="text-gray-500 text-sm">解析PSD后点击"开始识别"</p>';
        document.getElementById('code-preview').textContent = '等待生成...';
        document.getElementById('btn-recognize').disabled = true;
        document.getElementById('btn-generate').disabled = true;
        document.getElementById('btn-download').disabled = true;
        const tabs = document.getElementById('file-tabs');
        if (tabs) tabs.remove();
    }
})();
