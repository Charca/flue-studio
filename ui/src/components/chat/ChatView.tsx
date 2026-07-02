import { useFlueAgent } from '@flue/react';
import { Bot } from 'lucide-react';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '../ui/message-scroller.tsx';
import { Message, MessageAvatar, MessageContent, MessageHeader } from '../ui/message.tsx';
import { Avatar, AvatarFallback } from '../ui/avatar.tsx';
import { Marker, MarkerContent, MarkerIcon } from '../ui/marker.tsx';
import { Spinner } from '../ui/spinner.tsx';
import { api } from '../../lib/api.ts';
import Composer from './Composer.tsx';
import MessagePartView from './MessagePartView.tsx';

export default function ChatView({
  agentName,
  sessionId,
  sessionTitle,
}: {
  agentName: string;
  sessionId: string;
  sessionTitle: string | null;
}) {
  // The brief's `{ name, id, history: 'all' }` option shape doesn't exist on
  // this installed @flue/react version (UseFlueAgentOptions is
  // `{ name, id?, live?, client? }`); history replay + `historyReady` are
  // automatic once an `id` is supplied, so `history: 'all'` is simply dropped.
  const agent = useFlueAgent({ name: agentName, id: sessionId });
  const busy = agent.status === 'submitted' || agent.status === 'streaming' || agent.status === 'connecting';

  const send = async (text: string) => {
    if (sessionTitle === null && agent.messages.length === 0) {
      api.renameSession(sessionId, text.slice(0, 60)).catch(() => undefined);
    }
    await agent.sendMessage(text);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <MessageScrollerProvider autoScroll>
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent role="log" className="mx-auto max-w-3xl space-y-4 p-4">
              {!agent.historyReady && agent.messages.length === 0 && (
                <p className="text-center text-sm text-muted-foreground">Loading history…</p>
              )}
              {agent.historyReady && agent.messages.length === 0 && (
                <p className="text-center text-sm text-muted-foreground">
                  No messages yet — say hello. If this session had messages before, flue's local state may have been
                  cleared; the transcript lives in flue dev, not in studio.
                </p>
              )}
              {agent.messages.map((message) => (
                <MessageScrollerItem key={message.id} messageId={message.id} scrollAnchor={message.role === 'user'}>
                  <Message align={message.role === 'user' ? 'end' : 'start'}>
                    {message.role === 'assistant' && (
                      <MessageAvatar>
                        <Avatar className="size-7">
                          <AvatarFallback>
                            <Bot className="size-4" />
                          </AvatarFallback>
                        </Avatar>
                      </MessageAvatar>
                    )}
                    <MessageContent>
                      {message.role === 'assistant' && <MessageHeader>{agentName}</MessageHeader>}
                      {message.parts.map((part, i) => (
                        <MessagePartView key={i} part={part} role={message.role} />
                      ))}
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>
              ))}
              {agent.status === 'submitted' && (
                <Marker role="status">
                  <MarkerIcon>
                    <Spinner className="size-3.5" />
                  </MarkerIcon>
                  <MarkerContent className="shimmer">Waiting for {agentName}…</MarkerContent>
                </Marker>
              )}
              {agent.error && (
                <Marker role="status">
                  <MarkerContent className="text-destructive">{agent.error.message}</MarkerContent>
                </Marker>
              )}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      <Composer disabled={busy} onSend={send} />
    </div>
  );
}
