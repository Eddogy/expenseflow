// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveChanges } from './useLiveChanges.ts';

/** jsdom has no EventSource; this one says what the test tells it to. */
class FakeSource extends EventTarget {
  static readonly CLOSED = 2;
  static opened: FakeSource[] = [];
  readyState = 1;
  constructor() {
    super();
    FakeSource.opened.push(this);
  }
  close() {
    this.readyState = FakeSource.CLOSED;
  }
  say(what: string) {
    this.dispatchEvent(new Event(what));
  }
}

const last = () => FakeSource.opened[FakeSource.opened.length - 1]!;
const hide = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
  document.dispatchEvent(new Event('visibilitychange'));
};

function start() {
  const client = new QueryClient();
  const asked = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = renderHook(() => useLiveChanges(), { wrapper });
  return { ...hook, keys: () => asked.mock.calls.map(([f]) => f?.queryKey?.[0]) };
}

describe('useLiveChanges', () => {
  beforeEach(() => {
    FakeSource.opened = [];
    vi.stubGlobal('EventSource', FakeSource);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('loads the lists again after a change, but never the expense that is open', () => {
    const { keys } = start();
    last().say('ready');
    expect(keys()).toEqual([]); // the page has just loaded everything

    last().say('changed');

    expect(keys()).toEqual(['dashboard', 'approvals', 'expenses', 'payments']);
    expect(keys()).not.toContain('expense');
  });

  it('a hidden tab gives its connection back, and a shown one catches up', () => {
    const { keys } = start();
    last().say('ready');

    hide(true);
    expect(last().readyState).toBe(FakeSource.CLOSED);

    hide(false);
    expect(FakeSource.opened).toHaveLength(2);
    last().say('ready');
    expect(keys()).toContain('approvals');
  });

  it('tries again later when the server refuses, and stops with the page', () => {
    const { unmount } = start();
    last().close();
    last().say('error');
    expect(FakeSource.opened).toHaveLength(1);

    vi.advanceTimersByTime(30_000);
    expect(FakeSource.opened).toHaveLength(2);

    unmount();
    expect(last().readyState).toBe(FakeSource.CLOSED);
  });
});
