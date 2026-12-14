import { redirect } from "../../lib/locale-redirect";

export default async function DashboardPage() {
  await redirect("/profile");
}
