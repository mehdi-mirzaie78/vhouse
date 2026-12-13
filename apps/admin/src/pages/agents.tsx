import { useEffect, useState } from "react";
import { useApiUrl, useCustom, useCustomMutation, useGetIdentity } from "@refinedev/core";
import { Alert, App, Button, Card, Popconfirm, Space, Table, Tabs, Tag, Typography } from "antd";
import { CopyOutlined, ReloadOutlined, RobotOutlined, StopOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, type AdminIdentity } from "../lib/adminAccess";

interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  user: { id: string; name: string; handle: string };
}

interface DraftRow {
  id: string;
  kind: string;
  status: string;
  revision: number;
  createdAt: string;
  expiresAt: string;
  user: { id: string; name: string; handle: string };
}

const ADMIN_MCP_TOOLS: Array<{ name: string; domain: string; permission: string; description: string }> = [
  { name: "admin_get_overview", domain: "سیستم", permission: "dashboard.read", description: "دریافت آمار کلی و وضعیت تمام بخش‌های سایت" },
  { name: "admin_list_articles / admin_get_article", domain: "بلاگ و مقالات", permission: "articles.read", description: "مشاهده لیست و جزئیات تمام مقالات بلاگ، داستان و پادکست" },
  { name: "admin_save_article", domain: "بلاگ و مقالات", permission: "articles.create", description: "ایجاد یا ویرایش مقاله بلاگ، داستان، راهنما یا پادکست" },
  { name: "admin_delete_article", domain: "بلاگ و مقالات", permission: "articles.delete", description: "حذف مقاله بلاگ یا مجله" },
  { name: "admin_list_projects / admin_get_project", domain: "پروژه‌ها", permission: "projects.read", description: "مشاهده همه پروژه‌های کاربران" },
  { name: "admin_update_project / admin_delete_project", domain: "پروژه‌ها", permission: "projects.update", description: "ویرایش یا حذف پروژه توسط ادمین" },
  { name: "admin_list_users / admin_get_user / admin_update_user", domain: "کاربران", permission: "users.read", description: "مشاهده و ویرایش کاربران" },
  { name: "admin_list_roles / admin_save_role / admin_delete_role / admin_set_user_roles", domain: "نقش‌ها (RBAC)", permission: "rbac.manage", description: "مدیریت نقش‌ها و تخصیص چند نقش همزمان به کاربران" },
  { name: "admin_list_posts / admin_create_post / admin_moderate_post / admin_delete_post", domain: "جامعه", permission: "posts.read", description: "مدیریت و مودریشن پست‌های جامعه" },
  { name: "admin_list_replies / admin_delete_reply", domain: "جامعه", permission: "replies.read", description: "مدیریت دیدگاه‌ها و پاسخ‌ها" },
  { name: "admin_list_setups / admin_create_setup / admin_update_setup / admin_delete_setup", domain: "ستاپ‌ها", permission: "setups.read", description: "مدیریت ستاپ‌های هوش مصنوعی" },
  { name: "admin_list_groups / admin_create_group / admin_update_group / admin_delete_group", domain: "گروه‌ها", permission: "groups.read", description: "مدیریت گروه‌های جامعه" },
  { name: "admin_list_reports / admin_resolve_report", domain: "گزارش‌ها", permission: "reports.read", description: "بررسی و بستن گزارش‌های تخلف" },
  { name: "admin_get_newsletter / admin_create_newsletter_issue / admin_send_newsletter_issue", domain: "خبرنامه", permission: "newsletter.read", description: "مدیریت و ارسال خبرنامه هفتگی" },
  { name: "admin_list_advertising / admin_update_advertising_status", domain: "تبلیغات", permission: "advertising.read", description: "مدیریت درخواست‌های تبلیغات" },
  { name: "admin_list_subscriptions / admin_upsert_subscription", domain: "اشتراک‌ها", permission: "subscriptions.read", description: "مدیریت اشتراک‌های پلاس کاربران" },
];

export const AgentsPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canManageAgents = hasPermission(identity, "agents.manage");
  const [mcpEndpoint, setMcpEndpoint] = useState("http://localhost:3000/api/mcp");
  const { mutateAsync: customMutate } = useCustomMutation();

  useEffect(() => {
    fetch("/.well-known/oauth-protected-resource/api/mcp")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.resource) setMcpEndpoint(data.resource);
      })
      .catch(() => undefined);
  }, []);

  const keysQuery = useCustom<{ data: ApiKeyRow[] }>({
    url: `${apiUrl}/admin/agents/api-keys?limit=100`,
    method: "get",
  });
  const draftsQuery = useCustom<{ data: DraftRow[] }>({
    url: `${apiUrl}/admin/agents/drafts?limit=100`,
    method: "get",
  });

  const refreshAll = () => {
    void keysQuery.refetch();
    void draftsQuery.refetch();
  };

  const revokeKey = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/agents/api-keys/${id}`,
        method: "delete",
        values: {},
      });
      message.success("کلید ایجنت با موفقیت لغو شد.");
      refreshAll();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      message.success("کپی شد.");
    } catch {
      message.warning("امکان کپی خودکار وجود ندارد.");
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.nav.agents}
        subtitle="اتصال MCP ادمین به کل بخش‌های وی‌هاوس، ابزارهای مجاز و کلیدهای ایجنت کاربران"
        extra={
          <Button icon={<ReloadOutlined />} onClick={refreshAll}>
            {S.common.refresh}
          </Button>
        }
      />

      <Alert
        type={identity?.canUseAdminMcp ? "success" : "warning"}
        showIcon
        icon={<RobotOutlined />}
        message={
          identity?.canUseAdminMcp
            ? "دسترسی MCP ادمین برای حساب شما فعال است. پس از اتصال کلاینت MCP با همین حساب، ابزارهای همه بخش‌های مجاز (بلاگ، پروژه‌ها، کاربران، نقش‌ها، جامعه، خبرنامه و...) در دسترس هستند."
            : "دسترسی MCP ادمین برای نقش‌های فعلی شما فعال نیست. برای فعال‌سازی، مجوز mcp.admin را به نقش اضافه کنید."
        }
      />

      <Card title="راهنمای اتصال کلاینت‌های MCP ادمین">
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <div>
            <Typography.Text strong>آدرس سرور MCP:</Typography.Text>
            <div className="vh-code-block" style={{ marginTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>{mcpEndpoint}</span>
              <Button size="small" icon={<CopyOutlined />} onClick={() => void copyText(mcpEndpoint)}>
                کپی
              </Button>
            </div>
          </div>
          <div>
            <Typography.Text strong>اتصال سریع در Codex و Claude Code:</Typography.Text>
            <div className="vh-code-block" style={{ marginTop: 6 }}>
              {`codex mcp add vhouse --url ${mcpEndpoint}\nclaude mcp add --transport http vhouse ${mcpEndpoint}`}
            </div>
          </div>
        </Space>
      </Card>

      <Card>
        <Tabs
          items={[
            {
              key: "tools",
              label: `ابزارهای MCP ادمین (${ADMIN_MCP_TOOLS.length})`,
              children: (
                <Table
                  rowKey="name"
                  pagination={false}
                  dataSource={ADMIN_MCP_TOOLS}
                  columns={[
                    {
                      title: "ابزار MCP",
                      dataIndex: "name",
                      render: (v: string) => <Tag dir="ltr" color="blue">{v}</Tag>,
                    },
                    { title: "بخش", dataIndex: "domain", width: 140 },
                    {
                      title: "مجوز لازم",
                      dataIndex: "permission",
                      width: 170,
                      render: (v: string) => <Tag dir="ltr">{v}</Tag>,
                    },
                    {
                      title: "وضعیت برای شما",
                      width: 140,
                      render: (_, row) =>
                        identity?.canUseAdminMcp && hasPermission(identity, row.permission) ? (
                          <Tag color="green">فعال</Tag>
                        ) : (
                          <Tag>غیرفعال</Tag>
                        ),
                    },
                    { title: "توضیح", dataIndex: "description" },
                  ]}
                />
              ),
            },
            {
              key: "keys",
              label: `کلیدهای API کاربران (${keysQuery.data?.data?.data?.length ?? 0})`,
              children: (
                <Table
                  rowKey="id"
                  dataSource={keysQuery.data?.data?.data ?? []}
                  pagination={{ pageSize: 20 }}
                  columns={[
                    { title: "نام کلید", dataIndex: "name" },
                    {
                      title: "کاربر",
                      render: (_, row) => `${row.user.name} (@${row.user.handle})`,
                    },
                    { title: "پیشوند", dataIndex: "prefix", render: (v: string) => <span dir="ltr">{v}</span> },
                    {
                      title: "وضعیت",
                      render: (_, row) =>
                        row.revokedAt ? (
                          <Tag color="red">لغوشده</Tag>
                        ) : (
                          <Tag color="green">فعال</Tag>
                        ),
                    },
                    { title: "انقضا", render: (_, row) => formatJalali(row.expiresAt) },
                    {
                      title: S.common.actions,
                      render: (_, row) =>
                        canManageAgents && !row.revokedAt ? (
                          <Popconfirm
                            title="آیا از لغو این کلید مطمئن هستید؟"
                            onConfirm={() => void revokeKey(row.id)}
                          >
                            <Button size="small" danger icon={<StopOutlined />}>
                              لغو
                            </Button>
                          </Popconfirm>
                        ) : null,
                    },
                  ]}
                />
              ),
            },
            {
              key: "drafts",
              label: `پیش‌نویس‌های MCP (${draftsQuery.data?.data?.data?.length ?? 0})`,
              children: (
                <Table
                  rowKey="id"
                  dataSource={draftsQuery.data?.data?.data ?? []}
                  pagination={{ pageSize: 20 }}
                  columns={[
                    { title: "نوع", dataIndex: "kind", render: (v: string) => <Tag dir="ltr">{v}</Tag> },
                    { title: "وضعیت", dataIndex: "status", render: (v: string) => <Tag>{v}</Tag> },
                    { title: "کاربر", render: (_, row) => `${row.user.name} (@${row.user.handle})` },
                    { title: "نسخه", dataIndex: "revision", width: 80 },
                    { title: S.common.createdAt, render: (_, row) => formatJalali(row.createdAt, true) },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};
