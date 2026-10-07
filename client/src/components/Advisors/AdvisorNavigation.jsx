import { NavLink, useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

export function AdvisorNavigation() {
  const navigate = useNavigate();
  const getLinkClassName = ({ isActive }) =>
    `rounded-md px-4 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-primary text-primary-foreground'
        : 'border border-border bg-background text-foreground hover:bg-accent'
    }`;

  const handleLogout = async () => {
    try {
        await api.post('/auth/logout');
    } catch (error) {
        console.error('Logout failed:', error);
    } finally {
        navigate('/login');
    }
  };

  return (
    <nav className="mt-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-3">
        <NavLink
          to="/coordinator/advisors/add"
          className={getLinkClassName}
        >
          Add Advisor
        </NavLink>

        <NavLink
          to="/coordinator/advisors/remove"
          className={getLinkClassName}
        >
          Remove Advisor
        </NavLink>

        <NavLink
          to="/coordinator/advisors/assign"
          className={getLinkClassName}
        >
          Assign / Reassign Advisor
        </NavLink>
      </div>
      <Button variant="outline" size="sm" onClick={handleLogout}>
        Logout
      </Button>
    </nav>
  );
}
