import { useContextWindowStore } from '@/lib/contextWindow/store';
import { isPluginContextPanelMode } from '@/lib/surfaces/modes';
import type { ZoneDropTargets, ZoneRect } from '@/lib/workspace/zoneDropTargets';
import type { ContextPanelTab } from '@/stores/ui/types';
import { useUIStore } from '@/stores/useUIStore';
import { sidebarPanelGuest } from '@/lib/guests/surfaces';

export type SidebarDragTab = { directory: string; tabId: string };

export const sidebarDragTab = (tab: ContextPanelTab | null | undefined, directory: string): SidebarDragTab | undefined => (
  useUIStore.getState().sidebarExtensionSlotEnabled && directory && tab && isPluginContextPanelMode(tab.mode) && sidebarPanelGuest(tab.mode, tab.targetDirectory)
    ? { directory, tabId: tab.id }
    : undefined
);

export const sidebarDropRegion = (directory: string): HTMLElement | null => {
  const { detached, detaching } = useContextWindowStore.getState();
  if (detached || detaching || !useUIStore.getState().sidebarExtensionSlotEnabled) return null;
  const region = document.querySelector<HTMLElement>('[data-sidebar-drop-directory]');
  return region?.dataset.sidebarDropDirectory === directory ? region : null;
};

export const sidebarDropTarget = (region: HTMLElement, targets: ZoneDropTargets, rtl: boolean): ZoneRect | null => {
  if (region.hasAttribute('data-sidebar-drop-visible')) {
    const slot = region.querySelector('[data-sidebar-extension-slot]')?.getBoundingClientRect();
    if (slot && slot.width > 0 && slot.height > 0) return slot;
    const { left, top, bottom, width, height } = region.getBoundingClientRect();
    if (width > 0 && height > 0) {
      const rows = region.querySelector('[data-sidebar-virtual-ready], [data-sidebar-virtual-pending]');
      const rowsBottom = rows?.getBoundingClientRect().bottom ?? top;
      const minimumHeight = Math.min(120, height / 3);
      const targetTop = Math.max(top, Math.min(rowsBottom, bottom - minimumHeight));
      return { left, top: targetTop, width, height: bottom - targetTop };
    }
  }

  const start = targets.left;
  const width = Math.min(112, Math.floor(start.width * 0.45));
  if (!width || start.height <= 0) return null;
  const left = rtl ? start.left + start.width - width : start.left;
  targets.left = { ...start, left: rtl ? start.left : start.left + width, width: start.width - width };
  return { left, top: start.top, width, height: start.height };
};
