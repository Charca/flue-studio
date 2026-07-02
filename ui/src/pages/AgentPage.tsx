import { useEffect, useState } from 'react';
import { useOutletContext, useParams } from 'react-router';
import { api, type SessionDto } from '../lib/api.ts';
import type { ShellContext } from '../components/Shell.tsx';
import SessionList from '../components/chat/SessionList.tsx';
import ChatView from '../components/chat/ChatView.tsx';

export default function AgentPage() {
  const { agentName = '', sessionId } = useParams();
  const { agents } = useOutletContext<ShellContext>();
  const [session, setSession] = useState<SessionDto | null>(null);

  useEffect(() => {
    let ignore = false;
    setSession(null);
    if (sessionId) {
      api.sessions(agentName).then((all) => {
        if (!ignore) setSession(all.find((s) => s.id === sessionId) ?? null);
      });
    }
    return () => {
      ignore = true;
    };
  }, [agentName, sessionId]);

  const agent = agents.find((a) => a.name === agentName);

  return (
    <div className="flex h-full">
      <SessionList agentName={agentName} activeId={sessionId} />
      {agent && agent.exposed === false && (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted-foreground">
          <p>
            Agent "{agentName}" has no <code>route</code> export, so flue dev does not expose it over HTTP.
            <br />
            Add <code>export const route</code> to <code>agents/{agentName}.ts</code> to chat with it here.
          </p>
        </div>
      )}
      {agent?.exposed !== false && sessionId && (
        <ChatView key={sessionId} agentName={agentName} sessionId={sessionId} sessionTitle={session?.title ?? null} />
      )}
      {agent?.exposed !== false && !sessionId && (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Select a session or create a new one.
        </div>
      )}
    </div>
  );
}
