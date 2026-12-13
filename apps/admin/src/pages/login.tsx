import { useState } from "react";
import { useLogin } from "@refinedev/core";
import { Alert, Button, Card, Form, Input, Layout, Typography } from "antd";
import { LockOutlined, MailOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { S } from "../i18n/fa";

export const LoginPage = () => {
  const { mutateAsync: login, isLoading } = useLogin<{ email: string; password: string }>();
  const [error, setError] = useState<string | null>(null);

  const onFinish = async (values: { email: string; password: string }) => {
    setError(null);
    const res = await login(values);
    if (!res.success && res.error?.message) {
      setError(res.error.message);
    }
  };

  return (
    <Layout
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        background:
          "radial-gradient(circle at top right, rgba(252,124,26,0.14), transparent 45%), var(--vh-canvas)",
      }}
    >
      <Card style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 16,
              margin: "0 auto 12px",
              background: "linear-gradient(135deg, #FC7C1A 0%, #E05A00 100%)",
              color: "#fff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
              boxShadow: "0 8px 20px rgba(252,124,26,0.28)",
            }}
          >
            <SafetyCertificateOutlined />
          </div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            {S.auth.title}
          </Typography.Title>
          <Typography.Text type="secondary">{S.auth.subtitle}</Typography.Text>
        </div>

        {error && (
          <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />
        )}

        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item
            name="email"
            label={S.auth.email}
            rules={[
              { required: true, message: "ایمیل را وارد کنید." },
              { type: "email", message: "ایمیل معتبر نیست." },
            ]}
          >
            <Input
              dir="ltr"
              size="large"
              prefix={<MailOutlined />}
              placeholder={S.auth.emailPlaceholder}
            />
          </Form.Item>

          <Form.Item
            name="password"
            label={S.auth.password}
            rules={[{ required: true, message: "گذرواژه را وارد کنید." }]}
          >
            <Input.Password
              dir="ltr"
              size="large"
              prefix={<LockOutlined />}
              placeholder={S.auth.passwordPlaceholder}
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={isLoading}
          >
            {S.auth.submit}
          </Button>
        </Form>

        <Typography.Text
          type="secondary"
          style={{ display: "block", textAlign: "center", marginTop: 16, fontSize: 12 }}
        >
          {S.auth.demoHint}
        </Typography.Text>
      </Card>
    </Layout>
  );
};
