const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  'Support Engineer': 'Support engineer',
};

export function roleLabel(name: string): string {
  return ROLE_LABELS[name] ?? name;
}
