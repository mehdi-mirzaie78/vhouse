import { useMemo, useState } from "react";
import { useTable } from "@refinedev/antd";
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
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { AdminPageHeader } from "../components/AdminPageHeader";
import { enumLabel, extractErrorMessage, formatJalali, S } from "../i18n/fa";
import { hasPermission, isSuperAdmin, type AdminIdentity, type RoleSummary } from "../lib/adminAccess";

interface AdminUserRow {
  id: string;
  name: string;
  handle: string;
  email: string;
  bio: string;
  skills: string;
  lookingFor: string;
  availability: string;
  contactUrl: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  roles: RoleSummary[];
  roleKeys: string[];
  permissions: string[];
  isAdmin: boolean;
  canUseAdminMcp: boolean;
  projectCount: number;
  postCount: number;
  setupCount: number;
}

export const UsersPage = () => {
  const { message } = App.useApp();
  const apiUrl = useApiUrl();
  const { data: identity } = useGetIdentity<AdminIdentity>();
  const canUpdate = hasPermission(identity, "users.update");
  const canDelete = hasPermission(identity, "users.delete");
  const canManageRbac = hasPermission(identity, "rbac.manage");
  const actorIsSuperAdmin = isSuperAdmin(identity);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string | undefined>(undefined);
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [rolesModalUser, setRolesModalUser] = useState<AdminUserRow | null>(null);
  const [selectedRoleKeys, setSelectedRoleKeys] = useState<string[]>([]);
  const [editForm] = Form.useForm();
  const { mutateAsync: customMutate, isLoading: isMutating } = useCustomMutation();

  const rolesQuery = useCustom<{ data: RoleSummary[] }>({
    url: `${apiUrl}/admin/rbac/roles`,
    method: "get",
  });
  const allRoles = rolesQuery.data?.data?.data ?? [];

  const { tableProps, tableQuery } = useTable<AdminUserRow>({
    resource: "users",
    syncWithLocation: false,
    filters: {
      permanent: [
        ...(search.trim() ? [{ field: "search", operator: "contains" as const, value: search.trim() }] : []),
        ...(roleFilter ? [{ field: "role", operator: "eq" as const, value: roleFilter }] : []),
      ],
    },
  });

  const openEditUser = (record: AdminUserRow) => {
    setEditingUser(record);
    editForm.setFieldsValue({
      name: record.name,
      handle: record.handle,
      bio: record.bio,
      skills: record.skills,
      lookingFor: record.lookingFor,
      availability: record.availability,
      contactUrl: record.contactUrl,
      emailVerified: Boolean(record.emailVerifiedAt),
    });
  };

  const openRolesModal = (record: AdminUserRow) => {
    setRolesModalUser(record);
    setSelectedRoleKeys(record.roleKeys ?? []);
  };

  const previewPermissions = useMemo(() => {
    const perms = new Set<string>();
    for (const role of allRoles) {
      if (selectedRoleKeys.includes(role.key)) {
        for (const p of role.permissions) perms.add(p);
      }
    }
    return [...perms];
  }, [allRoles, selectedRoleKeys]);

  const handleSaveProfile = async () => {
    if (!editingUser) return;
    try {
      const values = await editForm.validateFields();
      await customMutate({
        url: `${apiUrl}/admin/users/${editingUser.id}`,
        method: "patch",
        values,
      });
      message.success(S.common.savedSuccess);
      setEditingUser(null);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleSaveRoles = async () => {
    if (!rolesModalUser) return;
    try {
      await customMutate({
        url: `${apiUrl}/admin/users/${rolesModalUser.id}/roles`,
        method: "put",
        values: { roleKeys: selectedRoleKeys },
      });
      message.success("نقش‌های کاربر با موفقیت به‌روزرسانی شد.");
      setRolesModalUser(null);
      void tableQuery.refetch();
    } catch (err) {
      message.error(extractErrorMessage(err));
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      await customMutate({
        url: `${apiUrl}/admin/users/${id}`,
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
        title={S.nav.users}
        subtitle="مدیریت حساب‌ها و تخصیص چند نقش همزمان به هر کاربر"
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
            placeholder="جستجو بر اساس نام، نام کاربری یا ایمیل..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 320 }}
          />
          <Select
            allowClear
            placeholder="فیلتر بر اساس نقش"
            value={roleFilter}
            onChange={setRoleFilter}
            style={{ width: 220 }}
            options={allRoles.map((role) => ({
              value: role.key,
              label: `${role.name} (${role.key})`,
            }))}
          />
        </div>

        <Table
          {...tableProps}
          rowKey="id"
          scroll={{ x: 960 }}
          columns={[
            {
              title: "کاربر",
              render: (_, row) => (
                <div>
                  <strong>{row.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--vh-ink-muted)" }} dir="ltr">
                    @{row.handle} · {row.email}
                  </div>
                </div>
              ),
            },
            {
              title: "نقش‌های فعال",
              render: (_, row) => (
                <Space wrap size={[4, 4]}>
                  {row.roles.length > 0 ? (
                    row.roles.map((role) => (
                      <Tag key={role.id} color={role.color || "blue"}>
                        {role.name}
                      </Tag>
                    ))
                  ) : (
                    <Tag>بدون نقش</Tag>
                  )}
                </Space>
              ),
            },
            {
              title: "MCP ادمین",
              width: 110,
              render: (_, row) =>
                row.canUseAdminMcp ? (
                  <Tag color="green">فعال</Tag>
                ) : (
                  <Tag>غیرفعال</Tag>
                ),
            },
            {
              title: "فعالیت",
              width: 180,
              render: (_, row) => (
                <Space size="small">
                  <Tag>{row.projectCount} پروژه</Tag>
                  <Tag>{row.postCount} پست</Tag>
                  <Tag>{row.setupCount} ستاپ</Tag>
                </Space>
              ),
            },
            {
              title: "وضعیت همکاری",
              width: 150,
              render: (_, row) => <Tag>{enumLabel(row.availability)}</Tag>,
            },
            {
              title: S.common.createdAt,
              width: 120,
              render: (_, row) => formatJalali(row.createdAt),
            },
            {
              title: S.common.actions,
              width: 240,
              render: (_, row) => (
                <Space size="small">
                  {canManageRbac && (
                    <Button
                      size="small"
                      icon={<SafetyCertificateOutlined />}
                      onClick={() => openRolesModal(row)}
                    >
                      نقش‌ها
                    </Button>
                  )}
                  {canUpdate && (
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => openEditUser(row)}
                    />
                  )}
                  {canDelete && row.id !== identity?.id && (
                    <Popconfirm
                      title={S.common.confirmDelete}
                      onConfirm={() => void handleDeleteUser(row.id)}
                    >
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
        open={Boolean(editingUser)}
        title={`ویرایش کاربر: ${editingUser?.name ?? ""}`}
        onCancel={() => setEditingUser(null)}
        onOk={() => void handleSaveProfile()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
      >
        <Form form={editForm} layout="vertical">
          <Form.Item name="name" label="نام" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="handle" label="نام کاربری (Handle)" rules={[{ required: true }]}>
            <Input dir="ltr" />
          </Form.Item>
          <Form.Item name="bio" label="معرفی کوتاه">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="skills" label="مهارت‌ها">
            <Input />
          </Form.Item>
          <Form.Item name="availability" label="وضعیت همکاری">
            <Select
              options={[
                { value: "not_looking", label: enumLabel("not_looking") },
                { value: "open", label: enumLabel("open") },
                { value: "cofounder", label: enumLabel("cofounder") },
                { value: "feedback", label: enumLabel("feedback") },
              ]}
            />
          </Form.Item>
          <Form.Item name="emailVerified" label="تأیید ایمیل" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(rolesModalUser)}
        title={`${S.rbac.assignRolesTitle}: ${rolesModalUser?.name ?? ""}`}
        onCancel={() => setRolesModalUser(null)}
        onOk={() => void handleSaveRoles()}
        confirmLoading={isMutating}
        okText={S.common.save}
        cancelText={S.common.cancel}
        width={620}
      >
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Alert
            type="info"
            showIcon
            message="می‌توانید چند نقش همزمان به کاربر اختصاص دهید. دسترسی نهایی کاربر، اجتماع تمام مجوزهای نقش‌های انتخاب‌شده است."
          />
          <Checkbox.Group
            value={selectedRoleKeys}
            onChange={(values) => setSelectedRoleKeys(values.map(String))}
            style={{ width: "100%" }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {allRoles.map((role) => {
                const disabled = role.key === "super_admin" && !actorIsSuperAdmin;
                return (
                  <div
                    key={role.id}
                    style={{
                      border: "1px solid var(--vh-border)",
                      borderRadius: 12,
                      padding: "10px 14px",
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <Checkbox value={role.key} disabled={disabled}>
                      <Space>
                        <Tag color={role.color || "blue"}>{role.name}</Tag>
                        <Typography.Text type="secondary" dir="ltr">
                          {role.key}
                        </Typography.Text>
                      </Space>
                      {role.description && (
                        <div style={{ fontSize: 12, color: "var(--vh-ink-muted)", marginTop: 4 }}>
                          {role.description}
                        </div>
                      )}
                    </Checkbox>
                    <Tag>{role.permissions.length} مجوز</Tag>
                  </div>
                );
              })}
            </div>
          </Checkbox.Group>

          <div>
            <Typography.Text strong style={{ display: "block", marginBottom: 6 }}>
              {S.rbac.effectivePermissions} ({previewPermissions.length})
            </Typography.Text>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxHeight: 140, overflowY: "auto" }}>
              {previewPermissions.map((perm) => (
                <Tag key={perm} style={{ fontSize: 11, direction: "ltr" }}>
                  {perm}
                </Tag>
              ))}
            </div>
          </div>
        </Space>
      </Modal>
    </div>
  );
};
