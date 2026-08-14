#!/usr/bin/env node

// Handle --help early before importing SDK to avoid server initialization
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`
YApi MCP Server

使用方式：
  node dist/index.js [OPTIONS]

选项：
  --stdio                     使用标准输入/输出（MCP 默认）
  --yapi-base-url=<URL>       YApi 实例 URL（优先级第 1）
  --yapi-token=<TOKEN>        YApi 认证令牌
  --yapi-timeout=<MS>         请求超时时间（毫秒，默认 30000）
  --yapi-log-level=<LEVEL>    日志级别 (trace/debug/info/warn/error，默认 warn)
  --yapi-cache-ttl=<SEC>      缓存过期时间（秒，默认 0=不缓存）
  --debug                     打印配置来源信息
  --help, -h                  显示此帮助信息

配置优先级（从高到低）：
  1. 命令行参数 (--yapi-base-url=..., --yapi-token=...)
  2. 项目级 .yapienv 文件 (YAML 格式，当前目录)
  3. 全局 ~/.yapienv 文件 (YAML 格式，用户主目录)
  4. 环境变量 (YAPI_BASE_URL, YAPI_TOKEN)
  5. .env 文件 (备用)

示例 1：命令行配置
  node dist/index.js --stdio \\
    --yapi-base-url=https://yapi.example.com \\
    --yapi-token=projectId1:token1,projectId2:token2

示例 2：项目级配置文件（推荐）
  cp .yapienv.example .yapienv
  # 编辑 .yapienv（YAML 格式），填入配置
  node dist/index.js --stdio

示例 3：全局配置文件
  cp .yapienv.example ~/.yapienv
  # 编辑 ~/.yapienv（YAML 格式），填入配置
  # 所有项目都可以共享此配置
  node dist/index.js --stdio

示例 4：环境变量配置
  export YAPI_BASE_URL=https://yapi.example.com
  export YAPI_TOKEN=projectId1:token1,projectId2:token2
  node dist/index.js --stdio

调试配置来源：
  node dist/debug.js

Claude Code 集成：
  ~/.claude/settings.json:
    {
      "mcpServers": {
        "yapi": {
          "command": "node",
          "args": [
            "/path/to/dist/index.js",
            "--stdio",
            "--yapi-base-url=https://yapi.example.com",
            "--yapi-token=<YOUR_TOKEN>"
          ]
        }
      }
    }

获取 Token：
  1. 登录 YApi
  2. 右上角个人资料 → Settings
  3. Authentication 部分生成或复制 Token
    `);
  process.exit(0);
}

// Handle --debug by redirecting to debug.js
if (process.argv.includes("--debug")) {
  const { spawn } = await import("child_process");
  spawn("node", ["dist/debug.js"], { stdio: "inherit" }).on("exit", (code) => {
    process.exit(code || 0);
  });
  process.exit(0);
}

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { YApiClient } from "./client/yapi-client.js";
import { getConfig } from "./utils/config.js";
import { formatError, handleError } from "./utils/error-handler.js";
import { getLogger } from "./utils/logger.js";
import {
  interfaceExtendedToolSchemas,
  handleListProjects,
  handleSearchApis,
  handleInterfaceGet,
  handleInterfaceList,
  handleInterfaceListCat,
  handleInterfaceListMenu,
  handleProjectGet,
  handleInterfaceGetCatMenu,
} from "./tools/interfaces-extended.js";
import { utilToolSchemas, handlePing } from "./tools/utils.js";
import { urlParserToolSchemas, handleParseYApiUrl } from "./tools/url-parser.js";

const server = new Server({
  name: "yapi-mcp",
  version: "1.0.0",
});

// Declare that this server supports tools
(server as any)._capabilities = { tools: {} };

let client: YApiClient;

const convertZodToJsonSchema = (zodSchema: any) => {
  // Zod v3 toJSON() returns proper JSON Schema format
  // but we need to ensure it has required 'type' field at root
  let jsonSchema = zodSchema.toJSON ? zodSchema.toJSON() : zodSchema;
  // If it's already in the correct format with properties, return it
  if (jsonSchema.type === "object" && jsonSchema.properties) {
    return jsonSchema;
  }
  // Otherwise wrap it
  return {
    type: "object",
    ...jsonSchema,
  };
};

async function buildTools() {
  return [
    {
      name: urlParserToolSchemas.parse_yapi_url.name,
      description: urlParserToolSchemas.parse_yapi_url.description,
      inputSchema: convertZodToJsonSchema(urlParserToolSchemas.parse_yapi_url.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.list_projects.name,
      description: interfaceExtendedToolSchemas.list_projects.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.list_projects.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.search_apis.name,
      description: interfaceExtendedToolSchemas.search_apis.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.search_apis.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.project_get.name,
      description: interfaceExtendedToolSchemas.project_get.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.project_get.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.interface_get.name,
      description: interfaceExtendedToolSchemas.interface_get.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.interface_get.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.interface_get_cat_menu.name,
      description: interfaceExtendedToolSchemas.interface_get_cat_menu.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.interface_get_cat_menu.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.interface_list_cat.name,
      description: interfaceExtendedToolSchemas.interface_list_cat.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.interface_list_cat.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.interface_list.name,
      description: interfaceExtendedToolSchemas.interface_list.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.interface_list.inputSchema),
    },
    {
      name: interfaceExtendedToolSchemas.interface_list_menu.name,
      description: interfaceExtendedToolSchemas.interface_list_menu.description,
      inputSchema: convertZodToJsonSchema(interfaceExtendedToolSchemas.interface_list_menu.inputSchema),
    },
    {
      name: utilToolSchemas.ping.name,
      description: utilToolSchemas.ping.description,
      inputSchema: convertZodToJsonSchema(utilToolSchemas.ping.inputSchema),
    },
  ];
}

let tools: any = null;

server.setRequestHandler(ListToolsRequestSchema, async () => {
  if (!tools) {
    tools = await buildTools();
  }
  return { tools };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const { name, arguments: toolInput } = request.params;

    let result: string;

    switch (name) {
      case "yapi_list_projects":
        result = await handleListProjects(client);
        break;
      case "yapi_search_apis":
        result = await handleSearchApis(
          client,
          toolInput as Parameters<typeof handleSearchApis>[1]
        );
        break;
      case "yapi_project_get":
        result = await handleProjectGet(
          client,
          toolInput as Parameters<typeof handleProjectGet>[1]
        );
        break;
      case "yapi_interface_get":
        result = await handleInterfaceGet(
          client,
          toolInput as Parameters<typeof handleInterfaceGet>[1]
        );
        break;
      case "yapi_interface_get_cat_menu":
        result = await handleInterfaceGetCatMenu(
          client,
          toolInput as Parameters<typeof handleInterfaceGetCatMenu>[1]
        );
        break;
      case "yapi_interface_list_cat":
        result = await handleInterfaceListCat(
          client,
          toolInput as Parameters<typeof handleInterfaceListCat>[1]
        );
        break;
      case "yapi_interface_list":
        result = await handleInterfaceList(
          client,
          toolInput as Parameters<typeof handleInterfaceList>[1]
        );
        break;
      case "yapi_interface_list_menu":
        result = await handleInterfaceListMenu(
          client,
          toolInput as Parameters<typeof handleInterfaceListMenu>[1]
        );
        break;
      case "yapi_ping":
        result = await handlePing(client);
        break;
      case "yapi_parse_url":
        result = await handleParseYApiUrl(
          client,
          toolInput as Parameters<typeof handleParseYApiUrl>[1]
        );
        break;
      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [{ type: "text" as const, text: result }],
    };
  } catch (error) {
    const yapiError = handleError(error);
    return {
      content: [{ type: "text" as const, text: formatError(yapiError) }],
      isError: true,
    };
  }
});

async function main() {
  try {
    const config = getConfig();
    const logger = getLogger(config.logLevel as any);

    logger.info("Starting YApi MCP server", {
      baseUrl: config.baseUrl,
      timeout: config.timeout,
      logLevel: config.logLevel,
    });

    client = new YApiClient(config);
    logger.debug("YApiClient initialized");

    await client.ping();
    logger.info("YApi server ping successful");

    const transport = new StdioServerTransport();
    await server.connect(transport);

    logger.info("✓ YApi MCP server started successfully", {
      logDir: logger.getLogDir(),
      logFile: logger.getCurrentLogFile(),
    });
    console.error("✓ YApi MCP server started successfully");
  } catch (error) {
    const logger = getLogger();
    logger.error("Failed to start MCP server", {
      error: error instanceof Error ? error.message : String(error),
    });
    console.error("✗ Failed to start MCP server:", error);
    process.exit(1);
  }
}

main();

