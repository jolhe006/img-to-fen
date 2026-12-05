import { execFileSync } from "node:child_process";
import { readFileSync, unlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { inflateSync } from "node:zlib";

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const PNG_SIGNATURE_LENGTH = 8;
const CHUNK_HEADER_LENGTH = 8;
const CHUNK_CRC_LENGTH = 4;
const COLOR_TYPE_RGB = 2;
const COLOR_TYPE_RGBA = 6;
const RGBA_CHANNELS = 4;
const OPAQUE_ALPHA = 255;

function paethPredictor(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const distLeft = Math.abs(estimate - left);
  const distUp = Math.abs(estimate - up);
  const distUpLeft = Math.abs(estimate - upLeft);

  if (distLeft <= distUp && distLeft <= distUpLeft) {
    return left;
  }
  return distUp <= distUpLeft ? up : upLeft;
}

function unfilterScanline(filterType, rawRow, prevRow, bytesPerPixel) {
  const row = new Uint8Array(rawRow.length);

  for (let i = 0; i < rawRow.length; i += 1) {
    const left = i >= bytesPerPixel ? row[i - bytesPerPixel] : 0;
    const up = prevRow ? prevRow[i] : 0;
    const upLeft = prevRow && i >= bytesPerPixel ? prevRow[i - bytesPerPixel] : 0;

    if (filterType === 0) {
      row[i] = rawRow[i];
    } else if (filterType === 1) {
      row[i] = (rawRow[i] + left) & 0xff;
    } else if (filterType === 2) {
      row[i] = (rawRow[i] + up) & 0xff;
    } else if (filterType === 3) {
      row[i] = (rawRow[i] + ((left + up) >> 1)) & 0xff;
    } else if (filterType === 4) {
      row[i] = (rawRow[i] + paethPredictor(left, up, upLeft)) & 0xff;
    } else {
      throw new Error(`Filtro PNG no soportado: ${filterType}.`);
    }
  }
  return row;
}

function decodePngBuffer(buffer, filePath) {
  let offset = PNG_SIGNATURE_LENGTH;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const compressedParts = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + CHUNK_HEADER_LENGTH);
    const dataStart = offset + CHUNK_HEADER_LENGTH;
    const dataEnd = dataStart + length;

    if (type === "IHDR") {
      width = buffer.readUInt32BE(dataStart);
      height = buffer.readUInt32BE(dataStart + 4);
      colorType = buffer[dataStart + 9];
    } else if (type === "IDAT") {
      compressedParts.push(buffer.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }
    offset = dataEnd + CHUNK_CRC_LENGTH;
  }

  if (colorType !== COLOR_TYPE_RGB && colorType !== COLOR_TYPE_RGBA) {
    throw new Error(`Color type PNG no soportado (${colorType}) en ${filePath}.`);
  }

  const bytesPerPixel = colorType === COLOR_TYPE_RGBA ? 4 : 3;
  const stride = width * bytesPerPixel;
  const inflated = inflateSync(Buffer.concat(compressedParts));
  const rgba = new Uint8ClampedArray(width * height * RGBA_CHANNELS);
  let prevRow = null;

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    const filterType = inflated[rowStart];
    const rawRow = inflated.subarray(rowStart + 1, rowStart + 1 + stride);
    const row = unfilterScanline(filterType, rawRow, prevRow, bytesPerPixel);
    prevRow = row;

    for (let x = 0; x < width; x += 1) {
      const srcIdx = x * bytesPerPixel;
      const dstIdx = (y * width + x) * RGBA_CHANNELS;
      rgba[dstIdx] = row[srcIdx];
      rgba[dstIdx + 1] = row[srcIdx + 1];
      rgba[dstIdx + 2] = row[srcIdx + 2];
      rgba[dstIdx + 3] = bytesPerPixel === 4 ? row[srcIdx + 3] : OPAQUE_ALPHA;
    }
  }

  return { width, height, data: rgba };
}

function decodeViaSystemDrawing(filePath) {
  const tempPath = path.join(
    os.tmpdir(),
    `img-to-fen-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.raw`
  );
  const psScript = [
    "Add-Type -AssemblyName System.Drawing",
    `$bmp = [System.Drawing.Bitmap]::new('${filePath.replace(/'/g, "''")}')`,
    "$rect = [System.Drawing.Rectangle]::new(0, 0, $bmp.Width, $bmp.Height)",
    "$fmt = [System.Drawing.Imaging.PixelFormat]::Format32bppArgb",
    "$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, $fmt)",
    "$bytes = New-Object byte[] ($bmp.Width * $bmp.Height * 4)",
    "[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)",
    "$bmp.UnlockBits($data)",
    "$w = $bmp.Width; $h = $bmp.Height",
    "$bmp.Dispose()",
    `$fs = [System.IO.File]::OpenWrite('${tempPath.replace(/'/g, "''")}')`,
    "$bw = New-Object System.IO.BinaryWriter($fs)",
    "$bw.Write([int]$w); $bw.Write([int]$h); $bw.Write($bytes)",
    "$bw.Close(); $fs.Close()",
  ].join("; ");

  try {
    execFileSync("powershell", ["-NoProfile", "-Command", psScript], { stdio: "pipe" });
    const raw = readFileSync(tempPath);
    const width = raw.readInt32LE(0);
    const height = raw.readInt32LE(4);
    const bgra = raw.subarray(8);
    const rgba = new Uint8ClampedArray(width * height * RGBA_CHANNELS);

    for (let i = 0; i < rgba.length; i += RGBA_CHANNELS) {
      rgba[i] = bgra[i + 2];
      rgba[i + 1] = bgra[i + 1];
      rgba[i + 2] = bgra[i];
      rgba[i + 3] = bgra[i + 3];
    }

    return { width, height, data: rgba };
  } finally {
    try {
      unlinkSync(tempPath);
    } catch {
      // Ignore cleanup errors if temp file was never created.
    }
  }
}

export function decodeImageToImageData(filePath) {
  const buffer = readFileSync(filePath);
  if (buffer.subarray(0, 4).equals(PNG_MAGIC)) {
    return decodePngBuffer(buffer, filePath);
  }
  return decodeViaSystemDrawing(filePath);
}
