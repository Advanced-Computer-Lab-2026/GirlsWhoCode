import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table.jsx';
import { money, displayStatus } from './presentation.js';

export function ExtraHoursItems({ courses, total }) {
  return <div className="eh-table-wrap">
    <Table aria-label="Itemized course charges"><TableHeader><TableRow>
      {['Course', 'Course credits', 'Requested hours', 'Category', 'Price / hour', 'Subtotal'].map(label => <TableHead key={label}>{label}</TableHead>)}
    </TableRow></TableHeader><TableBody>
      {courses.map(item => <TableRow key={item.courseId}>
        <TableCell data-label="Course"><span className="font-medium">{item.courseCode ?? 'Course unavailable'}</span><br />{item.name}</TableCell>
        <TableCell data-label="Course credits">{item.creditHours ?? '—'}</TableCell><TableCell data-label="Requested hours">{item.requestedHours}</TableCell>
        <TableCell data-label="Category">{displayStatus(item.courseCategory)}</TableCell><TableCell data-label="Price / hour">{money(item.pricePerHourPiasters)}</TableCell>
        <TableCell data-label="Subtotal">{money(item.amountPiasters)}</TableCell>
      </TableRow>)}
    </TableBody></Table>
    <p className="eh-total">Total: {money(total)}</p>
  </div>;
}
