import { YApiClient } from "../client/yapi-client.js";
import { z } from "zod";

export const urlParserToolSchemas = {
  parse_yapi_url: {
    name: "yapi_parse_url",
    description: `【推荐首选】粘贴浏览器 URL 直接查询接口、分类、项目。支持格式：
▸ 接口详情：/project/{id}/interface/api/{interfaceId} → 返回接口完整定义
▸ 分类接口：/project/{id}/interface/api/cat_{categoryId} → 返回分类下所有接口
▸ 项目详情：/project/{id} → 返回项目信息
▸ 分类菜单：/project/{id}/?interface/getCatMenu → 返回项目所有分类
示例：http://yapi.example.com/project/266/interface/api/67206`,
    inputSchema: z.object({
      url: z.string().describe("The complete YApi URL to parse and fetch data from"),
    }),
  },
};

interface ParsedUrl {
  type: "interface_detail" | "category_interfaces" | "project_detail" | "category_menu";
  projectId: number;
  interfaceId?: number;
  categoryId?: number;
}

function parseYApiUrl(url: string): ParsedUrl | null {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;

    // Pattern 1: /project/{projectId}/interface/api/{interfaceId}
    // Matches: /project/266/interface/api/67206
    const interfaceMatch = pathname.match(/\/project\/(\d+)\/interface\/api\/(\d+)(?:\?|$|\/)/);
    if (interfaceMatch) {
      return {
        type: "interface_detail",
        projectId: parseInt(interfaceMatch[1], 10),
        interfaceId: parseInt(interfaceMatch[2], 10),
      };
    }

    // Pattern 2: /project/{projectId}/interface/api/cat_{categoryId}
    // Matches: /project/266/interface/api/cat_6823
    const categoryMatch = pathname.match(/\/project\/(\d+)\/interface\/api\/cat_(\d+)(?:\?|$|\/)/);
    if (categoryMatch) {
      return {
        type: "category_interfaces",
        projectId: parseInt(categoryMatch[1], 10),
        categoryId: parseInt(categoryMatch[2], 10),
      };
    }

    // Pattern 3: /project/{projectId}/?interface/getCatMenu
    // Matches: /project/266/?interface/getCatMenu or /project/266/interface/getCatMenu
    const catMenuMatch = pathname.match(/\/project\/(\d+)\/?.*getCatMenu/);
    if (catMenuMatch) {
      return {
        type: "category_menu",
        projectId: parseInt(catMenuMatch[1], 10),
      };
    }

    // Pattern 4: /project/{projectId}
    // Matches: /project/266 or /project/266/
    const projectMatch = pathname.match(/\/project\/(\d+)\/?$/);
    if (projectMatch) {
      return {
        type: "project_detail",
        projectId: parseInt(projectMatch[1], 10),
      };
    }

    return null;
  } catch (error) {
    return null;
  }
}

export async function handleParseYApiUrl(
  client: YApiClient,
  input: { url: string }
): Promise<string> {
  const parsed = parseYApiUrl(input.url);

  if (!parsed) {
    return `# Error: Invalid YApi URL

The URL format is not recognized. Supported formats:
- Interface details: \`http://host/project/{projectId}/interface/api/{interfaceId}\`
  Example: \`http://yapi.example.com/project/266/interface/api/67206\`

- Category interfaces: \`http://host/project/{projectId}/interface/api/cat_{categoryId}\`
  Example: \`http://yapi.example.com/project/266/interface/api/cat_6823\`

- Project details: \`http://host/project/{projectId}\`
  Example: \`http://yapi.example.com/project/266\`

- Category menu: \`http://host/project/{projectId}/interface/getCatMenu\`
  Example: \`http://yapi.example.com/project/266/interface/getCatMenu\`

**Provided URL:** \`${input.url}\``;
  }

  try {
    switch (parsed.type) {
      case "interface_detail": {
        if (!parsed.interfaceId) throw new Error("Missing interface ID");
        const iface = await client.interfaceGet(parsed.interfaceId, parsed.projectId);
        const lines = [
          `# Interface Details (ID: ${iface._id})`,
          "",
          `## ${iface.title}`,
          `- **Method:** \`${iface.method.toUpperCase()}\``,
          `- **Path:** \`${iface.path}\``,
          `- **Status:** ${iface.status}`,
          `- **Project ID:** ${iface.project_id}`,
          `- **Category ID:** ${iface.catid}`,
          "",
        ];

        if (iface.desc) {
          lines.push(`**Description:**`);
          lines.push(iface.desc);
          lines.push("");
        }

        return lines.join("\n");
      }

      case "category_interfaces": {
        if (!parsed.categoryId) throw new Error("Missing category ID");
        const result = await client.interfaceListCat(
          parsed.projectId,
          1,
          20,
          parsed.categoryId
        );

        const lines = [
          `# Interfaces in Category ${parsed.categoryId} (Project ${parsed.projectId})`,
          "",
          `Page 1 | Total: ${result.total} | Count: ${result.count}`,
          "",
        ];

        if (result.list.length === 0) {
          lines.push("No interfaces found.");
        } else {
          for (const iface of result.list) {
            lines.push(`## ${iface.title}`);
            lines.push(`- **Method:** \`${iface.method}\``);
            lines.push(`- **Path:** \`${iface.path}\``);
            lines.push(`- **ID:** ${iface._id}`);
            lines.push(`- **Category ID:** ${iface.catid}`);
            lines.push(`- **Status:** ${iface.status}`);
            if (iface.desc) lines.push(`- **Description:** ${iface.desc}`);
            lines.push("");
          }
        }

        return lines.join("\n");
      }

      case "category_menu": {
        const result = await client.interfaceGetCatMenu(parsed.projectId);
        const lines = [
          `# Category Menu (Project ${parsed.projectId})`,
          "",
          "```json",
          JSON.stringify(result, null, 2),
          "```",
        ];

        return lines.join("\n");
      }

      case "project_detail": {
        const project = await client.projectGet(parsed.projectId);
        const lines = [
          `# Project: ${project.name}`,
          "",
          `- **ID:** ${project._id}`,
          `- **Base Path:** ${project.basePath || "N/A"}`,
          `- **Description:** ${project.desc || "N/A"}`,
          "",
        ];

        return lines.join("\n");
      }

      default:
        throw new Error(`Unknown URL type: ${parsed.type}`);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return `# Error: Failed to fetch data

**Error:** ${errorMessage}

**Parsed URL:**
- Type: ${parsed.type}
- Project ID: ${parsed.projectId}
${parsed.interfaceId ? `- Interface ID: ${parsed.interfaceId}` : ""}
${parsed.categoryId ? `- Category ID: ${parsed.categoryId}` : ""}`;
  }
}
