import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { buttonVariants } from '../../components/ui/button-variants.js';
import { usePendingWorkReturn } from './usePendingWorkReturn.js';

export default function PendingWorkBackLink({ fallback = null }) {
  const returnTo = usePendingWorkReturn();
  return returnTo ? <Link to={returnTo} className={`${buttonVariants({ variant: 'outline', size: 'sm' })} coordinator-pending-back`}>
    <ArrowLeft size={15} aria-hidden="true" />{returnTo.startsWith("/coordinator/home") ? "Back to Home" : "Back to student workflows"}
  </Link> : fallback;
}
