import { NavLink } from 'react-router';
import type { RunDto } from '../../lib/api.ts';
import { cn } from '../../lib/utils.ts';

export default function RunList({ workflowName, runs, activeRunId }: { workflowName: string; runs: RunDto[]; activeRunId?: string }) {
  return (
    <div className="space-y-0.5">
      <div className="mb-1 text-xs font-medium uppercase text-muted-foreground">Previous runs</div>
      {runs.map((r) => (
        <NavLink
          key={r.runId}
          to={`/workflows/${workflowName}/runs/${r.runId}`}
          className={cn(
            'block truncate rounded-md px-2 py-1.5 text-sm hover:bg-accent',
            r.runId === activeRunId && 'bg-accent',
          )}
        >
          <span className="font-mono text-xs">{r.runId.slice(0, 12)}</span>
          <span className="block text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</span>
        </NavLink>
      ))}
      {runs.length === 0 && <p className="text-sm text-muted-foreground">No runs yet.</p>}
    </div>
  );
}
