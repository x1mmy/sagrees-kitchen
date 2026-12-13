import type { ClipView } from "@/lib/clips";

export const COURSES = ["mains", "sweets", "bakes", "sides"] as const;
export type Course = (typeof COURSES)[number];

export type Ingredient = {
  numerator: number;
  denominator: number;
  unit: string;
  item: string;
  original_text: string;
};

export type Principal = {
  userId: string | null;
  /** Anonymous visitor. On the example book this is the local sandbox household. */
  preview: boolean;
};

export type BookAccess = "owner" | "reader" | "guest";

export type BookSummary = {
  id: string;
  title: string;
  isExample: boolean;
  access: BookAccess;
  recipeCount: number;
  kitchenCount: number;
};

export type KitchenRef = { id: string; name: string };

export type BookDetail = BookSummary & {
  kitchens: KitchenRef[];
  myKitchenIds: string[];
  canEditTitle: boolean;
  canManageBook: boolean;
};

export type RecipeCard = {
  id: string;
  title: string;
  course: Course;
  minutes: number;
  servings: number;
  cookedCount: number;
  handedDownBy: string;
  recipeBy: string;
  kitchenId: string;
  kitchenName: string;
  favourite: boolean;
  heroUrl: string | null;
  marginNote: string;
  ingredientCount: number;
};

export type RecipeDetail = RecipeCard & {
  version: number;
  ingredients: Ingredient[];
  steps: string[];
  canEdit: boolean;
  deletedAt: number | null;
  bookId: string;
  /** Ready video clips and voice notes, oldest first. */
  clips: ClipView[];
};

export type RecipeInput = {
  kitchenId: string;
  title: string;
  handedDownBy: string;
  recipeBy: string;
  course: Course;
  minutes: number;
  servings: number;
  marginNote: string;
  ingredients: Ingredient[];
  steps: string[];
};

export type RecipeFilters = {
  course?: Course | "all";
  kitchenId?: string;
  query?: string;
};

export type InviteView = {
  id: string;
  createdAt: number;
  revokedAt: number | null;
  redeemedAt: number | null;
  redeemedByName: string | null;
};

export type KitchenAdmin = {
  id: string;
  name: string;
  myRole: "lead" | "cook" | null;
  contentCount: number;
  members: { userId: string; name: string; role: "lead" | "cook" }[];
  pendingRequests: { id: string; userId: string; name: string }[];
};

export type KitchenDesk = {
  access: BookAccess;
  kitchens: KitchenAdmin[];
  invites: InviteView[];
};

export type AlbumPhoto = {
  id: string;
  mediaId: string;
  url: string;
  caption: string;
  meta: string;
  kitchenName: string | null;
};

export type AlbumView = {
  id: string;
  name: string;
  photos: AlbumPhoto[];
};

export const COVER_CLOTHS = [
  { id: "aqua", name: "Pond Aqua", background: "#A5E8F0", color: "#062E36" },
  { id: "blush", name: "Peony Blush", background: "#EFCFD4", color: "#062E36" },
  { id: "leaf", name: "Leaf Green", background: "#3F7D4E", color: "#F2FAFA" },
  { id: "teal", name: "Deep Teal", background: "#0D6977", color: "#F2FAFA" },
] as const;

export type CoverId = (typeof COVER_CLOTHS)[number]["id"];

export type ExportSnapshot = {
  version: 1;
  bookId: string;
  title: string;
  subtitle: string;
  clothId: CoverId;
  bleed: boolean;
  capturedAt: string;
  recipes: Array<{
    id: string;
    title: string;
    course: string;
    kitchenName: string;
    handedDownBy: string;
    recipeBy: string;
    minutes: number;
    servings: number;
    marginNote: string;
    ingredients: string[];
    steps: string[];
    /** Ready videos and voice notes; above zero the printed page gets a QR code. */
    clipCount?: number;
  }>;
  albums: Array<{
    name: string;
    photos: { src: string; caption: string; meta: string }[];
  }>;
};

export function coverById(id: CoverId) {
  return COVER_CLOTHS.find((cloth) => cloth.id === id) ?? COVER_CLOTHS[0];
}
