import { redirect } from "../../../lib/locale-redirect";

export default async function DashboardProfilePage() {
  await redirect("/profile/edit");
}
