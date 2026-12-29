import { create } from 'zustand';
import type { IconName } from '@/components/icon/icons';
import type { ContextPanelMode } from '@/lib/surfaces/modes';
import { computeCenterDropTargets, computeZoneDropFrames, computeZoneDropTargets, containsZonePoint, hitTestZoneDropTargets, type ZoneDropTargets, type ZonePoint, type ZoneRect } from '@/lib/workspace/zoneDropTargets';
import { shownContextModes, type ContextZone } from '@/lib/workspace/zones';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { isRightToLeft } from '@/lib/i18n';
import { sidebarDropRegion, sidebarDropTarget, type SidebarDragTab } from './sidebarZoneDrop';

export { sidebarDragTab } from './sidebarZoneDrop';

type ZoneDropDestination = ContextZone | 'sidebar';
type ZoneDragSource = {
  mode: ContextPanelMode;
  label: string;
  icon?: IconName;
  iconSrc?: string;
} & (
  | { from: ContextZone; extension?: SidebarDragTab }
  | { from: 'sidebar'; extension: SidebarDragTab }
);

type ActiveZoneDrag = ZoneDragSource & {
  targets: ZoneDropTargets;
  frames: ZoneDropTargets;
  sidebarTarget: ZoneRect | null;
  sidebarRegion: HTMLElement | null;
};

type ZoneDragState = {
  drag: ActiveZoneDrag | null;
  hovered: ZoneDropDestination | null;
  railShield: boolean;
};

export const useZoneDragStore = create<ZoneDragState>(() => ({ drag: null, hovered: null, railShield: false }));
let cancelSidebarGesture: (() => void) | null = null;

const rectOf = (element: Element | null): ZoneRect | null => {
  if (!element) return null;
  const { left, top, width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 ? { left, top, width, height } : null;
};

const openZoneCard = (zone: ContextZone): ZoneRect | null => (
  rectOf(document.querySelector(`[data-context-zone="${zone}"][data-context-panel-open="true"] [data-zone-card]`))
);

const beginZoneDrag = (drag: ZoneDragSource, cancel: () => void): boolean => {
  const rowElement = document.querySelector('[data-workspace-row]');
  const row = rectOf(rowElement);
  const chatColumn = rectOf(document.querySelector('[data-workspace-chat]'));
  if (!rowElement || !row || !chatColumn) return false;
  const bottomZone = document.querySelector('[data-context-zone="bottom"][data-context-panel-open="true"]');
  const cards = { left: openZoneCard('left'), right: openZoneCard('right'), bottom: openZoneCard('bottom') };
  const rtl = isRightToLeft(rowElement);
  const measured = document.querySelector('[data-workspace-center]')
    ? computeCenterDropTargets(row, chatColumn)
    : computeZoneDropTargets(row, chatColumn, {
      left: Boolean(rtl ? cards.right : cards.left),
      right: Boolean(rtl ? cards.left : cards.right),
    }, rectOf(bottomZone));
  const targets = rtl ? { ...measured, left: measured.right, right: measured.left } : measured;
  const sidebarRegion = drag.extension ? sidebarDropRegion(drag.extension.directory) : null;
  if (drag.from === 'sidebar' && !sidebarRegion) return false;
  const sidebarTarget = sidebarRegion && drag.from !== 'sidebar' ? sidebarDropTarget(sidebarRegion, targets, rtl) : null;
  const frames = computeZoneDropFrames(targets, cards);
  cancelSidebarGesture = sidebarRegion ? cancel : null;
  useZoneDragStore.setState({ drag: { ...drag, targets, frames, sidebarTarget, sidebarRegion }, hovered: null });
  return true;
};

const updateZoneDrag = (point: ZonePoint): void => {
  const { drag, hovered } = useZoneDragStore.getState();
  if (!drag) return;
  const next = drag.sidebarTarget && containsZonePoint(drag.sidebarTarget, point)
    ? 'sidebar' : hitTestZoneDropTargets(drag.targets, point);
  if (next !== hovered) useZoneDragStore.setState({ hovered: next });
};

const cancelZoneDrag = (): void => {
  cancelSidebarGesture = null;
  if (useZoneDragStore.getState().drag) useZoneDragStore.setState({ drag: null, hovered: null });
};

export const cancelSidebarZoneDrag = (region: HTMLElement): void => {
  if (useZoneDragStore.getState().drag?.sidebarRegion === region) cancelSidebarGesture?.();
};

const finishZoneDrag = (directory: string | null | undefined): boolean => {
  const { drag, hovered } = useZoneDragStore.getState();
  cancelSidebarGesture = null;
  useZoneDragStore.setState({ drag: null, hovered: null });
  if (!drag || !hovered) return false;
  const ui = useUIStore.getState();
  if (drag.sidebarRegion && (!drag.extension || sidebarDropRegion(drag.extension.directory) !== drag.sidebarRegion)) return false;
  if (hovered === 'sidebar' || drag.from === 'sidebar') {
    const source = drag.extension;
    if (!source || !drag.sidebarRegion) return false;
    const tab = drag.from === 'sidebar'
      ? ui.sidebarExtension?.tab
      : ui.contextPanelByDirectory[source.directory]?.tabs.find((entry) => entry.id === source.tabId);
    if (tab?.id !== source.tabId || tab.mode !== drag.mode) return false;
    return ui.moveExtensionPanel({ ...source, to: hovered });
  }
  if (hovered !== drag.from) ui.moveContextSurfaceToZone(drag.mode, hovered);
  const directoryKey = directory ? normalizeContextPanelDirectoryKey(directory) : '';
  if (directoryKey) {
    const after = useUIStore.getState();
    if (!shownContextModes(after.contextPanelByDirectory[directoryKey], after.contextSurfaceZones).has(drag.mode)) {
      after.openContextSurface(directoryKey, drag.mode);
    }
  }
  return true;
};

export type ZoneDragGesture = {
  finish: (directory: string | null | undefined) => boolean;
  cancel: () => void;
};

const isPrimaryButtonHeld = (event: PointerEvent): boolean => (
  event.pointerType === 'touch' || (event.buttons & 1) !== 0
);

const isEscapeKey = (event: KeyboardEvent): boolean => (
  event.key === 'Escape' || event.code === 'Escape'
);

const capturePointer = (element: Element, pointerId: number): boolean => {
  try {
    element.setPointerCapture?.(pointerId);
    return true;
  } catch {
    return false;
  }
};

const releasePointer = (element: Element, pointerId: number | null): void => {
  if (pointerId === null) return;
  try {
    if (element.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
  } catch {
    return;
  }
};

export const startPointerZoneDrag = (
  element: HTMLElement,
  event: PointerEvent,
  drag: ZoneDragSource,
  directory: string | null | undefined,
  thresholdPx: number,
): (() => void) => {
  const pointerId = event.pointerId;
  const start = { x: event.clientX, y: event.clientY };
  let dragging = false;
  let ended = false;

  const stop = () => {
    if (ended) return;
    ended = true;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('blur', onCancel);
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    element.removeEventListener('lostpointercapture', onLostPointerCapture);
    releasePointer(element, pointerId);
  };

  const onCancel = () => {
    if (ended) return;
    stop();
    if (dragging) {
      dragging = false;
      cancelZoneDrag();
    }
  };

  const onMove = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId !== pointerId) return;
    if (!isPrimaryButtonHeld(moveEvent)) {
      onCancel();
      return;
    }
    const point = { x: moveEvent.clientX, y: moveEvent.clientY };
    if (!dragging) {
      if (Math.hypot(point.x - start.x, point.y - start.y) < thresholdPx) return;
      dragging = beginZoneDrag(drag, onCancel);
      if (!dragging) {
        stop();
        return;
      }
      capturePointer(element, pointerId);
    }
    updateZoneDrag(point);
  };

  const onUp = (upEvent: PointerEvent) => {
    if (upEvent.pointerId !== pointerId) return;
    const wasDragging = dragging;
    dragging = false;
    if (wasDragging) updateZoneDrag({ x: upEvent.clientX, y: upEvent.clientY });
    stop();
    if (wasDragging) finishZoneDrag(directory);
  };

  const onPointerCancel = (cancelEvent: PointerEvent) => {
    if (cancelEvent.pointerId !== pointerId) return;
    onCancel();
  };

  const onLostPointerCapture = (captureEvent: PointerEvent) => {
    if (captureEvent.pointerId !== pointerId) return;
    if (dragging && drag.extension && isPrimaryButtonHeld(captureEvent)) return;
    onCancel();
  };

  const onKeyDown = (keyEvent: KeyboardEvent) => {
    if (!isEscapeKey(keyEvent)) return;
    if (dragging) {
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
    }
    onCancel();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') onCancel();
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('blur', onCancel);
  window.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('visibilitychange', onVisibilityChange);
  element.addEventListener('lostpointercapture', onLostPointerCapture);

  return onCancel;
};

export const startZoneDragGesture = (
  drag: ZoneDragSource,
  isOutside: (point: ZonePoint) => boolean,
  initialPointerId: number | null = null,
): ZoneDragGesture => {
  let active = false;
  let trackedPointerId = initialPointerId;
  let capturedPointerId: number | null = null;
  let ended = false;
  const captureHost = document.documentElement;

  const release = () => {
    releasePointer(captureHost, capturedPointerId);
    capturedPointerId = null;
  };

  const deactivate = () => {
    if (initialPointerId === null) release();
    if (!active) return;
    cancelZoneDrag();
    active = false;
  };

  const stop = () => {
    if (ended) return;
    ended = true;
    if (initialPointerId !== null) useZoneDragStore.setState({ railShield: false });
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    captureHost.removeEventListener('lostpointercapture', onLostPointerCapture);
    release();
  };

  const cancel = () => {
    if (ended) return;
    stop();
    if (active) {
      cancelZoneDrag();
      active = false;
    }
  };

  const follow = (event: PointerEvent) => {
    if (trackedPointerId === null) trackedPointerId = event.pointerId;
    const point = { x: event.clientX, y: event.clientY };
    if (isOutside(point)) {
      if (!active) {
        active = beginZoneDrag(drag, cancel);
        if (active && capturedPointerId === null && event.pointerType !== 'touch' && capturePointer(captureHost, event.pointerId)) {
          capturedPointerId = event.pointerId;
        }
      }
      if (active) updateZoneDrag(point);
    } else if (active) {
      deactivate();
    }
  };

  const onMove = (event: PointerEvent) => {
    if (trackedPointerId !== null && event.pointerId !== trackedPointerId) return;
    if (!isPrimaryButtonHeld(event)) {
      cancel();
      return;
    }
    follow(event);
  };

  const onUp = (event: PointerEvent) => {
    if (trackedPointerId !== null && event.pointerId !== trackedPointerId) return;
    follow(event);
  };

  const onPointerCancel = (event: PointerEvent) => {
    if (trackedPointerId !== null && event.pointerId !== trackedPointerId) return;
    cancel();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (isEscapeKey(event)) cancel();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') cancel();
  };

  const onLostPointerCapture = (event: PointerEvent) => {
    if (event.pointerId !== capturedPointerId) return;
    capturedPointerId = null;
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onPointerCancel);
  window.addEventListener('blur', cancel);
  window.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('visibilitychange', onVisibilityChange);
  captureHost.addEventListener('lostpointercapture', onLostPointerCapture);
  if (initialPointerId !== null) {
    useZoneDragStore.setState({ railShield: true });
    if (capturePointer(captureHost, initialPointerId)) capturedPointerId = initialPointerId;
  }

  return {
    finish: (directory) => {
      if (ended) return false;
      stop();
      if (!active) return false;
      active = false;
      finishZoneDrag(directory);
      return true;
    },
    cancel,
  };
};
