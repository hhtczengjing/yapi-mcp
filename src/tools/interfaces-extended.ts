import { YApiClient } from "../client/yapi-client.js";
import { formatInterface } from "../utils/formatter.js";
import { z } from "zod";

const PROJECT_ID_FIELD = "_project_id";
const PROJECT_NAME_FIELD = "_project_name";

export const interfaceExtendedToolSchemas = {
  list_projects: {
    name: "yapi_list_projects",
    description: `【初始化】列出所有已配置的 YApi 项目详细信息。
使用场景：(1) 第一次使用时了解可用项目；(2) 需要获取项目 ID；(3) 验证项目是否可访问。
返回：所有项目的 ID、名称、基础路径等信息。
示例：要在某个项目中查询接口，先用此工具获取项目 ID。`,
    inputSchema: z.object({}),
  },
  search_apis: {
    name: "yapi_search_apis",
    description: `【推荐】当不知道接口 ID 时使用。支持三种搜索方式：
(1) 按接口路径：path_keyword="/user/profile" → 找到对应接口
(2) 按接口名称：name_keyword="获取列表" 或 name_keyword="userList" → 按名称搜索
(3) 按标签：tag_keyword="用户管理,权限" → 按分类标签搜索
支持跨项目搜索（不传 project_id）或指定项目内搜索。
返回：按匹配质量排序的接口列表（精确匹配 > 路径前缀匹配 > 部分匹配）。
下一步：获得接口 ID 后用 yapi_interface_get 获取完整定义。`,
    inputSchema: z.object({
      project_id: z.number().optional().describe("The YApi project ID to search in (if omitted, searches across all configured projects)"),
      path_keyword: z.string().optional().describe("Search by API endpoint path (e.g., '/user/tags' or '/user/profile'). Supports comma-separated keywords. Results ranked by match quality: exact match > path prefix > partial match."),
      name_keyword: z.string().optional().describe("Search by interface name or description (e.g., '获取用户列表' or 'userList'). Supports comma-separated keywords for multiple searches."),
      tag_keyword: z.string().optional().describe("Search by tags/categories (e.g., '用户管理' or '权限管理'). Supports comma-separated tags to find interfaces across multiple categories."),
      limit: z.number().default(20).describe("Maximum number of results to return (1-100). Default 20."),
      page: z.number().default(1).describe("Page number for pagination (1-indexed). Default 1."),
    }),
  },
  interface_get: {
    name: "yapi_interface_get",
    description: `【最快】当已知接口 ID 时优先使用。直接获取单个接口的完整定义。
支持的输入格式：(1) 纯接口 ID：interface_id=67206；(2) 完整 URL：http://host/project/266/interface/api/67206 → 用 yapi_parse_url 先解析。
返回内容：接口标题、HTTP 方法、路径、请求/响应 schema、参数说明、示例、状态等。
多项目自动重试：不传 project_id 时自动尝试所有已配置的项目直到成功。
示例用法：从 search_apis 得到接口 ID 67206 → 用 interface_id=67206 获取完整定义。`,
    inputSchema: z.object({
      interface_id: z.number().describe("The YApi interface ID (e.g., 67206). This is a unique numeric identifier for the interface."),
      project_id: z.number().optional().describe("The YApi project ID (if omitted, tries all configured projects until success). Speeds up lookup if you know which project the interface belongs to."),
    }),
  },
  interface_list: {
    name: "yapi_interface_list",
    description: `【浏览】列出项目下所有接口，支持按分类过滤和分页。
使用场景：(1) 浏览整个项目的所有接口；(2) 按分类浏览接口（需提供 catid）；(3) 快速查看接口列表而不需要搜索。
参数组合：
  - 仅 project_id：列出项目所有接口
  - project_id + catid：列出该分类下的接口
  - 都不传：列出所有项目的所有接口（需谨慎，可能很大）
返回内容：接口的基本信息（ID、名称、路径、方法等）。
下一步：获得接口 ID 后用 yapi_interface_get 获取完整定义。`,
    inputSchema: z.object({
      project_id: z.number().optional().describe("The YApi project ID (if omitted, lists interfaces from all configured projects)"),
      catid: z.number().optional().describe("Filter by category ID. If provided with project_id, lists only interfaces in this category."),
      page: z.number().default(1).describe("Page number for pagination (1-indexed). Default 1."),
      limit: z.number().default(20).describe("Items per page (1-100). Default 20."),
    }),
  },
  interface_list_cat: {
    name: "yapi_interface_list_cat",
    description: `【分类浏览】列出指定分类下的接口，支持分页。
与 interface_list 的区别：interface_list_cat 强制要求 project_id 和 catid（更严格）；interface_list 中这些参数可选。
使用场景：(1) 已知项目 ID 和分类 ID，要获取该分类的接口列表；(2) 结构化查询特定分类的接口。
返回内容：该分类下所有接口的列表（ID、名称、路径、方法等）。
示例：project_id=266, catid=6823 → 获取项目 266 中分类 6823 的所有接口。`,
    inputSchema: z.object({
      project_id: z.number().describe("The YApi project ID (required)"),
      catid: z.number().describe("The YApi category ID (required). The category must exist in the specified project."),
      page: z.number().default(1).describe("Page number for pagination (1-indexed). Default 1."),
      limit: z.number().default(20).describe("Items per page (1-100). Default 20."),
    }),
  },
  interface_list_menu: {
    name: "yapi_interface_list_menu",
    description: `【了解分类体系】获取项目的完整分类树结构和菜单。
使用场景：(1) 了解项目的分类体系；(2) 获取所有分类 ID 和名称；(3) 找出特定分类的 catid；(4) 作为浏览接口前的索引。
返回内容：项目的完整分类树（JSON 格式），包含所有分类 ID、名称、层级关系等。
下一步：从返回结果中选择分类 ID → 用 interface_list_cat 或 interface_list 查看该分类的接口。`,
    inputSchema: z.object({
      project_id: z.number().describe("The YApi project ID (required). Returns the category menu/tree structure for this project."),
    }),
  },
  project_get: {
    name: "yapi_project_get",
    description: `【项目元数据】获取项目的详细信息和配置。
返回内容：项目名称、项目 ID、基础路径（basePath）、项目描述、接口总数、创建时间等。
使用场景：(1) 了解项目的基本信息；(2) 获取项目的 basePath（用于构建完整 API 地址）；(3) 验证项目配置。
示例：project_id=266 → 返回项目 266 的名称为"用户管理系统"，basePath="/api/v1"。`,
    inputSchema: z.object({
      project_id: z.number().describe("The YApi project ID (required). Returns metadata for this project."),
    }),
  },
  interface_get_cat_menu: {
    name: "yapi_interface_get_cat_menu",
    description: `【分类菜单】获取项目的分类菜单和完整分类列表。
与 interface_list_menu 的区别：功能相同，名称略有不同（遗留命名）。
返回内容：项目所有分类的 ID、名称、父级分类、层级结构等（JSON 格式）。
使用场景：(1) 快速获取所有分类及其 ID；(2) 了解分类的层级关系；(3) 为按分类查询做准备。
示例：project_id=266 → 返回该项目的所有分类树，包含每个分类的 catid 和名称。`,
    inputSchema: z.object({
      project_id: z.number().describe("The YApi project ID (required). Returns the category menu for this project."),
    }),
  },
};

export async function handleListProjects(
  client: YApiClient
): Promise<string> {
  const projectIds = client.getConfiguredProjectIds();

  if (projectIds.length === 0) {
    return `# Configured Projects

No projects configured. Please set up project IDs and tokens in your .yapienv file:

\`\`\`yaml
yapiBaseUrl: http://yapi.example.com
yapiToken:
  - projectId1:token1
  - projectId2:token2
\`\`\`
`;
  }

  const lines = [
    `# Configured Projects`,
    "",
    `**Total:** ${projectIds.length} project(s)`,
    "",
  ];

  const projects: Array<{ id: number; name?: string; error?: string }> = [];

  // Fetch all project details in parallel
  const promises = projectIds.map(async (pid) => {
    try {
      const project = await client.getProject(pid);
      return { id: pid, name: project.name };
    } catch (error) {
      return {
        id: pid,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  const results = await Promise.all(promises);
  projects.push(...results);

  // Sort by ID
  projects.sort((a, b) => a.id - b.id);

  // Display results
  for (const project of projects) {
    if (project.error) {
      lines.push(`## Project ${project.id}`);
      lines.push(`- **Status:** ❌ Error`);
      lines.push(`- **Error:** ${project.error}`);
    } else {
      lines.push(`## ${project.name || `Project ${project.id}`}`);
      lines.push(`- **ID:** ${project.id}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export async function handleSearchApis(
  client: YApiClient,
  input: {
    project_id?: number;
    name_keyword?: string;
    path_keyword?: string;
    tag_keyword?: string;
    limit?: number;
    page?: number;
  }
): Promise<string> {
  const limit = input.limit || 20;
  const page = input.page || 1;

  const splitKeywords = (keyword: string | undefined): string[] => {
    if (!keyword) return [];
    return keyword.split(",").map((k) => k.trim()).filter(Boolean);
  };

  const nameKeywords = splitKeywords(input.name_keyword);
  const pathKeywords = splitKeywords(input.path_keyword);
  const tagKeywords = splitKeywords(input.tag_keyword);

  let projectIds: number[] = [];
  if (input.project_id) {
    projectIds = [input.project_id];
  } else {
    projectIds = client.getConfiguredProjectIds();
  }

  if (projectIds.length === 0) {
    return `# Search Results

**Error:** No projects configured for search.

Please configure projects in your .yapienv file:
\`\`\`yaml
yapiBaseUrl: http://yapi.example.com
yapiToken:
  - projectId1:token1
  - projectId2:token2
\`\`\`
`;
  }

  const results: Array<any & { [PROJECT_ID_FIELD]: number; [PROJECT_NAME_FIELD]: string }> =
    [];
  const interfacePromises = projectIds.map(async (pid) => {
    try {
      const listResult = await client.interfaceList(pid, undefined, page, 100);
      const list = listResult.list || [];

      list.forEach((item) => {
        results.push({
          ...item,
          [PROJECT_ID_FIELD]: pid,
          [PROJECT_NAME_FIELD]: `Project ${pid}`,
        });
      });
    } catch (error) {
      // Silently skip projects that fail to list
    }
  });
  await Promise.all(interfacePromises);

  // Filter results based on all criteria
  const filtered = results.filter((item) => {
    // Check path keywords
    if (pathKeywords.length > 0) {
      const itemPath = String(item.path || "").toLowerCase();
      const matches = pathKeywords.some((pk) => {
        const pkLower = pk.toLowerCase();
        return (
          itemPath === pkLower ||
          itemPath.startsWith(pkLower + "/") ||
          itemPath.includes(pkLower)
        );
      });
      if (!matches) return false;
    }

    // Check name keywords
    if (nameKeywords.length > 0) {
      const matches = nameKeywords.some(
        (nk) =>
          String(item.title || "").toLowerCase().includes(nk.toLowerCase()) ||
          String(item.desc || "").toLowerCase().includes(nk.toLowerCase())
      );
      if (!matches) return false;
    }

    // Check tag keywords
    if (tagKeywords.length > 0 && item.tag) {
      const itemTags = Array.isArray(item.tag) ? item.tag : [item.tag];
      const matches = tagKeywords.some((tk) =>
        itemTags.some((t: any) =>
          String(t).toLowerCase().includes(tk.toLowerCase())
        )
      );
      if (!matches) return false;
    }

    return true;
  });

  // Sort by match quality if path keywords provided
  const sorted =
    pathKeywords.length > 0
      ? filtered.sort((a, b) => {
          const aPath = String(a.path || "").toLowerCase();
          const bPath = String(b.path || "").toLowerCase();
          const keyword = pathKeywords[0].toLowerCase();

          const aScore = aPath === keyword ? 3 : aPath.startsWith(keyword + "/") ? 2 : 1;
          const bScore = bPath === keyword ? 3 : bPath.startsWith(keyword + "/") ? 2 : 1;

          return bScore - aScore;
        })
      : filtered;

  // Deduplicate by ID
  const seen = new Set<string>();
  const deduped: typeof sorted = [];
  for (const item of sorted) {
    const id = String(item._id || "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    deduped.push(item);
  }

  const lines = [
    `# Search Results`,
    "",
    `**Search Scope:**`,
    `- Projects: ${projectIds.length} project(s)`,
  ];

  if (input.project_id) {
    lines.push(`- Specific project: ${input.project_id}`);
  }

  lines.push("");
  lines.push(`**Search Criteria:**`);
  if (pathKeywords.length > 0) {
    lines.push(`- 🔍 Path (PRIMARY): "${input.path_keyword}"`);
  }
  if (input.name_keyword) lines.push(`- Name/Description: "${input.name_keyword}"`);
  if (input.tag_keyword) lines.push(`- Tags: "${input.tag_keyword}"`);
  if (
    !input.name_keyword &&
    !input.path_keyword &&
    !input.tag_keyword
  ) {
    lines.push("- (no filters - showing all interfaces)");
  }

  lines.push("");
  lines.push(`**Results:** ${deduped.length} interface(s) found`);
  lines.push("");

  if (deduped.length === 0) {
    lines.push("No interfaces match your search criteria.");
  } else {
    const sliced = deduped.slice(0, limit);
    for (const iface of sliced) {
      lines.push(`## ${iface.title}`);
      lines.push(`- **Project:** ${iface[PROJECT_NAME_FIELD]}`);
      lines.push(`- **Method:** \`${iface.method}\``);
      lines.push(`- **Path:** \`${iface.path}\``);
      lines.push(`- **ID:** ${iface._id}`);
      lines.push(`- **Status:** ${iface.status}`);
      if (iface.desc) lines.push(`- **Description:** ${iface.desc}`);
      if (iface.tag && Array.isArray(iface.tag) && iface.tag.length > 0) {
        lines.push(`- **Tags:** ${iface.tag.join(", ")}`);
      }
      lines.push("");
    }

    if (deduped.length > limit) {
      lines.push(
        `... and ${deduped.length - limit} more results. Increase \`limit\` to see more.`
      );
    }
  }

  return lines.join("\n");
}

export async function handleInterfaceGet(
  client: YApiClient,
  input: { interface_id: number; project_id?: number }
): Promise<string> {
  const iface = await client.interfaceGet(input.interface_id, input.project_id);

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

  // Request Details
  lines.push(`## Request`);
  if (iface.req_body_type) {
    lines.push(`- **Body Type:** ${iface.req_body_type}`);
  }

  if (iface.req_headers && iface.req_headers.length > 0) {
    lines.push(`### Headers`);
    for (const header of iface.req_headers) {
      lines.push(`- **${header.name}** ${header.required === "1" ? "(required)" : "(optional)"}: ${header.desc || ""}`);
    }
  }

  if (iface.req_query && iface.req_query.length > 0) {
    lines.push(`### Query Parameters`);
    for (const param of iface.req_query) {
      lines.push(`- **${param.name}** ${param.required === "1" ? "(required)" : "(optional)"}: ${param.desc || ""}`);
      if (param.value) {
        lines.push(`  - Default: \`${param.value}\``);
      }
    }
  }

  if (iface.req_body_form && iface.req_body_form.length > 0) {
    lines.push(`### Form Fields`);
    for (const field of iface.req_body_form) {
      lines.push(`- **${field.name}** (${field.type}) ${field.required === "1" ? "(required)" : "(optional)"}: ${field.desc || ""}`);
      if (field.value) {
        lines.push(`  - Example: \`${field.value}\``);
      }
    }
  }

  if (iface.req_body_other) {
    lines.push(`### Request Body (JSON Schema)`);
    try {
      const schema = JSON.parse(iface.req_body_other);
      lines.push("```json");
      lines.push(JSON.stringify(schema, null, 2));
      lines.push("```");
    } catch {
      lines.push("```");
      lines.push(iface.req_body_other);
      lines.push("```");
    }
  }

  lines.push("");

  // Response Details
  lines.push(`## Response`);
  if (iface.res_body_type) {
    lines.push(`- **Body Type:** ${iface.res_body_type}`);
  }

  if (iface.res_body) {
    lines.push(`### Response Body`);
    try {
      const schema = JSON.parse(iface.res_body);
      lines.push("```json");
      lines.push(JSON.stringify(schema, null, 2));
      lines.push("```");
    } catch {
      lines.push("```");
      lines.push(iface.res_body);
      lines.push("```");
    }
  }

  return lines.join("\n");
}

export async function handleInterfaceList(
  client: YApiClient,
  input: { project_id?: number; catid?: number; page: number; limit: number }
): Promise<string> {
  const result = await client.interfaceList(
    input.project_id,
    input.catid,
    input.page,
    input.limit
  );

  const lines = [
    `# Interface List`,
    "",
    input.project_id && `Project ID: ${input.project_id}`,
    input.catid && `Category ID: ${input.catid}`,
    `Page ${input.page} | Total: ${result.total} | Count: ${result.count}`,
    "",
  ].filter(Boolean);

  if (result.list.length === 0) {
    lines.push("No interfaces found.");
  } else {
    for (const iface of result.list) {
      lines.push(`## ${iface.title}`);
      lines.push(`- **Method:** \`${iface.method}\``);
      lines.push(`- **Path:** \`${iface.path}\``);
      lines.push(`- **ID:** ${iface._id}`);
      lines.push(`- **Status:** ${iface.status}`);
      if (iface.desc) lines.push(`- **Description:** ${iface.desc}`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

export async function handleInterfaceListCat(
  client: YApiClient,
  input: { project_id: number; catid: number; page: number; limit: number }
): Promise<string> {
  const result = await client.interfaceListCat(
    input.project_id,
    input.page,
    input.limit,
    input.catid
  );

  const lines = [
    `# Interfaces in Category ${input.catid} (Project ${input.project_id})`,
    "",
    `Page ${input.page} | Total: ${result.total} | Count: ${result.count}`,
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

export async function handleInterfaceListMenu(
  client: YApiClient,
  input: { project_id: number }
): Promise<string> {
  const result = await client.interfaceListMenu(input.project_id);

  const lines = [
    `# Interface Menu (Project ${input.project_id})`,
    "",
    "```json",
    JSON.stringify(result, null, 2),
    "```",
  ];

  return lines.join("\n");
}

export async function handleProjectGet(
  client: YApiClient,
  input: { project_id: number }
): Promise<string> {
  const project = await client.projectGet(input.project_id);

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

export async function handleInterfaceGetCatMenu(
  client: YApiClient,
  input: { project_id: number }
): Promise<string> {
  const result = await client.interfaceGetCatMenu(input.project_id);

  const lines = [
    `# Category Menu (Project ${input.project_id})`,
    "",
    "```json",
    JSON.stringify(result, null, 2),
    "```",
  ];

  return lines.join("\n");
}
