import { useEffect, useMemo, useState } from "react";
import { useApiUrl, useCustom, useCustomMutation, useGetIdentity } from "@refinedev/core";
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { DeleteOutlined, PlusOutlined, ReloadOutlined, SaveOutlined } from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { extractErrorMessage, S } from "../i18n/fa";
import { isSuperAdmin, type AdminIdentity, type RoleSummary } from "../lib/adminAccess";

interface PermissionDef {
  key: string;
  resource: string;
  action: string;
  domain: string;
  label: string;
  description: string;
}

interface RoleItem extends RoleSummary {
  userCount: number;
}

const DOMAIN_LABELS: Record<string, string> = {
  system: "سیستم و دسترسی‌ها",
  content: "محتوا و محصولات",
  community: "جامعه و کاربران",
  growth: "رشد و درآمد",
  platform: "پلتفرم و MCP",
};

const COLOR_OPTIONS = [
  { value: "volcano", label: "قرمز/نارنجی (volcano)" },
  { value: "orange", label: "نارنجی (orange)" },
  { value: "purple", label: "بنفش (purple)" },
  { value: "blue", label: "آبی (blue)" },
  { value: "cyan", label: "فیروزه‌ای (cyan)" },
  { value: "green", label: "سبز (green)" },
  { value: "gold", label: "طلایی (gold)" },
  { value: "magenta", label: "سرخابی (magenta)" },
  { value: "default", label: "خاکستری (default)" },
];

export const RbacPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const actorIsSuperAdmin = isSuperAdmin(identity);

  const [selectedRoleKey, setSelectedRoleKey] = useState<string | undefined>();
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm();
  const [detailsForm] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const rolesQuery = useCustom<{ data: RoleItem[] }>({
    url: `${apiUrl}/admin/rbac/roles`,
    method: "get",
  });
  const permsQuery = useCustom<{ data: PermissionDef[] }>({
    url: `${apiUrl}/admin/rbac/permissions`,
    method: "get",
  });

  const roles = rolesQuery.data?.data?.data ?? [];
  const permissions = permsQuery.data?.data?.data ?? [];
  const selectedRole = roles.find((r) => r.key === selectedRoleKey);

  useEffect(() => {
    if (!selectedRole && roles.length > 0) {
      setSelectedRoleKey(roles[0].key);
    }
  }, [roles, selectedRole]);

  useEffect(() => {
    if (!selectedRole) return;
    setDraftPermissions(selectedRole.permissions ?? []);
    detailsForm.setFieldsValue({
      name: selectedRole.name,
      description: selectedRole.description ?? "",
      color: selectedRole.color || "blue",
    });
  }, [selectedRole, detailsForm]);

  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return permissions
      .filter((p) => domainFilter === "all" || p.domain === domainFilter)
      .filter(
        (p) =>
          !q ||
          p.key.toLowerCase().includes(q) ||
          p.label.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      );
  }, [domainFilter, permissions, search]);

  const togglePermission = (permKey: string, checked: boolean) => {
    setDraftPermissions((prev) =>
      checked ? [...new Set([...prev, permKey])] : prev.filter((item) => item !== permKey),
    );
  };

  const isLockedRole =
    selectedRole?.key === "super_admin" ||
    (selectedRole?.key === "admin" && !actorIsSuperAdmin);

  const handleSaveRole = async () => {
    if (!selectedRole) return;
    try {
      const details = await detailsForm.validateFields();
      await customMutate({
        url: `${apiUrl}/admin/rbac/roles/${selectedRole.id}`,
        method: "patch",
        values: {
          ...details,
          ...(isLockedRole ? {} : { permissions: draftPermissions }),
        },
      });
      message.success(S.common.savedSuccess);
      void rolesQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleCreateRole = async () => {
    try {
      const values = await createForm.validateFields();
      const res = await customMutate({
        url: `${apiUrl}/admin/rbac/roles`,
        method: "post",
        values,
      });
      message.success(S.common.createdSuccess);
      setCreateOpen(false);
      createForm.resetFields();
      const createdKey = (res?.data as { key?: string })?.key;
      await rolesQuery.refetch();
      if (createdKey) setSelectedRoleKey(createdKey);
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDeleteRole = async () => {
    if (!selectedRole || selectedRole.isSystem) return;
    try {
      await customMutate({
        url: `${apiUrl}/admin/rbac/roles/${selectedRole.id}`,
        method: "delete",
        values: {},
      });
      message.success(S.common.deletedSuccess);
      setSelectedRoleKey(undefined);
      void rolesQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="vh-page">
      <AdminPageHeader
        title={S.rbac.title}
        subtitle="تعریف نقش‌های جدید، تنظیم ماتریس مجوزها و فعال‌سازی دسترسی MCP ادمین"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void rolesQuery.refetch()}>
              {S.common.refresh}
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              {S.rbac.newRole}
            </Button>
          </Space>
        }
      />

      <Card>
        <div className="vh-toolbar" style={{ justifyContent: "space-between" }}>
          <Space wrap>
            <Typography.Text strong>انتخاب نقش:</Typography.Text>
            <Select
              style={{ width: 280 }}
              value={selectedRoleKey}
              onChange={setSelectedRoleKey}
              options={roles.map((r) => ({
                value: r.key,
                label: `${r.name} (${r.key}) · ${r.userCount} کاربر`,
              }))}
            />
            {selectedRole && (
              <>
                <Tag color={selectedRole.color || "default"}>{selectedRole.name}</Tag>
                <Tag>{selectedRole.isSystem ? S.rbac.systemRole : S.rbac.customRole}</Tag>
                <Tag>{selectedRole.userCount} کاربر</Tag>
              </>
            )}
          </Space>

          <Space>
            {selectedRole && !selectedRole.isSystem && (
              <Popconfirm title={S.common.confirmDelete} onConfirm={() => void handleDeleteRole()}>
                <Button danger icon={<DeleteOutlined />}>
                  حذف نقش
                </Button>
              </Popconfirm>
            )}
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={isMutating}
              disabled={!selectedRole}
              onClick={() => void handleSaveRole()}
            >
              {S.rbac.savePermissions}
            </Button>
          </Space>
        </div>

        {selectedRole && (
          <Form form={detailsForm} layout="inline" style={{ marginBottom: 16, rowGap: 12 }}>
            <Form.Item name="name" label={S.rbac.roleName} rules={[{ required: true }]}>
              <Input style={{ width: 200 }} />
            </Form.Item>
            <Form.Item name="description" label={S.rbac.description}>
              <Input style={{ width: 300 }} />
            </Form.Item>
            <Form.Item name="color" label={S.rbac.color}>
              <Select style={{ width: 180 }} options={COLOR_OPTIONS} />
            </Form.Item>
          </Form>
        )}

        {isLockedRole && (
          <Alert
            type="info"
            showIcon
            message="مجوزهای نقش سوپر ادمین همیشه شامل تمام دسترسی‌های سیستم است و قابل محدود کردن نیست."
            style={{ marginBottom: 16 }}
          />
        )}

        <div className="vh-toolbar">
          <Input
            allowClear
            placeholder="جستجو در مجوزها..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 260 }}
          />
          <Select
            value={domainFilter}
            onChange={setDomainFilter}
            style={{ width: 200 }}
            options={[
              { value: "all", label: "همه حوزه‌ها" },
              ...Object.entries(DOMAIN_LABELS).map(([value, label]) => ({ value, label })),
            ]}
          />
          {!isLockedRole && (
            <Space>
              <Button
                size="small"
                onClick={() =>
                  setDraftPermissions((prev) => [
                    ...new Set([...prev, ...filteredPermissions.map((p) => p.key)]),
                  ])
                }
              >
                انتخاب همه موارد فیلترشده
              </Button>
              <Button
                size="small"
                onClick={() =>
                  setDraftPermissions((prev) =>
                    prev.filter((k) => !filteredPermissions.some((p) => p.key === k)),
                  )
                }
              >
                لغو انتخاب فیلترشده‌ها
              </Button>
            </Space>
          )}
        </div>

        <Table
          size="small"
          rowKey="key"
          pagination={false}
          dataSource={filteredPermissions}
          columns={[
            {
              title: "فعال",
              width: 70,
              render: (_, perm) => (
                <Checkbox
                  disabled={isLockedRole}
                  checked={draftPermissions.includes(perm.key)}
                  onChange={(e) => togglePermission(perm.key, e.target.checked)}
                />
              ),
            },
            {
              title: "مجوز",
              render: (_, perm) => (
                <div>
                  <strong>{perm.label}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }}>
                    {perm.description}
                  </div>
                </div>
              ),
            },
            {
              title: "کلید",
              width: 180,
              render: (_, perm) => (
                <Tag style={{ direction: "ltr" }}>{perm.key}</Tag>
              ),
            },
            {
              title: "حوزه",
              width: 150,
              render: (_, perm) => <Tag color="blue">{DOMAIN_LABELS[perm.domain] ?? perm.domain}</Tag>,
            },
          ]}
        />
      </Card>

      <Modal
        open={createOpen}
        title={S.rbac.newRole}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreateRole()}
        confirmLoading={isMutating}
        okText={S.common.create}
        cancelText={S.common.cancel}
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{
            color: "blue",
            permissions: ["admin.access", "dashboard.read"],
          }}
        >
          <Form.Item
            name="key"
            label={S.rbac.roleKey}
            rules={[
              { required: true },
              {
                pattern: /^[a-z0-9][a-z0-9_-]{1,47}$/,
                message: "فقط حروف انگلیسی کوچک، عدد، خط تیره و زیرخط مجاز است.",
              },
            ]}
          >
            <Input dir="ltr" placeholder="content_reviewer" />
          </Form.Item>
          <Form.Item name="name" label={S.rbac.roleName} rules={[{ required: true }]}>
            <Input placeholder="ناظر محتوا" />
          </Form.Item>
          <Form.Item name="description" label={S.rbac.description}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="color" label={S.rbac.color}>
            <Select options={COLOR_OPTIONS} />
          </Form.Item>
          <Form.Item name="permissions" label="مجوزهای اولیه">
            <Select
              mode="multiple"
              optionFilterProp="label"
              options={permissions.map((p) => ({
                value: p.key,
                label: `${p.label} (${p.key})`,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
