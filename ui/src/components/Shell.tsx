import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Bot, Workflow } from 'lucide-react';
import { api, type AgentDto, type ProjectDto, type WorkflowDto } from '../lib/api.ts';
import { cn } from '../lib/utils.ts';

export interface ShellContext {
  agents: AgentDto[];
  workflows: WorkflowDto[];
  project: ProjectDto | null;
}

export default function Shell() {
  const [agents, setAgents] = useState<AgentDto[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDto[]>([]);
  const [project, setProject] = useState<ProjectDto | null>(null);

  useEffect(() => {
    api.agents().then(setAgents).catch(() => setAgents([]));
    api.workflows().then(setWorkflows).catch(() => setWorkflows([]));
    const poll = () => api.project().then(setProject).catch(() => setProject(null));
    poll();
    const t = setInterval(poll, 5000);
    return () => clearInterval(t);
  }, []);

  const item = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent',
      isActive && 'bg-accent font-medium',
    );

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="flex w-56 shrink-0 flex-col border-r p-3">
        <div className="mb-4 px-2 font-semibold">
          flue studio
          {project && <div className="truncate text-xs font-normal text-muted-foreground">{project.name}</div>}
        </div>
        <div className="mb-1 px-2 text-xs font-medium uppercase text-muted-foreground">Agents</div>
        <nav className="mb-4 space-y-0.5">
          {agents.map((a) => (
            <NavLink key={a.name} to={`/agents/${a.name}`} className={item}>
              <Bot className="size-4" /> {a.name}
            </NavLink>
          ))}
        </nav>
        <div className="mb-1 px-2 text-xs font-medium uppercase text-muted-foreground">Workflows</div>
        <nav className="space-y-0.5">
          {workflows.map((w) => (
            <NavLink key={w.name} to={`/workflows/${w.name}`} className={item}>
              <Workflow className="size-4" /> {w.name}
            </NavLink>
          ))}
        </nav>
        {project && !project.healthy && (
          <div className="mt-auto rounded-md border border-destructive/50 bg-destructive/10 p-2 text-xs text-destructive">
            flue dev is not responding
          </div>
        )}
      </aside>
      <main className="min-w-0 flex-1 overflow-hidden">
        <Outlet context={{ agents, workflows, project } satisfies ShellContext} />
      </main>
    </div>
  );
}
