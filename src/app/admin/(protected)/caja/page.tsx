import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default function AdminCashRegisterRedirectPage() {
  redirect("/admin/pos?tab=caja");
}
