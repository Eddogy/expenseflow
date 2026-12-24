// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { showToast } from '../lib/toast.ts';
import { ToastHost } from './Toast.tsx';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// jsdom draws no animations, exactly like a computer where they are switched off
test('a message leaves by itself, also where animations are switched off', () => {
  render(<ToastHost />, { wrapper: MemoryRouter });
  act(() => showToast('Expense #66 approved.'));
  expect(screen.getByRole('status').textContent).toContain('Expense #66 approved.');

  act(() => vi.advanceTimersByTime(5000));
  act(() => vi.advanceTimersByTime(200));
  expect(screen.queryByRole('status')).toBeNull();
});
