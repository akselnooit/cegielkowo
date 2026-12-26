import { redirect } from "next/navigation";
import { Naming } from "@/components/door/naming";
import { requirePlayer } from "@/server/auth/session";
import { hasVillage } from "@/server/villages";

export const dynamic = "force-dynamic";

/** The first thing everybody does: give a village its name. */
export default async function StartPage() {
  if (await hasVillage(await requirePlayer())) redirect("/");
  return <Naming />;
}
