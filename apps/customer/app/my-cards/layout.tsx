import { reviewAccountTermsBefore } from "@/lib/server/account-terms-navigation";
import type { Viewport } from "next";
export const viewport: Viewport = {
  themeColor: "#071526",
  viewportFit: "cover",
};
export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await reviewAccountTermsBefore("/my-cards");
  return children;
}
