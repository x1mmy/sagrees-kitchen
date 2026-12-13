import QRCode from "qrcode";

/**
 * A QR code as one SVG path, built synchronously so both the print preview
 * and the server-rendered PDF can use it. Medium error correction survives
 * a smudged page; the 4-module quiet zone is what scanners need.
 */
export function qrSvg(text: string, color = "#062E36"): string {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = modules.size;
  let path = "";
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (modules.get(x, y)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
    }
  }
  const box = size + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" shape-rendering="crispEdges"><rect width="${box}" height="${box}" fill="#fff"/><path d="${path}" fill="${color}"/></svg>`;
}
