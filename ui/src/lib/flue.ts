import { createFlueClient } from '@flue/sdk';

// baseUrl targets the studio server's same-origin proxy. The bound fetch is
// required: the SDK calls its fetch reference as a method, which would
// otherwise detach fetch from window and throw "Illegal invocation".
export const flueClient = createFlueClient({
  baseUrl: '/flue',
  fetch: (...args) => globalThis.fetch(...args),
});
