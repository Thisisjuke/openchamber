import React from 'react';
import { SidebarContentMeasureContext } from '@/components/session/sidebar/sidebarContentMeasure';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useElementSize } from '@/hooks/useElementSize';
import { useWindowPointerRelease } from '@/hooks/useWindowPointerRelease';
import { useContextWindowStore } from '@/lib/contextWindow/store';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { SidebarExtensionSlot } from './SidebarExtensionSlot';
import { cancelSidebarZoneDrag } from './zoneDrag';
import { useVisibleSidebarExtension } from './useVisibleSidebarExtension';

const DIVIDER_HEIGHT = 7;
const NATIVE_MIN = 80;
const EXTENSION_MIN = 144;

export const SidebarExtensionSplit: React.FC<React.PropsWithChildren<{
  sidebarVisible: boolean;
}>> = ({ sidebarVisible, children }) => {
  const { t } = useI18n();
  const enabled = useUIStore((state) => state.sidebarExtensionSlotEnabled);
  const detached = useContextWindowStore((state) => state.detached);
  const dropEnabled = enabled && !detached;
  const directory = normalizeContextPanelDirectoryKey(useEffectiveDirectory() ?? '');
  const slot = useVisibleSidebarExtension(directory);
  const [measureSplit, splitSize] = useElementSize<HTMLDivElement>();
  const bindSplit = React.useCallback((node: HTMLDivElement | null) => {
    if (!node || !directory) return;
    const cleanup = measureSplit(node);
    return () => {
      cleanup?.();
      cancelSidebarZoneDrag(node);
    };
  }, [directory, measureSplit]);
  const [measureContent, contentSize] = useElementSize<HTMLDivElement>();
  const nativeRef = React.useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = React.useState<number | null>(null);
  const [isResizing, setIsResizing] = React.useState(false);
  const drag = React.useRef<{ pointerId: number; top: number; offset: number } | null>(null);
  const available = Math.max(0, (splitSize?.height ?? 0) - DIVIDER_HEIGHT);
  const min = Math.min(NATIVE_MIN, available / 2);
  const max = available - Math.min(EXTENSION_MIN, available / 2);
  const clamp = (height: number) => Math.max(min, Math.min(max, height));
  const nativeHeight = clamp(ratio === null
    ? Math.min((contentSize?.height ?? 0) + 4, available / 2)
    : ratio * available);

  const resize = (height: number) => {
    if (available > 0) setRatio(clamp(height) / available);
  };
  const stop = React.useCallback((pointerId: number | null) => {
    if (!drag.current || (pointerId !== null && drag.current.pointerId !== pointerId)) return;
    drag.current = null;
    setIsResizing(false);
  }, []);
  useWindowPointerRelease(isResizing, stop);

  return (
    <div
      ref={dropEnabled ? bindSplit : undefined}
      data-sidebar-drop-directory={dropEnabled ? directory || undefined : undefined}
      data-sidebar-drop-visible={dropEnabled && sidebarVisible ? '' : undefined}
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div
        ref={nativeRef}
        data-sidebar-native-list=""
        data-sidebar-split={slot ? '' : undefined}
        className={cn('flex min-h-0 flex-col overflow-hidden', slot ? 'shrink-0' : 'flex-1')}
        style={slot ? { height: nativeHeight } : undefined}
      >
        <SidebarContentMeasureContext.Provider value={dropEnabled ? measureContent : null}>
          {children}
        </SidebarContentMeasureContext.Provider>
      </div>
      {slot ? (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={t('contextPanel.zone.resizeSidebarSplit')}
          aria-valuemin={Math.round(min)}
          aria-valuemax={Math.round(max)}
          aria-valuenow={Math.round(nativeHeight)}
          tabIndex={0}
          className="relative z-10 shrink-0 cursor-row-resize touch-none select-none outline-none after:absolute after:inset-x-2.5 after:top-1/2 after:h-px after:bg-border hover:after:bg-muted-foreground focus-visible:after:bg-muted-foreground"
          style={{ height: DIVIDER_HEIGHT }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !nativeRef.current) return;
            event.preventDefault();
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            const rect = nativeRef.current.getBoundingClientRect();
            drag.current = { pointerId: event.pointerId, top: rect.top, offset: event.clientY - rect.bottom };
            setIsResizing(true);
          }}
          onPointerMove={(event) => {
            if (drag.current?.pointerId !== event.pointerId) return;
            resize(event.clientY - drag.current.top - drag.current.offset);
          }}
          onLostPointerCapture={(event) => stop(event.pointerId)}
          onDoubleClick={() => setRatio(null)}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 64 : 16;
            switch (event.key) {
              case 'ArrowUp': resize(nativeHeight - step); break;
              case 'ArrowDown': resize(nativeHeight + step); break;
              case 'Home': resize(min); break;
              case 'End': resize(max); break;
              case 'Enter': setRatio(null); break;
              default: return;
            }
            event.preventDefault();
          }}
        />
      ) : null}
      <SidebarExtensionSlot slot={slot} sidebarVisible={dropEnabled && sidebarVisible} resizing={isResizing} />
    </div>
  );
};
