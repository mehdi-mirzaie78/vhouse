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
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { ContentCoverButton } from "../components/ContentCoverButton";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface ArticleRow {
  id: string;
  cover?: { id: string } | null;
  slug: string;
  title: string;
  summary: string;
  body: string;
  kind: "blog" | "story" | "idea" | "podcast" | "guide";
  published: boolean;
  featured: boolean;
  premium: boolean;
  audioUrl: string;
  projectSlug: string;
  createdAt: string;
  updatedAt: string;
  author?: { name: string; handle: string };
}

export const ArticlesPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canCreate = hasPermission(identity, "articles.create");
  const canUpdate = hasPermission(identity, "articles.update");
  const canDelete = hasPermission(identity, "articles.delete");

  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string | undefined>();
  const [publishedFilter, setPublishedFilter] = useState<string | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ArticleRow | null>(null);
  const [form] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<ArticleRow>({
    resource: "articles",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        ...(kindFilter ? [{ field: "kind", operator: "eq" as const, value: kindFilter }] : []),
        ...(publishedFilter ? [{ field: "published", operator: "eq" as const, value: publishedFilter }] : []),
      ],
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.setFieldsValue({
      kind: "blog",
      published: false,
      featured: false,
      premium: false,
      audioUrl: "",
      projectSlug: "",
    });
    setModalOpen(true);
  };

  const openEdit = (row: ArticleRow) => {
    setEditing(row);
    form.setFieldsValue({
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      body: row.body,
      kind: row.kind,
      published: row.published,
      featured: row.featured,
      premium: row.premium,
      audioUrl: row.audioUrl ?? "",
      projectSlug: row.projectSlug ?? "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (editing) {
        await customMutate({
          url: `${apiUrl}/admin/articles/${editing.id}`,
          method: "patch",
          values,
        });
        message.success(S.common.savedSuccess);
      } else {
        await customMutate({
          url: `${apiUrl}/admin/articles`,
          method: "post",
          values,
        });
        message.success(S.common.createdSuccess);
      }
      setModalOpen(false);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const quickToggle = async (row: ArticleRow, patch: Partial<Pick<ArticleRow, "published" | "featured" | "premium">>) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/articles/${row.id}`,
        method: "patch",
        values: patch,
      });
      message.success(S.common.savedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/articles/${id}`,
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
        title={S.nav.articles}
        subtitle="مدیریت پست‌های بلاگ، داستان‌ها، گزارش‌های ایده، راهنماها و پادکست‌ها"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
              {S.common.refresh}
            </Button>
            {canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                مقاله یا پست بلاگ جدید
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
            placeholder="جستجو در عنوان، خلاصه یا slug..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
          <Select
            allowClear
            placeholder="نوع محتوا"
            value={kindFilter}
            onChange={setKindFilter}
            style={{ width: 170 }}
            options={[
              { value: "blog", label: enumLabel("blog") },
              { value: "story", label: enumLabel("story") },
              { value: "idea", label: enumLabel("idea") },
              { value: "guide", label: enumLabel("guide") },
              { value: "podcast", label: enumLabel("podcast") },
            ]}
          />
          <Select
            allowClear
            placeholder="وضعیت انتشار"
            value={publishedFilter}
            onChange={setPublishedFilter}
            style={{ width: 160 }}
            options={[
              { value: "true", label: "منتشرشده" },
              { value: "false", label: "پیش‌نویس" },
            ]}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 920 }}
          columns={[
            {
              title: "عنوان",
              render: (_, row) => (
                <div>
                  <strong>{row.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }} dir="ltr">
                    /{row.kind === "blog" ? "blog" : "stories"}/{row.slug}
                  </div>
                </div>
              ),
            },
            {
              title: "نوع",
              width: 120,
              render: (_, row) => <Tag color="purple">{enumLabel(row.kind)}</Tag>,
            },
            {
              title: "نویسنده",
              width: 140,
              render: (_, row) => row.author?.name ?? "—",
            },
            {
              title: "منتشرشده",
              width: 100,
              render: (_, row) => (
                <Switch
                  size="small"
                  checked={row.published}
                  disabled={!canUpdate}
                  onChange={(checked) => void quickToggle(row, { published: checked })}
                />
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
                  onChange={(checked) => void quickToggle(row, { featured: checked })}
                />
              ),
            },
            {
              title: "پلاس",
              width: 90,
              render: (_, row) => (
                <Switch
                  size="small"
                  checked={row.premium}
                  disabled={!canUpdate}
                  onChange={(checked) => void quickToggle(row, { premium: checked })}
                />
              ),
            },
            {
              title: S.common.updatedAt,
              width: 120,
              render: (_, row) => formatJalali(row.updatedAt),
            },
            {
              title: S.common.actions,
              width: 130,
              render: (_, row) => (
                <Space size="small" wrap>
                  {canUpdate && <ContentCoverButton kind="articles" id={row.id} hasCover={Boolean(row.cover)} onChange={() => void tableQuery.refetch()} />}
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
        title={editing ? `ویرایش: ${editing.title}` : "ایجاد مقاله یا پست بلاگ جدید"}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSubmit()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
        width={740}
      >
        <Form form={form} layout="vertical">
          <Space style={{ display: "flex", width: "100%" }} align="start">
            <Form.Item name="title" label="عنوان" rules={[{ required: true }]} style={{ flex: 2 }}>
              <Input />
            </Form.Item>
            <Form.Item
              name="slug"
              label="نشانی (slug)"
              rules={[{ required: true, pattern: /^[a-z0-9-]{2,100}$/, message: "فقط حروف کوچک انگلیسی، عدد و خط تیره" }]}
              style={{ flex: 1 }}
            >
              <Input dir="ltr" placeholder="my-blog-post" />
            </Form.Item>
            <Form.Item name="kind" label="نوع" rules={[{ required: true }]} style={{ width: 150 }}>
              <Select
                options={[
                  { value: "blog", label: enumLabel("blog") },
                  { value: "story", label: enumLabel("story") },
                  { value: "idea", label: enumLabel("idea") },
                  { value: "guide", label: enumLabel("guide") },
                  { value: "podcast", label: enumLabel("podcast") },
                ]}
              />
            </Form.Item>
          </Space>

          <Form.Item name="summary" label="خلاصه" rules={[{ required: true, min: 8 }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="body" label="متن کامل" rules={[{ required: true, min: 2 }]}>
            <Input.TextArea rows={7} />
          </Form.Item>

          <Space style={{ display: "flex", width: "100%" }}>
            <Form.Item name="projectSlug" label="slug پروژه مرتبط (اختیاری)" style={{ flex: 1 }}>
              <Input dir="ltr" placeholder="hamnevesht" />
            </Form.Item>
            <Form.Item name="audioUrl" label="لینک فایل صوتی پادکست (اختیاری)" style={{ flex: 1 }}>
              <Input dir="ltr" placeholder="https://..." />
            </Form.Item>
          </Space>

          <Space size="large">
            <Form.Item name="published" label="منتشرشده" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="featured" label="ویژه" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="premium" label="مخصوص پلاس" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  );
};
