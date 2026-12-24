import {
  Amphora,
  BookMarked,
  CloudMoon,
  Cross,
  Dog,
  Ear,
  Flashlight,
  FlaskConical,
  Ghost,
  Laugh,
  type LucideIcon,
  Music,
  Presentation,
  Radio,
  Toilet,
  UtensilsCrossed,
  Volleyball,
  Zap,
} from "lucide-react";
import type { Role, RoomId } from "@/game/types";

/** Shown in place of pictures that have not been made yet. */
export const ROLE_ICONS: Record<Role, LucideIcon> = {
  LOST_CHILD: Radio,
  GHOST: Ghost,
  GIFTED: Ear,
  ATHLETE: Zap,
  STUDENT: Flashlight,
  TROUBLEMAKER: Laugh,
  DOG: Dog,
};

export const ROOM_ICONS: Record<RoomId, LucideIcon> = {
  CLASSROOM: Presentation,
  RESTROOM: Toilet,
  LIBRARY: BookMarked,
  INFIRMARY: Cross,
  GYM: Volleyball,
  MUSIC_ROOM: Music,
  CANTEEN: UtensilsCrossed,
  SCIENCE_LAB: FlaskConical,
  ROOFTOP: CloudMoon,
};

export const JAR_ICON = Amphora;
