import React, { useState } from 'react';
import {
  BookOpen,
  Bookmark,
  ChevronRight,
  DoorOpen,
  Gamepad2,
  Home,
  Library,
  Palette,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ACCESSORY_OPTIONS, AVATAR_OPTIONS } from '../data/companions';
import { LibraryStorage, ScreenId } from '../types';
import { AvatarWithAccessory } from './AvatarWithAccessory';

interface LobbyScreenProps {
  store: LibraryStorage;
  onNavigate: (screen: ScreenId) => void;
  onToggleBgm: () => void;
  ambientControl?: React.ReactNode;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  store,
  onNavigate,
  onToggleBgm,
  ambientControl,
}) => {
  const [showControls, setShowControls] = useState(false);

  const avatar =
    AVATAR_OPTIONS.find((a) => a.id === store.profile.avatarId) ??
    AVATAR_OPTIONS[0];
  const accessory = ACCESSORY_OPTIONS.find(
    (acc) => acc.id === store.profile.accessory
  );

  const level = Math.floor(store.profile.xp / 100) + 1;
  const xpInLevel = store.profile.xp % 100;
  const bookmarkCount = Object.values(store.bookmarks).reduce(
    (sum, arr) => sum + arr.length,
    0
  );

  return (
    <div
      className="scene-shell"
      style={{ backgroundImage: `url('/assets/images/bg_lobby.webp')` }}
    >
      {/* Top Header */}
      <header className="hanok-topbar">
        <div className="brand-group">
          <div className="brand-emblem">韓</div>
          <div>
            <div className="brand-title">한옥도서관</div>
            <div className="brand-sub">전통의 지혜를 읽다</div>
          </div>
        </div>

        <nav className="topbar-nav">
          <button className="nav-pill active" onClick={() => onNavigate('lobby')}>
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
          <button className="nav-pill" onClick={() => onNavigate('studio')}>
            <Palette size={14} />
            꾸미기
          </button>
          {ambientControl}
          <button
            className={`icon-btn ${store.bgmEnabled ? 'active' : ''}`}
            onClick={onToggleBgm}
            title={store.bgmEnabled ? '배경음악 끄기' : '배경음악 켜기'}
          >
            {store.bgmEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
        </nav>
      </header>

      {/* Main Lobby Content */}
      <main className="lobby-content">
        <div>
          <h1 className="lobby-hero-title">한옥도서관</h1>
          <div className="lobby-hero-sub">고요한 고전문학 열람실</div>

          <div className="lobby-divider">
            <span>❖</span>
          </div>

          <p className="lobby-desc">
            한옥의 고요함 속, 지식과 이야기가 만나는 공간.
            <br />
            저작권이 만료된 한국 고전문학과 한자 이야기책을
            <br />
            함께 읽는 독자와 차분히 펼쳐 보세요.
          </p>

          <div className="lobby-cta-row">
            <button
              className="cta-primary"
              onClick={() => onNavigate('reader')}
            >
              <DoorOpen size={22} />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700 }}>
                  열람실 입장
                </div>
                <div style={{ fontSize: 12, opacity: 0.9 }}>
                  고전문학 바로 읽기
                </div>
              </div>
              <ChevronRight size={18} />
            </button>

            <button
              className="cta-cream"
              onClick={() => onNavigate('hall')}
            >
              <Library size={20} />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>마루</div>
                <div style={{ fontSize: 11.5, color: '#644e3b' }}>산책 · 실시간 방명록</div>
              </div>
            </button>

            <button
              className="cta-cream"
              onClick={() => onNavigate('studio')}
            >
              <Palette size={20} />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>꾸미기</div>
                <div style={{ fontSize: 11.5, color: '#644e3b' }}>아바타 · 칭호 설정</div>
              </div>
            </button>

            <button
              className="cta-cream"
              onClick={() => setShowControls(true)}
            >
              <Gamepad2 size={20} />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>이용 안내</div>
                <div style={{ fontSize: 11.5, color: '#644e3b' }}>조작 방법 보기</div>
              </div>
            </button>
          </div>

          <div className="lobby-notice-banner">
            🏮 한옥의 아름다움을 느끼며, 서버 부담 없이 브라우저에 자동 저장되는 나만의 고전 독서 기록을 쌓아 보세요.
          </div>
        </div>

        {/* Right Column: Avatar Preview + Member Card */}
        <div className="lobby-right-col">
          <div className="lobby-avatar-stage">
            <AvatarWithAccessory
              avatarId={avatar.id}
              sprite={avatar.sprite}
              alt={avatar.name}
              accessory={store.profile.accessory}
              size="lobby"
              imgClassName="lobby-avatar-img"
            />
          </div>

          <div className="member-card">
            <div className="member-card-top">
              <img
                className="member-avatar-thumb"
                src={avatar.sprite}
                alt={store.profile.nickname}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, color: '#6b5540' }}>
                  독서 회원 · {store.profile.title}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 2,
                  }}
                >
                  <strong
                    style={{ fontFamily: 'var(--font-serif)', fontSize: 21 }}
                  >
                    {store.profile.nickname} {accessory && accessory.id !== 'none' ? accessory.badge : ''}
                  </strong>
                  <span
                    style={{
                      background: '#5e714c',
                      color: '#fff',
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 999,
                    }}
                  >
                    Lv. {level}
                  </span>
                </div>
                <div className="xp-bar-track">
                  <div
                    className="xp-bar-fill"
                    style={{ width: `${Math.max(8, xpInLevel)}%` }}
                  />
                </div>
                <div style={{ fontSize: 11.5, color: '#6b5540', marginTop: 4 }}>
                  {xpInLevel} / 100 XP (다음 레벨까지)
                </div>
              </div>
            </div>

            <div className="member-stats-grid">
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <BookOpen size={15} color="#5e714c" />
                  {store.profile.pagesReadCount}
                </div>
                <div style={{ fontSize: 11.5, color: '#6b5540' }}>읽은 쪽</div>
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Bookmark size={15} color="#a84b42" />
                  {bookmarkCount + store.highlights.length}
                </div>
                <div style={{ fontSize: 11.5, color: '#6b5540' }}>찜·하이라이트</div>
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  <Sparkles size={15} color="#b58328" />
                  {store.profile.points.toLocaleString()}
                </div>
                <div style={{ fontSize: 11.5, color: '#6b5540' }}>포인트</div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Controls Modal */}
      {showControls && (
        <div
          className="hanok-modal-backdrop"
          onClick={() => setShowControls(false)}
        >
          <div className="hanok-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">한옥도서관 조작 방법</div>
              <button onClick={() => setShowControls(false)}>
                <X size={20} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, lineHeight: 1.65 }}>
              <p>
                <strong>📖 열람실 (1단계 핵심):</strong> 하단 페이지 버튼 또는 슬라이더로 책장을 넘기고, 오른쪽 <strong>함께 읽는 독자</strong>의 페이지별 감상을 확인하세요. 문장을 클릭해 하이라이트하거나 메모를 남기면 브라우저에 자동 저장됩니다.
              </p>
              <p>
                <strong>🏡 한옥도서관 마루 (2단계 산책 공간):</strong> <code>WASD</code> / <code>방향키</code> 또는 마루 바닥을 클릭해 아바타를 자유롭게 이동하세요. 서가 근처에서 <code>E</code> 키를 누르거나 서가 팻말을 클릭하면 해당 고전 도서를 바로 펼칠 수 있습니다.
              </p>
              <p>
                <strong>✍️ 한 줄 방명록:</strong> 도서당 우측 하단 방명록에 독서 감상을 남기면 내 아바타 위에도 말풍선이 떠오릅니다.
              </p>
              <p>
                <strong>🎵 한옥 배경음악:</strong> 우측 상단 스피커 버튼으로 로컬 생성된 가야금·대금 선율의 한옥 BGM을 켜고 끌 수 있습니다.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
