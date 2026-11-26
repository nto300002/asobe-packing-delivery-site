import { requireChatGPTUser } from "@/app/chatgpt-auth";
import StaffManager from "./staff-manager";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  await requireChatGPTUser("/staff");
  return <StaffManager />;
}
