import { useEffect, useState } from "react";

/**
 * Custom React hook for securely loading private client profile pictures.
 *
 * Privacy & Security Guarantees:
 * 1. Attaches stored Bearer JWT token to image GET requests.
 * 2. Converts binary image stream to a local in-memory Blob URL (URL.createObjectURL).
 * 3. Automatically revokes the previous Blob URL (URL.revokeObjectURL) whenever the
 *    avatar URL changes, when switching accounts, or when the component unmounts.
 * 4. Fails safely on HTTP 401/403 or network failure and falls back to default avatar.
 * 5. Strictly avoids storing image binary or base64 strings in localStorage/sessionStorage.
 */
export function useAuthenticatedAvatar(avatarUrl: string | null | undefined): {
  blobUrl: string | null;
  loading: boolean;
  failed: boolean;
} {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    let createdUrl: string | null = null;

    if (!avatarUrl || typeof avatarUrl !== "string" || avatarUrl.trim() === "") {
      setBlobUrl(null);
      setLoading(false);
      setFailed(false);
      return;
    }

    setLoading(true);
    setFailed(false);

    async function fetchAvatar() {
      try {
        const token =
          typeof localStorage !== "undefined"
            ? localStorage.getItem("apon-bond-token")
            : null;

        const res = await fetch(avatarUrl!, {
          method: "GET",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!res.ok) {
          if (!isCancelled) {
            setFailed(true);
            setBlobUrl(null);
          }
          return;
        }

        const blob = await res.blob();
        if (isCancelled) return;

        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      } catch {
        if (!isCancelled) {
          setFailed(true);
          setBlobUrl(null);
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    fetchAvatar();

    return () => {
      isCancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [avatarUrl]);

  return { blobUrl, loading, failed };
}
