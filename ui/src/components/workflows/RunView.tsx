import { useFlueWorkflow } from '@flue/react';
import { Badge } from '../ui/badge.tsx';

const STATUS_STYLE: Record<string, string> = {
  running: 'bg-blue-500/15 text-blue-600',
  completed: 'bg-green-500/15 text-green-600',
  errored: 'bg-red-500/15 text-red-600',
};

export default function RunView({ runId }: { runId: string }) {
  const run = useFlueWorkflow({ runId });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm">{runId}</span>
        <Badge className={STATUS_STYLE[run.status] ?? ''} variant="secondary">
          {run.status}
        </Badge>
      </div>

      {run.result !== undefined && run.result !== null && (
        <section>
          <h3 className="mb-1 text-sm font-medium">Result</h3>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(run.result, null, 2)}</pre>
        </section>
      )}
      {run.error != null && (
        <section>
          <h3 className="mb-1 text-sm font-medium text-destructive">Error</h3>
          <pre className="overflow-x-auto rounded-md bg-destructive/10 p-3 text-xs text-destructive">
            {JSON.stringify(run.error, null, 2)}
          </pre>
        </section>
      )}

      <section>
        <h3 className="mb-1 text-sm font-medium">Events</h3>
        <div className="max-h-96 space-y-1 overflow-y-auto rounded-md border p-2">
          {run.events.map((event, i) => (
            <div key={i} className="flex gap-2 text-xs">
              <span className="shrink-0 text-muted-foreground">{new Date(event.timestamp).toLocaleTimeString()}</span>
              <span className="shrink-0 font-mono font-medium">{event.type}</span>
              <span className="truncate text-muted-foreground">{eventSummary(event)}</span>
            </div>
          ))}
          {run.events.length === 0 && <p className="text-xs text-muted-foreground">Waiting for events…</p>}
        </div>
      </section>
    </div>
  );
}

function eventSummary(event: Record<string, unknown> & { type: string }): string {
  switch (event.type) {
    case 'log':
      return `[${String(event.level)}] ${String(event.message)}`;
    case 'text_delta':
      return String(event.text);
    case 'tool_start':
    case 'tool':
      return String(event.toolName);
    case 'run_end':
      return event.isError ? 'failed' : 'completed';
    default:
      return '';
  }
}
