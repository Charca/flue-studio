import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { api, type SessionDto } from '../../lib/api.ts';
import { cn } from '../../lib/utils.ts';

export default function SessionList({ agentName, activeId }: { agentName: string; activeId?: string }) {
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const navigate = useNavigate();

  const refresh = () => api.sessions(agentName).then(setSessions).catch(() => setSessions([]));
  useEffect(() => {
    refresh();
  }, [agentName, activeId]);

  const createSession = async () => {
    const session = await api.createSession(agentName);
    navigate(`/agents/${agentName}/${session.id}`);
  };

  const rename = async (session: SessionDto) => {
    const title = window.prompt('Rename session', session.title ?? '');
    if (title === null || title.trim() === '') return;
    await api.renameSession(session.id, title.trim());
    refresh();
  };

  const remove = async (id: string) => {
    await api.deleteSession(id);
    if (id === activeId) navigate(`/agents/${agentName}`);
    else refresh();
  };

  return (
    <div className="flex h-full w-64 shrink-0 flex-col border-r">
      <div className="flex items-center justify-between border-b p-3">
        <span className="text-sm font-medium">{agentName}</span>
        <Button size="sm" variant="outline" onClick={createSession}>
          <Plus className="size-4" /> New
        </Button>
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {sessions.map((s) => (
          <div key={s.id} className="group relative">
            <NavLink
              to={`/agents/${agentName}/${s.id}`}
              className={({ isActive }) =>
                cn('block truncate rounded-md px-2 py-1.5 pr-8 text-sm hover:bg-accent', isActive && 'bg-accent')
              }
            >
              {s.title ?? 'New session'}
              <span className="block text-xs text-muted-foreground">{new Date(s.updatedAt).toLocaleString()}</span>
            </NavLink>
            <span className="absolute right-1.5 top-2 hidden gap-1 group-hover:flex">
              <button className="text-muted-foreground hover:text-foreground" onClick={() => rename(s)} aria-label="Rename session">
                <Pencil className="size-4" />
              </button>
              <button className="text-muted-foreground hover:text-destructive" onClick={() => remove(s.id)} aria-label="Delete session">
                <Trash2 className="size-4" />
              </button>
            </span>
          </div>
        ))}
        {sessions.length === 0 && <p className="p-2 text-sm text-muted-foreground">No sessions yet.</p>}
      </div>
    </div>
  );
}
