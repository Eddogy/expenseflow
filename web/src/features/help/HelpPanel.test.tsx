// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Role } from '../../api/types.ts';
import { HelpPanel } from './HelpPanel.tsx';
import { questions, questionsFor } from './questions.ts';

function show(roles: Role[], path: string) {
  const onClose = vi.fn<() => void>();
  render(
    <MemoryRouter initialEntries={[path]}>
      <HelpPanel roles={roles} onClose={onClose} />
    </MemoryRouter>,
  );
  return onClose;
}

const shown = () => [...document.querySelectorAll('summary')].map((s) => s.textContent);

describe('HelpPanel', () => {
  it('starts with the questions about the open page, those of the own role first', () => {
    show(['Employee', 'Manager'], '/approvals');

    expect(shown()[0]).toBe('Ask or reject?');
    expect(screen.getByRole('heading', { name: 'About this page' })).toBeTruthy();
  });

  it('finds a question by the beginning of a word, also in the answer', async () => {
    show(['Employee'], '/');

    await userEvent.type(screen.getByRole('searchbox'), 'screenshots');

    expect(shown()).toEqual(['What if I have lost the receipt?']);
  });

  it('says what to do when there is no such question', async () => {
    show(['Employee'], '/');

    await userEvent.type(screen.getByRole('searchbox'), 'bicycle');

    expect(shown()).toEqual([]);
    expect(screen.getByText(/ask your administrator/)).toBeTruthy();
  });

  it('closes when a link leads to another page', async () => {
    const onClose = show(['Employee'], '/');

    await userEvent.click(screen.getByText('When will I get my money back?'));
    await userEvent.click(screen.getByRole('link', { name: 'My expenses' }));

    expect(onClose).toHaveBeenCalled();
  });
});

describe('questionsFor', () => {
  it('does not offer the work of others to an employee', () => {
    const { here, others } = questionsFor(['Employee'], '/expenses/new');

    expect([...here, ...others].some((q) => q.roles)).toBe(false);
    expect(here.length).toBeGreaterThan(3);
  });

  it('has no question twice', () => {
    expect(new Set(questions.map((q) => q.ask)).size).toBe(questions.length);
  });
});
