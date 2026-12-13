import { useLogout } from "@refinedev/core";
import { Alert, Avatar, Button, Divider, Drawer, Space, Tag, Typography } from "antd";
import { LogoutOutlined, RobotOutlined, SafetyCertificateOutlined, UserOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router";
import { S } from "../i18n/fa";
import type { AdminIdentity } from "../lib/adminAccess";

interface ProfileDrawerProps {
  open: boolean;
  user?: AdminIdentity | null;
  onClose: () => void;
}

export const ProfileDrawer = ({ open, user, onClose }: ProfileDrawerProps) => {
  const navigate = useNavigate();
  const { mutate: logout, isLoading } = useLogout();

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={S.profile.title}
      width={380}
    >
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Avatar size={52} src={user?.avatar} icon={!user?.avatar ? <UserOutlined /> : undefined} />
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>
              {user?.name ?? S.app.adminFallback}
            </Typography.Title>
            <Typography.Text type="secondary" dir="ltr">
              @{user?.handle ?? "admin"}
            </Typography.Text>
          </div>
        </div>

        <Alert
          type={user?.canUseAdminMcp ? "success" : "info"}
          showIcon
          icon={<RobotOutlined />}
          message={user?.canUseAdminMcp ? S.profile.mcpActive : S.profile.mcpInactive}
          action={
            <Button
              size="small"
              type="link"
              onClick={() => {
                onClose();
                navigate("/agents");
              }}
            >
              {S.profile.openAgents}
            </Button>
          }
        />

        <div>
          <Typography.Text strong style={{ display: "block", marginBottom: 8 }}>
            <SafetyCertificateOutlined /> {S.profile.roles}
          </Typography.Text>
          <Space wrap size={[6, 6]}>
            {(user?.roles ?? []).length > 0 ? (
              user?.roles?.map((role) => (
                <Tag key={role.id} color={role.color || "blue"}>
                  {role.name} ({role.key})
                </Tag>
              ))
            ) : (
              <Tag>{S.app.adminFallback}</Tag>
            )}
          </Space>
        </div>

        <Divider style={{ marginBlock: 8 }} />

        <div>
          <Typography.Text strong style={{ display: "block", marginBottom: 8 }}>
            {S.profile.permissions} ({user?.permissions?.length ?? 0})
          </Typography.Text>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 220, overflowY: "auto" }}>
            {(user?.permissions ?? []).map((perm) => (
              <Tag key={perm} style={{ fontSize: 11, direction: "ltr" }}>
                {perm}
              </Tag>
            ))}
          </div>
        </div>

        <Divider style={{ marginBlock: 8 }} />

        <Button
          danger
          block
          icon={<LogoutOutlined />}
          loading={isLoading}
          onClick={() => logout()}
        >
          {S.nav.logout}
        </Button>
      </Space>
    </Drawer>
  );
};
