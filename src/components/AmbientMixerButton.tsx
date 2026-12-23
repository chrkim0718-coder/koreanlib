import React, { useState } from 'react';
import { Flame, X } from 'lucide-react';
import { AMBIENT_CHANNELS, AmbientId } from '../hooks/useAmbientMixer';

interface AmbientMixerButtonProps {
  levels: Record<AmbientId, number>;
  activeCount: number;
  onSetLevel: (id: AmbientId, value: number) => void;
  onToggleChannel: (id: AmbientId) => void;
  onStopAll: () => void;
}

export const AmbientMixerButton: React.FC<AmbientMixerButtonProps> = ({
  levels,
  activeCount,
  onSetLevel,
  onToggleChannel,
  onStopAll,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ position: 'relative' }}>
      <button
        className={`nav-pill ${activeCount > 0 ? 'active' : ''}`}
        onClick={() => setOpen((v) => !v)}
        title="모닥불 · 싱잉볼 · 빗소리 환경음 믹서"
      >
        <Flame size={14} />
        <span>환경음{activeCount > 0 ? ` (${activeCount})` : ''}</span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            width: 300,
            background: 'linear-gradient(180deg, #f6edd8, #ebdcc0)',
            color: '#2a1e15',
            borderRadius: 14,
            border: '2px solid #b8986b',
            boxShadow: '0 20px 44px rgba(0,0,0,0.55)',
            padding: '14px 16px',
            zIndex: 80,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingBottom: 8,
              borderBottom: '1px solid rgba(154,125,83,0.35)',
              marginBottom: 10,
            }}
          >
            <div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: 15, fontWeight: 700 }}>
                한옥 환경음 믹서
              </div>
              <div style={{ fontSize: 11, color: '#6b5642' }}>
                모닥불 · 싱잉볼 등을 자유롭게 섞어 보세요
              </div>
            </div>
            <button onClick={() => setOpen(false)} style={{ color: '#4a3525' }}>
              <X size={16} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {AMBIENT_CHANNELS.map((ch) => {
              const val = levels[ch.id];
              const isOn = val > 0;
              return (
                <div
                  key={ch.id}
                  style={{
                    background: isOn ? 'rgba(94,113,76,0.12)' : 'rgba(255,250,240,0.65)',
                    border: `1px solid ${isOn ? '#5e714c' : '#cbb187'}`,
                    borderRadius: 10,
                    padding: '8px 10px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 5,
                    }}
                  >
                    <button
                      onClick={() => onToggleChannel(ch.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        fontWeight: 700,
                        fontSize: 13,
                        color: '#2a1e15',
                      }}
                    >
                      <span>{ch.emoji}</span>
                      <span>{ch.label}</span>
                    </button>
                    <span style={{ fontSize: 11, color: '#5e714c', fontWeight: 700 }}>
                      {isOn ? `${Math.round(val * 100)}%` : '꺼짐'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(val * 100)}
                    onChange={(e) => onSetLevel(ch.id, Number(e.target.value) / 100)}
                    style={{ width: '100%', accentColor: '#5e714c', cursor: 'pointer' }}
                  />
                </div>
              );
            })}
          </div>

          {activeCount > 0 && (
            <button
              className="hanji-dark-btn"
              style={{ marginTop: 12, padding: '8px 10px', fontSize: 12 }}
              onClick={onStopAll}
            >
              모든 환경음 끄기
            </button>
          )}
        </div>
      )}
    </div>
  );
};
