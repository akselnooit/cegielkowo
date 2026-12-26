import { redirect } from "next/navigation";
import { LoginDoor } from "@/components/door/login-door";
import { isDevLoginOn } from "@/server/auth/dev-login";
import { currentPlayer } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if ((await currentPlayer()) !== null) redirect("/");
  return <LoginDoor testPlayers={isDevLoginOn()} />;
}
