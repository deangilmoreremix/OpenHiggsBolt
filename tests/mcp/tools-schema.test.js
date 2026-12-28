// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { z } from '../../packages/studio-mcp-core/src/index.js';
import { customTools } from '../../mcp/tools.js';

// The tool inputs are sent to MCP clients as JSON Schema. Under zod 4 a one-argument z.record(...) or a .transform() makes that
// conversion throw ("Cannot read properties of undefined (reading '_zod')"), which breaks tool listing for every client.
describe('every tool input converts to JSON Schema', () => {
  for (const tool of customTools) {
    it(tool.name, () => {
      expect(() => z.toJSONSchema(z.object(tool.input || {}))).not.toThrow();
    });
  }
});
