import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Input, Popconfirm, Space, Table, Tag } from "antd";
import { DeleteOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface ReplyRow {
  id: string;
  body: string;
  createdAt: string;
  votes: number;
  childCount: number;
  maker: { name: string; handle: string };
  post?: { id: string; title: string };
}

export const RepliesPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canDelete = hasPermission(identity, "replies.delete");
  const [search, setSearch] = useState("");
  const { mutateAsync: customMutate } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<ReplyRow>({
    resource: "replies",
    syncWithLocation: false,
    filters: {
      permanent: search.trim()
        ? [{ field: "search", operator: "contains" as const, value: search.trim() }]
        : [],
    },
  });

  const handleDelete = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/replies/${id}`,
        method: "delete",
        values: {},
      });
      message.success(S.common.deletedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.replies}
        subtitle="مشاهده و مدیریت دیدگاه‌ها و پاسخ‌های ثبت‌شده در جامعه"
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
            placeholder="جستجو در متن پاسخ‌ها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 300 }}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 820 }}
          columns={[
            {
              title: "متن پاسخ",
              dataIndex: "body",
              render: (text: string) => <div style={{ maxWidth: 420 }}>{text}</div>,
            },
            {
              title: "پست مرتبط",
              render: (_, row) => row.post?.title ?? "—",
            },
            {
              title: "نویسنده",
              width: 160,
              render: (_, row) => `${row.maker.name} (@${row.maker.handle})`,
            },
            {
              title: "آمار",
              width: 120,
              render: (_, row) => (
                <Space size="small">
                  <Tag>{row.votes} رای</Tag>
                  <Tag>{row.childCount} زیرپاسخ</Tag>
                </Space>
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
