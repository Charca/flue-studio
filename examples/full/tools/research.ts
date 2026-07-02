import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import { NOTES } from '../lib/notes.ts';

export const searchNotes = defineTool({
  name: 'search_notes',
  description: 'Search the local research notes for a keyword. Returns matching notes with title and body.',
  input: v.object({
    query: v.pipe(v.string(), v.minLength(2), v.description('Keyword to search for')),
  }),
  output: v.object({
    matches: v.array(v.object({ id: v.string(), title: v.string(), body: v.string() })),
  }),
  async run({ input }) {
    const q = input.query.toLowerCase();
    const matches = NOTES.filter(
      (note) => note.title.toLowerCase().includes(q) || note.body.toLowerCase().includes(q),
    );
    return { matches };
  },
});
