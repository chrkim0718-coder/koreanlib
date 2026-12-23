import React, { useState } from 'react';
import { HanokHallScreen } from './components/HanokHallScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { ReaderScreen } from './components/ReaderScreen';
import { StudioScreen } from './components/StudioScreen';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useLibraryStore } from './hooks/useLibraryStore';
import { ScreenId } from './types';

export const App: React.FC = () => {
  // Phase 1 MVP starts directly on the Hanok Classic Literature Reading Interface!
  const [screen, setScreen] = useState<ScreenId>('reader');
  const {
    store,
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
  } = useLibraryStore();

  const { currentTrack, nextTrack } = useAudioPlayer(screen, store.bgmEnabled);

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
      bgmTitle={currentTrack.title}
      onNextBgm={nextTrack}
    />
  );
};

export default App;
