type Tab = 'patients' | 'add-patient' | 'import-csv' | 'users' | 'profile';

interface Props {
  active: Tab;
  onChange: (tab: Tab) => void;
  role?: string;
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'patients', label: 'Patients' },
  { id: 'add-patient', label: 'Add Patient' },
  { id: 'import-csv', label: 'Import CSV' },
  { id: 'users', label: 'Users' },
  { id: 'profile', label: 'Profile' },
];

const HIDDEN_FOR_SUPPORT: Tab[] = ['add-patient', 'import-csv'];
const HIDDEN_FOR_ADMIN: Tab[] = ['patients', 'add-patient', 'import-csv'];

function isHidden(tab: Tab, role?: string): boolean {
  if (role === 'admin') return HIDDEN_FOR_ADMIN.includes(tab);
  if (tab === 'users') return true;
  return role === 'Support Engineer' && HIDDEN_FOR_SUPPORT.includes(tab);
}

export default function TabNav({ active, onChange, role }: Props) {
  const visibleTabs = TABS.filter((tab) => !isHidden(tab.id, role));

  return (
    <nav className="tab-nav">
      {visibleTabs.map((tab) => (
        <button
          key={tab.id}
          className={`tab${active === tab.id ? ' tab-active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

export type { Tab };
