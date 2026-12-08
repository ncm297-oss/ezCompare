import preact from '@preact/preset-vite';
import { defineConfig } from 'wxt';

// See PLAN.md sections 3, 4 and 8.
export default defineConfig({
  // Explicit imports everywhere; no auto-imported globals.
  imports: false,
  vite: () => ({
    plugins: [preact()],
  }),
  manifest: {
    name: 'ezCompare',
    description:
      'Compare prices and delivery times for the product you are viewing across reputable US stores.',
    // Host permissions for the store allowlist and api.ebay.com are added in phase 2 and 3.
    permissions: ['storage'],
  },
});
