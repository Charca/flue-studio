import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronRight, FileIcon, Wrench } from 'lucide-react';
import type { FlueConversationPart } from '@flue/react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible.tsx';

// The brief specifies `UIMessagePart` from `@flue/react`, but the installed
// @flue/react@1.0.0-beta.9 / @flue/sdk@1.0.0-beta.3 pairing exports the
// (structurally identical) discriminated union as `FlueConversationPart`
// instead. Same shape (text/reasoning/dynamic-tool/file), different name.
export default function MessagePartView({ part }: { part: FlueConversationPart }) {
  switch (part.type) {
    case 'text':
      return (
        <div className="prose prose-sm dark:prose-invert max-w-none [&_pre]:overflow-x-auto">
          <Markdown remarkPlugins={[remarkGfm]}>{part.text}</Markdown>
        </div>
      );
    case 'reasoning':
      return (
        <Collapsible className="my-1">
          <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ChevronRight className="size-3 transition-transform group-data-[state=open]:rotate-90" />
            {part.state === 'streaming' ? 'Thinking…' : 'Thought process'}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-1 whitespace-pre-wrap border-l-2 pl-3 text-xs text-muted-foreground">{part.text}</div>
          </CollapsibleContent>
        </Collapsible>
      );
    case 'dynamic-tool':
      return (
        <Collapsible className="my-1 rounded-md border bg-muted/30">
          <CollapsibleTrigger className="flex w-full items-center gap-2 p-2 text-xs font-medium">
            <Wrench className="size-3.5" />
            {part.toolName}
            <span className="ml-auto text-muted-foreground">
              {part.state === 'input-available' ? 'running…' : part.state === 'output-error' ? 'error' : 'done'}
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 p-2 pt-0 text-xs">
            <ToolJson label="Input" value={part.input} />
            {part.state === 'output-available' && <ToolJson label="Output" value={part.output} />}
            {part.state === 'output-error' && <div className="text-destructive">{part.errorText}</div>}
          </CollapsibleContent>
        </Collapsible>
      );
    case 'file':
      return (
        <a
          href={part.url}
          target="_blank"
          rel="noreferrer"
          className="my-1 inline-flex items-center gap-2 rounded-md border px-2 py-1 text-xs hover:bg-accent"
        >
          <FileIcon className="size-3.5" /> {part.mediaType}
        </a>
      );
    default:
      return null;
  }
}

function ToolJson({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <div className="mb-0.5 font-medium text-muted-foreground">{label}</div>
      <pre className="overflow-x-auto rounded bg-muted p-2">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}
