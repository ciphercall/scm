import React, { useState } from "react";

/**
 * An <img> for server-stored files that fails honestly.
 *
 * A missing storage:link, a deleted upload, or a wrong APP_URL used to render
 * either a broken image icon or nothing at all, with no explanation — which is
 * why these looked like a frontend/CORS problem. Now the user sees that the
 * file is missing on the server.
 */
export default function SafeImage({
  src,
  alt = "",
  missing = false,
  className = "",
  fallbackText = "Image missing on server",
  ...rest
}) {
  const [failed, setFailed] = useState(false);
  const isMissing = missing || failed || !src;

  if (isMissing) {
    return (
      <div
        className={`flex items-center justify-center rounded border border-dashed border-amber-300 bg-amber-50 px-2 py-3 text-center text-[11px] leading-tight text-amber-700 ${className}`}
        title="The file is recorded in the database but is not present on the server. Re-upload it."
      >
        {fallbackText}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
      {...rest}
    />
  );
}
