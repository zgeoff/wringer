import { defineRig } from '@zgeoff/rig';

export default defineRig({
  lanes: {
    // Rig needs Linux or macOS, so `test:windows` starts `bun test` itself. The entry keeps the
    // lane out of the unit run, and sets the limit that the lint rules read.
    windows: { suffix: '.windows', limit: '15s' },
  },
});
