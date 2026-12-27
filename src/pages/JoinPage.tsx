import { DashboardPage } from './DashboardPage';

interface JoinPageProps {
  onNavigate: (path: string) => void;
}

export function JoinPage({ onNavigate }: JoinPageProps) {
  return <DashboardPage initialMode="register" onNavigate={onNavigate} />;
}
