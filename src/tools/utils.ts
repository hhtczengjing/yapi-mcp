import { YApiClient } from "../client/yapi-client.js";
import { z } from "zod";

export const utilToolSchemas = {
  ping: {
    name: "yapi_ping",
    description: "Test connectivity to YApi server and verify authentication is working",
    inputSchema: z.object({}),
  },
};

export async function handlePing(client: YApiClient): Promise<string> {
  const result = await client.ping();
  return `✓ YApi server is accessible: ${result.msg}`;
}
