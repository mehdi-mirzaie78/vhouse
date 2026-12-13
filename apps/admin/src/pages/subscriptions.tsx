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
import { DeleteOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface SubscriptionRow {
  id: string;
  userId: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  user: { id: string; name: string; handle: string; email: string };
}

export const SubscriptionsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canUpdate = hasPermission(identity, "subscriptions.update");
  const canDelete = hasPermission(identity, "subscriptions.delete");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const { tableProps, tableQuery } = useTable<SubscriptionRow>({
    resource: "subscriptions",
    syncWithLocation: false,
    filters: {
      permanent: search.trim()
        ? [{ field: "search", operator: "contains" as const, value: search.trim() }]
        : [],
    },
  });

  const handleCreateOrUpdate = async () => {
    try {
      const values = await form.validateFields();
      await customMutate({
        url: `${apiUrl}/admin/subscriptions`,
        method: "post",
        values,
      });
      message.success(S.common.savedSuccess);
      setModalOpen(false);
      form.resetFields();
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleStatusChange = async (userId: string, status: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/subscriptions/${userId}`,
        method: "patch",
        values: { status },
      });
      message.success(S.common.savedSuccess);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDelete = async (userId: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/subscriptions/${userId}`,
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
        title={S.nav.subscriptions}
        subtitle="مدیریت اشتراک‌های پلاس کاربران و اعطای دستی اشتراک"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void tableQuery.refetch()}>
              {S.common.refresh}
            </Button>
            {canUpdate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
                ثبت / تمدید اشتراک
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
            placeholder="جستجو بر اساس نام، نام کاربری یا ایمیل..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 300 }}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="userId"
          scroll={{ x: 800 }}
          columns={[
            {
              title: "کاربر",
              render: (_, row) => (
                <div>
                  <strong>{row.user.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }} dir="ltr">
                    @{row.user.handle} · {row.user.email}
                  </div>
                </div>
              ),
            },
            {
              title: S.common.status,
              width: 160,
              render: (_, row) =>
                canUpdate ? (
                  <Select
                    size="small"
                    value={row.status}
                    style={{ width: 130 }}
                    onChange={(val) => void handleStatusChange(row.userId, val)}
                    options={["trial", "active", "cancelled", "expired"].map((v) => ({
                      value: v,
                      label: enumLabel(v),
                    }))}
                  />
                ) : (
                  <Tag>{enumLabel(row.status)}</Tag>
                ),
            },
            {
              title: "تاریخ انقضا",
              width: 140,
              render: (_, row) => formatJalali(row.expiresAt),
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
                  <Popconfirm
                    title={S.common.confirmDelete}
                    onConfirm={() => void handleDelete(row.userId)}
                  >
                    <Button size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                ) : null,
            },
          ]}
        />
      </Card>

      <Modal
        open={modalOpen}
        title="اعطا یا تمدید اشتراک پلاس"
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleCreateOrUpdate()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
      >
        <Form form={form} layout="vertical" initialValues={{ status: "active", days: 30 }}>
          <Form.Item
            name="handle"
            label="نام کاربری (Handle)"
            rules={[{ required: true, message: "نام کاربری را وارد کنید." }]}
          >
            <Input dir="ltr" placeholder="sara-moradi" />
          </Form.Item>
          <Form.Item name="status" label="وضعیت">
            <Select
              options={["active", "trial", "cancelled", "expired"].map((v) => ({
                value: v,
                label: enumLabel(v),
              }))}
            />
          </Form.Item>
          <Form.Item name="days" label="مدت اعتبار (روز)">
            <InputNumber min={1} max={3650} style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
