import React, { useState } from "react";
import { useAuthenticatedAvatar } from "../../hooks/useAuthenticatedAvatar";

export interface AuthenticatedAvatarProps {
  url?: string | null;
  name: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Extracts 1-2 uppercase characters from a person's name for fallback display.
 */
function getInitials(name?: string): string {
  if (!name || !name.trim()) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, Math.min(2, parts[0].length)).toUpperCase();
  }
  const first = parts[0][0] || "";
  const last = parts[parts.length - 1][0] || "";
  return (first + last).toUpperCase();
}

/**
 * Reusable AuthenticatedAvatar component.
 *
 * Encapsulates the `useAuthenticatedAvatar` hook per avatar instance, enabling safe
 * usage inside table loops without violating React Hook rules.
 *
 * Guarantees:
 * 1. Fetches private avatar stream via Bearer JWT.
 * 2. Revokes in-memory Blob URLs on unmount or URL change.
 * 3. Gracefully shows fallback initials on loading, null URL, 401/403/404, or network failure.
 * 4. Strictly prevents layout shifts with fixed equal width/height/min-dimensions.
 */
export const AuthenticatedAvatar: React.FC<AuthenticatedAvatarProps> = ({
  url,
  name,
  size = 36,
  className = "",
  style = {},
}) => {
  const isDataUrl = typeof url === "string" && url.startsWith("data:image/");
  // Fetch via hook if it's an authenticated API endpoint; pass null if it's already a direct data URL
  const { blobUrl, loading, failed } = useAuthenticatedAvatar(isDataUrl ? null : url);
  const [imageError, setImageError] = useState(false);

  const displaySrc = isDataUrl ? url : blobUrl;
  const showImage = Boolean(displaySrc && !loading && !failed && !imageError);
  const initials = getInitials(name);
  const fontSize = Math.max(11, Math.round(size * 0.38));

  return (
    <div
      role="img"
      aria-label={name || "User avatar"}
      className={className}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        borderRadius: "50%",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        background: showImage ? "#F1F5F9" : "#0D9488",
        color: "#FFFFFF",
        fontWeight: 700,
        fontSize: `${fontSize}px`,
        userSelect: "none",
        border: "1px solid rgba(0, 0, 0, 0.08)",
        boxSizing: "border-box",
        position: "relative",
        ...style,
      }}
    >
      {showImage ? (
        <img
          src={displaySrc!}
          alt={name ? `${name}'s profile picture` : "Profile picture"}
          onError={() => setImageError(true)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
      ) : (
        <span
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            opacity: loading ? 0.75 : 1,
            transition: "opacity 0.15s ease-in-out",
          }}
        >
          {initials}
        </span>
      )}
    </div>
  );
};
