export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export interface ApiResponse<T = any> {
  errcode: number;
  errmsg: string;
  data?: T;
}

export interface ListResponse<T> {
  count: number;
  total: number;
  list: T[];
}
