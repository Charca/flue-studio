import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router';
import { api, type RunDto } from '../lib/api.ts';
import type { ShellContext } from '../components/Shell.tsx';
import RunForm from '../components/workflows/RunForm.tsx';
import RunList from '../components/workflows/RunList.tsx';
import RunView from '../components/workflows/RunView.tsx';

export default function WorkflowPage() {
  const { workflowName = '', runId } = useParams();
  const { workflows } = useOutletContext<ShellContext>();
  const [runs, setRuns] = useState<RunDto[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    api.runs(workflowName)
      .then((r) => {
        if (!ignore) setRuns(r);
      })
      .catch(() => {
        if (!ignore) setRuns([]);
      });
    return () => {
      ignore = true;
    };
  }, [workflowName, runId]);

  const workflow = workflows.find((w) => w.name === workflowName);
  if (!workflow) return null;

  const onRun = async (input: unknown) => {
    const run = await api.invokeWorkflow(workflowName, input);
    navigate(`/workflows/${workflowName}/runs/${run.runId}`);
  };

  return (
    <div className="flex h-full">
      <div className="w-72 shrink-0 space-y-4 overflow-y-auto border-r p-3">
        <div>
          <h2 className="mb-2 text-sm font-medium">{workflowName}</h2>
          {workflow.exposed === false ? (
            <p className="text-sm text-muted-foreground">
              This workflow has no <code>route</code> export, so flue dev does not expose it over HTTP. Add{' '}
              <code>export const route</code> to run it from studio.
            </p>
          ) : (
            <RunForm workflow={workflow} onRun={onRun} />
          )}
        </div>
        <RunList workflowName={workflowName} runs={runs} activeRunId={runId} />
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        {runId ? (
          <RunView key={runId} runId={runId} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Run the workflow or select a previous run.
          </div>
        )}
        {runId && workflow.runsExposed === false && (
          <p className="mt-2 text-xs text-muted-foreground">
            Note: this workflow has no <code>runs</code> export, so run events may not be readable over HTTP.
          </p>
        )}
      </div>
    </div>
  );
}
