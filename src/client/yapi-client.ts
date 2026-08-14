import axios, { AxiosInstance } from "axios";
import { YApiConfig } from "../utils/config.js";
import { handleError } from "../utils/error-handler.js";
import { getLogger } from "../utils/logger.js";
import {
  YApiProject,
  YApiInterface,
  YApiCategory,
  YApiUser,
} from "../types/yapi.js";
import { ApiResponse } from "../types/common.js";

export class YApiClient {
  private client: AxiosInstance;
  private config: YApiConfig;
  private tokenMap: Map<string, string>;
  private defaultToken: string;

  constructor(config: YApiConfig) {
    const logger = getLogger();
    this.config = config;

    // 解析 token 格式：projectId:token,projectId:token,...
    // 也支持单独的 token（不带冒号）作为默认 token
    this.tokenMap = new Map();
    const tokenPairs = config.token.split(",");
    let firstToken = "";

    const tokens = tokenPairs.map(t => {
      const trimmed = t.trim();

      // 检查是否包含冒号（projectId:token 格式）
      if (trimmed.includes(":")) {
        const [projectId, token] = trimmed.split(":");
        if (projectId && token) {
          this.tokenMap.set(projectId, token);
          if (!firstToken) firstToken = token;
          return { projectId, token: token.substring(0, 15) + "..." };
        }
      } else {
        // 没有冒号，作为默认 token
        if (trimmed && !firstToken) {
          firstToken = trimmed;
        }
        return { projectId: "default", token: trimmed.substring(0, 15) + "..." };
      }

      return { projectId: "invalid", token: "invalid" };
    });

    // 使用第一个 token 作为默认 token
    this.defaultToken = firstToken;

    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: config.timeout,
      headers: {
        "Content-Type": "application/json",
      },
    });

    logger.debug("YApiClient initialized", {
      baseURL: config.baseUrl,
      timeout: config.timeout,
      tokensCount: tokens.length,
      tokens: tokens,
      hasDefaultToken: !!this.defaultToken,
    });
  }

  private getTokenForProject(projectId?: number): string {
    if (projectId && this.tokenMap.has(projectId.toString())) {
      return this.tokenMap.get(projectId.toString())!;
    }
    return this.defaultToken;
  }

  private async requestWithToken<T>(
    method: string,
    endpoint: string,
    data: any,
    token: string,
    projectId?: number
  ): Promise<T> {
    const logger = getLogger();

    logger.debug(`API request: ${method} ${endpoint}`, {
      data: data ? `<${Object.keys(data).join(",")}> + token` : "token only",
      projectId,
      tokenPreview: token.substring(0, 20) + "...",
    });

    let response;

    if (method === "GET") {
      response = await this.client.request<ApiResponse<T>>({
        method,
        url: endpoint,
        params: {
          ...data,
          token,
        },
      });
    } else {
      response = await this.client.request<ApiResponse<T>>({
        method,
        url: endpoint,
        data: {
          ...data,
          token,
        },
      });
    }

    if (response.data.errcode !== 0) {
      logger.error(`API error response: ${method} ${endpoint}`, {
        errcode: response.data.errcode,
        errmsg: response.data.errmsg,
      });
      throw new Error(
        response.data.errmsg || `API Error: ${response.data.errcode}`
      );
    }

    logger.debug(`API response: ${method} ${endpoint}`, {
      errcode: response.data.errcode,
    });

    return response.data.data as T;
  }

  private async request<T>(
    method: string,
    endpoint: string,
    data?: any,
    projectId?: number
  ): Promise<T> {
    const logger = getLogger();

    try {
      // If projectId specified, use its token
      if (projectId) {
        const token = this.getTokenForProject(projectId);
        if (!token) {
          throw new Error("未配置 YApi Token，请设置 YAPI_TOKEN");
        }
        return await this.requestWithToken<T>(method, endpoint, data || {}, token, projectId);
      }

      // Otherwise try all configured projects
      const projectIds = this.getConfiguredProjectIds();
      if (projectIds.length === 0) {
        throw new Error("未配置 YApi Token，请设置 YAPI_TOKEN");
      }

      const errors: Error[] = [];

      for (const pid of projectIds) {
        try {
          logger.debug(`Trying request with project ${pid}`, { endpoint });
          const token = this.getTokenForProject(pid);
          return await this.requestWithToken<T>(
            method,
            endpoint,
            data || {},
            token,
            pid
          );
        } catch (error) {
          errors.push(error instanceof Error ? error : new Error(String(error)));
        }
      }

      logger.error(`All token attempts failed for ${endpoint}`, {
        attemptedProjects: projectIds,
        errors: errors.map((e) => e.message),
      });

      throw errors[errors.length - 1] ||
        new Error(`Failed to execute ${method} ${endpoint}`);
    } catch (error) {
      logger.error(`API request failed: ${method} ${endpoint}`, {
        error: error instanceof Error ? error.message : String(error),
      });
      throw handleError(error);
    }
  }

  // Projects
  getConfiguredProjectIds(): number[] {
    return Array.from(this.tokenMap.keys())
      .map(id => {
        const num = parseInt(id, 10);
        return isNaN(num) ? null : num;
      })
      .filter((id): id is number => id !== null);
  }

  async getProject(projectId: number): Promise<YApiProject> {
    return this.request<YApiProject>(
      "GET",
      `/api/project/get`,
      { project_id: projectId },
      projectId
    );
  }

  async listProjects(page: number = 1, limit: number = 20, groupId?: number): Promise<{
    count: number;
    total: number;
    list: YApiProject[];
  }> {
    const params: Record<string, any> = { page, limit };
    // YApi requires group_id, default to 0 if not provided
    params.group_id = groupId !== undefined ? groupId : 0;
    return this.request<any>("GET", `/api/project/list`, params);
  }

  async getProjectBasePath(projectId: number): Promise<string> {
    const project = await this.getProject(projectId);
    return project.basePath;
  }

  // Interfaces
  async getInterface(interfaceId: number, projectId?: number): Promise<YApiInterface> {
    return this.request<YApiInterface>(
      "GET",
      `/api/interface/get`,
      { id: interfaceId },
      projectId
    );
  }

  async interfaceGet(interfaceId: number, projectId?: number): Promise<YApiInterface> {
    return this.getInterface(interfaceId, projectId);
  }

  async listInterfacesByCategory(
    categoryId: number,
    page: number = 1,
    limit: number = 20,
    projectId?: number
  ): Promise<{ count: number; total: number; list: YApiInterface[] }> {
    return this.request<any>(
      "GET",
      `/api/interface/list`,
      { catid: categoryId, page, limit },
      projectId
    );
  }

  async listInterfacesByProject(
    projectId: number,
    page: number = 1,
    limit: number = 20
  ): Promise<{ count: number; total: number; list: YApiInterface[] }> {
    return this.request<any>(
      "GET",
      `/api/interface/list`,
      { project_id: projectId, page, limit },
      projectId
    );
  }

  // Categories
  async listCategories(projectId: number): Promise<YApiCategory[]> {
    return this.request<YApiCategory[]>(
      "GET",
      `/api/cat/list`,
      { project_id: projectId },
      projectId
    );
  }

  async getCategory(categoryId: number, projectId?: number): Promise<YApiCategory> {
    return this.request<YApiCategory>(
      "GET",
      `/api/cat/get`,
      { catid: categoryId },
      projectId
    );
  }

  // Users & Teams
  async getCurrentUser(): Promise<YApiUser> {
    try {
      return await this.request<YApiUser>("GET", "/api/user/findByUid");
    } catch (error) {
      // If the endpoint is not available, return a special marker object
      const logger = getLogger();
      logger.warn("getCurrentUser endpoint not available", {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error; // Re-throw so the handler can catch it
    }
  }

  async searchInterface(
    keyword: string,
    projectId?: number
  ): Promise<YApiInterface[]> {
    try {
      return await this.request<YApiInterface[]>(
        "GET",
        `/api/interface/search`,
        { q: keyword },
        projectId
      );
    } catch (error) {
      const logger = getLogger();
      logger.warn("searchInterface endpoint not available", {
        projectId,
        keyword,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  // Interface List Methods (Raw API)
  async interfaceList(
    projectId?: number,
    catid?: number,
    page: number = 1,
    limit: number = 20
  ): Promise<{ count: number; total: number; list: YApiInterface[] }> {
    const params: Record<string, any> = { page, limit };
    if (projectId) params.project_id = projectId;
    if (catid) params.catid = catid;

    return this.request<any>("GET", `/api/interface/list`, params, projectId);
  }

  async interfaceListCat(
    projectId: number,
    page: number = 1,
    limit: number = 20,
    catid?: number
  ): Promise<{ count: number; total: number; list: YApiInterface[] }> {
    const params: any = { project_id: projectId, page, limit };
    if (catid) {
      params.catid = catid;
    }
    return this.request<any>(
      "GET",
      `/api/interface/list_cat`,
      params,
      projectId
    );
  }

  async interfaceListMenu(projectId: number): Promise<any> {
    return this.request<any>(
      "GET",
      `/api/interface/list_menu`,
      { project_id: projectId },
      projectId
    );
  }

  async interfaceGetCatMenu(projectId: number): Promise<any> {
    return this.request<any>(
      "GET",
      `/api/interface/getCatMenu`,
      { project_id: projectId },
      projectId
    );
  }

  // Project API
  async projectGet(projectId: number): Promise<YApiProject> {
    return this.request<YApiProject>(
      "GET",
      `/api/project/get`,
      { id: projectId },
      projectId
    );
  }

  // Categories with interfaces
  async getCategories(
    projectId: number,
    includeInterfaces: boolean = false
  ): Promise<any> {
    const params: Record<string, any> = { project_id: projectId };
    if (includeInterfaces) {
      params.with_interfaces = "1";
    }

    return this.request<any>(
      "GET",
      `/api/cat/list`,
      params,
      projectId
    );
  }

  // Interface Management (Write Operations)
  async interfaceSave(data: any): Promise<any> {
    return this.request<any>("POST", "/api/interface/save", data);
  }

  async interfaceAdd(data: any): Promise<any> {
    return this.request<any>("POST", "/api/interface/add", data);
  }

  async interfaceUp(data: any): Promise<any> {
    return this.request<any>("POST", "/api/interface/up", data);
  }

  async interfaceAddCat(data: any): Promise<any> {
    return this.request<any>("POST", "/api/interface/add_cat", data);
  }

  async openImportData(data: any): Promise<any> {
    return this.request<any>("POST", "/api/open/import_data", data);
  }

  async ping(): Promise<{ msg: string }> {
    const logger = getLogger();
    logger.info("Testing YApi server connection");

    // 使用 /api/project/get 而不是 /api/user/status，因为前者需要 token 认证
    // 使用第一个配置的 projectId，或者尝试调用一个通用的 API
    const projectIds = Array.from(this.tokenMap.keys());
    const testProjectId = projectIds.length > 0 ? parseInt(projectIds[0]) : undefined;

    if (!testProjectId) {
      throw new Error("No project ID configured for testing");
    }

    try {
      const result = await this.getProject(testProjectId);
      logger.info("YApi server connection successful");
      return { msg: `Connected to YApi project: ${result.name}` };
    } catch (error) {
      logger.error("YApi server connection failed", { error });
      throw error;
    }
  }
}
