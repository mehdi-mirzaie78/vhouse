import { useState } from "react";
import { useTable } from "@refinedev/antd";
import { useApiUrl, useCustomMutation, useGetIdentity } from "@refinedev/core";
import {
  App,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import { DeleteOutlined, EditOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface ProjectRow {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  kind?: string | null;
  stage: string;
  website: string;
  repositoryUrl?: string | null;
  tags: string[];
  votes: number;
  demoVotes: number;
  createdAt: string;
  maker: { name: string; handle: string };
}

export const ProjectsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canUpdate = hasPermission(identity, "projects.update");
  const canDelete = hasPermission(identity, "projects.delete");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>();
  const [stageFilter, setStageFilter] = useState<string | undefined>();
  const [editing, setEditing] = useState<ProjectRow | null>(null);
  const [form] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<ProjectRow>({
    resource: "projects",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        ...(categoryFilter ? [{ field: "category", operator: "eq" as const, value: categoryFilter }] : []),
        ...(stageFilter ? [{ field: "stage", operator: "eq" as const, value: stageFilter }] : []),
      ],
    },
  });

  const openEdit = (row: ProjectRow) => {
    setEditing(row);
    form.setFieldsValue({
      name: row.name,
      tagline: row.tagline,
      description: row.description,
      category: row.category,
      kind: row.kind ?? null,
      stage: row.stage,
      website: row.website,
      repositoryUrl: row.repositoryUrl ?? "",
      demoVotes: row.demoVotes ?? 0,
    });
  };

  const handleSave = async () => {
    if (!editing) return;
    try {
      const values = await form.validateFields();
      await customMutate({
        url: `${apiUrl}/admin/projects/${editing.id}`,
        method: "patch",
        values: {
          ...values,
          repositoryUrl: values.repositoryUrl?.trim() ? values.repositoryUrl.trim() : null,
        },
      });
      message.success(S.common.savedSuccess);
      setEditing(null);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/projects/${id}`,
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
        title={S.nav.projects}
        subtitle="مشاهده، ویرایش و مدیریت پروژه‌های منتشرشده در وی‌هاوس"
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
            placeholder="جستجو در نام، slug یا شعار پروژه..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
          <Select
            allowClear
            placeholder="دسته‌بندی"
            value={categoryFilter}
            onChange={setCategoryFilter}
            style={{ width: 160 }}
            options={["dev", "productivity", "design", "ai", "other"].map((v) => ({
              value: v,
              label: enumLabel(v),
            }))}
          />
          <Select
            allowClear
            placeholder="مرحله"
            value={stageFilter}
            onChange={setStageFilter}
            style={{ width: 160 }}
            options={["idea", "building", "beta", "live", "growing", "open-source"].map((v) => ({
              value: v,
              label: enumLabel(v),
            }))}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 900 }}
          columns={[
            {
              title: "پروژه",
              render: (_, row) => (
                <div>
                  <strong>{row.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>{row.tagline}</div>
                </div>
              ),
            },
            {
              title: "سازنده",
              width: 150,
              render: (_, row) => (
                <span>
                  {row.maker.name}{" "}
                  <small style={{ color: "var(--vh-ink-muted)" }} dir="ltr">
                    @{row.maker.handle}
                  </small>
                </span>
              ),
            },
            {
              title: "دسته / مرحله",
              width: 190,
              render: (_, row) => (
                <Space size="small">
                  <Tag>{enumLabel(row.category)}</Tag>
                  <Tag color="blue">{enumLabel(row.stage)}</Tag>
                </Space>
              ),
            },
            {
              title: "رای‌ها",
              width: 90,
              dataIndex: "votes",
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 130,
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
        open={Boolean(editing)}
        title={`ویرایش پروژه: ${editing?.name ?? ""}`}
        onCancel={() => setEditing(null)}
        onOk={() => void handleSave()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
        width={680}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="نام پروژه" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="tagline" label="معرفی کوتاه" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="توضیحات کامل" rules={[{ required: true }]}>
            <Input.TextArea rows={4} />
          </Form.Item>
          <Space style={{ display: "flex" }}>
            <Form.Item name="category" label="دسته‌بندی" style={{ flex: 1 }}>
              <Select
                options={["dev", "productivity", "design", "ai", "other"].map((v) => ({
                  value: v,
                  label: enumLabel(v),
                }))}
              />
            </Form.Item>
            <Form.Item name="stage" label="مرحله" style={{ flex: 1 }}>
              <Select
                options={["idea", "building", "beta", "live", "growing", "open-source"].map((v) => ({
                  value: v,
                  label: enumLabel(v),
                }))}
              />
            </Form.Item>
            <Form.Item name="kind" label="نوع" style={{ flex: 1 }}>
              <Select
                allowClear
                options={[
                  { value: "web", label: "وب" },
                  { value: "mobile", label: "موبایل" },
                  { value: "game", label: "بازی" },
                ]}
              />
            </Form.Item>
          </Space>
          <Space style={{ display: "flex" }}>
            <Form.Item name="website" label="وب‌سایت" style={{ flex: 2 }}>
              <Input dir="ltr" />
            </Form.Item>
            <Form.Item name="demoVotes" label="رای پایه دمو" style={{ flex: 1 }}>
              <InputNumber min={0} max={100000} style={{ width: "100%" }} />
            </Form.Item>
          </Space>
          <Form.Item name="repositoryUrl" label="مخزن گیت‌هاب">
            <Input dir="ltr" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
