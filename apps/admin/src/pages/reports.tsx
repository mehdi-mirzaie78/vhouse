import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Popconfirm, Select, Space, Table, Tag } from "antd";
import { CheckOutlined, DeleteOutlined, EyeInvisibleOutlined, ReloadOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface ReportRow {
  id: string;
  postId: string;
  reason: string;
  resolved: boolean;
  createdAt: string;
  user: { name: string; handle: string };
  post?: { id: string; title: string; hidden: boolean; kind: string } | null;
}

export const ReportsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canUpdate = hasPermission(identity, "reports.update");
  const canDelete = hasPermission(identity, "reports.delete");
  const [resolvedFilter, setResolvedFilter] = useState<string | undefined>("false");
  const { mutateAsync: customMutate } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<ReportRow>({
    resource: "reports",
    syncWithLocation: false,
    filters: {
      permanent: resolvedFilter
        ? [{ field: "resolved", operator: "eq" as const, value: resolvedFilter }]
        : [],
    },
  });

  const handleResolve = async (id: string, hidePost?: boolean) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/reports/${id}`,
        method: "patch",
        values: { resolved: true, ...(hidePost !== undefined ? { hidePost } : {}) },
      });
      message.success(S.common.savedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customMutate({ url: `${apiUrl}/admin/reports/${id}`, method: "delete", values: {} });
      message.success(S.common.deletedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.reports}
        subtitle="بررسی گزارش‌های تخلف ارسال‌شده توسط کاربران و اقدام روی پست مرتبط"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
            {S.common.refresh}
          </Button>
        }
      />

      <Card>
        <div className="vh-toolbar">
          <Select
            allowClear
            placeholder="وضعیت رسیدگی"
            value={resolvedFilter}
            onChange={setResolvedFilter}
            style={{ width: 180 }}
            options={[
              { value: "false", label: "رسیدگی‌نشده" },
              { value: "true", label: "بسته‌شده" },
            ]}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 860 }}
          columns={[
            {
              title: "دلیل گزارش",
              dataIndex: "reason",
              render: (text: string) => <div style={{ maxWidth: 320 }}>{text}</div>,
            },
            {
              title: "پست گزارش‌شده",
              render: (_, row) =>
                row.post ? (
                  <Space>
                    <span>{row.post.title}</span>
                    {row.post.hidden && <Tag color="red">پنهان</Tag>}
                  </Space>
                ) : (
                  <Tag>حذف‌شده</Tag>
                ),
            },
            {
              title: "گزارش‌دهنده",
              width: 150,
              render: (_, row) => `${row.user.name}`,
            },
            {
              title: "وضعیت",
              width: 110,
              render: (_, row) => (
                <Tag color={row.resolved ? "green" : "volcano"}>
                  {row.resolved ? "بسته‌شده" : "باز"}
                </Tag>
              ),
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 240,
              render: (_, row) => (
                <Space size="small">
                  {canUpdate && !row.resolved && (
                    <>
                      <Button
                        size="small"
                        icon={<CheckOutlined />}
                        onClick={() => void handleResolve(row.id)}
                      >
                        بستن
                      </Button>
                      <Button
                        size="small"
                        danger
                        icon={<EyeInvisibleOutlined />}
                        onClick={() => void handleResolve(row.id, true)}
                      >
                        پنهان + بستن
                      </Button>
                    </>
                  )}
                  {canDelete && (
                    <Popconfirm title={S.common.confirmDelete} onConfirm={() => void handleDelete(row.id)}>
                      <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};
