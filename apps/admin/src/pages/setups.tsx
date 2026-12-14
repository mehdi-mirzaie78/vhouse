import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag } from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface SetupRow {
  id: string;
  category: "skills" | "prompts" | "research" | "design" | "recipes";
  title: string;
  summary: string;
  workflow: string;
  tools: string;
  prompt: string;
  outcome: string;
  voteCount: number;
  createdAt: string;
  maker: { name: string; handle: string };
}

export const SetupsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canCreate = hasPermission(identity, "setups.create");
  const canUpdate = hasPermission(identity, "setups.update");
  const canDelete = hasPermission(identity, "setups.delete");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SetupRow | null>(null);
  const [form] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<SetupRow>({
    resource: "setups",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        ...(categoryFilter ? [{ field: "category", operator: "eq" as const, value: categoryFilter }] : []),
      ],
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ category: "skills" });
    setModalOpen(true);
  };

  const openEdit = (row: SetupRow) => {
    setEditing(row);
    form.setFieldsValue(row);
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (editing) {
        await customMutate({ url: `${apiUrl}/admin/setups/${editing.id}`, method: "patch", values });
        message.success(S.common.savedSuccess);
      } else {
        await customMutate({ url: `${apiUrl}/admin/setups`, method: "post", values });
        message.success(S.common.createdSuccess);
      }
      setModalOpen(false);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customMutate({ url: `${apiUrl}/admin/setups/${id}`, method: "delete", values: {} });
      message.success(S.common.deletedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.setups}
        subtitle="مدیریت مهارت‌ها، پرامپت‌ها و گردش‌کارهای هوش مصنوعی"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
              {S.common.refresh}
            </Button>
            {canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                ستاپ جدید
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
            placeholder="جستجو در ستاپ‌ها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
          <Select
            allowClear
            placeholder="دسته‌بندی"
            value={categoryFilter}
            onChange={setCategoryFilter}
            style={{ width: 170 }}
            options={["skills", "prompts", "research", "design", "recipes"].map((v) => ({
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
              title: "عنوان",
              render: (_, row) => (
                <div>
                  <strong>{row.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>{row.summary}</div>
                </div>
              ),
            },
            {
              title: "دسته",
              width: 120,
              render: (_, row) => <Tag color="cyan">{enumLabel(row.category)}</Tag>,
            },
            {
              title: "سازنده",
              width: 150,
              render: (_, row) => `${row.maker.name}`,
            },
            {
              title: "رای",
              width: 80,
              dataIndex: "voteCount",
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 120,
              render: (_, row) => (
                <Space size="small">
                  {canUpdate && (
                    <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(row)} />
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

      <Modal
        open={modalOpen}
        title={editing ? `ویرایش ستاپ: ${editing.title}` : "ستاپ جدید"}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
        width={680}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="category" label="دسته" rules={[{ required: true }]}>
            <Select
              options={["skills", "prompts", "research", "design", "recipes"].map((v) => ({
                value: v,
                label: enumLabel(v),
              }))}
            />
          </Form.Item>
          <Form.Item name="title" label="عنوان" rules={[{ required: true, min: 4 }]}>
            <Input />
          </Form.Item>
          <Form.Item name="summary" label="خلاصه" rules={[{ required: true, min: 12 }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="workflow" label="گردش کار" rules={[{ required: true, min: 20 }]}>
            <Input.TextArea rows={5} />
          </Form.Item>
          <Form.Item name="tools" label="ابزارها">
            <Input />
          </Form.Item>
          <Form.Item name="prompt" label="پرامپت">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
