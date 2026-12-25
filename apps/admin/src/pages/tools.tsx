import { useCallback, useEffect, useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Input, Progress, Select, Space, Table, Tag } from "antd";
import { CheckOutlined, CloseOutlined, CloudDownloadOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { DirectorySourcesCard } from "../components/DirectorySourcesCard";
import { ContentCoverButton } from "../components/ContentCoverButton";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";
import { axiosInstance } from "../providers/axios";

type ToolStatus = "pending" | "approved" | "rejected";

interface ToolRow {
  id: string;
  cover?: { id: string } | null;
  slug: string;
  name: string;
  tagline: string;
  website: string;
  category: string;
  pricing: string;
  worksFromIran: string;
  iranPayment: string;
  persianSupport: string;
  status: ToolStatus;
  voteCount: number;
  createdAt: string;
  submitter: { name: string; handle: string } | null;
}

const statusLabels: Record<ToolStatus, string> = {
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
};
const statusColors: Record<ToolStatus, string> = { pending: "gold", approved: "green", rejected: "red" };
const categoryLabels: Record<string, string> = {
  ide: "محیط توسعه",
  ide_plugin: "افزونهٔ محیط توسعه",
  cli: "خط فرمان",
  app_builder: "سازندهٔ اپلیکیشن",
  agent: "ایجنت",
  code_review: "بازبینی کد",
  other: "سایر",
};
const pricingLabels: Record<string, string> = {
  free: "رایگان",
  freemium: "رایگان با امکانات پولی",
  paid: "پولی",
  open_source: "متن‌باز",
  trial: "آزمایش رایگان",
  contact: "استعلام قیمت",
};
const answerLabels: Record<string, string> = { yes: "بله", no: "خیر", unknown: "نامشخص" };
const statusOptions = (Object.keys(statusLabels) as ToolStatus[]).map((value) => ({ value, label: statusLabels[value] }));

interface ToolsSyncRun {
  id: string;
  status: string;
  trigger: string;
  requests: number;
  featuresSynced: number;
  toolsSeen: number;
  toolsCreated: number;
  toolsUpdated: number;
  errors: number;
  message: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

interface ToolsSyncStatus {
  enabled?: boolean;
  latest: ToolsSyncRun | null;
  quota: {
    minute?: { limit: number; used: number; resets_at: string } | null;
    day?: { limit: number; used: number; resets_at: string } | null;
  } | null;
  features: {
    total: number;
    completed: number;
    pending: number;
    progress: Array<{ slug: string; name: string; toolsCount: number; sourceOffset: number; sourceComplete: boolean; percent: number }>;
  };
  tools: { imported: number; detailsMissing: number; detailsFetched: number };
  attribution: { name: string; url: string; mcpUrl: string };
}

const syncStatusLabels: Record<string, { label: string; color: string }> = {
  completed: { label: "تکمیل‌شده", color: "green" },
  partial: { label: "ناقص / ادامه‌دار", color: "blue" },
  quota_exhausted: { label: "سهمیه تمام شد", color: "gold" },
  failed: { label: "ناموفق", color: "red" },
  running: { label: "در حال اجرا", color: "processing" },
};

export const ToolsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canModerate = hasPermission(identity, "tools.moderate");
  const canSync = hasPermission(identity, "tools.sync");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ToolStatus>("pending");
  const [syncStatus, setSyncStatus] = useState<ToolsSyncStatus | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncStarting, setSyncStarting] = useState(false);
  const { mutateAsync: customMutate } = useCustomMutation();

  const loadSyncStatus = useCallback(async () => {
    setSyncLoading(true);
    try {
      const { data } = await axiosInstance.get<ToolsSyncStatus>("/admin/tools/sync");
      setSyncStatus(data);
    } catch {
      // The status card is supplementary; tool moderation keeps working if it fails.
    } finally {
      setSyncLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSyncStatus();
  }, [loadSyncStatus]);

  const startSync = async () => {
    setSyncStarting(true);
    try {
      await axiosInstance.post("/admin/tools/sync", { maxRequests: 100, detailLimit: 15 });
      message.success("همگام‌سازی در پس‌زمینه شروع شد. چند دقیقه بعد وضعیت را به‌روزرسانی کنید.");
      window.setTimeout(() => void loadSyncStatus(), 1500);
    } catch (err) {
      message.error(extractErrorMessage(err));
    } finally {
      setSyncStarting(false);
    }
  };

  const { tableProps, tableQuery } = useTable<ToolRow>({
    resource: "tools",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        { field: "status", operator: "eq" as const, value: status },
      ],
    },
  });

  const moderate = async (row: ToolRow, next: ToolStatus) => {
    try {
      await customMutate({ url: `${apiUrl}/admin/tools/${row.id}`, method: "patch", values: { status: next } });
      message.success(next === "approved" ? "ابزار تأیید شد." : "ابزار رد شد.");
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.tools}
        subtitle="بررسی ابزارهایی که اعضا پیشنهاد می‌کنند؛ ابزار تأییدشده در فهرست عمومی نمایش داده می‌شود"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
            {S.common.refresh}
          </Button>
        }
      />

      <DirectorySourcesCard canSync={canSync} />

      {syncStatus?.enabled && <Card
        style={{ marginBottom: 16 }}
        title="همگام‌سازی فهرست ابزارها (TAAFT)"
        extra={
          <Space size="small">
            <Button size="small" icon={<ReloadOutlined />} loading={syncLoading} onClick={() => void loadSyncStatus()}>
              {S.common.refresh}
            </Button>
            {canSync && (
              <Button size="small" type="primary" icon={<CloudDownloadOutlined />} loading={syncStarting} onClick={() => void startSync()}>
                شروع همگام‌سازی
              </Button>
            )}
          </Space>
        }
      >
        {syncLoading && !syncStatus ? (
          <span>{S.common.loading}</span>
        ) : syncStatus ? (
          <>
            <Space size="large" wrap style={{ marginBottom: 12 }}>
              <span>
                وضعیت آخرین اجرا:{" "}
                {syncStatus.latest ? (
                  <Tag color={syncStatusLabels[syncStatus.latest.status]?.color}>
                    {syncStatusLabels[syncStatus.latest.status]?.label ?? syncStatus.latest.status}
                  </Tag>
                ) : "—"}
              </span>
              <span>ابزارها: <strong>{syncStatus.tools.imported.toLocaleString("fa-IR")}</strong></span>
              <span>
                جزئیات تکمیل‌شده: <strong>{syncStatus.tools.detailsFetched.toLocaleString("fa-IR")}</strong>
                {" / "}
                {syncStatus.tools.imported.toLocaleString("fa-IR")}
              </span>
              <span>
                دسته‌ها: <strong>{syncStatus.features.completed.toLocaleString("fa-IR")}</strong>
                {" / "}
                {syncStatus.features.total.toLocaleString("fa-IR")}
              </span>
              {syncStatus.quota?.day && (
                <span>
                  سهمیهٔ امروز: <strong>{syncStatus.quota.day.used.toLocaleString("fa-IR")}</strong>
                  {" / "}
                  {syncStatus.quota.day.limit.toLocaleString("fa-IR")}
                </span>
              )}
            </Space>
            <Progress
              percent={syncStatus.tools.imported > 0
                ? Math.round((syncStatus.tools.detailsFetched / syncStatus.tools.imported) * 100)
                : 0}
              size="small"
              format={(value) => `تکمیل جزئیات ${value ?? 0}٪`}
            />
            {syncStatus.latest?.message && (
              <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--vh-ink-muted)" }} dir="auto">
                {syncStatus.latest.message}
              </p>
            )}
            <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--vh-ink-muted)" }}>
              منبع: <a href={syncStatus.attribution.url} target="_blank" rel="noopener noreferrer">{syncStatus.attribution.name}</a>
              {" · "}
              سهمیهٔ عمومی MCP: ۳۰ درخواست در دقیقه و ۱۰۰ درخواست در روز برای هر IP. همگام‌سازی از آفست ذخیره‌شدهٔ هر دسته ادامه می‌دهد.
            </p>
          </>
        ) : (
          <span>وضعیت همگام‌سازی در دسترس نیست.</span>
        )}
      </Card>}

      <Card>
        <div className="vh-toolbar">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="جستجو در ابزارها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
          <Select
            value={status}
            onChange={(value: ToolStatus) => setStatus(value)}
            style={{ width: 200 }}
            options={statusOptions}
            aria-label="وضعیت"
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 1040 }}
          columns={[
            {
              title: "ابزار",
              render: (_, row: ToolRow) => (
                <div>
                  <strong>{row.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>{row.tagline}</div>
                  <a href={row.website} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }} dir="ltr">
                    {row.website}
                  </a>
                </div>
              ),
            },
            {
              title: "دسته",
              width: 140,
              render: (_, row: ToolRow) => <Tag color="cyan">{categoryLabels[row.category] ?? row.category}</Tag>,
            },
            {
              title: "قیمت",
              width: 140,
              render: (_, row: ToolRow) => pricingLabels[row.pricing] ?? row.pricing,
            },
            {
              title: "دسترسی از ایران",
              width: 220,
              render: (_, row: ToolRow) => (
                <div style={{ fontSize: 12 }}>
                  <div>بدون VPN: {answerLabels[row.worksFromIran] ?? row.worksFromIran}</div>
                  <div>پرداخت ایرانی: {answerLabels[row.iranPayment] ?? row.iranPayment}</div>
                  <div>پشتیبانی فارسی: {answerLabels[row.persianSupport] ?? row.persianSupport}</div>
                </div>
              ),
            },
            {
              title: "ثبت‌کننده",
              width: 150,
              render: (_, row: ToolRow) => row.submitter?.name ?? "همگام‌سازی خودکار",
            },
            {
              title: "وضعیت",
              width: 130,
              render: (_, row: ToolRow) => <Tag color={statusColors[row.status]}>{statusLabels[row.status]}</Tag>,
            },
            {
              title: "رای",
              width: 80,
              dataIndex: "voteCount",
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row: ToolRow) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 150,
              render: (_, row: ToolRow) => canModerate ? (
                <Space size="small" wrap>
                  <ContentCoverButton kind="tools" id={row.id} hasCover={Boolean(row.cover)} onChange={() => void tableQuery.refetch()} />
                  {row.status !== "approved" && (
                    <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => void moderate(row, "approved")}>
                      تأیید
                    </Button>
                  )}
                  {row.status !== "rejected" && (
                    <Button size="small" danger icon={<CloseOutlined />} onClick={() => void moderate(row, "rejected")}>
                      رد
                    </Button>
                  )}
                </Space>
              ) : null,
            },
          ]}
        />
      </Card>
    </div>
  );
};
