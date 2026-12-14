import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { App, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tag } from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface GroupRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  kind: "topic" | "peer";
  capacity: number;
  memberCount: number;
  postCount: number;
  createdAt: string;
  owner: { name: string; handle: string };
}

export const GroupsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canCreate = hasPermission(identity, "groups.create");
  const canUpdate = hasPermission(identity, "groups.update");
  const canDelete = hasPermission(identity, "groups.delete");

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GroupRow | null>(null);
  const [form] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<GroupRow>({
    resource: "groups",
    syncWithLocation: false,
    filters: {
      permanent: search.trim()
        ? [{ field: "search", operator: "contains" as const, value: search.trim() }]
        : [],
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ kind: "topic", capacity: 50 });
    setModalOpen(true);
  };

  const openEdit = (row: GroupRow) => {
    setEditing(row);
    form.setFieldsValue(row);
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (editing) {
        await customMutate({ url: `${apiUrl}/admin/groups/${editing.id}`, method: "patch", values });
        message.success(S.common.savedSuccess);
      } else {
        await customMutate({ url: `${apiUrl}/admin/groups`, method: "post", values });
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
      await customMutate({ url: `${apiUrl}/admin/groups/${id}`, method: "delete", values: {} });
      message.success(S.common.deletedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.groups}
        subtitle="مدیریت گروه‌های تخصصی و گروه‌های همتا"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
              {S.common.refresh}
            </Button>
            {canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                گروه جدید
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
            placeholder="جستجو در گروه‌ها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 820 }}
          columns={[
            {
              title: "نام گروه",
              render: (_, row) => (
                <div>
                  <strong>{row.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }} dir="ltr">
                    /{row.slug}
                  </div>
                </div>
              ),
            },
            {
              title: "نوع",
              width: 110,
              render: (_, row) => <Tag color="purple">{enumLabel(row.kind)}</Tag>,
            },
            {
              title: "اعضا / ظرفیت",
              width: 140,
              render: (_, row) => `${row.memberCount} / ${row.capacity}`,
            },
            {
              title: "پست‌ها",
              width: 90,
              dataIndex: "postCount",
            },
            {
              title: "مدیر گروه",
              width: 150,
              render: (_, row) => `${row.owner.name}`,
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
        title={editing ? `ویرایش گروه: ${editing.name}` : "گروه جدید"}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSave()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="نام گروه" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="slug"
            label="نشانی (slug)"
            rules={[{ required: true, pattern: /^[a-z0-9-]{2,100}$/ }]}
          >
            <Input dir="ltr" />
          </Form.Item>
          <Form.Item name="description" label="توضیحات" rules={[{ required: true, min: 8 }]}>
            <Input.TextArea rows={3} />
          </Form.Item>
          <Space style={{ display: "flex" }}>
            <Form.Item name="kind" label="نوع" style={{ flex: 1 }}>
              <Select
                options={[
                  { value: "topic", label: enumLabel("topic") },
                  { value: "peer", label: enumLabel("peer") },
                ]}
              />
            </Form.Item>
            <Form.Item name="capacity" label="ظرفیت" style={{ flex: 1 }}>
              <InputNumber min={2} max={500} style={{ width: "100%" }} />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  );
};
