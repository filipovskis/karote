export type User = {
  id: number;
  email: string;
  name: string;
  role: "customer" | "admin";
  is_admin: boolean;
  phone: string;
  phone_verified: boolean;
  address: string;
  lat: string | null;
  lng: string | null;
};

export type Weather = {
  available: boolean;
  description: string;
  temperature_c: number | null;
  wind_kmh: number | null;
  multiplier: string;
  reasons: string[];
  attribution: string;
};

export type RestaurantCard = {
  id: number;
  slug: string;
  name: string;
  cuisine: string;
  emoji: string;
  image_url: string;
  description: string;
  rating: number | null;
  rating_count: number;
  is_open: boolean;
  prep_minutes: number;
  min_order: string;
  address: string;
  is_favorite?: boolean;
  distance_km?: number;
  distance_source?: string;
  eta_minutes?: number;
  delivery_fee?: string;
  base_delivery_fee?: string;
  in_range?: boolean;
  last_order_id?: number;
};

export type Dish = {
  id: number;
  category: number;
  name: string;
  description: string;
  price: string;
  image_url: string;
  is_available: boolean;
  is_vegetarian: boolean;
  is_spicy: boolean;
  position: number;
};

export type MenuCategory = { id: number; name: string; position: number; dishes: Dish[] };

export type RestaurantDetail = RestaurantCard & {
  lat: string;
  lng: string;
  open_time: string;
  close_time: string;
  delivery_radius_km: string;
  menu: MenuCategory[];
  delivery?: {
    distance_km: number;
    distance_source: string;
    eta_minutes: number;
    delivery_fee: string;
    base_delivery_fee: string;
    in_range: boolean;
  };
  weather?: Weather;
};

export type Quote = {
  restaurant_id: number;
  lines: { dish_id: number; name: string; unit_price: string; quantity: number; line_total: string }[];
  subtotal: string;
  distance_km: number;
  distance_source: string;
  eta_minutes: number;
  base_delivery_fee: string;
  delivery_fee: string;
  surge_multiplier: string;
  surge_reasons: string[];
  weather_summary: string;
  service_fee: string;
  total: string;
  in_range: boolean;
  min_order: string;
  is_open: boolean;
};

export type OrderStatus = "pending" | "accepted" | "rejected" | "expired" | "cancelled" | "on_the_way" | "delivered";

export type Order = {
  id: number;
  status: OrderStatus;
  status_label: string;
  sms_code: string;
  restaurant: { id: number; slug: string; name: string; emoji: string; address: string };
  items: { id: number; dish: number | null; name: string; unit_price: string; quantity: number; line_total: string }[];
  address: string;
  address_note: string;
  lat: string;
  lng: string;
  distance_km: string;
  distance_source: string;
  eta_minutes: number;
  subtotal: string;
  base_delivery_fee: string;
  surge_multiplier: string;
  surge_reasons: string[];
  weather_summary: string;
  delivery_fee: string;
  service_fee: string;
  tip: string;
  total: string;
  payment_method: string;
  cash_given: string;
  change_due: string;
  support_status: "none" | "open" | "resolved";
  reject_reason: string;
  rating: { stars: number; comment: string; created_at: string } | null;
  created_at: string;
  responded_at: string | null;
  delivered_at: string | null;
  confirm_deadline: string;
  customer: { id: number; email: string; name: string; phone: string } | null;
};

export type SupportMessage = { id: number; text: string; from_staff: boolean; author_name: string; created_at: string };
