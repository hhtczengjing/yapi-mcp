export interface YApiProject {
  _id: number;
  name: string;
  basePath: string;
  desc: string;
  owner: number;
  ownerName?: string;
  group_id: number;
  icon: string;
  color: string;
  cat_enabled: boolean;
  add_time: number;
  up_time: number;
  is_archived?: boolean;
  mockUrl?: string;
}

export interface YApiCategory {
  _id: number;
  name: string;
  project_id: number;
  desc: string;
  index: number;
  add_time: number;
  up_time: number;
}

export interface YApiInterface {
  _id: number;
  project_id: number;
  catid: number;
  title: string;
  path: string;
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS";
  desc: string;
  status: "undone" | "done";
  add_time: number;
  up_time: number;
  uid: number;
  username: string;
  tag: string[];
  req_body_type?: "json" | "form" | "file" | "raw";
  req_query?: Array<{
    name: string;
    value: string;
    required: string;
    desc: string;
  }>;
  req_headers?: Array<{
    name: string;
    value: string;
    required: string;
    desc: string;
  }>;
  req_body_form?: Array<{
    name: string;
    type: string;
    required: string;
    value?: string;
    desc: string;
  }>;
  req_body_other?: string;
  req_params?: Array<{
    name: string;
    desc: string;
    required?: string;
  }>;
  res_body?: string;
  res_body_type?: "json" | "xml" | "html" | "raw" | "text";
  api_opened?: boolean;
  edit_uid?: number;
  type?: string;
  note?: string;
  cases?: any[];
}

export interface YApiUser {
  _id: number;
  username: string;
  email: string;
  add_time: number;
  up_time: number;
  role: string;
  real_name?: string;
}

export interface YApiTeam {
  _id: number;
  name: string;
  group_id: number;
  owner_uid: number;
  add_time: number;
  up_time: number;
  desc: string;
  member_count: number;
}
