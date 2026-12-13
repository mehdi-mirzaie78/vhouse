import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Input, Popconfirm, Select, Space, Table, Tag } from "antd";
import { DeleteOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface AdvertisingRow {
  id: string;
  name: string;
  email: string;
  website: string;
  message: string;
  status: "new" | "contacted" | "accepted" | "declined";
  createdAt: string;
}

const STATUS_COLORS: Record<string, string> = {
  new: "blue",
  contacted: "gold",
  accepted: "green",
  declined: "red",
};

export const AdvertisingPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canUpdate = hasPermission(identity, "advertising.update");
  const canDelete = hasPermission(identity, "advertising.delete");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const { mutateAsync: customMutate } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<AdvertisingRow>({
    resource: "advertising",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        ...(statusFilter ? [{ field: "status", operator: "eq" as const, value: statusFilter }] : []),
      ],
    },
  });

  const changeStatus = async (id: string, status: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/advertising/${id}`,
        method: "patch",
        values: { status },
      });
      message.success(S.common.savedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customMutate({ url: `${apiUrl}/admin/advertising/${id}`, method: "delete", values: {} });
      message.success(S.common.deletedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.advertising}
        subtitle="پیگیری و تغییر وضعیت درخواست‌های تبلیغاتی و اسپانسرشیپ"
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
            placeholder="جستجو..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 260 }}
          />
          <Select
            allowClear
            placeholder="وضعیت"
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 170 }}
            options={["new", "contacted", "accepted", "declined"].map((v) => ({
              value: v,
              label: enumLabel(v),
            }))}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 860 }}
          columns={[
            {
              title: "درخواست‌کننده",
              render: (_, row) => (
                <div>
                  <strong>{row.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }} dir="ltr">
                    {row.email} · {row.website}
                  </div>
                </div>
              ),
            },
            {
              title: "پیام",
              dataIndex: "message",
              render: (text: string) => <div style={{ maxWidth: 340 }}>{text}</div>,
            },
            {
              title: S.common.status,
              width: 170,
              render: (_, row) =>
                canUpdate ? (
                  <Select
                    size="small"
                    value={row.status}
                    style={{ width: 140 }}
                    onChange={(val) => void changeStatus(row.id, val)}
                    options={["new", "contacted", "accepted", "declined"].map((v) => ({
                      value: v,
                      label: enumLabel(v),
                    }))}
                  />
                ) : (
                  <Tag color={STATUS_COLORS[row.status]}>{enumLabel(row.status)}</Tag>
                ),
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 80,
              render: (_, row) =>
                canDelete ? (
                  <Popconfirm title={S.common.confirmDelete} onConfirm={() => void handleDelete(row.id)}>
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                ) : null,
            },
          ]}
        />
      </Card>
    </div>
  );
};
