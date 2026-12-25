import React from 'react';
import { AccessoryId } from '../types';

interface AvatarAnchors {
  eye: { x: number; y: number; w: number };
  handL: { x: number; y: number };
  handR: { x: number; y: number };
  hair: { x: number; y: number };
  moon: { x: number; y: number };
  pet: { x: number; y: number };
  butterfly: { x: number; y: number };
}

const AVATAR_ANCHORS: Record<string, AvatarAnchors> = {
  avatar_modern_beige: {
    eye: { x: 50, y: 30, w: 62 },
    handL: { x: 17, y: 69 },
    handR: { x: 82, y: 69 },
    hair: { x: 78, y: 15 },
    moon: { x: 50, y: 34 },
    pet: { x: 88, y: 92 },
    butterfly: { x: 86, y: 20 },
  },
  avatar_scholar_green: {
    eye: { x: 40.5, y: 43.5, w: 47 },
    handL: { x: 28, y: 71 },
    handR: { x: 54, y: 71 },
    hair: { x: 63, y: 27 },
    moon: { x: 41, y: 38 },
    pet: { x: 74, y: 92 },
    butterfly: { x: 70, y: 24 },
  },
  avatar_hanbok_pink: {
    eye: { x: 60, y: 30.5, w: 49 },
    handL: { x: 50, y: 62 },
    handR: { x: 70, y: 62 },
    hair: { x: 84, y: 20 },
    moon: { x: 60, y: 34 },
    pet: { x: 88, y: 92 },
    butterfly: { x: 88, y: 18 },
  },
  avatar_hanbok_purple: {
    eye: { x: 57, y: 31, w: 49 },
    handL: { x: 50, y: 61 },
    handR: { x: 64, y: 61 },
    hair: { x: 80, y: 18 },
    moon: { x: 57, y: 34 },
    pet: { x: 86, y: 92 },
    butterfly: { x: 86, y: 18 },
  },
  avatar_scholar_blue: {
    eye: { x: 56.5, y: 37, w: 43 },
    handL: { x: 32, y: 64 },
    handR: { x: 66, y: 64 },
    hair: { x: 80, y: 21 },
    moon: { x: 58, y: 36 },
    pet: { x: 88, y: 92 },
    butterfly: { x: 86, y: 20 },
  },
  avatar_hanbok_sage: {
    eye: { x: 49.5, y: 32.5, w: 56 },
    handL: { x: 25, y: 62 },
    handR: { x: 63, y: 62 },
    hair: { x: 78, y: 16 },
    moon: { x: 50, y: 34 },
    pet: { x: 86, y: 92 },
    butterfly: { x: 84, y: 18 },
  },
};

function resolveAvatarId(avatarId?: string, sprite?: string): string {
  if (avatarId && AVATAR_ANCHORS[avatarId]) return avatarId;
  if (sprite) {
    const match = Object.keys(AVATAR_ANCHORS).find((k) => sprite.includes(k));
    if (match) return match;
  }
  return 'avatar_modern_beige';
}

interface AvatarWithAccessoryProps {
  avatarId?: string;
  sprite: string;
  alt: string;
  accessory?: AccessoryId | string;
  size: 'studio' | 'lobby' | 'hall';
  imgClassName?: string;
}

export const AvatarWithAccessory: React.FC<AvatarWithAccessoryProps> = ({
  avatarId,
  sprite,
  alt,
  accessory = 'none',
  size,
  imgClassName,
}) => {
  const acc = accessory || 'none';
  const resolvedId = resolveAvatarId(avatarId, sprite);
  const a = AVATAR_ANCHORS[resolvedId];

  return (
    <div className={`avatar-acc-stage size-${size}`} data-accessory={acc}>
      {/* Background Halo Effect (Moonlight) */}
      {acc === 'moon' && (
        <div
          className="acc-moon-halo"
          style={{ left: `${a.moon.x}%`, top: `${a.moon.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-moon-disc acc-pop" />
        </div>
      )}

      {/* Character Sprite */}
      <img
        src={sprite}
        alt={alt}
        className={imgClassName ?? 'avatar-acc-img'}
        draggable={false}
      />

      {/* Round Reading Glasses — outer wrapper centers on eye, inner SVG animates */}
      {acc === 'glasses' && (
        <div
          className="acc-glasses-wrap"
          style={{
            left: `${a.eye.x}%`,
            top: `${a.eye.y}%`,
            width: `${a.eye.w}%`,
          }}
          aria-hidden="true"
        >
          <svg className="acc-glasses-svg acc-pop" viewBox="0 0 120 44">
            <circle cx="32" cy="22" r="16" fill="rgba(255,248,220,0.18)" stroke="#e5c173" strokeWidth="3.8" />
            <circle cx="88" cy="22" r="16" fill="rgba(255,248,220,0.18)" stroke="#e5c173" strokeWidth="3.8" />
            <path d="M48 22 Q60 15 72 22" fill="none" stroke="#e5c173" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M8 20 L16 22 M104 22 L112 20" stroke="#e5c173" strokeWidth="3" strokeLinecap="round" />
            <path d="M25 15 L31 19 M81 15 L87 19" stroke="rgba(255,255,255,0.75)" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>
      )}

      {/* Handheld Left-Hand Props */}
      {acc === 'lantern' && (
        <div
          className="acc-hand-prop"
          style={{ left: `${a.handL.x}%`, top: `${a.handL.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-sway acc-pop">
            <div className="acc-lantern-glow" />
            <span className="acc-emoji-prop">🏮</span>
          </div>
        </div>
      )}

      {acc === 'gat' && (
        <div
          className="acc-hand-prop"
          style={{ left: `${a.handL.x}%`, top: `${a.handL.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-float acc-pop">
            <span className="acc-emoji-prop">🎋</span>
          </div>
        </div>
      )}

      {/* Handheld Right-Hand Props */}
      {acc === 'scroll' && (
        <div
          className="acc-hand-prop"
          style={{ left: `${a.handR.x}%`, top: `${a.handR.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-float acc-pop">
            <span className="acc-emoji-prop">📜</span>
          </div>
        </div>
      )}

      {acc === 'fan' && (
        <div
          className="acc-hand-prop"
          style={{ left: `${a.handR.x}%`, top: `${a.handR.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-sway acc-pop">
            <span className="acc-emoji-prop">🪭</span>
          </div>
        </div>
      )}

      {acc === 'tea' && (
        <div
          className="acc-hand-prop"
          style={{ left: `${a.handR.x}%`, top: `${a.handR.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-float acc-pop">
            <span className="acc-steam">〰</span>
            <span className="acc-emoji-prop">🍵</span>
          </div>
        </div>
      )}

      {acc === 'brush' && (
        <div
          className="acc-hand-prop"
          style={{ left: `${a.handR.x}%`, top: `${a.handR.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-float acc-pop">
            <span className="acc-emoji-prop">🖌️</span>
          </div>
        </div>
      )}

      {/* Hair Ornament — anchored right on side of hair/hat */}
      {acc === 'flower' && (
        <div
          className="acc-hair-prop"
          style={{ left: `${a.hair.x}%`, top: `${a.hair.y}%` }}
          aria-hidden="true"
        >
          <div className="acc-prop-inner acc-pop">
            <span className="acc-flower-main">🌸</span>
            <span className="acc-flower-sub">✿</span>
          </div>
        </div>
      )}

      {/* Ground Companion Cat — anchored beside feet */}
      {acc === 'cat' && (
        <div
          className="acc-pet"
          style={{ left: `${a.pet.x}%`, top: `${a.pet.y}%` }}
          aria-hidden="true"
        >
          <span className="acc-pet-emoji">🐱</span>
        </div>
      )}

      {/* Fluttering Butterfly — anchored near upper shoulder */}
      {acc === 'butterfly' && (
        <div
          className="acc-butterfly"
          style={{ left: `${a.butterfly.x}%`, top: `${a.butterfly.y}%` }}
          aria-hidden="true"
        >
          <span className="acc-butterfly-emoji">🦋</span>
        </div>
      )}
    </div>
  );
};
