import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.tsx';
import { Textarea } from '../ui/textarea.tsx';
import { buildInput, schemaToFields } from '../../lib/schema-form.ts';
import type { WorkflowDto } from '../../lib/api.ts';

export default function RunForm({ workflow, onRun }: { workflow: WorkflowDto; onRun: (input: unknown) => Promise<void> }) {
  const fields = useMemo(() => schemaToFields(workflow.inputSchema), [workflow.inputSchema]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [json, setJson] = useState('{}');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (input: unknown) => {
    setError(null);
    setBusy(true);
    try {
      await onRun(input);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'run failed');
    } finally {
      setBusy(false);
    }
  };

  const runJson = () => {
    try {
      run(JSON.parse(json));
    } catch {
      setError('Input is not valid JSON');
    }
  };

  const missingRequired = fields?.some((f) => f.required && f.type !== 'boolean' && !values[f.key]) ?? false;

  return (
    <div className="space-y-3">
      <Tabs defaultValue={fields ? 'form' : 'json'}>
        {fields && (
          <TabsList>
            <TabsTrigger value="form">Form</TabsTrigger>
            <TabsTrigger value="json">JSON</TabsTrigger>
          </TabsList>
        )}
        {fields && (
          <TabsContent value="form" className="space-y-3">
            {fields.map((f) => (
              <label key={f.key} className="block text-sm">
                <span className="mb-1 block font-medium">
                  {f.key}
                  {f.required && <span className="text-destructive"> *</span>}
                  <span className="ml-1 text-xs text-muted-foreground">({f.type})</span>
                </span>
                {f.type === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={values[f.key] === true}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked }))}
                  />
                ) : (
                  <Input
                    type={f.type === 'number' ? 'number' : 'text'}
                    value={(values[f.key] as string) ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
              </label>
            ))}
            <Button disabled={busy || missingRequired} onClick={() => run(buildInput(fields, values))}>
              <Play className="size-4" /> Run
            </Button>
          </TabsContent>
        )}
        <TabsContent value="json" className="space-y-3">
          <Textarea value={json} onChange={(e) => setJson(e.target.value)} rows={6} className="font-mono text-xs" />
          <Button disabled={busy} onClick={runJson}>
            <Play className="size-4" /> Run
          </Button>
        </TabsContent>
      </Tabs>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
