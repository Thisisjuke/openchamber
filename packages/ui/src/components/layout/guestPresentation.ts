import React from 'react';
import type { GuestHostSurface, GuestPresentationMode } from '@openchamber/sdk';
import { useHostTheme } from '@/lib/guests/useHostTheme';

export const GuestPresentationContext = React.createContext<GuestPresentationMode>('full');

export const useGuestPaneAppearance = (surface: GuestHostSurface, headless: boolean, hasBackgroundEntry: boolean) => {
  const theme = useHostTheme();
  const mode = React.useContext(GuestPresentationContext);
  return {
    theme,
    hostedSurface: headless && hasBackgroundEntry ? 'background' as const : surface,
    presentation: !headless && (surface === 'panel' || surface === 'page') ? mode : undefined,
  };
};
