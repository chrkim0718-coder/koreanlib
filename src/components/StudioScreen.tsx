import React, { useState } from 'react';
import { BookOpen, Check, Home, Library, Palette } from 'lucide-react';
import { AvatarWithAccessory } from './AvatarWithAccessory';
import {
  ACCESSORY_OPTIONS,
  AVATAR_OPTIONS,
  COMPANION_READERS,
} from '../data/companions';
import { LibraryStorage, ScreenId, UserProfile } from '../types';

interface StudioScreenProps {
  store: LibraryStorage;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onNavigate: (screen: ScreenId) => void;
}

export const StudioScreen: React.FC<StudioScreenProps> = ({
  store,
  onUpdateProfile,
  onNavigate,
}) => {
  const [nickname, setNickname] = useState(store.profile.nickname);
  const [title, setTitle] = useState(store.profile.title);
  const [savedToast, setSavedToast] = useState(false);

  const selectedAvatar =
    AVATAR_OPTIONS.find((a) => a.id === store.profile.avatarId) ??
    AVATAR_OPTIONS[0];
  const selectedAccessory = ACCESSORY_OPTIONS.find(
    (a) => a.id === store.profile.accessory
  );

  const handleSave = () => {
    onUpdateProfile({
      nickname: nickname.trim() || '지훈',
      title: title.trim() || '고전 탐험가',
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  return (
    <div
      className="scene-shell"
      style={{ backgroundImage: `url('/assets/images/bg_lobby.webp')` }}
    >
      <header className="hanok-topbar">
        <div className="brand-group">
          <div className="brand-emblem">衣</div>
          <div>
            <div className="brand-title">한옥도서관</div>
            <div className="brand-sub">나의 모습과 독서 파트너 꾸미기</div>
          </div>
        </div>

        <nav className="topbar-nav">
          <button className="nav-pill" onClick={() => onNavigate('lobby')}>
            <Home size={14} />
            로비
          </button>
          <button className="nav-pill" onClick={() => onNavigate('reader')}>
            <BookOpen size={14} />
            열람실
          </button>
          <button className="nav-pill" onClick={() => onNavigate('hall')}>
            <Library size={14} />
            마루
          </button>
          <button className="nav-pill active" onClick={() => onNavigate('studio')}>
            <Palette size={14} />
            꾸미기
          </button>
        </nav>
      </header>

      <main className="studio-grid">
        {/* Left: Live Preview */}
        <section className="studio-preview-card">
          <div className="nameplate player" style={{ fontSize: 13, padding: '4px 14px' }}>
            {nickname || '지훈'}{' '}
            {selectedAccessory && selectedAccessory.id !== 'none'
              ? selectedAccessory.badge
              : ''}
          </div>
          <AvatarWithAccessory
            key={`${selectedAvatar.id}-${store.profile.accessory}`}
            avatarId={selectedAvatar.id}
            sprite={selectedAvatar.sprite}
            alt={selectedAvatar.name}
            accessory={store.profile.accessory}
            size="studio"
          />
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700 }}>
              {selectedAvatar.name}
            </div>
            <div style={{ fontSize: 13, color: '#d8c4a4', marginTop: 4 }}>
              {selectedAvatar.description}
            </div>
            {selectedAccessory && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 10,
                  padding: '4px 12px',
                  borderRadius: 999,
                  background: 'rgba(217, 178, 111, 0.16)',
                  border: '1px solid rgba(217, 178, 111, 0.45)',
                  fontSize: 12,
                  color: '#f5e4c2',
                }}
              >
                <span>{selectedAccessory.badge}</span>
                <span>
                  {selectedAccessory.id === 'none'
                    ? '장착 소품 없음'
                    : `장착 중: ${selectedAccessory.label}`}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Right: Customization Controls */}
        <section className="studio-panel">
          <div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              프로필 정보
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 10,
                marginTop: 10,
              }}
            >
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                별명
                <input
                  type="text"
                  maxLength={14}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  style={{
                    padding: '9px 12px',
                    borderRadius: 9,
                    border: '1.5px solid #bfa274',
                    background: '#fffaf0',
                    fontSize: 14,
                  }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                칭호
                <input
                  type="text"
                  maxLength={16}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{
                    padding: '9px 12px',
                    borderRadius: 9,
                    border: '1.5px solid #bfa274',
                    background: '#fffaf0',
                    fontSize: 14,
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, marginBottom: 10 }}>
              의상 및 아바타 선택
            </h3>
            <div className="avatar-grid">
              {AVATAR_OPTIONS.map((av) => (
                <button
                  key={av.id}
                  className={`avatar-tile ${store.profile.avatarId === av.id ? 'active' : ''}`}
                  onClick={() => onUpdateProfile({ avatarId: av.id })}
                >
                  <img src={av.sprite} alt={av.name} />
                  <div style={{ fontSize: 12, fontWeight: 700 }}>{av.name}</div>
                  <div style={{ fontSize: 10.5, color: '#6b5642' }}>{av.styleLabel}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, marginBottom: 8 }}>
              소품 장식 ({ACCESSORY_OPTIONS.length - 1}종)
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {ACCESSORY_OPTIONS.map((acc) => (
                <button
                  key={acc.id}
                  className={`hanji-action-btn ${store.profile.accessory === acc.id ? 'active' : ''}`}
                  style={{ padding: '7px 12px' }}
                  title={acc.description}
                  onClick={() => onUpdateProfile({ accessory: acc.id })}
                >
                  <span>{acc.badge}</span>
                  <span>{acc.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, marginBottom: 8 }}>
              기본 「함께 읽는 독자」 파트너
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {COMPANION_READERS.map((comp) => (
                <button
                  key={comp.id}
                  className={`hanji-action-btn ${store.profile.companionId === comp.id ? 'active' : ''}`}
                  style={{ padding: '7px 12px' }}
                  onClick={() => onUpdateProfile({ companionId: comp.id })}
                >
                  {comp.name} ({comp.role})
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <span style={{ fontSize: 12.5, color: '#5e714c', fontWeight: 600 }}>
              {savedToast ? '✓ 변경사항이 저장되었습니다!' : '브라우저에 자동 저장됩니다.'}
            </span>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="hanji-dark-btn" style={{ width: 'auto', padding: '10px 18px' }} onClick={handleSave}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Check size={15} />
                  저장하기
                </span>
              </button>
              <button
                className="cta-primary"
                style={{ padding: '10px 18px', borderRadius: 8 }}
                onClick={() => {
                  handleSave();
                  onNavigate('hall');
                }}
              >
                마루 입장
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
