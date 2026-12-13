import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from "antd";
import { DeleteOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface PostRow {
  id: string;
  kind: "discussion" | "help" | "update";
  topic?: string | null;
  title: string;
  body: string;
  featured: boolean;
  hidden: boolean;
  votes: number;
  replyCount: number;
  createdAt: string;
  maker: { name: string; handle: string };
  project?: { slug: string; name: string } | null;
}

export const PostsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canCreate = hasPermission(identity, "posts.create");
  const canUpdate = hasPermission(identity, "posts.update");
  const canDelete = hasPermission(identity, "posts.delete");

  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string | undefined>();
  const [hiddenFilter, setHiddenFilter] = useState<string | undefined>();
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<PostRow>({
    resource: "posts",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        ...(kindFilter ? [{ field: "kind", operator: "eq" as const, value: kindFilter }] : []),
        ...(hiddenFilter ? [{ field: "hidden", operator: "eq" as const, value: hiddenFilter }] : []),
      ],
    },
  });

  const toggleFlag = async (row: PostRow, patch: { featured?: boolean; hidden?: boolean }) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/posts/${row.id}`,
        method: "patch",
        values: patch,
      });
      message.success(S.common.savedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      await customMutate({
        url: `${apiUrl}/admin/posts`,
        method: "post",
        values,
      });
      message.success(S.common.createdSuccess);
      setCreateOpen(false);
      form.resetFields();
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/posts/${id}`,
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
        title={S.nav.posts}
        subtitle="بررسی، ویژه کردن، پنهان کردن یا حذف گفت‌وگوهای جامعه"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
              {S.common.refresh}
            </Button>
            {canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
                پست جدید
              </Button>
            )}
          </Space>
        }
      />

      <Card>
        <div className="vh-toolbar">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="جستجو در عنوان یا متن پست..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
          <Select
            allowClear
            placeholder="نوع پست"
            value={kindFilter}
            onChange={setKindFilter}
            style={{ width: 160 }}
            options={["discussion", "help", "update"].map((v) => ({
              value: v,
              label: enumLabel(v),
            }))}
          />
          <Select
            allowClear
            placeholder="وضعیت نمایش"
            value={hiddenFilter}
            onChange={setHiddenFilter}
            style={{ width: 150 }}
            options={[
              { value: "false", label: "نمایش عمومی" },
              { value: "true", label: "پنهان‌شده" },
            ]}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 880 }}
          columns={[
            {
              title: "عنوان",
              render: (_, row) => (
                <div>
                  <strong>{row.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>
                    {row.maker.name} (@{row.maker.handle})
                    {row.project ? ` · ${row.project.name}` : ""}
                  </div>
                </div>
              ),
            },
            {
              title: "نوع",
              width: 120,
              render: (_, row) => <Tag color="blue">{enumLabel(row.kind)}</Tag>,
            },
            {
              title: "تعامل",
              width: 130,
              render: (_, row) => (
                <Space size="small">
                  <Tag>{row.votes} رای</Tag>
                  <Tag>{row.replyCount} پاسخ</Tag>
                </Space>
              ),
            },
            {
              title: "ویژه",
              width: 90,
              render: (_, row) => (
                <Switch
                  size="small"
                  checked={row.featured}
                  disabled={!canUpdate}
                  onChange={(checked) => void toggleFlag(row, { featured: checked })}
                />
              ),
            },
            {
              title: "پنهان",
              width: 90,
              render: (_, row) => (
                <Switch
                  size="small"
                  checked={row.hidden}
                  disabled={!canUpdate}
                  onChange={(checked) => void toggleFlag(row, { hidden: checked })}
                />
              ),
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 90,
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

      <Modal
        open={createOpen}
        title="ایجاد پست جامعه"
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreate()}
        confirmLoading={isMutating}
        okText={S.common.create}
        cancelText={S.common.cancel}
      >
        <Form form={form} layout="vertical" initialValues={{ kind: "discussion", featured: false }}>
          <Form.Item name="kind" label="نوع پست" rules={[{ required: true }]}>
            <Select
              options={["discussion", "help", "update"].map((v) => ({
                value: v,
                label: enumLabel(v),
              }))}
            />
          </Form.Item>
          <Form.Item name="title" label="عنوان" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="body" label="متن" rules={[{ required: true }]}>
            <Input.TextArea rows={5} />
          </Form.Item>
          <Form.Item name="featured" label="ویژه" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
