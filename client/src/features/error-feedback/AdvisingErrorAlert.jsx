import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { advisingErrorMessage } from './AdvisorErrorMessages.js';

export function AdvisingErrorAlert({ error, message, title = 'Action needed', children }) {
  if (!error && !message) return null;
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{advisingErrorMessage(error, message)}</AlertDescription>
      {children}
    </Alert>
  );
}
