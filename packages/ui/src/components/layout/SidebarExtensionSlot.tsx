import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { SidebarExtensionPlacement } from '@/stores/ui/types';
import { ZoneMoveMenuItems } from './ZoneMoveMenuItems';
import { startPointerZoneDrag } from './zoneDrag';
import { setSidebarExtensionBody, useZoneHostsStore } from './zoneHosts';

const SIDEBAR_HANDLE_DRAG_DISTANCE = 6;

export const SidebarExtensionSlot: React.FC<{
  slot: SidebarExtensionPlacement | null;
  sidebarVisible: boolean;
  resizing: boolean;
}> = ({ slot, sidebarVisible, resizing }) => {
  const { t } = useI18n();
  const cancelDrag = React.useRef<(() => void) | null>(null);
  const bindHandle = React.useCallback((handle: HTMLDivElement | null) => {
    if (!handle) return;
    return () => cancelDrag.current?.();
  }, []);
  const registerVisibility = React.useCallback((section: HTMLElement | null) => {
    useZoneHostsStore.setState({ sidebarVisible: section !== null && sidebarVisible });
    return () => useZoneHostsStore.setState({ sidebarVisible: false });
  }, [sidebarVisible]);

  return (
    <section
      ref={registerVisibility}
      data-sidebar-extension-slot=""
      aria-label={slot?.label}
      className={cn(
        'min-h-0 min-w-0 flex-1 items-start overflow-hidden pe-2',
        slot ? 'flex' : 'hidden',
      )}
    >
      <div ref={setSidebarExtensionBody} className={cn('relative h-full min-w-0 flex-1 overflow-hidden', resizing && 'pointer-events-none')} />
      {slot ? (
        <div className="flex shrink-0 flex-col">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t('contextPanel.zone.movePanel')}
              className="oc-quiet-icon flex size-7 shrink-0 items-center justify-center rounded-md"
            >
              <Icon name="more" className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <ZoneMoveMenuItems mode={slot.tab.mode} directory={slot.directory} tabId={slot.tab.id} dropdown />
            </DropdownMenuContent>
          </DropdownMenu>
          <div
            ref={bindHandle}
            data-sidebar-panel-drag-handle=""
            aria-hidden="true"
            title={t('contextPanel.zone.movePanel')}
            className="oc-quiet-icon flex size-7 cursor-grab touch-none select-none items-center justify-center rounded-md active:cursor-grabbing"
            onPointerDown={(event) => {
              if (event.button !== 0 || !event.isPrimary || resizing) return;
              cancelDrag.current?.();
              cancelDrag.current = startPointerZoneDrag(event.currentTarget, event.nativeEvent, {
                mode: slot.tab.mode,
                from: 'sidebar',
                label: slot.label,
                extension: { directory: slot.directory, tabId: slot.tab.id },
              }, slot.directory, SIDEBAR_HANDLE_DRAG_DISTANCE);
            }}
          >
            <Icon name="draggable" className="size-4" />
          </div>
        </div>
      ) : null}
    </section>
  );
};
