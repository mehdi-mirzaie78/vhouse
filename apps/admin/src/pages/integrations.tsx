import { useState } from "react";
import { useApiUrl, useCustom, useCustomMutation, useGetIdentity } from "@refinedev/core";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import {
  ApiOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
} from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface DeliveryRow {
  id: string;
  event: string;
  entityId: string;
  projectName: string;
  status: "queued" | "sending" | "sent" | "failed";
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
  createdAt: string;
}

interface IntegrationRow {
  id: string;
  provider: string;
  name: string;
  target: string;
  enabled: boolean;
  hasToken: boolean;
  events: string[];
  counts: { queued: number; sending: number; sent: number; failed: number };
  deliveries: DeliveryRow[];
}

interface IntegrationFormValues {
  name: string;
  target: string;
  botToken: string;
  events: string[];
}

const eventLabels: Record<string, string> = {
  "project.created": "پروژه‌های جدید",
  "tool.published": "ابزارهای تازه تأییدشده",
  "article.published": "مطالب تازه منتشرشدهٔ بلاگ",
};
const eventOptions = Object.entries(eventLabels).map(([value, label]) => ({ value, label }));

const statusLabel: Record<DeliveryRow["status"], { text: string; color: string }> = {
  queued: { text: "در صف", color: "blue" },
  sending: { text: "در حال ارسال", color: "processing" },
  sent: { text: "ارسال شد", color: "green" },
  failed: { text: "ناموفق", color: "red" },
};

export const IntegrationsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canManage = hasPermission(identity, "integrations.manage");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IntegrationRow | null>(null);
  const [form] = Form.useForm<IntegrationFormValues>();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();
  const integrationsQuery = useCustom<{ data: IntegrationRow[] }>({
    url: `${apiUrl}/admin/integrations`,
    method: "get",
  });
  const integrations = integrationsQuery.data?.data?.data ?? [];

  const refresh = () => void integrationsQuery.refetch();
  const endpoint = (path: string) => `${apiUrl}/admin/integrations${path}`;

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEdit = (row: IntegrationRow) => {
    setEditing(row);
    form.resetFields();
    form.setFieldsValue({ name: row.name, target: row.target, botToken: "", events: row.events });
    setModalOpen(true);
  };

  const saveIntegration = async () => {
    const values = form.getFieldsValue();
    const name = values.name?.trim();
    const target = values.target?.trim();
    const botToken = values.botToken?.trim();
    const events = values.events ?? [];
    const changes: Partial<IntegrationFormValues> = editing ? {
      ...(name !== editing.name ? { name } : {}),
      ...(target !== editing.target ? { target } : {}),
      ...(botToken ? { botToken } : {}),
      ...(events.length !== editing.events.length || events.some((event) => !editing.events.includes(event))
        ? { events }
        : {}),
    } : {};
    const changedFields = Object.keys(changes);
    if (editing && changedFields.length === 0) {
      setModalOpen(false);
      return;
    }
    try {
      await form.validateFields(editing ? changedFields : undefined);
    } catch {
      // Form.Item displays validation errors next to the affected input.
      return;
    }
    try {
      if (editing) {
        await customMutate({
          url: endpoint(`/telegram/${editing.id}`),
          method: "patch",
          values: changes,
        });
      } else {
        await customMutate({ url: endpoint("/telegram"), method: "post", values });
      }
      message.success(editing ? "تنظیمات کانال ذخیره شد." : "کانال تلگرام ثبت شد. حالا اتصال را بررسی و فعال کنید.");
      form.resetFields(["botToken"]);
      setModalOpen(false);
      refresh();
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  const toggleIntegration = async (row: IntegrationRow, enabled: boolean) => {
    try {
      const response = await customMutate({
        url: endpoint(`/telegram/${row.id}`),
        method: "patch",
        values: { enabled },
      });
      const queued = response.data?.queuedHistoricalCount ?? 0;
      message.success(enabled
        ? (queued ? `کانال فعال شد؛ ${queued} پروژه به صف اضافه شد.` : "کانال فعال شد.")
        : "ارسال خودکار به این کانال متوقف شد.");
      refresh();
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  const verifyIntegration = async (row: IntegrationRow) => {
    try {
      const response = await customMutate({
        url: endpoint(`/telegram/${row.id}/verify`),
        method: "post",
        values: {},
      });
      message.success(`اتصال تایید شد: ${response.data?.channel ?? row.target}`);
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  const syncProjects = async (row: IntegrationRow) => {
    try {
      const response = await customMutate({
        url: endpoint(`/telegram/${row.id}/sync-projects`),
        method: "post",
        values: {},
      });
      message.success(`${response.data?.queued ?? 0} پروژه جدید یا ناموفق به صف اضافه شد.`);
      refresh();
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  const retryFailed = async (row: IntegrationRow) => {
    try {
      const response = await customMutate({
        url: endpoint(`/telegram/${row.id}/retry-failed`),
        method: "post",
        values: {},
      });
      message.success(`${response.data?.queued ?? 0} ارسال ناموفق دوباره در صف قرار گرفت.`);
      refresh();
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  const removeIntegration = async (row: IntegrationRow) => {
    try {
      await customMutate({ url: endpoint(`/telegram/${row.id}`), method: "delete", values: {} });
      message.success("اتصال کانال حذف شد.");
      refresh();
    } catch (error) {
      message.error(extractErrorMessage(error));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.integrations}
        subtitle="انتخاب محتوایی که به هر کانال تلگرام ارسال می‌شود"
        extra={(
          <Space>
            <Button icon={<ReloadOutlined />} onClick={refresh}>{S.common.refresh}</Button>
            {canManage && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>ثبت کانال تلگرام</Button>}
          </Space>
        )}
      />

      <Alert
        type="info"
        showIcon
        icon={<ApiOutlined />}
        message="برای اتصال، ربات را به کانال اضافه و ادمین کنید و اجازه انتشار پست بدهید. شناسه عددی کانال مثل ‎-100… یا نام عمومی مثل ‎@vhouseorg پذیرفته می‌شود."
        description="توکن ربات در پایگاه داده رمزگذاری می‌شود."
        style={{ marginBottom: 16 }}
      />

      {!integrations.length && !integrationsQuery.isLoading ? (
        <Card>
          <Typography.Paragraph>هنوز کانالی ثبت نشده است. کانال را ثبت کنید، اتصال را بررسی کنید و سپس فعالش کنید. اگر پروژه‌ها را انتخاب کنی، فعال‌سازی پروژه‌های موجود را هم به صف اضافه می‌کند.</Typography.Paragraph>
          {canManage && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>ثبت کانال تلگرام</Button>}
        </Card>
      ) : (
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          {integrations.map((row) => (
            <Card
              key={row.id}
              loading={integrationsQuery.isLoading}
              title={(
                <Space wrap>
                  <Typography.Text strong>{row.name}</Typography.Text>
                  <Tag color={row.enabled ? "green" : "default"}>{row.enabled ? "فعال" : "خاموش"}</Tag>
                  <Tag>{row.provider === "telegram" ? "Telegram" : row.provider}</Tag>
                </Space>
              )}
              extra={canManage ? (
                <Space wrap>
                  <Typography.Text>{row.enabled ? "ارسال خودکار" : "ارسال متوقف است"}</Typography.Text>
                  <Switch checked={row.enabled} loading={isMutating} onChange={(value) => void toggleIntegration(row, value)} />
                </Space>
              ) : null}
            >
              <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3 }}>
                <Descriptions.Item label="مقصد"><span dir="ltr">{row.target}</span></Descriptions.Item>
                <Descriptions.Item label="توکن">{row.hasToken ? "ثبت شده و رمزگذاری‌شده" : "ثبت نشده"}</Descriptions.Item>
                <Descriptions.Item label="رویدادها">{row.events.map((event) => <Tag key={event}>{eventLabels[event] ?? event}</Tag>)}</Descriptions.Item>
              </Descriptions>

              <Row gutter={[12, 12]} style={{ marginBlock: 12 }}>
                <Col xs={12} sm={6}><Statistic title="در صف" value={row.counts.queued} /></Col>
                <Col xs={12} sm={6}><Statistic title="در حال ارسال" value={row.counts.sending} /></Col>
                <Col xs={12} sm={6}><Statistic title="ارسال‌شده" value={row.counts.sent} /></Col>
                <Col xs={12} sm={6}><Statistic title="ناموفق" value={row.counts.failed} valueStyle={row.counts.failed ? { color: "#cf1322" } : undefined} /></Col>
              </Row>

              <Space wrap style={{ marginBottom: 12 }}>
                <Button icon={<CheckCircleOutlined />} loading={isMutating} onClick={() => void verifyIntegration(row)}>بررسی دسترسی ربات</Button>
                {canManage && <Button icon={<EditOutlined />} onClick={() => openEdit(row)}>ویرایش تنظیمات</Button>}
                {canManage && row.enabled && row.events.includes("project.created") && <Button icon={<SendOutlined />} loading={isMutating} onClick={() => void syncProjects(row)}>همگام‌سازی پروژه‌های موجود</Button>}
                {canManage && row.counts.failed > 0 && <Button onClick={() => void retryFailed(row)}>تلاش دوباره ناموفق‌ها</Button>}
                {canManage && (
                  <Popconfirm title="این اتصال و گزارش ارسال‌هایش حذف شود؟" onConfirm={() => void removeIntegration(row)}>
                    <Button danger icon={<DeleteOutlined />}>حذف کانال</Button>
                  </Popconfirm>
                )}
              </Space>

              <Table<DeliveryRow>
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={row.deliveries}
                locale={{ emptyText: "هنوز ارسالی ثبت نشده است." }}
                columns={[
                  { title: "محتوا", dataIndex: "projectName", ellipsis: true },
                  { title: "رویداد", dataIndex: "event", render: (event: string) => eventLabels[event] ?? event },
                  {
                    title: "وضعیت",
                    dataIndex: "status",
                    width: 130,
                    render: (status: DeliveryRow["status"]) => <Tag color={statusLabel[status]?.color}>{statusLabel[status]?.text ?? status}</Tag>,
                  },
                  { title: "تلاش", dataIndex: "attempts", width: 80 },
                  { title: "آخرین خطا", dataIndex: "lastError", ellipsis: true, render: (value: string | null) => value || "—" },
                  { title: "زمان", dataIndex: "sentAt", width: 150, render: (value: string | null, item: DeliveryRow) => formatJalali(value ?? item.createdAt, true) },
                ]}
              />
            </Card>
          ))}
        </Space>
      )}

      <Modal
        title={editing ? "ویرایش کانال تلگرام" : "ثبت کانال تلگرام"}
        open={modalOpen}
        onCancel={() => {
          form.resetFields(["botToken"]);
          setModalOpen(false);
        }}
        onOk={() => void saveIntegration()}
        okText={editing ? "ذخیره" : "ثبت کانال"}
        cancelText={S.common.cancel}
        confirmLoading={isMutating}
        forceRender
      >
        <Form<IntegrationFormValues> form={form} layout="vertical" initialValues={{ events: ["project.created"] }}>
          <Form.Item name="name" label="نام داخلی اتصال" rules={[{ required: true, whitespace: true, min: 2, max: 80 }]}>
            <Input placeholder="کانال وی‌هاوس" />
          </Form.Item>
          <Form.Item name="target" label="شناسه کانال" rules={[{ required: true }, { pattern: /^(-?\d{5,20}|@[A-Za-z0-9_]{5,32})$/, message: "شناسه عددی یا @username وارد کنید." }]}>
            <Input dir="ltr" placeholder="@vhouseorg یا -1001234567890" />
          </Form.Item>
          <Form.Item name="events" label="محتوای ارسالی" rules={[{ type: "array", required: true, min: 1, message: "حداقل یک نوع محتوا انتخاب کنید." }]}>
            <Select mode="multiple" options={eventOptions} />
          </Form.Item>
          <Form.Item
            name="botToken"
            label="توکن تازه ربات"
            rules={editing ? [{ min: 20, message: "توکن واردشده کوتاه است." }] : [{ required: true, min: 20, message: "توکن ربات را وارد کنید." }]}
            extra={editing ? "برای نگه‌داشتن توکن فعلی این قسمت را خالی بگذارید." : "توکن ربات را از BotFather دریافت کنید."}
          >
            <Input.Password dir="ltr" autoComplete="new-password" placeholder={editing ? "توکن فعلی تغییر نمی‌کند" : "توکن BotFather"} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
