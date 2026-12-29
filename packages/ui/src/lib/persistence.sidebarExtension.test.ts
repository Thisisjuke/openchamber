import { afterAll, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { registerRuntimeAPIs } from '@/contexts/runtimeAPIRegistry';
import type { RuntimeAPIs, SettingsPayload } from '@/lib/api/types';
import { switchRuntimeEndpoint } from '@/lib/runtime-switch';
import { useUIStore } from '@/stores/useUIStore';
import { invalidateSettingsCache, syncDesktopSettings, updateDesktopSettings } from './persistence';

const dom = new Window({ url: 'http://localhost' });
const globals = {
  window: dom, document: dom.document, localStorage: dom.localStorage, CustomEvent: dom.CustomEvent, Event: dom.Event,
  fetch: async () => new Response(null, { status: 503 }),
};
const originals = new Map<string, PropertyDescriptor | undefined>();
for (const [name, value] of Object.entries(globals)) {
  originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
afterAll(() => {
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

const markers = { draftStartersCraftGoalAdded: true, draftStartersScheduleTaskAdded: true };
const connect = (host: string, load: () => Promise<SettingsPayload>) => {
  switchRuntimeEndpoint({ apiBaseUrl: `https://${host}.example`, runtimeKey: host });
  const settings: RuntimeAPIs['settings'] = {
    load: async () => ({ settings: await load(), source: 'web' }),
    save: async (changes) => ({ ...changes }),
  };
  registerRuntimeAPIs(Object.assign(Object.create(null), { settings }));
  invalidateSettingsCache();
};
const enabled = () => useUIStore.getState().sidebarExtensionSlotEnabled;

test('the sidebar extension slot keeps this server’s preference through partial and failed reads', async () => {
  connect('slot-enabled', async () => ({ ...markers, sidebarExtensionSlotEnabled: true }));
  await syncDesktopSettings();
  expect(enabled()).toBe(true);

  await updateDesktopSettings({ fontSize: 17 });
  expect(enabled()).toBe(true);

  connect('slot-enabled', async () => { throw new Error('offline'); });
  await syncDesktopSettings();
  expect(enabled()).toBe(true);

  connect('slot-enabled', async () => markers);
  await syncDesktopSettings();
  expect(enabled()).toBe(false);
});

test('switching servers drops the active preference and ignores a late reply from the previous server', async () => {
  connect('slot-first', async () => ({ ...markers, sidebarExtensionSlotEnabled: true }));
  await syncDesktopSettings();
  expect(enabled()).toBe(true);

  let releaseRead: ((settings: SettingsPayload) => void) | undefined;
  let signalStarted: (() => void) | undefined;
  const started = new Promise<void>((resolve) => { signalStarted = resolve; });
  connect('slot-first', () => new Promise<SettingsPayload>((resolve) => {
    releaseRead = resolve;
    signalStarted?.();
  }));
  const superseded = syncDesktopSettings();
  await started;

  connect('slot-second', async () => markers);
  expect(enabled()).toBe(false);
  await syncDesktopSettings();
  releaseRead?.({ ...markers, sidebarExtensionSlotEnabled: true });
  await superseded;
  expect(enabled()).toBe(false);
});
