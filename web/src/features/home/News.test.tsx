// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { News } from './News.tsx';

describe('News', () => {
  it('says who did what, quotes the words and leads to the expense', () => {
    const item = { expenseId: 70, title: 'Ridvo OÜ', amount: 14.8, byName: 'Eglė Petrauskienė', at: '2026-12-21T09:00:00Z' };
    render(
      <MemoryRouter>
        <News items={[{ ...item, kind: 'Question', words: 'Where did you go?' }, { ...item, expenseId: 55, kind: 'Paid', words: null }]} />
      </MemoryRouter>,
    );

    const [question, paid] = screen.getAllByRole('link');
    expect(question?.textContent).toContain('Eglė Petrauskienė asks');
    expect(question?.textContent).toContain('Ridvo OÜ: "Where did you go?"');
    expect(question?.getAttribute('href')).toBe('/expenses/70');
    expect(paid?.textContent).toContain('Eglė Petrauskienė paid');
  });
});
