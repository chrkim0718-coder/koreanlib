import { useEffect, useRef } from 'react';
import { ScreenId } from '../types';

const TRACK_BY_SCREEN: Record<ScreenId, string> = {
  reader: '/assets/music/hanok_reading.ogg',
  lobby: '/assets/music/hanok_hall.ogg',
  hall: '/assets/music/hanok_hall.ogg',
  studio: '/assets/music/hanok_reading.ogg',
};

/**
 * Plays locally generated YuE Studio Hanok BGM tracks (OGG seamless loops).
 * Gracefully handles browser autoplay restrictions and missing audio files.
 */
export function useAudioPlayer(screen: ScreenId, enabled: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentSrcRef = useRef<string>('');

  useEffect(() => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.loop = true;
      audio.volume = 0.35;
      audioRef.current = audio;
    }

    const audio = audioRef.current;
    const desiredSrc = TRACK_BY_SCREEN[screen];

    if (!enabled) {
      audio.pause();
      return;
    }

    if (currentSrcRef.current !== desiredSrc) {
      currentSrcRef.current = desiredSrc;
      audio.src = desiredSrc;
      audio.load();
    }

    audio.play().catch(() => {
      // Autoplay may be blocked until user interaction
    });
  }, [screen, enabled]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);
}
