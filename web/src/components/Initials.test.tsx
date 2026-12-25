// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Initials } from './Initials.tsx';

it.each([
  ['Žydrūnas Šimkus', 'ŽŠ'],
  ['Eglė Marija Petrauskienė', 'EP'],
  ['admin@example.com', 'A'],
  ['', ''],
])('%s is %s', (name, letters) => {
  expect(render(<Initials name={name} />).container.textContent).toBe(letters);
});
