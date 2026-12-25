import React, { useState } from 'react';
import { AmbientMixerButton } from './components/AmbientMixerButton';
import { HanokHallScreen } from './components/HanokHallScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { ReaderScreen } from './components/ReaderScreen';
import { StudioScreen } from './components/StudioScreen';
import { useAmbientMixer } from './hooks/useAmbientMixer';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useLibraryStore } from './hooks/useLibraryStore';
import { ScreenId } from './types';

export const App: React.FC = () => {
  // Phase 1 MVP starts directly on the Hanok Classic Literature Reading Interface!
  const [screen, setScreen] = useState<ScreenId>('reader');
  const {
    store,
    customBooks,
    setCurrentBook,
    setPage,
    toggleBookmark,
    addMemo,
    deleteMemo,
    toggleHighlight,
    addGuestbookEntry,
    updateProfile,
    setFontSize,
    toggleBgm,
    addCustomBook,
    removeCustomBook,
  } = useLibraryStore();

  const { currentTrack, nextTrack } = useAudioPlayer(screen, store.bgmEnabled);
  const ambient = useAmbientMixer();

  const ambientControl = (
    <AmbientMixerButton
      levels={ambient.levels}
      activeCount={ambient.activeCount}
      onSetLevel={ambient.setChannelLevel}
      onToggleChannel={ambient.toggleChannel}
      onStopAll={ambient.stopAll}
    />
  );

  const handleOpenBookFromHall = (bookId: string) => {
    setCurrentBook(bookId);
    setScreen('reader');
  };

  if (screen === 'lobby') {
    return (
      <LobbyScreen
        store={store}
        onNavigate={setScreen}
        onToggleBgm={toggleBgm}
        ambientControl={ambientControl}
      />
    );
  }

  if (screen === 'hall') {
    return (
      <HanokHallScreen
        store={store}
        onNavigate={setScreen}
        onOpenBook={handleOpenBookFromHall}
        onAddGuestbook={addGuestbookEntry}
        onToggleBgm={toggleBgm}
        bgmTitle={currentTrack.title}
        onNextBgm={nextTrack}
        ambientControl={ambientControl}
      />
    );
  }

  if (screen === 'studio') {
    return (
      <StudioScreen
        store={store}
        onUpdateProfile={updateProfile}
        onNavigate={setScreen}
      />
    );
  }

  return (
    <ReaderScreen
      store={store}
      customBooks={customBooks}
      onNavigate={setScreen}
      onSelectBook={setCurrentBook}
      onSetPage={setPage}
      onToggleBookmark={toggleBookmark}
      onAddMemo={addMemo}
      onDeleteMemo={deleteMemo}
      onToggleHighlight={toggleHighlight}
      onSelectCompanion={(companionId) => updateProfile({ companionId })}
      onSetFontSize={setFontSize}
      onToggleBgm={toggleBgm}
      onAddCustomBook={addCustomBook}
      onDeleteCustomBook={removeCustomBook}
      bgmTitle={currentTrack.title}
      onNextBgm={nextTrack}
      ambientControl={ambientControl}
    />
  );
};

export default App;
