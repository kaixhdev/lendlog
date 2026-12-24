import type { ImageSource } from "expo-image";

import { DEFAULT_PROFILE_LOGO_URI } from "@/lib/ledger";

export const EXISTING_LENDLOG_LOGO: ImageSource = require("../screenshots/screen-logo.png");

/**
 * Resolve stored profilePhoto value to an expo-image source.
 * Uses the bundled existing LendLog logo asset when set to the default sentinel URI.
 */
export function resolveProfilePhotoSource(profilePhoto?: string): ImageSource | null {
  if (!profilePhoto || !profilePhoto.trim()) return null;
  if (profilePhoto === DEFAULT_PROFILE_LOGO_URI) {
    return EXISTING_LENDLOG_LOGO;
  }
  return { uri: profilePhoto };
}
