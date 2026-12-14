import { useState } from "react";
import { useApiUrl, useCustom, useCustomMutation, useGetIdentity } from "@refinedev/core";
import {
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface NewsletterOverview {
  activeSubscribers: number;
  totalSubscribers: number;
  schedule: { id: string; enabled: boolean; nextRunAt: string; lastRunAt: string | null } | null;
  issues: Array<{ id: string; subject: string; body: string; createdAt: string; sentAt: string | null }>;
  outbox: Array<{ id: string; issueId: string; email: string; body: string; createdAt: string }>;
}

interface SubscriberRow {
  email: string;
  active: boolean;
  createdAt: string;
}

export const NewsletterPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canCreate = hasPermission(identity, "newsletter.create");
  const canUpdate = hasPermission(identity, "newsletter.update");
  const canDelete = hasPermission(identity, "newsletter.delete");
  const canSend = hasPermission(identity, "newsletter.manage");

  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null);
  const [issueForm] = Form.useForm();
  const [scheduleForm] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const overviewQuery = useCustom<NewsletterOverview>({
    url: `${apiUrl}/admin/newsletter/overview`,
    method: "get",
  });
  const subscribersQuery = useCustom<{ data: SubscriberRow[] }>({
    url: `${apiUrl}/admin/newsletter/subscribers?limit=100`,
    method: "get",
  });

  const overview = overviewQuery.data?.data;
  const subscribers = subscribersQuery.data?.data?.data ?? [];

  const refreshAll = () => {
    void overviewQuery.refetch();
    void subscribersQuery.refetch();
  };

  const generateDigest = async () => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/newsletter/issues`,
        method: "post",
        values: { mode: "digest" },
      });
      message.success("پیش‌نویس خلاصه هفتگی ساخته شد.");
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const openCustomCreate = () => {
    setEditingIssueId(null);
    issueForm.resetFields();
    setIssueModalOpen(true);
  };

  const openIssueEdit = (issue: { id: string; subject: string; body: string }) => {
    setEditingIssueId(issue.id);
    issueForm.setFieldsValue({ subject: issue.subject, body: issue.body });
    setIssueModalOpen(true);
  };

  const saveIssue = async () => {
    try {
      const values = await issueForm.validateFields();
      if (editingIssueId) {
        await customMutate({
          url: `${apiUrl}/admin/newsletter/issues/${editingIssueId}`,
          method: "patch",
          values,
        });
      } else {
        await customMutate({
          url: `${apiUrl}/admin/newsletter/issues`,
          method: "post",
          values: { mode: "custom", ...values },
        });
      }
      message.success(S.common.savedSuccess);
      setIssueModalOpen(false);
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const sendIssue = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/newsletter/issues/${id}/send`,
        method: "post",
        values: {},
      });
      message.success("شماره خبرنامه به صندوق خروجی ارسال شد.");
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const deleteIssue = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/newsletter/issues/${id}`,
        method: "delete",
        values: {},
      });
      message.success(S.common.deletedSuccess);
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const saveSchedule = async () => {
    try {
      const values = await scheduleForm.validateFields();
      await customMutate({
        url: `${apiUrl}/admin/newsletter/schedule`,
        method: "put",
        values: {
          enabled: Boolean(values.enabled),
          nextRunAt: new Date(values.nextRunAt).toISOString(),
        },
      });
      message.success(S.common.savedSuccess);
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const toggleSubscriber = async (email: string, active: boolean) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/newsletter/subscribers/${encodeURIComponent(email)}`,
        method: "patch",
        values: { active },
      });
      message.success(S.common.savedSuccess);
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const deleteSubscriber = async (email: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/newsletter/subscribers/${encodeURIComponent(email)}`,
        method: "delete",
        values: {},
      });
      message.success(S.common.deletedSuccess);
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.newsletter}
        subtitle={`مشترکین فعال: ${overview?.activeSubscribers ?? 0} از ${overview?.totalSubscribers ?? 0}`}
        extra={
          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={refreshAll}>
              {S.common.refresh}
            </Button>
            {canCreate && (
              <>
                <Button icon={<ThunderboltOutlined />} onClick={() => void generateDigest()}>
                  تولید خلاصه هفتگی
                </Button>
                <Button type="primary" icon={<PlusOutlined />} onClick={openCustomCreate}>
                  شماره جدید
                </Button>
              </>
            )}
          </Space>
        }
      />

      <Card>
        <Tabs
          items={[
            {
              key: "issues",
              label: `شماره‌ها (${overview?.issues.length ?? 0})`,
              children: (
                <Table
                  rowKey="id"
                  dataSource={overview?.issues ?? []}
                  pagination={false}
                  columns={[
                    { title: "موضوع", dataIndex: "subject" },
                    {
                      title: "وضعیت",
                      width: 140,
                      render: (_, row) =>
                        row.sentAt ? (
                          <Tag color="green">ارسال‌شده ({formatJalali(row.sentAt)})</Tag>
                        ) : (
                          <Tag color="gold">پیش‌نویس</Tag>
                        ),
                    },
                    {
                      title: S.common.createdAt,
                      width: 130,
                      render: (_, row) => formatJalali(row.createdAt),
                    },
                    {
                      title: S.common.actions,
                      width: 200,
                      render: (_, row) => (
                        <Space size="small">
                          {canUpdate && !row.sentAt && (
                            <Button
                              size="small"
                              icon={<EditOutlined />}
                              onClick={() => openIssueEdit(row)}
                            />
                          )}
                          {canSend && !row.sentAt && (
                            <Button
                              size="small"
                              type="primary"
                              icon={<SendOutlined />}
                              onClick={() => void sendIssue(row.id)}
                            >
                              ارسال
                            </Button>
                          )}
                          {canDelete && (
                            <Popconfirm title={S.common.confirmDelete} onConfirm={() => void deleteIssue(row.id)}>
                              <Button size="small" danger icon={<DeleteOutlined />} />
                            </Popconfirm>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                />
              ),
            },
            {
              key: "subscribers",
              label: `مشترکین (${subscribers.length})`,
              children: (
                <Table
                  rowKey="email"
                  dataSource={subscribers}
                  pagination={{ pageSize: 20 }}
                  columns={[
                    { title: "ایمیل", dataIndex: "email", render: (v: string) => <span dir="ltr">{v}</span> },
                    {
                      title: "فعال",
                      width: 110,
                      render: (_, row) => (
                        <Switch
                          size="small"
                          checked={row.active}
                          disabled={!canUpdate}
                          onChange={(checked) => void toggleSubscriber(row.email, checked)}
                        />
                      ),
                    },
                    {
                      title: S.common.createdAt,
                      width: 130,
                      render: (_, row) => formatJalali(row.createdAt),
                    },
                    {
                      title: S.common.actions,
                      width: 90,
                      render: (_, row) =>
                        canDelete ? (
                          <Popconfirm
                            title={S.common.confirmDelete}
                            onConfirm={() => void deleteSubscriber(row.email)}
                          >
                            <Button size="small" danger icon={<DeleteOutlined />} />
                          </Popconfirm>
                        ) : null,
                    },
                  ]}
                />
              ),
            },
            {
              key: "schedule",
              label: "زمان‌بندی هفتگی",
              children: (
                <Form
                  form={scheduleForm}
                  layout="vertical"
                  style={{ maxWidth: 420 }}
                  initialValues={{
                    enabled: overview?.schedule?.enabled ?? false,
                    nextRunAt: overview?.schedule?.nextRunAt
                      ? new Date(overview.schedule.nextRunAt).toISOString().slice(0, 16)
                      : new Date(Date.now() + 86400000).toISOString().slice(0, 16),
                  }}
                >
                  <Form.Item name="enabled" label="فعال‌سازی ارسال خودکار هفتگی" valuePropName="checked">
                    <Switch disabled={!canUpdate} />
                  </Form.Item>
                  <Form.Item name="nextRunAt" label="زمان اجرای بعدی (UTC / محلی)" rules={[{ required: true }]}>
                    <Input type="datetime-local" dir="ltr" disabled={!canUpdate} />
                  </Form.Item>
                  {overview?.schedule?.lastRunAt && (
                    <Typography.Paragraph type="secondary">
                      آخرین اجرا: {formatJalali(overview.schedule.lastRunAt, true)}
                    </Typography.Paragraph>
                  )}
                  {canUpdate && (
                    <Button type="primary" loading={isMutating} onClick={() => void saveSchedule()}>
                      ذخیره زمان‌بندی
                    </Button>
                  )}
                </Form>
              ),
            },
            {
              key: "outbox",
              label: `صندوق خروجی محلی (${overview?.outbox.length ?? 0})`,
              children: (
                <Table
                  rowKey="id"
                  dataSource={overview?.outbox ?? []}
                  pagination={{ pageSize: 15 }}
                  columns={[
                    { title: "گیرنده", dataIndex: "email", width: 220, render: (v: string) => <span dir="ltr">{v}</span> },
                    { title: "متن ایمیل", dataIndex: "body" },
                    { title: "زمان", width: 140, render: (_, row) => formatJalali(row.createdAt, true) },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={issueModalOpen}
        title={editingIssueId ? "ویرایش شماره خبرنامه" : "ایجاد شماره خبرنامه"}
        onCancel={() => setIssueModalOpen(false)}
        onOk={() => void saveIssue()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
        width={640}
      >
        <Form form={issueForm} layout="vertical">
          <Form.Item name="subject" label="موضوع ایمیل" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="body" label="متن خبرنامه" rules={[{ required: true }]}>
            <Input.TextArea rows={8} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
