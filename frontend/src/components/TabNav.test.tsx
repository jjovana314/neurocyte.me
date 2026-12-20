import { render, screen } from '@testing-library/react';
import TabNav from './TabNav';

function tabsFor(role: string) {
  render(<TabNav active="profile" onChange={() => {}} role={role} />);
  return screen.getAllByRole('button').map((tab) => tab.textContent);
}

describe('TabNav', () => {
  it.each([
    ['admin', ['Users', 'Profile']],
    ['Doctor', ['Patients', 'Add Patient', 'Import CSV', 'Profile']],
    ['Support Engineer', ['Patients', 'Profile']],
  ])('shows the right tabs for %s', (role, expected) => {
    expect(tabsFor(role)).toEqual(expected);
  });
});
