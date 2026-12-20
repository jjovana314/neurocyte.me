import { useState } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteUser, getUsers, sendUserPasswordReset } from '../api/users';
import type { UserSummary } from '../api/types';
import { roleLabel } from '../constants/roles';
import DeleteUserModal from './DeleteUserModal';

interface Props {
  currentUserId?: number;
}

function errorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err) && typeof err.response?.data?.message === 'string') {
    return err.response.data.message;
  }
  return fallback;
}

export default function UserList({ currentUserId }: Props) {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const [userToDelete, setUserToDelete] = useState<UserSummary | null>(null);

  const { data: users = [], isLoading, error } = useQuery({
    queryKey: ['users'],
    queryFn: getUsers,
  });

  const deleteMutation = useMutation({
    mutationFn: (user: UserSummary) => deleteUser(user.id),
    onSuccess: (_, user) => {
      setNotice({ text: `Deleted ${user.email}.`, isError: false });
      setUserToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const resetMutation = useMutation({
    mutationFn: (user: UserSummary) => sendUserPasswordReset(user.id),
    onSuccess: (_, user) =>
      setNotice({ text: `Password reset email sent to ${user.email}.`, isError: false }),
    onError: (err) =>
      setNotice({ text: errorMessage(err, 'Could not send the reset email'), isError: true }),
  });

  function handleDelete(user: UserSummary) {
    setNotice(null);
    deleteMutation.reset(); // drop the error left over from an earlier attempt
    setUserToDelete(user);
  }

  function handleReset(user: UserSummary) {
    setNotice(null);
    resetMutation.mutate(user);
  }

  if (isLoading) return <p className="status-msg">Loading users…</p>;
  if (error) return <p className="status-msg error">Failed to load users.</p>;

  return (
    <div>
      {notice && (
        <p className={notice.isError ? 'status-msg error' : 'status-msg'}>{notice.text}</p>
      )}
      <table>
        <thead>
          <tr>
            <th style={{ width: 64 }}>ID</th>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.id}>
              <td className="muted">#{user.id}</td>
              <td>{user.name}</td>
              <td>{user.email}</td>
              <td>{user.role ? roleLabel(user.role) : <span className="muted">—</span>}</td>
              <td className="actions-cell">
                <button
                  className="btn btn-sm"
                  disabled={resetMutation.isPending}
                  onClick={() => handleReset(user)}
                >
                  Send password reset
                </button>
                {user.id !== currentUserId && (
                  <button
                    className="btn btn-sm btn-danger"
                    disabled={deleteMutation.isPending}
                    onClick={() => handleDelete(user)}
                  >
                    Delete
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {userToDelete && (
        <DeleteUserModal
          user={userToDelete}
          isDeleting={deleteMutation.isPending}
          error={deleteMutation.error ? errorMessage(deleteMutation.error, 'Delete failed') : null}
          onCancel={() => setUserToDelete(null)}
          onConfirm={() => deleteMutation.mutate(userToDelete)}
        />
      )}
    </div>
  );
}
