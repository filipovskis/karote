import { AdminRestaurantEdit } from "@/components/admin/restaurant-edit";

export default async function Page({ params }: PageProps<"/admin/restaurants/[id]">) {
  const { id } = await params;
  return <AdminRestaurantEdit id={Number(id)} />;
}
