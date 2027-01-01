import { Navigate, useParams } from 'react-router';

/** The quick add opens over the page it was called from; its own address opens it over the dashboard. */
export default function NewTransaction() {
  return <Navigate to={`/budgets/${useParams().budgetId}?add=1`} replace />;
}
