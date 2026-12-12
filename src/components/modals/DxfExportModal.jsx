import React, { useState, useEffect } from 'react';
import { IconDxf } from '../icons/Icons.jsx';

export const DxfExportModal = ({ isOpen, onClose, onConfirm }) => {
  const [fileName, setFileName] = useState('');
  const [unit, setUnit] = useState('mm');
  const [scale, setScale] = useState(100);
  const [paperTextHeightMm, setPaperTextHeightMm] = useState(3.0);
  const [encoding, setEncoding] = useState('SJIS');
  const [showAreaInPolygon, setShowAreaInPolygon] = useState(true);
  const [includeTables, setIncludeTables] = useState(true);
  const [includeAnnotations, setIncludeAnnotations] = useState(true);

  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      setFileName(`${dateStr}_展開図.dxf`);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm" onPointerDown={onClose}>
      <div className="bg-white rounded-xl shadow-xl p-6 w-80 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200" onPointerDown={e => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
          <IconDxf size={20} className="text-blue-500" />
          DXF出力 (CAD用)
        </h3>
        <div className="space-y-3 mb-5">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">ファイル名</label>
            <input
              autoFocus
              type="text"
              value={fileName}
              onChange={e => setFileName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') onConfirm({ fileName, unit, scale, paperTextHeightMm, encoding, showAreaInPolygon, includeTables, includeAnnotations });
                if (e.key === 'Escape') onClose();
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">出力単位</label>
              <select value={unit} onChange={e => setUnit(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 text-sm">
                <option value="mm">mm (1m = 1000)</option>
                <option value="m">m (1m = 1)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">縮尺 (文字基準)</label>
              <select value={scale} onChange={e => setScale(Number(e.target.value))} className="w-full px-2.5 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 text-sm">
                <option value={50}>1/50</option>
                <option value={100}>1/100</option>
                <option value={200}>1/200</option>
                <option value={250}>1/250</option>
                <option value={500}>1/500</option>
                <option value={1000}>1/1000</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">印刷時文字高 (mm)</label>
              <input type="number" min="1" max="20" step="0.5" value={paperTextHeightMm} onChange={e => setPaperTextHeightMm(Number(e.target.value))} className="w-full px-2.5 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">文字コード</label>
              <select value={encoding} onChange={e => setEncoding(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 text-sm">
                <option value="SJIS">Shift-JIS (推奨)</option>
                <option value="UTF8">UTF-8</option>
              </select>
            </div>
          </div>
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={showAreaInPolygon} onChange={e => setShowAreaInPolygon(e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500" />
              <span className="text-slate-700">図形内に面積を出力</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={includeTables} onChange={e => setIncludeTables(e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500" />
              <span className="text-slate-700">計算書・属性表を出力</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={includeAnnotations} onChange={e => setIncludeAnnotations(e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500" />
              <span className="text-slate-700">補助線・注釈テキストを出力</span>
            </label>
          </div>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[10px] text-slate-500 leading-relaxed">
            AutoCAD R12 (AC1009) 形式で出力します。図脳RAPIDやJw_cadでは文字コード「Shift-JIS」を推奨します（読込時に縮尺を「1/{scale}」に指定してください）。
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors">キャンセル</button>
          <button onClick={() => onConfirm({ fileName, unit, scale, paperTextHeightMm, encoding, showAreaInPolygon, includeTables, includeAnnotations })} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm">DXF出力</button>
        </div>
      </div>
    </div>
  );
};
