import { useEffect } from 'react';
import type { UserSummary } from '../api/types';
import { roleLabel } from '../constants/roles';

interface Props {
  user: UserSummary;
  isDeleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function DeleteUserModal({ user, isDeleting, error, onCancel, onConfirm }: Props) {
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isDeleting) onCancel();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isDeleting, onCancel]);

  return (
    <div className="confirm-backdrop" onClick={() => !isDeleting && onCancel()}>
      <div
        className="confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-user-title"
        aria-describedby="delete-user-warning"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-icon" aria-hidden="true">!</div>
        <h3 id="delete-user-title">Delete user?</h3>
        <div className="confirm-subject">
          <strong>{user.name}</strong>
          <span>{user.email}</span>
          {user.role && <span>{roleLabel(user.role)}</span>}
        </div>
        <p id="delete-user-warning" className="confirm-warning">
          This permanently removes the account and cannot be undone.
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="confirm-actions">
          <button className="btn" onClick={onCancel} disabled={isDeleting} autoFocus>
            Cancel
          </button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={isDeleting}>
            {isDeleting ? 'Deleting…' : 'Delete user'}
          </button>
        </div>
      </div>
    </div>
  );
}
