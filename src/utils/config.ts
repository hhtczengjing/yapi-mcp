import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import * as YAML from "yaml";
import os from "os";

export interface YApiConfig {
  baseUrl: string;
  token: string;
  timeout: number;
  logLevel?: string;
  cacheTtl?: number;
}

// 解析命令行参数
function parseCommandLineArgs(): Partial<YApiConfig> {
  const config: Partial<YApiConfig> = {};
  const args = process.argv.slice(2);

  for (const arg of args) {
    if (arg.startsWith("--yapi-base-url=")) {
      config.baseUrl = arg.replace("--yapi-base-url=", "");
    } else if (arg.startsWith("--yapi-token=")) {
      config.token = arg.replace("--yapi-token=", "");
    } else if (arg.startsWith("--yapi-timeout=")) {
      config.timeout = parseInt(arg.replace("--yapi-timeout=", ""));
    } else if (arg.startsWith("--yapi-log-level=")) {
      config.logLevel = arg.replace("--yapi-log-level=", "");
    } else if (arg.startsWith("--yapi-cache-ttl=")) {
      config.cacheTtl = parseInt(arg.replace("--yapi-cache-ttl=", ""));
    }
  }

  return config;
}

// 将 token 数组转换为字符串格式（projectId:token,projectId:token,...)
function tokenToString(token: any): string {
  if (Array.isArray(token)) {
    return token.join(",");
  }
  if (typeof token === "string") {
    return token;
  }
  throw new Error(
    "Invalid token format. Token must be a string or array of strings in format 'projectId:token'"
  );
}

// 从 YAML 文件加载配置
function loadYamlConfig(filePath: string): Partial<YApiConfig> {
  const config: Partial<YApiConfig> = {};

  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      const yaml = YAML.parse(content);

      if (yaml) {
        config.baseUrl = yaml.yapiBaseUrl || yaml.YAPI_BASE_URL;
        // 支持 token 为数组或字符串形式
        const rawToken = yaml.yapiToken || yaml.YAPI_TOKEN;
        config.token = tokenToString(rawToken);

        if (yaml.yapiTimeout || yaml.YAPI_TIMEOUT) {
          config.timeout = parseInt(yaml.yapiTimeout || yaml.YAPI_TIMEOUT);
        }
        config.logLevel = yaml.yapiLogLevel || yaml.YAPI_LOG_LEVEL;
        if (yaml.yapiCacheTtl || yaml.YAPI_CACHE_TTL) {
          config.cacheTtl = parseInt(yaml.yapiCacheTtl || yaml.YAPI_CACHE_TTL);
        }
      }
    }
  } catch (error) {
    console.error(`Warning: Failed to load YAML config from ${filePath}:`, error);
  }

  return config;
}

// 加载 .yapienv 文件
function loadEnvFiles(): void {
  const yapienvPath = path.join(process.cwd(), ".yapienv");
  if (fs.existsSync(yapienvPath)) {
    dotenv.config({ path: yapienvPath });
  }

  dotenv.config();
}

// 获取配置，支持多种方式（优先级从高到低）
export function getConfig(): YApiConfig {
  // 优先级：命令行参数 > 项目级.yapienv > 全局~/.yapienv > 环境变量 > 默认值

  // 1. 项目级配置（.yapienv - YAML 格式）
  const projectYamlPath = path.join(process.cwd(), ".yapienv");
  const projectYamlConfig = loadYamlConfig(projectYamlPath);

  // 2. 全局配置（~/.yapienv - YAML 格式）
  const homeDir = os.homedir();
  const globalYamlPath = path.join(homeDir, ".yapienv");
  const globalYamlConfig = loadYamlConfig(globalYamlPath);

  // 3. 环境变量和 .env 文件
  loadEnvFiles();

  // 4. 命令行参数
  const cliArgs = parseCommandLineArgs();

  // 合并配置（优先级从高到低）
  const baseUrl =
    cliArgs.baseUrl ||
    projectYamlConfig.baseUrl ||
    globalYamlConfig.baseUrl ||
    process.env.YAPI_BASE_URL;

  const token =
    cliArgs.token ||
    projectYamlConfig.token ||
    globalYamlConfig.token ||
    process.env.YAPI_TOKEN;

  const timeout =
    cliArgs.timeout ||
    projectYamlConfig.timeout ||
    globalYamlConfig.timeout ||
    (process.env.YAPI_TIMEOUT ? parseInt(process.env.YAPI_TIMEOUT) : 30000);

  const logLevel =
    cliArgs.logLevel ||
    projectYamlConfig.logLevel ||
    globalYamlConfig.logLevel ||
    process.env.YAPI_LOG_LEVEL ||
    "warn";

  const cacheTtl =
    cliArgs.cacheTtl ||
    projectYamlConfig.cacheTtl ||
    globalYamlConfig.cacheTtl ||
    (process.env.YAPI_CACHE_TTL ? parseInt(process.env.YAPI_CACHE_TTL) : 0);

  if (!baseUrl) {
    throw new Error(
      "YAPI_BASE_URL is required. Set it via:\n\n" +
        "  方式 1：命令行参数（最高优先级）\n" +
        "    npx yapi-mcp --stdio --yapi-base-url=https://yapi.example.com --yapi-token=projectId:token1,projectId:token2\n\n" +
        "  方式 2：项目级配置文件（.yapienv，YAML 格式）\n" +
        "    cp .yapienv.example .yapienv\n" +
        "    # 编辑 .yapienv，填入配置\n\n" +
        "  方式 3：全局配置文件（~/.yapienv，YAML 格式）\n" +
        "    cp ~/.yapienv.example ~/.yapienv\n" +
        "    # 编辑 ~/.yapienv，填入配置\n\n" +
        "  方式 4：环境变量\n" +
        "    export YAPI_BASE_URL=https://yapi.example.com\n" +
        "    export YAPI_TOKEN=projectId:token1,projectId:token2\n"
    );
  }

  if (!token) {
    throw new Error(
      "YAPI_TOKEN is required. Set it via:\n\n" +
        "  方式 1：命令行参数\n" +
        "    --yapi-token=projectId:token1,projectId2:token2\n\n" +
        "  方式 2：项目级配置文件（.yapienv，YAML 数组格式）\n" +
        "    yapiToken:\n" +
        "      - projectId1:token1\n" +
        "      - projectId2:token2\n\n" +
        "  方式 3：全局配置文件（~/.yapienv，YAML 数组格式）\n" +
        "    yapiToken:\n" +
        "      - projectId1:token1\n" +
        "      - projectId2:token2\n\n" +
        "  方式 4：环境变量\n" +
        "    export YAPI_TOKEN=projectId:token1,projectId:token2\n\n" +
        "获取 Token：YApi Settings > My Account > Authentication\n"
    );
  }

  return {
    baseUrl: baseUrl.replace(/\/$/, ""), // 移除末尾斜杠
    token,
    timeout,
    logLevel,
    cacheTtl,
  };
}

// 获取配置优先级说明
export function getConfigPriority(): string {
  return `配置优先级（从高到低）：
  1. 命令行参数 (--yapi-base-url=..., --yapi-token=...)
  2. 项目级 .yapienv 文件 (YAML 格式，当前目录)
  3. 全局 ~/.yapienv 文件 (YAML 格式，用户主目录)
  4. 环境变量 (YAPI_BASE_URL, YAPI_TOKEN)
  5. .env 文件 (备用)`;
}

// 调试：打印当前配置来源
export function debugConfig(): void {
  const cliArgs = parseCommandLineArgs();
  const projectYamlPath = path.join(process.cwd(), ".yapienv");
  const homeDir = os.homedir();
  const globalYamlPath = path.join(homeDir, ".yapienv");
  const env = process.env;

  console.log("=== 配置来源调试 ===\n");

  console.log("命令行参数：");
  console.log("  YAPI_BASE_URL:", cliArgs.baseUrl ? "✓ 已设置" : "✗ 未设置");
  console.log("  YAPI_TOKEN:", cliArgs.token ? "✓ 已设置" : "✗ 未设置");
  console.log("  YAPI_TIMEOUT:", cliArgs.timeout ? `✓ ${cliArgs.timeout}` : "✗ 未设置");
  console.log("  YAPI_LOG_LEVEL:", cliArgs.logLevel ? `✓ ${cliArgs.logLevel}` : "✗ 未设置");
  console.log("  YAPI_CACHE_TTL:", cliArgs.cacheTtl ? `✓ ${cliArgs.cacheTtl}` : "✗ 未设置");

  console.log("\n项目级配置文件 (.yapienv)：");
  console.log("  路径:", projectYamlPath);
  console.log("  状态:", fs.existsSync(projectYamlPath) ? `✓ 存在` : "✗ 不存在");
  if (fs.existsSync(projectYamlPath)) {
    const projectYamlConfig = loadYamlConfig(projectYamlPath);
    console.log("  YAPI_BASE_URL:", projectYamlConfig.baseUrl ? "✓ 已设置" : "✗ 未设置");
    console.log("  YAPI_TOKEN:", projectYamlConfig.token ? "✓ 已设置" : "✗ 未设置");
  }

  console.log("\n全局配置文件 (~/.yapienv)：");
  console.log("  路径:", globalYamlPath);
  console.log("  状态:", fs.existsSync(globalYamlPath) ? `✓ 存在` : "✗ 不存在");
  if (fs.existsSync(globalYamlPath)) {
    const globalYamlConfig = loadYamlConfig(globalYamlPath);
    console.log("  YAPI_BASE_URL:", globalYamlConfig.baseUrl ? "✓ 已设置" : "✗ 未设置");
    console.log("  YAPI_TOKEN:", globalYamlConfig.token ? "✓ 已设置" : "✗ 未设置");
  }

  console.log("\n环境变量：");
  console.log("  YAPI_BASE_URL:", env.YAPI_BASE_URL ? "✓ 已设置" : "✗ 未设置");
  console.log("  YAPI_TOKEN:", env.YAPI_TOKEN ? "✓ 已设置" : "✗ 未设置");
  console.log("  YAPI_TIMEOUT:", env.YAPI_TIMEOUT ? `✓ ${env.YAPI_TIMEOUT}` : "✗ 未设置");
  console.log("  YAPI_LOG_LEVEL:", env.YAPI_LOG_LEVEL ? `✓ ${env.YAPI_LOG_LEVEL}` : "✗ 未设置");
  console.log("  YAPI_CACHE_TTL:", env.YAPI_CACHE_TTL ? `✓ ${env.YAPI_CACHE_TTL}` : "✗ 未设置");

  console.log("\n" + getConfigPriority());

  // 打印最终使用的配置
  console.log("\n=== 最终使用的配置 ===\n");
  try {
    const finalConfig = getConfig();
    console.log("✓ Base URL:", finalConfig.baseUrl);
    console.log("✓ Token:", finalConfig.token.substring(0, 20) + "..." + finalConfig.token.substring(finalConfig.token.length - 10));
    console.log("✓ Timeout:", finalConfig.timeout + "ms");
    console.log("✓ Log Level:", finalConfig.logLevel);
    console.log("✓ Cache TTL:", finalConfig.cacheTtl + "s");

    // 解析 token 格式
    console.log("\n=== Token 解析 ===\n");
    const tokens = finalConfig.token.split(",");
    console.log("Token 数量:", tokens.length);
    tokens.forEach((t, index) => {
      const [projectId, tokenValue] = t.trim().split(":");
      console.log(`  Token ${index + 1}:`);
      console.log(`    Project ID: ${projectId}`);
      console.log(`    Token: ${tokenValue ? tokenValue.substring(0, 20) + "..." : "缺少 token 值"}`);
    });
  } catch (error) {
    console.error("✗ 配置错误:", error instanceof Error ? error.message : String(error));
  }
}
