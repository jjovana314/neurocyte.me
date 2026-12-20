import client from './client';
import type { UserSummary } from './types';

export async function getUsers(): Promise<UserSummary[]> {
  const { data } = await client.get<UserSummary[]>('/user');
  return data;
}

export async function deleteUser(id: number): Promise<void> {
  await client.delete(`/user/${id}`);
}

export async function sendUserPasswordReset(id: number): Promise<void> {
  await client.post(`/user/${id}/password-reset`);
}
