import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithQueryClient } from '../test/renderWithQueryClient';
import UserList from './UserList';
import { deleteUser, getUsers } from '../api/users';

vi.mock('../api/users', () => ({
  getUsers: vi.fn(),
  deleteUser: vi.fn(),
  sendUserPasswordReset: vi.fn(),
}));

async function openDialog() {
  vi.mocked(getUsers).mockResolvedValue([
    { id: 2, email: 'ada@x.io', name: 'Ada King', role: 'Doctor' },
  ]);
  renderWithQueryClient(<UserList currentUserId={1} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  return screen.getByRole('alertdialog');
}

describe('UserList delete dialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('does not delete when cancelled', async () => {
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('deletes the user when confirmed and closes', async () => {
    vi.mocked(deleteUser).mockResolvedValue();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete user' }));

    expect(await screen.findByText('Deleted ada@x.io.')).toBeInTheDocument();
    expect(deleteUser).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('stays open and shows the error when deleting fails', async () => {
    vi.mocked(deleteUser).mockRejectedValue(new Error('nope'));
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete user' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Delete failed');
  });
});
