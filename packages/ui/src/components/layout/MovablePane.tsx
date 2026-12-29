import React from 'react';
import { createPortal } from 'react-dom';
import { betweenPaints } from '@/lib/timing/betweenPaints';
import type { ContextZone } from '@/lib/workspace/zones';
import { useZoneHostsStore } from './zoneHosts';

type HostParent = HTMLElement & { moveBefore?: (node: Node, child: Node | null) => void };

export type PaneHost = ContextZone | 'sidebar';

const refreshMovedFrameSize = (node: HTMLElement): (() => void) | undefined => {
  const frame = node.querySelector('iframe');
  if (!frame) return;
  let cancelRefresh = betweenPaints(() => {
    const width = frame.offsetWidth;
    if (width <= 1) return;
    const previous = frame.style.maxWidth;
    const temporary = `${width - 1}px`;
    frame.style.maxWidth = temporary;
    const restore = () => {
      if (frame.style.maxWidth === temporary) frame.style.maxWidth = previous;
    };
    const cancelRestore = betweenPaints(restore);
    cancelRefresh = () => {
      cancelRestore();
      restore();
    };
  });
  return () => cancelRefresh();
};

export const MovablePane: React.FC<{ zone: PaneHost; children: React.ReactNode }> = ({ zone, children }) => {
  const [node] = React.useState(() => {
    const element = document.createElement('div');
    element.style.display = 'contents';
    return element;
  });
  const host = useZoneHostsStore((state) => zone === 'sidebar' ? state.sidebarBody : state.body[zone]);

  React.useLayoutEffect(() => {
    const hosts = useZoneHostsStore.getState();
    const parent: HostParent | null = host ?? (zone === 'sidebar' ? hosts.sidebarBody : hosts.body[zone]);
    if (!parent) {
      node.remove();
      return;
    }
    if (node.parentElement === parent) return;
    const focused = document.activeElement;
    const sidebarMove = zone === 'sidebar' || node.parentElement === hosts.sidebarBody;
    let refresh: (() => void) | undefined;
    if (parent.moveBefore && parent.isConnected && node.isConnected) {
      parent.moveBefore(node, null);
      if (sidebarMove) refresh = refreshMovedFrameSize(node);
    } else {
      parent.append(node);
    }
    if (focused instanceof HTMLElement && node.contains(focused) && document.activeElement !== focused) {
      focused.focus({ preventScroll: true });
    }
    return refresh;
  }, [host, node, zone]);

  React.useLayoutEffect(() => () => node.remove(), [node]);

  return createPortal(children, node);
};
