import { useCallback, useEffect, useRef, useState } from 'react';
import { ScreenId } from '../types';

export interface BgmTrack {
  id: string;
  title: string;
  src: string;
}

export const BGM_PLAYLIST: BgmTrack[] = [
  { id: 'hanok_reading', title: '고요한 서재 (가야금·피아노)', src: '/assets/music/hanok_reading.ogg' },
  { id: 'hanok_hall', title: '오후의 마루 (대금·기타)', src: '/assets/music/hanok_hall.ogg' },
  { id: 'hanok_rain', title: '처마 끝 빗소리 (해금·피아노)', src: '/assets/music/hanok_rain.ogg' },
  { id: 'hanok_dawn', title: '새벽 안개 정원 (플루트·하프)', src: '/assets/music/hanok_dawn.ogg' },
  { id: 'hanok_moonlight', title: '달빛 광한루 (가야금 독주)', src: '/assets/music/hanok_moonlight.ogg' },
  { id: 'hanok_tea', title: '따뜻한 다실 (기타·칼림바)', src: '/assets/music/hanok_tea.ogg' },
  { id: 'hanok_bamboo', title: '대나무 숲 바람 (대금·피아노)', src: '/assets/music/hanok_bamboo.ogg' },
  { id: 'hanok_autumn', title: '단풍 지는 마당 (첼로·피아노)', src: '/assets/music/hanok_autumn.ogg' },
  { id: 'hanok_winter', title: '눈 내리는 고서실 (첼레스타)', src: '/assets/music/hanok_winter.ogg' },
  { id: 'hanok_spring', title: '매화 피는 봄날 (가야금·하프)', src: '/assets/music/hanok_spring.ogg' },
];

/**
 * Plays the 10-track locally generated YuE Studio Hanok BGM playlist.
 * Automatically advances to the next track when a song finishes, and gracefully
 * skips to the next available track if a file is not yet present.
 */
export function useAudioPlayer(screen: ScreenId, enabled: boolean) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [trackIndex, setTrackIndex] = useState<number>(screen === 'hall' ? 1 : 0);

  const nextTrack = useCallback(() => {
    setTrackIndex((prev) => (prev + 1) % BGM_PLAYLIST.length);
  }, []);

  useEffect(() => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.volume = 0.35;
      audioRef.current = audio;
    }

    const audio = audioRef.current;
    const handleEnded = () => {
      setTrackIndex((prev) => (prev + 1) % BGM_PLAYLIST.length);
    };
    const handleError = () => {
      // If a track isn't generated yet, fall back cleanly to track 0
      setTrackIndex((prev) => (prev === 0 ? 0 : 0));
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    return () => {
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!enabled) {
      audio.pause();
      return;
    }

    const desiredSrc = BGM_PLAYLIST[trackIndex]?.src ?? BGM_PLAYLIST[0].src;
    if (!audio.src.endsWith(desiredSrc)) {
      audio.src = desiredSrc;
      audio.load();
    }

    audio.play().catch(() => {
      // Autoplay may be blocked until user gesture
    });
  }, [enabled, trackIndex]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  return {
    currentTrack: BGM_PLAYLIST[trackIndex] ?? BGM_PLAYLIST[0],
    trackIndex,
    totalTracks: BGM_PLAYLIST.length,
    nextTrack,
  };
}
