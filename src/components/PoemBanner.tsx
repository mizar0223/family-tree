// ============================================================
// 望月李氏家谱 · 字辈诗诀横幅
// ============================================================

import { useState } from 'react';

const POEM = '玄景渊清，曦月承明。周行绛阙，遂语青元。玉京映象，唯见灵初。';
const PAIRS = [
  { male: '玄', female: '景' },
  { male: '渊', female: '清' },
  { male: '曦', female: '月' },
  { male: '承', female: '明' },
  { male: '周', female: '行' },
  { male: '绛', female: '阙' },
  { male: '遂', female: '语' },
  { male: '青', female: '元' },
];

interface PoemBannerProps {
  poem?: string;
}

export function PoemBanner({ poem = POEM }: PoemBannerProps) {
  const [revealed, setRevealed] = useState(false);

  const chars = poem.split('');

  return (
    <div className="poem-banner" onClick={() => setRevealed(!revealed)}>
      <div className="poem-inner">
        <span className="poem-label">字辈诗诀</span>
        <div className={`poem-text ${revealed ? 'revealed' : ''}`}>
          {chars.map((ch, i) => {
            // 判断是否为关键字（男丁/女丁字辈）
            const isKeyChar = ['玄','景','渊','清','曦','月','承','明','周','行','绛','阙','遂','语','青','元'].includes(ch);
            return (
              <span
                key={i}
                className={`poem-char ${isKeyChar ? 'key-char' : ''}`}
                style={{ animationDelay: `${i * 40}ms` }}
              >
                {ch}
              </span>
            );
          })}
        </div>
        <span className="poem-hint">{revealed ? '点击收起 ▲' : '点击展开诗诀 ▼'}</span>
      </div>

      {/* 字辈对照表（展开时显示） */}
      {revealed && (
        <div className="char-pair-table">
          <table>
            <thead><tr><th>世代</th><th>男</th><th>女</th></tr></thead>
            <tbody>
              {PAIRS.map((p, i) => (
                <tr key={i}>
                  <td>{['十','十一','十二','十三','十四','十五','十六','十七'][i]}世</td>
                  <td className="male-char">{p.male}</td>
                  <td className="female-char">{p.female}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
