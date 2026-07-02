import { useState } from 'react';
import { SendHorizonal } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { Textarea } from '../ui/textarea.tsx';

export default function Composer({ disabled, onSend }: { disabled: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('');

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    setText('');
    onSend(trimmed);
  };

  return (
    <div className="flex items-end gap-2 border-t p-3">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Message the agent… (Enter to send, Shift+Enter for newline)"
        rows={2}
        className="min-h-0 resize-none"
      />
      <Button onClick={submit} disabled={disabled || text.trim().length === 0} aria-label="Send">
        <SendHorizonal className="size-4" />
      </Button>
    </div>
  );
}
