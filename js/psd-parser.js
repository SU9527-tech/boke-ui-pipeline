/**
 * psd-parser.js - PSD文件解析模块（纯原生实现，无外部依赖）
 * 解析PSD文件的基础信息：图层名、类型、位置、尺寸
 * 参考：https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/
 */

class PSDParser {
    constructor() {
        this.psd = null;       // 解析后的PSD数据
        this.layers = [];       // 图层列表
        this.width = 0;
        this.height = 0;
        this.error = null;
    }

    /**
     * 解析PSD文件（入口）
     * @param {ArrayBuffer} buffer - PSD文件二进制数据
     * @returns {Promise<Object>} 解析结果
     */
    async parse(buffer) {
        try {
            const view = new DataView(buffer);
            this._parseHeader(view);
            this._parseLayers(view);
            return {
                success: true,
                psdInfo: { width: this.width, height: this.height },
                layers: this.layers
            };
        } catch (e) {
            this.error = e.message;
            return { success: false, error: e.message, layers: [] };
        }
    }

    /**
     * 解析PSD文件头（前26字节 + 颜色模式部分）
     */
    _parseHeader(view) {
        // 签名：'8BPS' = 0x38425053
        const sig = view.getUint32(0);
        if (sig !== 0x38425053) {
            throw new Error('不是有效的PSD文件（签名不匹配）');
        }
        // 版本：1 = PSD, 2 = PSB
        const version = view.getUint16(4);
        if (version !== 1 && version !== 2) {
            throw new Error('不支持的PSD版本: ' + version);
        }
        // 宽度和高度（字节 18-21 是高度，22-25 是宽度）
        this.height = view.getUint32(14);
        this.width  = view.getUint32(18);
        console.log('[PSDParser] 画布尺寸:', this.width, 'x', this.height);
    }

    /**
     * 解析图层信息（简化版，读取图层名和位置）
     * 注意：完整解析PSD图层需要解析多个块，这里做简化实现
     */
    _parseLayers(view) {
        // PSD图层信息在文件后半部分，结构复杂
        // 这里改为：读取"图层信息块"的长度，然后尝试解析图层名
        // 由于PSD图层解析非常复杂（压缩、通道、蒙版等），
        // 这里提供一个"尽力而为"的解析，失败则返回空列表

        try {
            // 跳到图层信息区域
            // 文件结构：头(26) + 颜色模式 + 图像资源 + 图层信息 + 合并图像数据
            let offset = 26; // 头大小
            offset += 4; // 颜色模式长度字段
            const colorModeLen = view.getUint32(26);
            offset += colorModeLen;

            offset += 4; // 图像资源长度字段
            const resLen = view.getUint32(offset);
            offset += 4 + resLen;

            offset += 4; // 图层信息长度字段
            const layerInfoLen = view.getUint32(offset);
            offset += 4;

            if (layerInfoLen <= 0) {
                console.warn('[PSDParser] 图层信息长度为0，可能只有背景层');
                return;
            }

            // 读取图层数量（有符号16位，负数表示有额外信息）
            let layerCount = view.getInt16(offset);
            const hasExtra = layerCount < 0;
            layerCount = Math.abs(layerCount);
            offset += 2;

            console.log('[PSDParser] 图层数量:', layerCount);

            // 读取每个图层记录（20字节/图层）
            const layerRecords = [];
            for (let i = 0; i < layerCount; i++) {
                const rec = this._readLayerRecord(view, offset);
                layerRecords.push(rec);
                offset += 20; // 固定20字节图层记录
            }

            // 读取每个图层的额外数据（包含图层名）
            for (let i = 0; i < layerCount; i++) {
                const extraLen = view.getUint32(offset);
                offset += 4;
                const extraEnd = offset + extraLen;

                // 跳过通道数据（8字节/通道）
                offset = extraEnd; // 简化：直接跳过额外数据
                // 实际上图层名在额外数据里的 'luni' 或 '8BIM' 块中
                // 这里简化为：从额外数据里尝试读取UTF-16图层名

                const name = this._tryReadLayerName(view, offset - extraLen + 4, extraLen);
                layerRecords[i].name = name || (`Layer_${i + 1}`);
                offset = extraEnd;
            }

            this.layers = layerRecords.filter(l => l.name !== '</Layer>' && l.name !== '');
            console.log('[PSDParser] 解析到图层:', this.layers);

        } catch (e) {
            console.warn('[PSDParser] 图层解析失败，使用空列表:', e.message);
            this.layers = [];
        }
    }

    /**
     * 读取单个图层记录（20字节）
     */
    _readLayerRecord(view, offset) {
        const top    = view.getInt32(offset);
        const left   = view.getInt32(offset + 4);
        const bottom = view.getInt32(offset + 8);
        const right  = view.getInt32(offset + 12);
        const channels = view.getUint16(offset + 16);

        const width  = right - left;
        const height = bottom - top;

        // 判断图层类型（根据位置和尺寸猜测）
        let type = 'unknown';
        if (width > this.width * 0.8 && height > this.height * 0.8) {
            type = 'image'; // 可能是背景
        }

        return {
            name: '',   // 稍后填充
            type: type,
            x: left + width / 2,
            y: this.height - (top + height / 2), // 转成左上角坐标系
            width: width,
            height: height,
            channels: channels,
            top: top,
            left: left,
            bottom: bottom,
            right: right
        };
    }

    /**
     * 尝试从额外数据块中读取图层名（Unicode名称，key='luni'）
     */
    _tryReadLayerName(view, offset, maxLen) {
        try {
            let pos = offset;
            const end = offset + maxLen;

            while (pos < end - 8) {
                const key = String.fromCharCode(
                    view.getUint8(pos), view.getUint8(pos+1),
                    view.getUint8(pos+2), view.getUint8(pos+3)
                );
                const len = view.getUint32(pos + 4);
                if (key === 'luni') {
                    // Unicode图层名：len个UTF-16字符
                    let name = '';
                    for (let i = 0; i < len; i++) {
                        name += String.fromCharCode(view.getUint16(pos + 8 + i * 2));
                    }
                    return name;
                }
                pos += 8 + len;
                if (pos % 2 !== 0) pos++; // 2字节对齐
            }
        } catch (e) {
            // 忽略
        }
        return null;
    }

    /**
     * 兼容接口：解析File对象（供app.js调用）
     * @param {File} file - 用户上传的PSD文件
     * @returns {Promise<Object>}
     */
    static async parseFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (e) => {
                const parser = new PSDParser();
                const result = await parser.parse(e.target.result);
                resolve(result);
            };
            reader.onerror = () => reject(new Error('文件读取失败'));
            reader.readAsArrayBuffer(file);
        });
    }
}

// 导出
window.PSDParser = PSDParser;
