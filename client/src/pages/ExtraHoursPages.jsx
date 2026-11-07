import '../features/extra-hours/extra-hours.css';
import { ExtraHoursList } from '../features/extra-hours/ExtraHoursList.jsx';
import { ExtraHoursDetails } from '../features/extra-hours/ExtraHoursDetails.jsx';
import { ExtraHoursCreate } from '../features/extra-hours/ExtraHoursCreate.jsx';

export function ExtraHoursListPage({ role }) { return <ExtraHoursList role={role} />; }
export function ExtraHoursDetailsPage({ role }) { return <ExtraHoursDetails role={role} />; }
export function ExtraHoursCreatePage() { return <ExtraHoursCreate />; }
