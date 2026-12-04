import { redirect } from "next/navigation";

export default function HospitalsRootRedirect() {
  redirect("/hospitals/login");
}
