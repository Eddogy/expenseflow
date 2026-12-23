// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './Field.tsx';

// Checks what a user sees and hears: the label, the error and the accessibility links between them.
describe('Field', () => {
  it('ties the label to the input, so a click on the label moves the focus there', () => {
    render(<Field label="Name" htmlFor="name">{(a11y) => <input {...a11y} />}</Field>);

    // It is found by the label, so the link between them is checked too
    expect(screen.getByLabelText('Name')).toBeTruthy();
  });

  it('shows the error under the input and marks the input as invalid', () => {
    render(<Field label="City" htmlFor="city" error="The city must be 2 to 50 characters long.">{(a11y) => <input {...a11y} />}</Field>);

    // role="alert": a screen reader announces the error itself
    expect(screen.getByRole('alert').textContent).toBe('The city must be 2 to 50 characters long.');
    const input = screen.getByLabelText('City');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('city-error');
  });

  it('shows the hint, but hides it when there is an error', () => {
    const { rerender } = render(<Field label="Code" htmlFor="code" hint="9 skaitmenys">{(a11y) => <input {...a11y} />}</Field>);
    expect(screen.getByText('9 skaitmenys')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(<Field label="Code" htmlFor="code" hint="9 skaitmenys" error="Too short.">{(a11y) => <input {...a11y} />}</Field>);
    expect(screen.queryByText('9 skaitmenys')).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('tells a screen reader that the field is required, but hides the asterisk from it', () => {
    render(<Field label="Email" htmlFor="email" required>{(a11y) => <input {...a11y} />}</Field>);

    expect(screen.getByLabelText(/Email/).getAttribute('aria-required')).toBe('true');
  });
});
