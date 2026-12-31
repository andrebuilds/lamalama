import {
  BookOpenIcon,
  CloudRainIcon,
  PawPrintIcon,
  CloudUploadIcon,
  CookieIcon,
  KeyRoundIcon,
  MailCheckIcon,
  MicIcon,
  RocketIcon,
  ScaleIcon,
  ShieldCheckIcon,
  UsersIcon,
  Volume2Icon,
  type LucideIcon,
  VideoIcon,
  ZoomInIcon,
} from "lucide-react"

import type { ReleaseIcon } from "../lib/releases"

export const releaseIcons: Record<ReleaseIcon, LucideIcon> = {
  "book-open": BookOpenIcon,
  "cloud-rain": CloudRainIcon,
  "paw-print": PawPrintIcon,
  "cloud-upload": CloudUploadIcon,
  cookie: CookieIcon,
  "key-round": KeyRoundIcon,
  "mail-check": MailCheckIcon,
  mic: MicIcon,
  webcam: VideoIcon,
  rocket: RocketIcon,
  scale: ScaleIcon,
  "shield-check": ShieldCheckIcon,
  users: UsersIcon,
  volume: Volume2Icon,
  zoom: ZoomInIcon,
}
