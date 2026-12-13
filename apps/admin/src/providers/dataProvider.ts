import type { BaseRecord, DataProvider, GetListParams, GetListResponse } from "@refinedev/core";
import { API_URL, axiosInstance } from "./axios";

export const PATH_OVERRIDES: Record<string, string> = {
  rbac: "/admin/rbac/roles",
  "rbac/roles": "/admin/rbac/roles",
  "newsletter/issues": "/admin/newsletter/issues",
  "newsletter/subscribers": "/admin/newsletter/subscribers",
  "agents/api-keys": "/admin/agents/api-keys",
  "agents/drafts": "/admin/agents/drafts",
};

export function buildPath(resource: string): string {
  return PATH_OVERRIDES[resource] ?? `/admin/${resource}`;
}

export function normalizeCustomUrl(url: string, apiUrl: string = API_URL): string {
  if (!apiUrl.startsWith("/")) return url;
  const base = apiUrl.replace(/\/+$/, "");
  if (!base || url === base) return url === base ? "/" : url;
  return url.startsWith(`${base}/`) ? url.slice(base.length) : url;
}

export const dataProvider: DataProvider = {
  getApiUrl: () => API_URL,

  getList: async <TData extends BaseRecord = BaseRecord>({
    resource,
    pagination,
    filters,
    sorters,
  }: GetListParams): Promise<GetListResponse<TData>> => {
    const current = pagination?.current ?? 1;
    const pageSize = pagination?.mode === "off" ? 200 : (pagination?.pageSize ?? 25);

    const params: Record<string, unknown> = Object.assign(
      Object.create(null) as Record<string, unknown>,
      { page: current, limit: pageSize },
    );

    for (const filter of filters ?? []) {
      if ("field" in filter && filter.value !== undefined && filter.value !== "") {
        params[filter.field] = filter.value;
      }
    }

    const [sorter] = sorters ?? [];
    if (sorter) {
      params.sortBy = Array.isArray(sorter.field) ? sorter.field.join(".") : sorter.field;
      params.sortOrder = sorter.order;
    }

    const { data } = await axiosInstance.get(buildPath(resource), { params });
    const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    const total = data?.meta?.total ?? rows.length;
    return { data: rows as TData[], total };
  },

  getOne: async ({ resource, id }) => {
    const { data } = await axiosInstance.get(`${buildPath(resource)}/${encodeURIComponent(String(id))}`);
    return { data: data?.data ?? data };
  },

  create: async ({ resource, variables }) => {
    const { data } = await axiosInstance.post(buildPath(resource), variables);
    return { data: data?.data ?? data };
  },

  update: async ({ resource, id, variables }) => {
    const { data } = await axiosInstance.patch(
      `${buildPath(resource)}/${encodeURIComponent(String(id))}`,
      variables,
    );
    return { data: data?.data ?? data };
  },

  deleteOne: async ({ resource, id }) => {
    const { data } = await axiosInstance.delete(
      `${buildPath(resource)}/${encodeURIComponent(String(id))}`,
    );
    return { data: data?.data ?? data };
  },

  custom: async ({ url, method, payload, query, headers }) => {
    const { data } = await axiosInstance.request({
      url: normalizeCustomUrl(url),
      method,
      data: payload,
      params: query,
      ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
    });
    return { data };
  },
};
