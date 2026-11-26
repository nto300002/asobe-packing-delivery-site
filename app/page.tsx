import { requireChatGPTUser, chatGPTSignOutPath } from "@/app/chatgpt-auth";
import PackingClient from "@/app/packing-client";

export const dynamic = "force-dynamic";

export default async function Home() {
  await requireChatGPTUser("/");
  return <PackingClient signOutPath={chatGPTSignOutPath("/")} />;
}
