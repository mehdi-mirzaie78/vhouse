import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Input, Select, Space, Table, Tag } from "antd";
import { CheckOutlined, CloseOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { ContentCoverButton } from "../components/ContentCoverButton";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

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
  submitter: { name: string; handle: string };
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
};
const answerLabels: Record<string, string> = { yes: "بله", no: "خیر", unknown: "نامشخص" };
const statusOptions = (Object.keys(statusLabels) as ToolStatus[]).map((value) => ({ value, label: statusLabels[value] }));

export const ToolsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canModerate = hasPermission(identity, "tools.moderate");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ToolStatus>("pending");
  const { mutateAsync: customMutate } = useCustomMutation();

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
              render: (_, row: ToolRow) => row.submitter.name,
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
