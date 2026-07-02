import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronRight, FileIcon, Wrench } from 'lucide-react';
import type { FlueConversationPart } from '@flue/react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.tsx';
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '../ui/attachment.tsx';
import { Bubble, BubbleContent } from '../ui/bubble.tsx';

// The installed @flue/react@1.0.0-beta.9 exports the parts union as
// `FlueConversationPart` (text/reasoning/dynamic-tool/file).
export default function MessagePartView({
  part,
  role,
}: {
  part: FlueConversationPart;
  role: 'user' | 'assistant' | 'system';
}) {
  switch (part.type) {
    case 'text':
      if (role === 'user') {
        return (
          <Bubble variant="default" align="end">
            <BubbleContent>
              <span className="whitespace-pre-wrap">{part.text}</span>
            </BubbleContent>
          </Bubble>
        );
      }
      return (
        <Bubble variant="ghost">
          <BubbleContent>
            <div className="prose prose-sm dark:prose-invert max-w-none [&_pre]:overflow-x-auto">
              <Markdown remarkPlugins={[remarkGfm]}>{part.text}</Markdown>
            </div>
          </BubbleContent>
        </Bubble>
      );
    case 'reasoning':
      return (
        <Collapsible className="my-1 px-3">
          <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ChevronRight className="size-3 transition-transform group-data-[state=open]:rotate-90" />
            {part.state === 'streaming' ? <span className="shimmer">Thinking…</span> : 'Thought process'}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-1 whitespace-pre-wrap border-l-2 pl-3 text-xs text-muted-foreground">{part.text}</div>
          </CollapsibleContent>
        </Collapsible>
      );
    case 'dynamic-tool':
      return (
        <Collapsible className="my-1 w-fit min-w-64 max-w-full rounded-xl border bg-muted/30">
          <CollapsibleTrigger className="flex w-full items-center gap-2 p-2 text-xs font-medium">
            <Wrench className="size-3.5" />
            {part.toolName}
            <span className="ml-auto pl-4 text-muted-foreground">
              {part.state === 'input-available' ? (
                <span className="shimmer">running…</span>
              ) : part.state === 'output-error' ? (
                'error'
              ) : (
                'done'
              )}
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 p-2 pt-0 text-xs">
            <ToolJson label="Input" value={part.input} />
            {part.state === 'output-available' && <ToolJson label="Output" value={part.output} />}
            {part.state === 'output-error' && <div className="text-destructive">{part.errorText}</div>}
          </CollapsibleContent>
        </Collapsible>
      );
    case 'file': {
      const attachment = (
        <Attachment size="sm">
          <AttachmentMedia variant="icon">
            <FileIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>{part.filename ?? part.mediaType}</AttachmentTitle>
            <AttachmentDescription>
              {part.mediaType}
              {typeof part.size === 'number' ? ` · ${formatBytes(part.size)}` : ''}
            </AttachmentDescription>
          </AttachmentContent>
        </Attachment>
      );
      return part.url ? (
        <a href={part.url} target="_blank" rel="noreferrer" className="my-1 block w-fit">
          {attachment}
        </a>
      ) : (
        <div className="my-1 w-fit">{attachment}</div>
      );
    }
    default:
      return null;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ToolJson({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="mb-0.5 font-medium text-muted-foreground">{label}</div>
      <pre className="overflow-x-auto rounded bg-muted p-2">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}
