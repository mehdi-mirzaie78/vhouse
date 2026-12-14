import { redirect } from "../../lib/locale-redirect";

export default async function LaunchesPage() {
  await redirect("/#launches");
}
