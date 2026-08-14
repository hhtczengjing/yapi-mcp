import axios from "axios";
import { getLogger } from "./logger.js";

export class YApiError extends Error {
  constructor(
    message: string,
    public code: number,
    public suggestion?: string
  ) {
    super(message);
    this.name = "YApiError";
  }
}

export function handleError(error: any): YApiError {
  const logger = getLogger();

  if (error instanceof YApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data;

    if (status === 401 || status === 403) {
      const err = new YApiError(
        "Authentication failed. Invalid or expired token.",
        status,
        "Generate a new token in YApi Settings > My Account > Authentication"
      );
      logger.warn("Authentication error", { status, message: error.message });
      return err;
    }

    if (status === 404) {
      const err = new YApiError(
        "Resource not found. Check project/interface ID and permissions.",
        status,
        "Verify the resource exists and you have access to it"
      );
      logger.warn("Resource not found", { status, url: error.config?.url });
      return err;
    }

    if (status === 500) {
      const err = new YApiError(
        "YApi server error. The service may be temporarily unavailable.",
        status,
        "Try again in a few moments"
      );
      logger.error("YApi server error", { status, url: error.config?.url });
      return err;
    }

    const message =
      data?.errmsg || error.message || "Network request failed";
    logger.error("API request failed", {
      status,
      message,
      url: error.config?.url,
    });
    return new YApiError(message, status || 0);
  }

  // Handle plain error objects with message
  if (error instanceof Error) {
    // YApi API errors (errcode 40011 means not logged in)
    if (error.message === "请登录..." || error.message.includes("登录")) {
      const err = new YApiError(
        "Authentication failed - invalid or expired token.",
        40011,
        "Generate a new token in YApi Settings > My Account > Authentication"
      );
      logger.error("Authentication failed", { message: error.message });
      return err;
    }
    logger.error("Error", { message: error.message });
    return new YApiError(
      error.message,
      -1,
      "Check your configuration and network connection"
    );
  }

  const unknownError = new YApiError(
    String(error) || "Unknown error occurred",
    -1,
    "Check your configuration and network connection"
  );
  logger.error("Unknown error", { error: String(error) });
  return unknownError;
}

export function formatError(error: YApiError): string {
  let message = `Error: ${error.message}`;
  if (error.suggestion) {
    message += `\n\nSuggestion: ${error.suggestion}`;
  }
  return message;
}
