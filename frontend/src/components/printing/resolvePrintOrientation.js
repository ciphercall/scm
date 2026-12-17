export default function resolvePrintOrientation(
  orientationProp = null,
  snapshot = null,
  config = null,
  fallback = "landscape",
) {
  const raw = orientationProp || snapshot?.orientation || config?.orientation || fallback;
  return String(raw).toLowerCase() === "portrait" ? "portrait" : "landscape";
}

export function getDefaultPrintOrientation(config, fallback = "landscape") {
  return resolvePrintOrientation(null, null, config, fallback);
}
