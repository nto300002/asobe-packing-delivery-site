import { requireAuthenticatedUser, signOutPath } from "@/app/chatgpt-auth";
import PackingClient from "@/app/packing-client";

export const dynamic = "force-dynamic";

export default async function Home() {
  await requireAuthenticatedUser("/");
  return <PackingClient signOutPath={signOutPath()} />;
}
